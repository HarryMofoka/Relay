import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import {
  assertWorkflowTransition,
  classifyFailureAndPlanRecovery,
  EngineInvariantError,
} from "@/lib/engine/state-machine";
import { advanceWorkflowExecution } from "@/lib/engine/orchestrator";
import type { AuthoringMode, SideEffectClass, WorkflowStatus } from "@/lib/engine/types";

const ControlSchema = z.object({
  action: z.enum(["pause", "resume", "cancel", "inject_failure"]),
  taskId: z.string().uuid().optional(),
  failureMode: z.enum(["TRANSIENT_INFRA", "AMBIGUOUS_TIMEOUT"]).optional(),
  reason: z.string().max(400).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; workflowId: string }> }
) {
  const { workspaceId, workflowId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  }
  // Enforce RBAC: only OWNER, ADMIN, or OPERATOR may control live workflow execution
  if (!["OWNER", "ADMIN", "OPERATOR"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Only workspace operators or admins can control workflows.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = ControlSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Invalid workflow control request.");
  }

  const { data: workflow } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();
  if (!workflow) return apiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");

  const { action, taskId, failureMode, reason } = parsed.data;
  const now = new Date().toISOString();

  if (action === "pause" || action === "resume" || action === "cancel") {
    // Enforce authoritative state-machine transition rules (INV-004 & DEC-002)
    const targetForGuard: WorkflowStatus =
      action === "pause"
        ? "PAUSED"
        : action === "resume"
        ? "ACTIVE"
        : ["ACTIVE", "PAUSED", "RECOVERING"].includes(workflow.status)
        ? "CANCELLING"
        : "CANCELLED";

    try {
      assertWorkflowTransition({
        from: workflow.status as WorkflowStatus,
        to: targetForGuard,
        principal: "HUMAN_USER",
        authoringMode: workflow.authoring_mode as AuthoringMode,
        planApprovedByUserId: workflow.plan_approved_by_user_id,
      });
    } catch (err) {
      if (err instanceof EngineInvariantError) {
        return apiError(err.httpStatus, err.code, err.message);
      }
      throw err;
    }

    const nextStatus = action === "pause" ? "PAUSED" : action === "resume" ? "ACTIVE" : "CANCELLED";

    const { data: updatedWf, error: updErr } = await supabase
      .from("workflows")
      .update({
        status: nextStatus,
        ...(nextStatus === "CANCELLED" ? { cancelled_at: now } : {}),
        version: workflow.version + 1,
        updated_at: now,
      })
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .eq("version", workflow.version)
      .select("workflow_id")
      .maybeSingle();

    if (updErr) {
      return apiError(500, "WORKFLOW_CONTROL_FAILED", updErr.message);
    }
    if (!updatedWf) {
      return apiError(409, "VERSION_CONFLICT", "Workflow state changed concurrently; refresh and retry.");
    }

    if (nextStatus === "CANCELLED") {
      // INV-005: Cancel only non-COMPLETED tasks; completed verified work remains untouched
      await supabase
        .from("tasks")
        .update({ status: "CANCELLED", updated_at: now })
        .eq("workspace_id", workspaceId)
        .eq("workflow_id", workflowId)
        .neq("status", "COMPLETED");

      // Expire any open approvals so stale approval clicks can never resurrect a CANCELLED workflow
      await supabase
        .from("approvals")
        .update({
          status: "EXPIRED",
          decision_rationale: "Workflow cancelled by operator.",
          decided_at: now,
          updated_at: now,
        })
        .eq("workspace_id", workspaceId)
        .eq("workflow_id", workflowId)
        .eq("status", "PENDING");
    }

    await supabase.from("audit_logs").insert({
      workspace_id: workspaceId,
      actor_type: "USER",
      actor_id: user.id,
      action: `workflow.${action}`,
      resource_type: "workflow",
      resource_id: workflowId,
      previous_state: { status: workflow.status },
      new_state: { status: nextStatus, reason: reason ?? "Operator action" },
    });

    // When resuming a PAUSED workflow, advance any READY tasks immediately
    if (action === "resume") {
      const advanced = await advanceWorkflowExecution({
        supabase,
        workspaceId,
        workflowId,
        actorUserId: user.id,
      });
      return apiJson({
        workflow_id: workflowId,
        status: advanced.workflowStatus,
        steps_completed: advanced.stepsCompletedThisRun,
      });
    }

    return apiJson({ workflow_id: workflowId, status: nextStatus });
  }

  // Resilience drill: simulate a failure on a non-terminal step inside an ACTIVE/RECOVERING workflow
  if (!["ACTIVE", "RECOVERING"].includes(workflow.status)) {
    return apiError(
      409,
      "WORKFLOW_NOT_RUNNING",
      "Failure drills can only run while a workflow is Active or Recovering."
    );
  }

  if (!taskId) {
    return apiError(422, "TASK_REQUIRED", "Select a non-completed step to test failure recovery.");
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .eq("task_id", taskId)
    .single();

  if (!task) return apiError(404, "TASK_NOT_FOUND", "Task not found.");
  if (task.status === "COMPLETED" || task.status === "CANCELLED") {
    return apiError(
      409,
      "COMPLETED_TASK_IMMUTABLE",
      `Step is already ${task.status} and cannot be altered (INV-005).`
    );
  }

  const disposition = classifyFailureAndPlanRecovery({
    category: failureMode ?? "AMBIGUOUS_TIMEOUT",
    sideEffectClass: task.side_effect_class as SideEffectClass,
    attemptNumber: Math.max(1, task.attempt_count),
    retryPolicy: { maxAttempts: task.max_attempts },
  });

  const { error: taskUpdErr } = await supabase
    .from("tasks")
    .update({
      status: disposition.nextTaskStatus,
      last_error_code: disposition.reasonCode,
      last_error_message:
        disposition.reasonCode === "AMBIGUOUS_SIDE_EFFECT" ||
        disposition.reasonCode.startsWith("NON_IDEMPOTENT_")
          ? "One-time external call timed out. Blind auto-retry blocked to prevent duplicates."
          : "Worker stopped responding before completing step. Completed upstream steps remain preserved.",
      version: task.version + 1,
      updated_at: now,
    })
    .eq("task_id", task.task_id)
    .neq("status", "COMPLETED");

  if (taskUpdErr) {
    return apiError(500, "DRILL_UPDATE_FAILED", "Failed recording resilience drill failure.");
  }

  await supabase
    .from("workflows")
    .update({
      status: "RECOVERING",
      version: workflow.version + 1,
      updated_at: now,
    })
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId);

  await supabase.from("workflow_events").insert({
    workspace_id: workspaceId,
    workflow_id: workflowId,
    task_id: task.task_id,
    event_type: "task.failed",
    actor_type: "USER",
    actor_id: user.id,
    payload: {
      drill: true,
      reason_code: disposition.reasonCode,
      auto_retry: disposition.autoRetry,
    },
  });

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "workflow.resilience_drill",
    resource_type: "task",
    resource_id: task.task_id,
    previous_state: { status: task.status },
    new_state: { status: disposition.nextTaskStatus, reason_code: disposition.reasonCode },
  });

  await supabase.from("notifications").insert({
    workspace_id: workspaceId,
    recipient_user_id: user.id,
    category: "WORKFLOW_RECOVERING",
    severity: "CRITICAL",
    title: `Recovery needed: ${task.title}`,
    summary_safe: `Step "${task.title}" halted (${disposition.reasonCode}). Previously completed steps remain safely preserved.`,
    deep_link_path: `/workflows/${workflowId}`,
  });

  return apiJson({
    workflow_status: "RECOVERING",
    task_status: disposition.nextTaskStatus,
    disposition,
  });
}
