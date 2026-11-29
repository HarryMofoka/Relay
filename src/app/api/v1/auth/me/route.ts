import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";

export async function GET() {
  const { user, workspaces } = await getAuthenticatedSession();
  if (!user) {
    return apiError(401, "AUTH_REQUIRED", "Sign in to access your RELAY account.");
  }

  return apiJson({
    user: {
      user_id: user.id,
      email: user.email,
      display_name: (user.user_metadata?.display_name as string | undefined) ?? user.email?.split("@")[0] ?? "User",
    },
    workspaces,
  });
}
