import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

function escapeIlikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  }
  // Enforce audit:read RBAC scope (API_CONTRACTS.md)
  if (!["OWNER", "ADMIN", "AUDITOR", "OPERATOR"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Your role cannot read workspace-wide audit history.");
  }

  const { searchParams } = new URL(request.url);
  const actionFilter = searchParams.get("action")?.trim().slice(0, 64);

  let query = supabase
    .from("audit_logs")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (actionFilter) {
    query = query.ilike("action", `%${escapeIlikePattern(actionFilter)}%`);
  }

  const { data, error } = await query;
  if (error) return apiError(500, "DB_ERROR", "Failed reading audit history.");

  return apiJson({ items: data ?? [] });
}
