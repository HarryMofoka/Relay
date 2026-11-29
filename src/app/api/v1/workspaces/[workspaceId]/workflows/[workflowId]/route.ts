import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; workflowId: string }> }
) {
  const { workspaceId, workflowId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  if (!workspaces.some((w) => w.workspace_id === workspaceId)) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  }

  const { data: workflow, error } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();

  if (error || !workflow) {
    return apiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");
  }

  const [
    tasksRes,
    depsRes,
    attemptsRes,
    approvalsRes,
    eventsRes,
    recoveriesRes,
    onchainRes,
    permissionsRes,
    attestationsRes,
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("created_at", { ascending: true }),
    supabase
      .from("dependencies")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId),
    supabase
      .from("execution_attempts")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("attempt_number", { ascending: false }),
    supabase
      .from("approvals")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("created_at", { ascending: false }),
    supabase
      .from("workflow_events")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("sequence_num", { ascending: false })
      .limit(50),
    supabase
      .from("recovery_operations")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("created_at", { ascending: false }),
    supabase
      .from("workflow_onchain_records")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .maybeSingle(),
    supabase
      .from("workflow_executor_permissions")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId),
    supabase
      .from("execution_attestations")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("recorded_at", { ascending: false }),
  ]);

  if (tasksRes.error) {
    return apiError(500, "DB_ERROR", "Failed loading workflow tasks.");
  }

  // Scope verification_records strictly to this workflow's task IDs (avoids workspace-wide LIMIT 50 cutoff)
  const taskIds = (tasksRes.data ?? []).map((t) => t.task_id);
  const verificationsRes = taskIds.length
    ? await supabase
        .from("verification_records")
        .select("*")
        .eq("workspace_id", workspaceId)
        .in("task_id", taskIds)
        .order("verified_at", { ascending: false })
        .limit(200)
    : { data: [] };

  return apiJson({
    workflow,
    tasks: tasksRes.data ?? [],
    dependencies: depsRes.data ?? [],
    attempts: attemptsRes.data ?? [],
    verifications: verificationsRes.data ?? [],
    approvals: approvalsRes.data ?? [],
    events: eventsRes.data ?? [],
    recoveries: recoveriesRes.data ?? [],
    onchain: onchainRes.data ?? null,
    permissions: permissionsRes.data ?? [],
    attestations: attestationsRes.data ?? [],
  });
}
