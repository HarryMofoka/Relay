import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { validateWorkflowDefinition } from "@/lib/engine/validator";
import { generateWorkflowPlan } from "@/lib/ai/planner";

const TaskInputSchema = z.object({
  taskKey: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
  capabilitySlug: z.string().trim().min(1),
  executorType: z.enum(["HUMAN", "APP_SERVICE", "AI_AGENT"]),
  sideEffectClass: z.enum(["NONE", "IDEMPOTENT_EXTERNAL", "NON_IDEMPOTENT_EXTERNAL"]),
  maxAttempts: z.number().int().min(1).max(10).optional(),
  leaseDurationSec: z.number().int().min(10).max(3600).optional(),
});

const DepInputSchema = z.object({
  upstreamTaskKey: z.string().min(1),
  downstreamTaskKey: z.string().min(1),
});

const CreateWorkflowSchema = z.object({
  name: z.string().trim().min(2).max(120),
  objective: z.string().trim().min(5).max(4000),
  authoringMode: z.enum(["MANUAL", "AI_ASSISTED"]).default("MANUAL"),
  tasks: z.array(TaskInputSchema).optional(),
  dependencies: z.array(DepInputSchema).optional(),
  sandbox: z.boolean().optional(),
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

  const { data: workflows, error } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    return apiError(500, "DB_ERROR", "Failed loading workflows.");
  }

  const wfIds = (workflows ?? []).map((w) => w.workflow_id);
  const { data: tasks } = wfIds.length
    ? await supabase
        .from("tasks")
        .select("workflow_id, status, title")
        .eq("workspace_id", workspaceId)
        .in("workflow_id", wfIds)
    : { data: [] };

  const items = (workflows ?? []).map((wf) => {
    const wfTasks = (tasks ?? []).filter((t) => t.workflow_id === wf.workflow_id);
    const completedCount = wfTasks.filter((t) => t.status === "COMPLETED").length;
    const activeTask =
      wfTasks.find((t) =>
        ["RUNNING", "VERIFYING", "PERMANENT_FAILURE", "RETRYABLE_FAILURE", "READY"].includes(t.status)
      ) ?? null;
    return {
      ...wf,
      task_count: wfTasks.length,
      completed_task_count: completedCount,
      active_step_title: activeTask?.title ?? null,
    };
  });

  return apiJson({ items });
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
  if (!["OWNER", "ADMIN", "OPERATOR", "MEMBER"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Your role cannot create workflows.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = CreateWorkflowSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Provide a workflow name and clear objective (5+ chars).");
  }

  let tasks = parsed.data.tasks ?? [];
  let dependencies = parsed.data.dependencies ?? [];

  if (parsed.data.sandbox || tasks.length === 0) {
    const plan = await generateWorkflowPlan({
      objective: parsed.data.objective,
      requireHumanApproval: true,
    });
    tasks = plan.tasks;
    dependencies = plan.dependencies;
  }

  const validation = validateWorkflowDefinition({
    name: parsed.data.name,
    objective: parsed.data.objective,
    tasks,
    dependencies,
  });

  if (!validation.valid) {
    return apiError(422, validation.issues[0]?.code ?? "VALIDATION_FAILED", validation.issues[0]?.message ?? "Workflow validation failed.", {
      details: { issues: validation.issues },
    });
  }

  const { data: workflow, error: wfErr } = await supabase
    .from("workflows")
    .insert({
      workspace_id: workspaceId,
      owner_user_id: user.id,
      name: parsed.data.name,
      objective: parsed.data.objective,
      authoring_mode: parsed.data.authoringMode,
      status: "DRAFT",
      manifest_sha256: validation.manifestSha256,
    })
    .select("*")
    .single();

  if (wfErr || !workflow) {
    return apiError(500, "WORKFLOW_CREATE_FAILED", "Failed creating workflow.");
  }

  const { data: insertedTasks, error: taskErr } = await supabase
    .from("tasks")
    .insert(
      tasks.map((t) => ({
        workspace_id: workspaceId,
        workflow_id: workflow.workflow_id,
        task_key: t.taskKey,
        title: t.title,
        description: t.description ?? "",
        capability_slug: t.capabilitySlug,
        executor_type: t.executorType,
        side_effect_class: t.sideEffectClass,
        max_attempts: t.maxAttempts ?? (t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL" ? 1 : 3),
        lease_duration_sec: t.leaseDurationSec ?? 60,
        status: "PENDING",
      }))
    )
    .select("*");

  if (taskErr || !insertedTasks) {
    return apiError(500, "TASKS_CREATE_FAILED", "Failed saving workflow steps.");
  }

  const keyToId = new Map(insertedTasks.map((t) => [t.task_key, t.task_id]));

  if (dependencies.length > 0) {
    const depRows = dependencies
      .map((d) => {
        const up = keyToId.get(d.upstreamTaskKey);
        const down = keyToId.get(d.downstreamTaskKey);
        if (!up || !down) return null;
        return {
          workspace_id: workspaceId,
          workflow_id: workflow.workflow_id,
          upstream_task_id: up,
          downstream_task_id: down,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (depRows.length > 0) {
      await supabase.from("dependencies").insert(depRows);
    }
  }

  await supabase.from("workflow_events").insert({
    workspace_id: workspaceId,
    workflow_id: workflow.workflow_id,
    event_type: "workflow.draft_created",
    actor_type: "USER",
    actor_id: user.id,
    payload: { authoring_mode: parsed.data.authoringMode, task_count: insertedTasks.length },
  });

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "workflow.created",
    resource_type: "workflow",
    resource_id: workflow.workflow_id,
    new_state: { name: workflow.name, status: workflow.status, authoring_mode: workflow.authoring_mode },
  });

  return apiJson(
    {
      workflow,
      tasks: insertedTasks,
      validation,
    },
    201
  );
}
