import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

const MarkReadSchema = z.object({
  notificationId: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");

  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("recipient_user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(60);

  if (error) return apiError(500, "DB_ERROR", "Failed loading notifications.");
  return apiJson({ items: data ?? [] });
}

export async function PATCH(request: Request) {
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");

  const raw = await request.json().catch(() => null);
  const parsed = MarkReadSchema.safeParse(raw);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Invalid notification update.");

  const now = new Date().toISOString();
  if (parsed.data.markAll) {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("recipient_user_id", user.id)
      .is("read_at", null);
    if (error) return apiError(500, "DB_ERROR", "Failed marking notifications as read.");
    return apiJson({ updated: "all" });
  }

  if (parsed.data.notificationId) {
    const { data, error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("recipient_user_id", user.id)
      .eq("notification_id", parsed.data.notificationId)
      .select("notification_id")
      .maybeSingle();
    if (error) return apiError(500, "DB_ERROR", "Failed updating notification.");
    if (!data) return apiError(404, "NOT_FOUND", "Notification not found.");
    return apiJson({ updated: data.notification_id });
  }

  return apiError(422, "VALIDATION_ERROR", "Specify notificationId or markAll.");
}
