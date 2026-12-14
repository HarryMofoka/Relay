import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import {
  assertPublicWebhookDestination,
  validateOutboundWebhookUrl,
} from "@/lib/security/ssrf";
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

  // Fail closed BEFORE inserting if a secret was supplied without a valid 32-byte master key
  if (parsed.data.secretValue) {
    const mk = process.env.RELAY_ENVELOPE_MASTER_KEY;
    if (!mk || !/^[0-9a-fA-F]{64}$/.test(mk)) {
      return apiError(
        503,
        "ENCRYPTION_KEY_NOT_CONFIGURED",
        "Server secret encryption key is not configured. Contact your workspace administrator."
      );
    }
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

  // Encrypt secret envelope and persist ciphertext server-side via write-only RPC (INV-008)
  if (parsed.data.secretValue) {
    const envelope = encryptSecretEnvelope({
      plaintext: parsed.data.secretValue,
      workspaceId,
      integrationId: integration.integration_id,
    });
    const { error: credErr } = await supabase.rpc("store_integration_credential", {
      p_workspace_id: workspaceId,
      p_integration_id: integration.integration_id,
      p_key_version: envelope.keyVersion,
      p_kms_key_id: envelope.kmsKeyId,
      p_encrypted_payload: envelope.encryptedPayloadB64,
      p_masked_hint: envelope.maskedHint,
    });
    if (credErr) {
      // Mark orphaned integration DISCONNECTED so callers never rely on an unvaulted key
      await supabase
        .from("integrations")
        .update({ status: "DISCONNECTED", masked_hint: "failed" })
        .eq("integration_id", integration.integration_id);
      return apiError(
        500,
        "CREDENTIAL_VAULT_FAILED",
        "Could not persist encrypted credentials; integration was not activated."
      );
    }
  }

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: "integration.connected",
    resource_type: "integration",
    resource_id: integration.integration_id,
    new_state: {
      display_name: integration.display_name,
      provider_key: integration.provider_key,
      masked_hint: hint,
    },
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
    const { data: existing } = await supabase
      .from("integrations")
      .select("integration_id, base_url")
      .eq("workspace_id", workspaceId)
      .eq("integration_id", parsed.data.integrationId)
      .single();

    if (!existing) return apiError(404, "NOT_FOUND", "Integration not found.");

    const startedAt = Date.now();
    let reachable = true;
    if (existing.base_url) {
      // Run DNS-resolving SSRF guard before probing (THR-INFRA-008)
      const ssrf = await assertPublicWebhookDestination(existing.base_url);
      if (!ssrf.allowed || !ssrf.normalizedUrl) {
        return apiError(422, "SSRF_BLOCKED_ENDPOINT", ssrf.reason ?? "Blocked URL.");
      }
      try {
        const probe = await fetch(ssrf.normalizedUrl, {
          method: "HEAD",
          redirect: "manual",
          signal: AbortSignal.timeout(4500),
        });
        reachable = probe.status >= 200 && probe.status < 500;
      } catch {
        reachable = false;
      }
    }
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const checkedAt = new Date().toISOString();
    const { data, error } = await supabase
      .from("integrations")
      .update({
        status: reachable ? "ACTIVE" : "DEGRADED",
        circuit_breaker_state: reachable ? "CLOSED" : "HALF_OPEN",
        last_health_check_at: checkedAt,
        updated_at: checkedAt,
      })
      .eq("workspace_id", workspaceId)
      .eq("integration_id", parsed.data.integrationId)
      .select("integration_id, status, last_health_check_at")
      .single();

    if (error || !data) return apiError(404, "NOT_FOUND", "Integration not found.");
    return apiJson({ item: data, latency_ms: latencyMs, reachable });
  }

  // Disconnect guard: warn if ACTIVE/RECOVERING workflows exist unless forceConfirm=true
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

  const now = new Date().toISOString();
  const { data: disconnected, error: discErr } = await supabase
    .from("integrations")
    .update({ status: "DISCONNECTED", masked_hint: "revoked", updated_at: now })
    .eq("workspace_id", workspaceId)
    .eq("integration_id", parsed.data.integrationId)
    .select("integration_id")
    .maybeSingle();

  if (discErr) return apiError(500, "DISCONNECT_FAILED", "Could not disconnect integration.");
  if (!disconnected) return apiError(404, "NOT_FOUND", "Integration not found.");

  // Revoke stored ciphertext rows in credentials_metadata via SECURITY DEFINER RPC
  const { error: revokeCredErr } = await supabase.rpc("revoke_integration_credentials", {
    p_workspace_id: workspaceId,
    p_integration_id: parsed.data.integrationId,
  });
  if (revokeCredErr) {
    return apiError(500, "CREDENTIAL_REVOKE_FAILED", "Disconnected integration, but failed revoking stored credential.");
  }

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

const DeleteIntegrationSchema = z.object({
  integrationId: z.string().uuid(),
  forceConfirm: z.boolean().default(false),
});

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
    return apiError(403, "FORBIDDEN", "Only workspace admins can delete integrations.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = DeleteIntegrationSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Valid integrationId is required.");
  }

  const { count: activeCount } = await supabase
    .from("workflows")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .in("status", ["ACTIVE", "RECOVERING"]);

  if ((activeCount ?? 0) > 0 && !parsed.data.forceConfirm) {
    return apiError(
      409,
      "ACTIVE_WORKFLOWS_DEPENDENT",
      `${activeCount} active workflow(s) are running in this workspace. Confirm deletion to proceed.`
    );
  }

  await supabase.rpc("revoke_integration_credentials", {
    p_workspace_id: workspaceId,
    p_integration_id: parsed.data.integrationId,
  });

  const { error } = await supabase
    .from("integrations")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("integration_id", parsed.data.integrationId);

  if (error) return apiError(500, "DELETE_FAILED", "Could not delete integration.");
  return apiJson({ deleted: true, integration_id: parsed.data.integrationId });
}
