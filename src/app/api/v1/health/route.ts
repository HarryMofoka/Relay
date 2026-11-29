import { NextResponse } from "next/server";
import { getBackendHealth } from "@/lib/backend/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/health
 * Runtime health check for the Next.js `app` service and, when bound via
 * Vercel Services (`BACKEND_URL`), private reachability of the Rust `backend`.
 */
export async function GET() {
  const backend = await getBackendHealth();

  return NextResponse.json(
    {
      status: "ok",
      service: "relay-app",
      backend,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
