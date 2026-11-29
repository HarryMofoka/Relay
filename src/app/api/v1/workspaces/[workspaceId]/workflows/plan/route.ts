import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { generateWorkflowPlan } from "@/lib/ai/planner";

const PlanRequestSchema = z.object({
  objective: z.string().trim().min(5).max(4000),
  requireHumanApproval: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const { user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) {
    return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  }
  // Restrict AI planning calls to roles permitted to author workflows
  if (!["OWNER", "ADMIN", "OPERATOR", "MEMBER"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Your role cannot generate AI workflow plans.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = PlanRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Describe your objective in at least 5 characters.");
  }

  const proposal = await generateWorkflowPlan({
    objective: parsed.data.objective,
    requireHumanApproval: parsed.data.requireHumanApproval ?? true,
  });

  return apiJson(proposal);
}
