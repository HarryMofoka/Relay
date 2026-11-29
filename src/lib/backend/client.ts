/**
 * Server-only internal client for the RELAY Rust `backend` service.
 *
 * Uses the Vercel Service Binding environment variable `BACKEND_URL`
 * injected at runtime into Next.js Route Handlers (never at build time
 * and never inside middleware/proxy).
 */

export interface BackendHealthResult {
  bound: boolean;
  reachable: boolean;
  status?: string;
  service?: string;
  version?: string;
  latencyMs?: number;
  error?: string;
}

export interface BackendValidateResult {
  status: string;
  topological_order: string[];
  manifest_sha256: string;
}

export interface BackendClaimPayload {
  workspace_id: string;
  executor_id: string;
  capability_slugs: string[];
}

export function getBackendBaseUrl(): string | null {
  const raw = process.env.BACKEND_URL?.trim();
  if (!raw) return null;
  return raw.endsWith("/") ? raw : `${raw}/`;
}

export function buildBackendUrl(path: string, baseUrl?: string | null): URL | null {
  const base = baseUrl ?? getBackendBaseUrl();
  if (!base) return null;
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  const normalizedPath = path.startsWith("/") ? path.slice(1) : path;
  return new URL(normalizedPath, normalizedBase);
}

export async function getBackendHealth(timeoutMs = 3000): Promise<BackendHealthResult> {
  const target = buildBackendUrl("api/v1/health");
  if (!target) {
    return { bound: false, reachable: false };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      return {
        bound: true,
        reachable: false,
        latencyMs,
        error: `HTTP ${res.status}`,
      };
    }
    const body = (await res.json()) as {
      status?: string;
      service?: string;
      version?: string;
    };
    return {
      bound: true,
      reachable: true,
      status: body.status ?? "ok",
      service: body.service ?? "relay-backend",
      version: body.version,
      latencyMs,
    };
  } catch (err) {
    return {
      bound: true,
      reachable: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : "Backend request failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function validateWorkflowViaBackend(
  workspaceId: string,
  workflowId: string,
  bearerToken: string
): Promise<BackendValidateResult | null> {
  const target = buildBackendUrl(
    `api/v1/workspaces/${encodeURIComponent(workspaceId)}/workflows/${encodeURIComponent(workflowId)}/validate`
  );
  if (!target) return null;

  const res = await fetch(target, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Backend workflow validation failed (${res.status}): ${text}`);
  }
  return (await res.json()) as BackendValidateResult;
}

export async function claimNextTaskViaBackend(
  payload: BackendClaimPayload,
  bearerToken: string
): Promise<{ claimed: unknown } | null> {
  const target = buildBackendUrl("api/v1/executor/tasks/claim");
  if (!target) return null;

  const res = await fetch(target, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Backend task claim failed (${res.status}): ${text}`);
  }
  return (await res.json()) as { claimed: unknown };
}
