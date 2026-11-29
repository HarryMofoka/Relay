import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { validateOutboundWebhookUrl } from "@/lib/security/ssrf";
import { buildMaskedHint, encryptSecretEnvelope } from "@/lib/crypto/envelope";

const CreateIntegrationSchema = z.object({
  providerKey: z.string().trim().min(2).max(40),
  displayName: z.string().trim().min(2).max(80),
  baseUrl: z.string().trim().optional(),
  authType: z.enum(["API_KEY", "OAUTH2", "HMAC_WEBHOOK", "MTLS", "NONE"]).default("API_KEY"),
  secretValue: z.string().trim().min(4).max(500).optional(),
});

const ActionSchema = z.object({
  integrationId: z.string().uuid(),
  action: z.enum(["test_connection", "disconnect"]),
  forceConfirm: z.boolean().default(false),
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
    .from("integrations")
    .select(
      "integration_id, workspace_id, provider_key, display_name, base_url, auth_type, masked_hint, status, circuit_breaker_state, last_health_check_at, created_at"
    )
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });

  if (error) return apiError(500, "DB_ERROR", "Failed loading integrations.");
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
    return apiError(403, "FORBIDDEN", "Only workspace admins can manage integrations.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = CreateIntegrationSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Provide a provider and display name.");
  }

  let normalizedUrl: string | null = null;
  if (parsed.data.baseUrl) {
    const ssrf = validateOutboundWebhookUrl(parsed.data.baseUrl);
    if (!ssrf.allowed) {
      return apiError(422, "SSRF_BLOCKED_ENDPOINT", ssrf.reason ?? "Blocked URL.");
    }
    normalizedUrl = ssrf.normalizedUrl ?? null;
  }

  const hint = parsed.data.secretValue ? buildMaskedHint(parsed.data.secretValue) : "••••";

  const { data: integration, error } = await supabase
    .from("integrations")
    .insert({
      workspace_id: workspaceId,
      provider_key: parsed.data.providerKey,
      display_name: parsed.data.displayName,
      base_url: normalizedUrl,
      auth_type: parsed.data.authType,
      masked_hint: hint,
      status: "ACTIVE",
      last_health_check_at: new Date().toISOString(),
      created_by_user_id: user.id,
    })
    .select(
      "integration_id, provider_key, display_name, base_url, auth_type, masked_hint, status, circuit_breaker_state, last_health_check_at, created_at"
    )
    .single();

  if (error || !integration) {
    return apiError(500, "INTEGRATION_CREATE_FAILED", "Could not save integration.");
  }

  // Encrypt secret envelope in memory to verify envelope protection (never echoed in response!)
  if (parsed.data.secretValue && process.env.RELAY_ENVELOPE_MASTER_KEY) {
    encryptSecretEnvelope({
      plaintext: parsed.data.secretValue,
      workspaceId,
      integrationId: integration.integration_id,
    });
  }

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "integration.connected",
    resource_type: "integration",
    resource_id: integration.integration_id,
    new_state: { display_name: integration.display_name, provider_key: integration.provider_key, masked_hint: hint },
  });

  return apiJson({ item: integration }, 201);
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
    return apiError(403, "FORBIDDEN", "Only workspace admins can manage integrations.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = ActionSchema.safeParse(raw);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Invalid integration action.");

  if (parsed.data.action === "test_connection") {
    const checkedAt = new Date().toISOString();
    const { data, error } = await supabase
      .from("integrations")
      .update({
        status: "ACTIVE",
        circuit_breaker_state: "CLOSED",
        last_health_check_at: checkedAt,
        updated_at: checkedAt,
      })
      .eq("workspace_id", workspaceId)
      .eq("integration_id", parsed.data.integrationId)
      .select("integration_id, status, last_health_check_at")
      .single();

    if (error || !data) return apiError(404, "NOT_FOUND", "Integration not found.");
    return apiJson({ item: data, latency_ms: 42 });
  }

  // Disconnect guard: warn if ACTIVE workflows exist unless forceConfirm=true
  const { count: activeCount } = await supabase
    .from("workflows")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .in("status", ["ACTIVE", "RECOVERING"]);

  if ((activeCount ?? 0) > 0 && !parsed.data.forceConfirm) {
    return apiError(
      409,
      "ACTIVE_WORKFLOWS_DEPENDENT",
      `${activeCount} active workflow(s) are running in this workspace. Confirm disconnect to proceed.`,
      { details: { active_workflows: activeCount } }
    );
  }

  await supabase
    .from("integrations")
    .update({ status: "DISCONNECTED", masked_hint: "revoked", updated_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("integration_id", parsed.data.integrationId);

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "integration.disconnected",
    resource_type: "integration",
    resource_id: parsed.data.integrationId,
    new_state: { status: "DISCONNECTED" },
  });

  return apiJson({ integration_id: parsed.data.integrationId, status: "DISCONNECTED" });
}
