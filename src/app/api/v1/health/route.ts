import { NextResponse } from "next/server";
import { getBackendHealth } from "@/lib/backend/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/health
 * Runtime health check for the Next.js `app` service and, when bound via
 * Vercel Services (`BACKEND_URL`), private reachability of the Rust `backend`.
 *
 * Returns HTTP 503 ("degraded") when the internal `backend` binding is configured
 * but unreachable, so uptime monitors and load balancers detect backend outages
 * without leaking internal error/hostname details on an unauthenticated endpoint.
 */
export async function GET() {
  const backend = await getBackendHealth();
  const isDegraded = backend.bound && !backend.reachable;

  return NextResponse.json(
    {
      status: isDegraded ? "degraded" : "ok",
      service: "relay-app",
      backend: {
        bound: backend.bound,
        reachable: backend.reachable,
        status: backend.status,
        service: backend.service,
        version: backend.version,
        latencyMs: backend.latencyMs,
        ...(isDegraded ? { error: "Internal backend unreachable" } : {}),
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: isDegraded ? 503 : 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
