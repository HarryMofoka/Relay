import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  if (!workspaces.some((w) => w.workspace_id === workspaceId)) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  }

  const { data: approvals, error } = await supabase
    .from("approvals")
    .select(
      "*, workflows(workflow_id, name, objective, status), tasks(task_id, task_key, title, description, side_effect_class, last_output, status)"
    )
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return apiError(500, "DB_ERROR", "Failed loading approvals.");
  }

  return apiJson({ items: approvals ?? [] });
}
