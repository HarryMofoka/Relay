import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { assertTaskTransition, EngineInvariantError } from "@/lib/engine/state-machine";
import { advanceWorkflowExecution } from "@/lib/engine/orchestrator";
import type { TaskStatus } from "@/lib/engine/types";

const RecoverSchema = z.object({
  strategy: z.enum(["RETRY_SAME", "REASSIGN_EXECUTOR", "MANUAL_OVERRIDE", "OPERATOR_ABORT"]),
  acknowledgeSideEffectRisk: z.boolean().default(false),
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
    return apiError(422, "VALIDATION_ERROR", "Select a recovery strategy and enter a brief reason (3+ chars).");
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("task_id", taskId)
    .single();
  if (!task) return apiError(404, "TASK_NOT_FOUND", "Task not found.");

  // INV-005: Completed verified tasks are strictly immutable
  try {
    if (parsed.data.strategy !== "OPERATOR_ABORT") {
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
      reason: parsed.data.reason,
      status: "IN_PROGRESS",
    })
    .select("recovery_id")
    .single();

  let nextTaskStatus = "READY";
  let nextWfStatus = "ACTIVE";

  if (parsed.data.strategy === "OPERATOR_ABORT") {
    nextTaskStatus = "CANCELLED";
    nextWfStatus = "FAILED";
    await supabase
      .from("tasks")
      .update({
        status: "CANCELLED",
        version: task.version + 1,
        updated_at: now,
      })
      .eq("task_id", task.task_id);

    await supabase
      .from("workflows")
      .update({ status: "FAILED", updated_at: now })
      .eq("workflow_id", task.workflow_id);
  } else if (parsed.data.strategy === "MANUAL_OVERRIDE") {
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
      .eq("task_id", task.task_id);

    await supabase
      .from("workflows")
      .update({ status: "ACTIVE", updated_at: now })
      .eq("workflow_id", task.workflow_id);

    const advanced = await advanceWorkflowExecution({
      supabase,
      workspaceId,
      workflowId: task.workflow_id,
      actorUserId: user.id,
    });
    nextWfStatus = advanced.workflowStatus;
  } else {
    // RETRY_SAME or REASSIGN_EXECUTOR: re-enqueue READY and execute via real orchestrator!
    await supabase
      .from("tasks")
      .update({
        status: "READY",
        last_error_code: null,
        last_error_message: null,
        version: task.version + 1,
        updated_at: now,
      })
      .eq("task_id", task.task_id);

    await supabase
      .from("workflows")
      .update({ status: "ACTIVE", updated_at: now })
      .eq("workflow_id", task.workflow_id);

    const advanced = await advanceWorkflowExecution({
      supabase,
      workspaceId,
      workflowId: task.workflow_id,
      actorUserId: user.id,
      excludeExecutorId:
        parsed.data.strategy === "REASSIGN_EXECUTOR" ? task.assigned_executor_id : null,
    });
    nextWfStatus = advanced.workflowStatus;

    const { data: refreshedTask } = await supabase
      .from("tasks")
      .select("status")
      .eq("task_id", task.task_id)
      .single();
    nextTaskStatus = refreshedTask?.status ?? "READY";
  }

  if (rec?.recovery_id) {
    await supabase
      .from("recovery_operations")
      .update({
        status: nextTaskStatus === "PERMANENT_FAILURE" ? "FAILED" : "SUCCEEDED",
        completed_at: new Date().toISOString(),
      })
      .eq("recovery_id", rec.recovery_id);
  }

  await supabase.from("workflow_events").insert({
    workspace_id: workspaceId,
    workflow_id: task.workflow_id,
    task_id: task.task_id,
    event_type: "recovery.succeeded",
    actor_type: "USER",
    actor_id: user.id,
    payload: { strategy: parsed.data.strategy, resulting_status: nextTaskStatus },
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
      reason: parsed.data.reason,
    },
  });

  return apiJson({
    recovery_id: rec?.recovery_id ?? null,
    task_status: nextTaskStatus,
    workflow_status: nextWfStatus,
  });
}
