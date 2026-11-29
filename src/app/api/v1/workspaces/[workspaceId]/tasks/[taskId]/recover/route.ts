import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { assertTaskTransition, EngineInvariantError } from "@/lib/engine/state-machine";
import { advanceWorkflowExecution } from "@/lib/engine/orchestrator";
import { hashVerificationEvidence } from "@/lib/canonical/hash";
import type { TaskStatus } from "@/lib/engine/types";

const RecoverSchema = z.object({
  strategy: z.enum(["RETRY_SAME", "REASSIGN_EXECUTOR", "MANUAL_OVERRIDE", "OPERATOR_ABORT"]),
  acknowledgeSideEffectRisk: z.boolean().default(false),
  replacementExecutorId: z.string().uuid().optional(),
  reason: z.string().trim().min(3).max(500),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; taskId: string }> }
) {
  const { workspaceId, taskId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN", "OPERATOR"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Only workspace operators or admins can trigger recovery.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = RecoverSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "Select a recovery strategy and enter a brief reason (3+ chars)."
    );
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("task_id", taskId)
    .single();
  if (!task) return apiError(404, "TASK_NOT_FOUND", "Task not found.");

  // INV-004: Never allow recovery actions to resurrect or mutate terminal workflows
  const { data: parentWorkflow } = await supabase
    .from("workflows")
    .select("workflow_id, status, version")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", task.workflow_id)
    .single();

  if (!parentWorkflow) return apiError(404, "WORKFLOW_NOT_FOUND", "Parent workflow not found.");
  if (["COMPLETED", "FAILED", "CANCELLED"].includes(parentWorkflow.status)) {
    return apiError(
      409,
      "WORKFLOW_TERMINAL",
      `Cannot recover a step inside a ${parentWorkflow.status} workflow (INV-004).`
    );
  }

  // INV-005: Strictly enforce state transitions for ALL strategies including OPERATOR_ABORT
  try {
    if (parsed.data.strategy === "OPERATOR_ABORT") {
      if (task.status === "COMPLETED") {
        throw new EngineInvariantError(
          "COMPLETED_TASK_IMMUTABLE",
          "Completed verified tasks are strictly preserved and cannot be aborted (INV-005).",
          409
        );
      }
      if (task.status === "CANCELLED") {
        throw new EngineInvariantError("TASK_ALREADY_CANCELLED", "Task is already cancelled.", 409);
      }
    } else {
      assertTaskTransition({
        from: task.status as TaskStatus,
        to: "READY",
        manualOperatorOverride: true,
      });
    }
  } catch (err) {
    if (err instanceof EngineInvariantError) {
      return apiError(err.httpStatus, err.code, err.message);
    }
    throw err;
  }

  // INV-009: Mandatory human reconciliation acknowledgment for One-Time External Actions
  if (
    task.side_effect_class === "NON_IDEMPOTENT_EXTERNAL" &&
    parsed.data.strategy !== "OPERATOR_ABORT" &&
    !parsed.data.acknowledgeSideEffectRisk
  ) {
    return apiError(
      422,
      "SIDE_EFFECT_ACK_REQUIRED",
      "Confirm external state before recovering a one-time external action (INV-009)."
    );
  }

  // Validate explicit replacementExecutorId belongs to this workspace and is VERIFIED + HEALTHY
  let validatedReplacementId: string | null = null;
  if (parsed.data.strategy === "REASSIGN_EXECUTOR" && parsed.data.replacementExecutorId) {
    const { data: repExec } = await supabase
      .from("executors")
      .select("executor_id, trust_status, health_status, executor_type")
      .eq("workspace_id", workspaceId)
      .eq("executor_id", parsed.data.replacementExecutorId)
      .maybeSingle();

    if (
      !repExec ||
      repExec.trust_status !== "VERIFIED" ||
      repExec.health_status !== "HEALTHY" ||
      repExec.executor_type !== task.executor_type
    ) {
      return apiError(
        422,
        "INVALID_REPLACEMENT_EXECUTOR",
        "Replacement worker must be a verified, healthy worker of the matching type in this workspace."
      );
    }
    validatedReplacementId = repExec.executor_id;
  }

  const now = new Date().toISOString();
  const { data: rec } = await supabase
    .from("recovery_operations")
    .insert({
      workspace_id: workspaceId,
      workflow_id: task.workflow_id,
      task_id: task.task_id,
      strategy: parsed.data.strategy,
      initiated_by_type: "USER",
      initiated_by_id: user.id,
      previous_executor_id: task.assigned_executor_id,
      replacement_executor_id: validatedReplacementId,
      reason: parsed.data.reason,
      status: "IN_PROGRESS",
    })
    .select("recovery_id")
    .single();

  let nextTaskStatus = "READY";
  let nextWfStatus = "ACTIVE";

  // Revoke any lingering active lease on this task before applying recovery
  await supabase
    .from("assignments")
    .update({ status: "REVOKED", revoked_at: now, revocation_reason: parsed.data.reason })
    .eq("workspace_id", workspaceId)
    .eq("task_id", task.task_id)
    .in("status", ["ACTIVE", "ACCEPTED"]);

  if (parsed.data.strategy === "OPERATOR_ABORT") {
    nextTaskStatus = "CANCELLED";
    nextWfStatus = "FAILED";
    const { error: abortTaskErr } = await supabase
      .from("tasks")
      .update({
        status: "CANCELLED",
        version: task.version + 1,
        updated_at: now,
      })
      .eq("task_id", task.task_id)
      .neq("status", "COMPLETED");

    if (abortTaskErr) {
      return apiError(500, "RECOVERY_FAILED", "Failed aborting task.");
    }

    await supabase
      .from("workflows")
      .update({ status: "FAILED", version: parentWorkflow.version + 1, updated_at: now })
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", task.workflow_id)
      .not("status", "in", '("COMPLETED","CANCELLED","FAILED")');
  } else if (parsed.data.strategy === "MANUAL_OVERRIDE") {
    // INV-007: Record an explicit authenticated human verification record before marking COMPLETED
    const { hex: evidenceSha } = hashVerificationEvidence({
      taskId: task.task_id,
      verifiedOutcome: "SUCCESS",
      gates: [
        {
          gateName: "Operator Manual Override",
          verifierType: "HUMAN_APPROVAL",
          outcome: "PASSED",
        },
      ],
    });

    await supabase.from("verification_records").insert({
      workspace_id: workspaceId,
      task_id: task.task_id,
      gate_name: "Operator Manual Override",
      verifier_type: "HUMAN_APPROVAL",
      verifier_actor_id: user.id,
      outcome: "PASSED",
      diagnostics: [`Explicit operator reconciliation: ${parsed.data.reason}`],
      verification_sha256: evidenceSha,
    });

    nextTaskStatus = "COMPLETED";
    await supabase
      .from("tasks")
      .update({
        status: "COMPLETED",
        last_error_code: null,
        last_error_message: null,
        last_output: {
          resolved_via: "MANUAL_OVERRIDE",
          operator_id: user.id,
          reason: parsed.data.reason,
          resolved_at: now,
        },
        version: task.version + 1,
        updated_at: now,
      })
      .eq("task_id", task.task_id)
      .neq("status", "COMPLETED");

    await supabase
      .from("workflows")
      .update({ status: "ACTIVE", version: parentWorkflow.version + 1, updated_at: now })
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", task.workflow_id);

    const advanced = await advanceWorkflowExecution({
      supabase,
      workspaceId,
      workflowId: task.workflow_id,
      actorUserId: user.id,
    });
    nextWfStatus = advanced.workflowStatus;
  } else {
    // RETRY_SAME or REASSIGN_EXECUTOR: re-enqueue READY and execute via real orchestrator
    await supabase
      .from("tasks")
      .update({
        status: "READY",
        last_error_code: null,
        last_error_message: null,
        version: task.version + 1,
        updated_at: now,
      })
      .eq("task_id", task.task_id)
      .neq("status", "COMPLETED");

    await supabase
      .from("workflows")
      .update({ status: "ACTIVE", version: parentWorkflow.version + 1, updated_at: now })
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", task.workflow_id);

    const advanced = await advanceWorkflowExecution({
      supabase,
      workspaceId,
      workflowId: task.workflow_id,
      actorUserId: user.id,
      recoveredTaskId: task.task_id,
      excludeExecutorId:
        parsed.data.strategy === "REASSIGN_EXECUTOR" ? task.assigned_executor_id : null,
      preferredExecutorId: validatedReplacementId,
    });
    nextWfStatus = advanced.workflowStatus;

    const { data: refreshedTask } = await supabase
      .from("tasks")
      .select("status")
      .eq("task_id", task.task_id)
      .single();
    nextTaskStatus = refreshedTask?.status ?? "READY";
  }

  const recoveryOutcome =
    parsed.data.strategy === "OPERATOR_ABORT"
      ? "ABORTED"
      : nextTaskStatus === "PERMANENT_FAILURE"
      ? "FAILED"
      : "SUCCEEDED";

  if (rec?.recovery_id) {
    await supabase
      .from("recovery_operations")
      .update({
        status: recoveryOutcome === "FAILED" ? "FAILED" : "SUCCEEDED",
        completed_at: new Date().toISOString(),
      })
      .eq("recovery_id", rec.recovery_id);
  }

  await supabase.from("workflow_events").insert({
    workspace_id: workspaceId,
    workflow_id: task.workflow_id,
    task_id: task.task_id,
    event_type:
      recoveryOutcome === "ABORTED"
        ? "recovery.aborted"
        : recoveryOutcome === "FAILED"
        ? "recovery.failed"
        : "recovery.succeeded",
    actor_type: "USER",
    actor_id: user.id,
    payload: {
      strategy: parsed.data.strategy,
      resulting_status: nextTaskStatus,
      replacement_executor_id: validatedReplacementId,
    },
  });

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "task.recovered",
    resource_type: "task",
    resource_id: task.task_id,
    previous_state: { status: task.status },
    new_state: {
      status: nextTaskStatus,
      strategy: parsed.data.strategy,
      outcome: recoveryOutcome,
      reason: parsed.data.reason,
    },
  });

  return apiJson({
    recovery_id: rec?.recovery_id ?? null,
    outcome: recoveryOutcome,
    task_status: nextTaskStatus,
    workflow_status: nextWfStatus,
  });
}
