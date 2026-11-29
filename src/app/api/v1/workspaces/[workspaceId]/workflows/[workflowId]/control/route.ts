import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { classifyFailureAndPlanRecovery } from "@/lib/engine/state-machine";
import type { SideEffectClass } from "@/lib/engine/types";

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
  if (!workspaces.some((w) => w.workspace_id === workspaceId)) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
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

  if (action === "pause" || action === "resume" || action === "cancel") {
    const nextStatus =
      action === "pause" ? "PAUSED" : action === "resume" ? "ACTIVE" : "CANCELLED";

    await supabase
      .from("workflows")
      .update({
        status: nextStatus,
        ...(nextStatus === "CANCELLED" ? { cancelled_at: new Date().toISOString() } : {}),
        version: workflow.version + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("workflow_id", workflowId);

    if (nextStatus === "CANCELLED") {
      // INV-005: Only cancel non-COMPLETED tasks; completed verified work stays untouched!
      await supabase
        .from("tasks")
        .update({ status: "CANCELLED", updated_at: new Date().toISOString() })
        .eq("workflow_id", workflowId)
        .neq("status", "COMPLETED");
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

    return apiJson({ workflow_id: workflowId, status: nextStatus });
  }

  // Simulate realistic failure on a non-COMPLETED task to verify INV-005 & INV-009 live!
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
  if (task.status === "COMPLETED") {
    return apiError(409, "COMPLETED_TASK_IMMUTABLE", "Completed steps are preserved and cannot be modified (INV-005).");
  }

  const disposition = classifyFailureAndPlanRecovery({
    category: failureMode ?? "AMBIGUOUS_TIMEOUT",
    sideEffectClass: task.side_effect_class as SideEffectClass,
    attemptNumber: Math.max(1, task.attempt_count),
    retryPolicy: { maxAttempts: task.max_attempts },
  });

  await supabase
    .from("tasks")
    .update({
      status: disposition.nextTaskStatus,
      last_error_code: disposition.reasonCode,
      last_error_message:
        disposition.reasonCode === "AMBIGUOUS_SIDE_EFFECT"
          ? "One-time external call timed out. Blind auto-retry blocked to prevent duplicates."
          : "Worker stopped responding before completing step. Completed upstream steps remain preserved.",
      version: task.version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("task_id", task.task_id);

  await supabase
    .from("workflows")
    .update({
      status: "RECOVERING",
      version: workflow.version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("workflow_id", workflowId);

  await supabase.from("workflow_events").insert({
    workspace_id: workspaceId,
    workflow_id: workflowId,
    task_id: task.task_id,
    event_type: "task.failed",
    actor_type: "SYSTEM",
    payload: { reason_code: disposition.reasonCode, auto_retry: disposition.autoRetry },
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
