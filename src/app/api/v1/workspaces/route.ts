import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";

const CreateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum(["PERSONAL", "TEAM", "ENTERPRISE"]).default("TEAM"),
  display_name: z.string().trim().max(80).optional(),
});

export async function GET() {
  const { user, workspaces } = await getAuthenticatedSession();
  if (!user) {
    return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  }
  return apiJson({ items: workspaces });
}

export async function POST(request: Request) {
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) {
    return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = CreateWorkspaceSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Workspace name must be 2–80 characters.");
  }

  const { data, error } = await supabase.rpc("bootstrap_user_workspace", {
    p_workspace_name: parsed.data.name,
    p_workspace_type: parsed.data.type,
    p_display_name: parsed.data.display_name ?? undefined,
  });

  if (error) {
    logger.error("workspace.bootstrap_failed", { actorId: user.id, meta: { error: error.message } });
    return apiError(500, "WORKSPACE_CREATE_FAILED", "Could not create workspace right now.");
  }

  return apiJson(data, 201);
}
