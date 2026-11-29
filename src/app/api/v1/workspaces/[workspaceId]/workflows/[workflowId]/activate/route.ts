import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { validateWorkflowDefinition } from "@/lib/engine/validator";
import { assertWorkflowTransition, EngineInvariantError } from "@/lib/engine/state-machine";
import { advanceWorkflowExecution } from "@/lib/engine/orchestrator";
import type { AuthoringMode, ExecutorType, SideEffectClass, WorkflowStatus } from "@/lib/engine/types";

const ActivateSchema = z.object({
  humanPlanApprovalAcknowledged: z.boolean().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; workflowId: string }> }
) {
  const { workspaceId, workflowId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN", "OPERATOR", "MEMBER"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Your role cannot activate workflows.");
  }

  let raw: unknown = {};
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      raw = JSON.parse(text);
    } catch {
      return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
    }
  }
  const parsed = ActivateSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Invalid activation request payload.");
  }
  const humanApproved = parsed.data.humanPlanApprovalAcknowledged;

  const { data: workflow } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();
  if (!workflow) return apiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");

  const [tasksRes, depsRes, capRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId),
    supabase
      .from("dependencies")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId),
    supabase
      .from("capabilities")
      .select("slug, status")
      .or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`),
  ]);

  const taskList = tasksRes.data ?? [];
  const idToKey = new Map(taskList.map((t) => [t.task_id, t.task_key]));
  const knownCapabilities =
    capRes.data && capRes.data.length > 0
      ? new Set(capRes.data.filter((c) => c.status === "ACTIVE").map((c) => c.slug))
      : undefined;

  const rawDeps = depsRes.data ?? [];
  const mappedDeps = rawDeps.map((d) => ({
    upstreamTaskKey: idToKey.get(d.upstream_task_id) ?? `__missing_up_${d.upstream_task_id}`,
    downstreamTaskKey: idToKey.get(d.downstream_task_id) ?? `__missing_down_${d.downstream_task_id}`,
  }));

  const validation = validateWorkflowDefinition({
    name: workflow.name,
    objective: workflow.objective,
    tasks: taskList.map((t) => ({
      taskKey: t.task_key,
      title: t.title,
      capabilitySlug: t.capability_slug,
      executorType: t.executor_type as ExecutorType,
      sideEffectClass: t.side_effect_class as SideEffectClass,
      leaseDurationSec: t.lease_duration_sec,
      maxAttempts: t.max_attempts,
    })),
    dependencies: mappedDeps,
    knownCapabilities,
  });

  if (!validation.valid) {
    return apiError(
      422,
      validation.issues[0]?.code ?? "VALIDATION_FAILED",
      validation.issues[0]?.message ?? "Pre-flight check failed.",
      { details: { issues: validation.issues } }
    );
  }

  try {
    assertWorkflowTransition({
      from: workflow.status === "DRAFT" ? "READY" : (workflow.status as WorkflowStatus),
      to: "ACTIVE",
      principal: "HUMAN_USER",
      authoringMode: workflow.authoring_mode as AuthoringMode,
      planApprovedByUserId: humanApproved ? user.id : null,
    });
  } catch (err) {
    if (err instanceof EngineInvariantError) {
      return apiError(err.httpStatus, err.code, err.message);
    }
    throw err;
  }

  const now = new Date().toISOString();
  // Atomic optimistic lock on version + DRAFT/READY prevents concurrent double-activation races
  const { data: activatedWf, error: actErr } = await supabase
    .from("workflows")
    .update({
      status: "ACTIVE",
      plan_approved_by_user_id: humanApproved ? user.id : workflow.plan_approved_by_user_id,
      plan_approved_at: humanApproved ? now : workflow.plan_approved_at,
      activated_at: now,
      manifest_sha256: validation.manifestSha256,
      version: workflow.version + 1,
      updated_at: now,
    })
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .eq("version", workflow.version)
    .in("status", ["DRAFT", "READY"])
    .select("workflow_id")
    .maybeSingle();

  if (actErr) return apiError(500, "ACTIVATE_FAILED", actErr.message);
  if (!activatedWf) {
    return apiError(
      409,
      "VERSION_CONFLICT",
      "Workflow was already activated or modified concurrently; refresh and try again."
    );
  }

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "workflow.activated",
    resource_type: "workflow",
    resource_id: workflowId,
    previous_state: { status: workflow.status },
    new_state: { status: "ACTIVE", human_approved: humanApproved },
  });

  // Delegate execution to the real DAG orchestrator
  const runResult = await advanceWorkflowExecution({
    supabase,
    workspaceId,
    workflowId,
    actorUserId: user.id,
  });

  return apiJson({
    workflow_id: workflowId,
    status: runResult.workflowStatus,
    paused_at_approval: runResult.pausedAtApproval,
    steps_completed: runResult.stepsCompletedThisRun,
  });
}
