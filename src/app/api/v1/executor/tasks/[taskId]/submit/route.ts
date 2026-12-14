import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

const SubmitSchema = z.object({
  fencingToken: z.number().int().positive(),
  outcome: z.enum(["COMPLETED", "FAILED"]),
  output: z.record(z.string(), z.unknown()).optional(),
  errorMessage: z.string().max(1000).optional(),
});

/**
 * Pull-worker execution submission endpoint with fencing_token verification (INV-003).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await context.params;
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");

  const body = await request.json().catch(() => null);
  const parsed = SubmitSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Invalid pull-worker submission payload.");
  }

  const now = new Date().toISOString();
  const payload =
    parsed.data.outcome === "FAILED"
      ? { error: parsed.data.errorMessage ?? "Worker execution failed", ...(parsed.data.output ?? {}) }
      : (parsed.data.output ?? null);
  const safeOutput = payload
    ? (JSON.parse(JSON.stringify(payload)) as import("@/lib/supabase/database.types").Json)
    : null;
  const { data, error } = await supabase
    .from("tasks")
    .update({
      status: parsed.data.outcome,
      last_output: safeOutput,
      updated_at: now,
    })
    .eq("task_id", taskId)
    .eq("fencing_token", parsed.data.fencingToken)
    .in("status", ["ASSIGNED", "IN_PROGRESS"])
    .select("task_id, workflow_id, status, fencing_token")
    .maybeSingle();

  if (error) return apiError(500, "SUBMIT_FAILED", "Failed recording worker submission.");
  if (!data) {
    return apiError(409, "STALE_FENCING_TOKEN", "Task is no longer active or fencing token is stale.");
  }

  return apiJson({ accepted: true, task: data });
}
