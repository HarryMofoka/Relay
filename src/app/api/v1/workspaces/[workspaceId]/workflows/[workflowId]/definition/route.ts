import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { validateWorkflowDefinition } from "@/lib/engine/validator";
import type { Json } from "@/lib/supabase/database.types";

const VerificationRuleSchema = z.object({
  field: z.string().trim().min(1).max(120),
  operator: z.enum(["exists", "non_empty", "equals", "min", "max", "matches_regex"]),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
});

const VerificationRequirementsSchema = z
  .object({
    requiredFields: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
    rules: z.array(VerificationRuleSchema).max(30).optional(),
    requireArtifactHash: z.boolean().optional(),
    requireHumanApproval: z.boolean().optional(),
  })
  .optional();

const TaskSchema = z.object({
  taskKey: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
  capabilitySlug: z.string().trim().min(1),
  executorType: z.enum(["HUMAN", "APP_SERVICE", "AI_AGENT"]),
  sideEffectClass: z.enum(["NONE", "IDEMPOTENT_EXTERNAL", "NON_IDEMPOTENT_EXTERNAL"]),
  maxAttempts: z.number().int().min(1).max(10).optional(),
  leaseDurationSec: z.number().int().min(10).max(3600).optional(),
  verificationRequirements: VerificationRequirementsSchema,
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
 * Updates a DRAFT or READY workflow definition, replaces its task & dependency graph,
 * clears prior plan approval (DEC-002), bumps `definition_version`, and recomputes
 * the canonical `RELAY:WORKFLOW:V1` definition hash.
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

  const { data: capRows } = await supabase
    .from("capabilities")
    .select("slug, status")
    .or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`);
  const knownCapabilities =
    capRows && capRows.length > 0
      ? new Set(capRows.filter((c) => c.status === "ACTIVE").map((c) => c.slug))
      : undefined;

  const validation = validateWorkflowDefinition({
    name: parsed.data.name,
    objective: parsed.data.objective,
    tasks: parsed.data.tasks,
    dependencies: parsed.data.dependencies,
    knownCapabilities,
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

  // Replace draft dependencies & tasks so DB rows strictly match the new manifest_sha256
  const { error: delDepsErr } = await supabase
    .from("dependencies")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId);
  if (delDepsErr) {
    return apiError(500, "DEFINITION_UPDATE_FAILED", "Could not replace draft dependencies.");
  }

  const { error: delTasksErr } = await supabase
    .from("tasks")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId);
  if (delTasksErr) {
    return apiError(500, "DEFINITION_UPDATE_FAILED", "Could not replace draft tasks.");
  }

  const { data: insertedTasks, error: insTasksErr } = await supabase
    .from("tasks")
    .insert(
      parsed.data.tasks.map((t) => ({
        workspace_id: workspaceId,
        workflow_id: workflowId,
        task_key: t.taskKey,
        title: t.title,
        description: t.description ?? "",
        capability_slug: t.capabilitySlug,
        executor_type: t.executorType,
        side_effect_class: t.sideEffectClass,
        max_attempts: t.maxAttempts ?? (t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL" ? 1 : 3),
        lease_duration_sec: t.leaseDurationSec ?? 60,
        verification_requirements: (t.verificationRequirements ?? {}) as Json,
        status: "PENDING",
      }))
    )
    .select("task_id, task_key");

  if (insTasksErr || !insertedTasks) {
    return apiError(500, "DEFINITION_UPDATE_FAILED", "Failed saving updated workflow steps.");
  }

  const keyToId = new Map(insertedTasks.map((t) => [t.task_key, t.task_id]));
  if (parsed.data.dependencies.length > 0) {
    const depRows = parsed.data.dependencies
      .map((d) => {
        const up = keyToId.get(d.upstreamTaskKey);
        const down = keyToId.get(d.downstreamTaskKey);
        if (!up || !down) return null;
        return {
          workspace_id: workspaceId,
          workflow_id: workflowId,
          upstream_task_id: up,
          downstream_task_id: down,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (depRows.length > 0) {
      const { error: insDepErr } = await supabase.from("dependencies").insert(depRows);
      if (insDepErr) {
        return apiError(500, "DEFINITION_UPDATE_FAILED", "Failed saving updated dependencies.");
      }
    }
  }

  // Revert to DRAFT and clear any prior plan approval so edits require fresh human review (DEC-002)
  const { data: updatedWf, error: wfUpdErr } = await supabase
    .from("workflows")
    .update({
      name: parsed.data.name,
      objective: parsed.data.objective,
      status: "DRAFT",
      plan_approved_by_user_id: null,
      plan_approved_at: null,
      definition_version: nextDefVersion,
      manifest_sha256: validation.manifestSha256,
      version: workflow.version + 1,
      updated_at: now,
    })
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .eq("version", workflow.version)
    .select("workflow_id")
    .maybeSingle();

  if (wfUpdErr) {
    return apiError(500, "DEFINITION_UPDATE_FAILED", wfUpdErr.message);
  }
  if (!updatedWf) {
    return apiError(409, "VERSION_CONFLICT", "Workflow was modified concurrently; refresh and retry.");
  }

  // Sync on-chain projection flag if workflow is registered in Verifiable Mode (operator/admin only)
  if (["OWNER", "ADMIN", "OPERATOR"].includes(membership.role)) {
    await supabase
      .from("workflow_onchain_records")
      .update({
        definition_version: nextDefVersion,
        definition_hash: validation.manifestSha256,
        sync_status: "PENDING",
        updated_at: now,
      })
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId);
  }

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
      task_count: insertedTasks.length,
    },
  });

  return apiJson({
    workflow_id: workflowId,
    definition_version: nextDefVersion,
    definition_hash: validation.manifestSha256,
    task_count: insertedTasks.length,
    validation,
  });
}
