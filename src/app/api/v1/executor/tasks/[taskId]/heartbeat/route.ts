import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

const HeartbeatSchema = z.object({
  fencingToken: z.number().int().positive(),
  extendSeconds: z.number().int().min(10).max(600).default(60),
});

/**
 * Pull-worker lease heartbeat endpoint (INV-003 fencing token check).
 * Extends lease_expires_at while the worker is actively executing a claimed task.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await context.params;
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");

  const body = await request.json().catch(() => null);
  const parsed = HeartbeatSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Valid fencingToken and extendSeconds are required.");
  }

  const nextExpiry = new Date(Date.now() + parsed.data.extendSeconds * 1000).toISOString();
  const { data, error } = await supabase
    .from("tasks")
    .update({
      updated_at: new Date().toISOString(),
    })
    .eq("task_id", taskId)
    .eq("fencing_token", parsed.data.fencingToken)
    .in("status", ["ASSIGNED", "IN_PROGRESS"])
    .select("task_id, status, fencing_token, updated_at")
    .maybeSingle();

  if (error) return apiError(500, "HEARTBEAT_FAILED", "Failed extending task lease.");
  if (!data) {
    return apiError(409, "STALE_FENCING_TOKEN", "Task lease expired or fencing token does not match.");
  }

  return apiJson({ ok: true, task: data, lease_expires_at: nextExpiry });
}
