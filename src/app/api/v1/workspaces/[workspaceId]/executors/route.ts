import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { validateOutboundWebhookUrl } from "@/lib/security/ssrf";

const CreateExecutorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  executorType: z.enum(["HUMAN", "APP_SERVICE", "AI_AGENT"]),
  transportMode: z.enum(["UI_INTERACTIVE", "PULL_WORKER", "HTTP_WEBHOOK", "MANAGED_SANDBOX"]),
  endpointUrl: z.string().trim().optional(),
  capabilitySlugs: z.array(z.string()).default([]),
  maxConcurrency: z.number().int().min(1).max(50).default(5),
});

const PatchExecutorSchema = z.object({
  executorId: z.string().uuid(),
  trustStatus: z.enum(["VERIFIED", "SUSPENDED", "REVOKED"]),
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
    .from("executors")
    .select(
      "executor_id, workspace_id, executor_type, name, transport_mode, endpoint_url, trust_status, health_status, max_concurrency, bound_capability_slugs, last_heartbeat_at, created_at"
    )
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });

  if (error) return apiError(500, "DB_ERROR", "Failed loading executors.");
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
  if (!["OWNER", "ADMIN", "OPERATOR"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Only admins or operators can register executors.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = CreateExecutorSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Provide a valid executor name and type.");
  }

  let normalizedEndpoint: string | null = null;
  if (parsed.data.endpointUrl) {
    const check = validateOutboundWebhookUrl(parsed.data.endpointUrl);
    if (!check.allowed) {
      return apiError(
        422,
        "SSRF_BLOCKED_ENDPOINT",
        check.reason ?? "Endpoint URL rejected by security filter."
      );
    }
    normalizedEndpoint = check.normalizedUrl ?? null;
  }

  const { data: created, error } = await supabase
    .from("executors")
    .insert({
      workspace_id: workspaceId,
      name: parsed.data.name,
      executor_type: parsed.data.executorType,
      transport_mode: parsed.data.transportMode,
      endpoint_url: normalizedEndpoint,
      trust_status: "PENDING_APPROVAL",
      health_status: "HEALTHY",
      max_concurrency: parsed.data.maxConcurrency,
      bound_capability_slugs: parsed.data.capabilitySlugs,
    })
    .select(
      "executor_id, workspace_id, executor_type, name, transport_mode, endpoint_url, trust_status, health_status, max_concurrency, bound_capability_slugs, created_at"
    )
    .single();

  if (error || !created) return apiError(500, "CREATE_FAILED", "Could not register executor.");

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "executor.registered",
    resource_type: "executor",
    resource_id: created.executor_id,
    new_state: {
      name: created.name,
      executor_type: created.executor_type,
      trust_status: "PENDING_APPROVAL",
    },
  });

  return apiJson({ item: created }, 201);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Only workspace admins can update executor trust status.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = PatchExecutorSchema.safeParse(raw);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Invalid trust update payload.");

  const { data: existing } = await supabase
    .from("executors")
    .select("executor_id, trust_status")
    .eq("workspace_id", workspaceId)
    .eq("executor_id", parsed.data.executorId)
    .maybeSingle();

  if (!existing) return apiError(404, "EXECUTOR_NOT_FOUND", "Executor not found.");

  // Once REVOKED, an executor identity cannot be silently revived back to VERIFIED
  if (existing.trust_status === "REVOKED" && parsed.data.trustStatus === "VERIFIED") {
    return apiError(
      409,
      "EXECUTOR_REVOKED_PERMANENT",
      "Revoked workers cannot be reactivated; register a new worker identity instead."
    );
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("executors")
    .update({
      trust_status: parsed.data.trustStatus,
      updated_at: now,
    })
    .eq("workspace_id", workspaceId)
    .eq("executor_id", parsed.data.executorId)
    .select("executor_id, name, trust_status, health_status")
    .single();

  if (error || !updated) return apiError(500, "UPDATE_FAILED", "Could not update executor status.");

  // When suspending or revoking a worker, revoke active leases and deactivate signing projections
  if (parsed.data.trustStatus === "SUSPENDED" || parsed.data.trustStatus === "REVOKED") {
    await Promise.all([
      supabase
        .from("assignments")
        .update({
          status: "REVOKED",
          revoked_at: now,
          revocation_reason: `Executor ${parsed.data.trustStatus.toLowerCase()} by admin`,
        })
        .eq("workspace_id", workspaceId)
        .eq("executor_id", parsed.data.executorId)
        .in("status", ["ACTIVE", "ACCEPTED"]),
      supabase
        .from("workflow_executor_permissions")
        .update({ is_active: false, updated_at: now })
        .eq("workspace_id", workspaceId)
        .eq("executor_id", parsed.data.executorId)
        .eq("is_active", true),
    ]);
  }

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: `executor.${parsed.data.trustStatus.toLowerCase()}`,
    resource_type: "executor",
    resource_id: updated.executor_id,
    previous_state: { trust_status: existing.trust_status },
    new_state: { trust_status: updated.trust_status },
  });

  return apiJson({ item: updated });
}
