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

  const raw = await request.json().catch(() => ({}));
  const parsed = ActivateSchema.safeParse(raw);
  const humanApproved = parsed.success && parsed.data.humanPlanApprovalAcknowledged;

  const { data: workflow } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();
  if (!workflow) return apiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");

  const { data: tasks } = await supabase
    .from("tasks")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId);
  const { data: deps } = await supabase
    .from("dependencies")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId);

  const taskList = tasks ?? [];
  const idToKey = new Map(taskList.map((t) => [t.task_id, t.task_key]));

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
    dependencies: (deps ?? [])
      .map((d) => ({
        upstreamTaskKey: idToKey.get(d.upstream_task_id) ?? "",
        downstreamTaskKey: idToKey.get(d.downstream_task_id) ?? "",
      }))
      .filter((d) => d.upstreamTaskKey && d.downstreamTaskKey),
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
  const { error: actErr } = await supabase
    .from("workflows")
    .update({
      status: "ACTIVE",
      plan_approved_by_user_id: user.id,
      plan_approved_at: now,
      activated_at: now,
      manifest_sha256: validation.manifestSha256,
      version: workflow.version + 1,
      updated_at: now,
    })
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId);

  if (actErr) return apiError(500, "ACTIVATE_FAILED", actErr.message);

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "workflow.activated",
    resource_type: "workflow",
    resource_id: workflowId,
    previous_state: { status: workflow.status },
    new_state: { status: "ACTIVE", human_approved: true },
  });

  // Delegate execution to the real DAG orchestrator (executor selection, adapters, verification, attestations)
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
