import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { validateWorkflowDefinition } from "@/lib/engine/validator";

const TaskSchema = z.object({
  taskKey: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
  capabilitySlug: z.string().trim().min(1),
  executorType: z.enum(["HUMAN", "APP_SERVICE", "AI_AGENT"]),
  sideEffectClass: z.enum(["NONE", "IDEMPOTENT_EXTERNAL", "NON_IDEMPOTENT_EXTERNAL"]),
  maxAttempts: z.number().int().min(1).max(10).optional(),
  leaseDurationSec: z.number().int().min(10).max(3600).optional(),
});

const DepSchema = z.object({
  upstreamTaskKey: z.string().min(1),
  downstreamTaskKey: z.string().min(1),
});

const UpdateDefinitionSchema = z.object({
  name: z.string().trim().min(2).max(120),
  objective: z.string().trim().min(5).max(4000),
  tasks: z.array(TaskSchema).min(1),
  dependencies: z.array(DepSchema).default([]),
});

/**
 * PUT /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/definition
 * Updates a DRAFT workflow definition, validates acyclicity, bumps `definition_version`,
 * and recomputes the canonical `RELAY:WORKFLOW:V1` definition_hash.
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ workspaceId: string; workflowId: string }> }
) {
  const { workspaceId, workflowId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN", "OPERATOR", "MEMBER"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Your role cannot edit workflow definitions.");
  }

  const { data: workflow } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();
  if (!workflow) return apiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");
  if (workflow.status !== "DRAFT" && workflow.status !== "READY") {
    return apiError(
      409,
      "WORKFLOW_NOT_DRAFT",
      "Only Draft or Ready workflows may have their step definition updated."
    );
  }

  const raw = await request.json().catch(() => null);
  const parsed = UpdateDefinitionSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Provide valid workflow name, objective, and steps.");
  }

  const validation = validateWorkflowDefinition({
    name: parsed.data.name,
    objective: parsed.data.objective,
    tasks: parsed.data.tasks,
    dependencies: parsed.data.dependencies,
  });

  if (!validation.valid) {
    return apiError(
      422,
      validation.issues[0]?.code ?? "VALIDATION_FAILED",
      validation.issues[0]?.message ?? "Definition validation failed.",
      { details: { issues: validation.issues } }
    );
  }

  const nextDefVersion = workflow.definition_version + 1;
  const now = new Date().toISOString();

  await supabase
    .from("workflows")
    .update({
      name: parsed.data.name,
      objective: parsed.data.objective,
      status: "DRAFT",
      definition_version: nextDefVersion,
      manifest_sha256: validation.manifestSha256,
      version: workflow.version + 1,
      updated_at: now,
    })
    .eq("workflow_id", workflowId);

  // Sync on-chain projection flag if workflow is registered in Verifiable Mode
  await supabase
    .from("workflow_onchain_records")
    .update({
      definition_version: nextDefVersion,
      definition_hash: validation.manifestSha256,
      sync_status: "PENDING",
      updated_at: now,
    })
    .eq("workflow_id", workflowId);

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "workflow.definition_updated",
    resource_type: "workflow",
    resource_id: workflowId,
    previous_state: {
      definition_version: workflow.definition_version,
      manifest_sha256: workflow.manifest_sha256,
    },
    new_state: {
      definition_version: nextDefVersion,
      manifest_sha256: validation.manifestSha256,
    },
  });

  return apiJson({
    workflow_id: workflowId,
    definition_version: nextDefVersion,
    definition_hash: validation.manifestSha256,
    validation,
  });
}
