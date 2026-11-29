import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  if (!workspaces.some((w) => w.workspace_id === workspaceId)) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  }

  const { searchParams } = new URL(request.url);
  const actionFilter = searchParams.get("action")?.trim();

  let query = supabase
    .from("audit_logs")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (actionFilter) {
    query = query.ilike("action", `%${actionFilter}%`);
  }

  const { data, error } = await query;
  if (error) return apiError(500, "DB_ERROR", "Failed reading audit history.");

  return apiJson({ items: data ?? [] });
}
