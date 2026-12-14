import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

const ALLOWED_ASSIGNABLE_ROLES = [
  "ADMIN",
  "OPERATOR",
  "MEMBER",
  "APPROVER",
  "AUDITOR",
  "VIEWER",
] as const;

const UpsertMemberSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(ALLOWED_ASSIGNABLE_ROLES),
});

const DeleteMemberSchema = z.object({
  userId: z.string().uuid(),
});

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

  const { data, error } = await supabase
    .from("memberships")
    .select("workspace_id, user_id, role, invited_by_user_id, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  if (error) return apiError(500, "DB_ERROR", "Failed loading workspace members.");
  return apiJson({ items: data ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Only OWNER or ADMIN members can invite or update roles.");
  }

  const body = await request.json().catch(() => null);
  const parsed = UpsertMemberSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Invalid member payload (OWNER escalation is forbidden).");
  }

  const { data, error } = await supabase
    .from("memberships")
    .upsert(
      {
        workspace_id: workspaceId,
        user_id: parsed.data.userId,
        role: parsed.data.role,
        invited_by_user_id: user.id,
      },
      { onConflict: "workspace_id,user_id" }
    )
    .select("workspace_id, user_id, role, invited_by_user_id, created_at")
    .single();

  if (error) return apiError(500, "DB_ERROR", "Failed updating workspace membership.");
  return apiJson({ member: data }, 201);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Only OWNER or ADMIN members can revoke memberships.");
  }

  const body = await request.json().catch(() => null);
  const parsed = DeleteMemberSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Valid userId is required.");
  }
  if (parsed.data.userId === user.id) {
    return apiError(409, "CANNOT_REVOKE_SELF", "You cannot revoke your own membership.");
  }

  const { error } = await supabase
    .from("memberships")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("user_id", parsed.data.userId)
    .neq("role", "OWNER");

  if (error) return apiError(500, "DB_ERROR", "Failed revoking workspace membership.");
  return apiJson({ revoked: true, userId: parsed.data.userId });
}
