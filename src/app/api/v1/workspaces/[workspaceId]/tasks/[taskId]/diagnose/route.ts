import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { analyzeTaskFailure } from "@/lib/ai/failure-analyst";
import type { SideEffectClass } from "@/lib/engine/types";
import type { OrchestratorExecutorRow } from "@/lib/engine/orchestrator";

export async function POST(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; taskId: string }> }
) {
  const { workspaceId, taskId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  }
  // Restrict advisory AI failure analysis to roles that can operate or author workflows
  if (!["OWNER", "ADMIN", "OPERATOR", "MEMBER"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Your role cannot run AI failure diagnostics.");
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("task_id", taskId)
    .single();
  if (!task) return apiError(404, "TASK_NOT_FOUND", "Task not found.");

  if (task.status === "COMPLETED" || task.status === "CANCELLED") {
    return apiError(
      409,
      "TASK_NOT_RECOVERABLE",
      `Step "${task.title}" is already ${task.status} and does not require failure diagnosis.`
    );
  }

  const [executorsRes, siblingRes] = await Promise.all([
    supabase
      .from("executors")
      .select(
        "executor_id, name, executor_type, transport_mode, endpoint_url, trust_status, health_status, bound_capability_slugs"
      )
      .eq("workspace_id", workspaceId),
    supabase
      .from("tasks")
      .select("status")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", task.workflow_id),
  ]);

  const preservedCompletedCount = (siblingRes.data ?? []).filter(
    (t) => t.status === "COMPLETED"
  ).length;

  const diagnosis = await analyzeTaskFailure({
    taskTitle: task.title,
    capabilitySlug: task.capability_slug,
    executorType: task.executor_type,
    sideEffectClass: task.side_effect_class as SideEffectClass,
    errorCode: task.last_error_code,
    errorMessage: task.last_error_message,
    attemptCount: task.attempt_count,
    maxAttempts: task.max_attempts,
    failedExecutorId: task.assigned_executor_id,
    workspaceExecutors: (executorsRes.data ?? []) as OrchestratorExecutorRow[],
    preservedCompletedCount,
  });

  return apiJson({ diagnosis });
}
