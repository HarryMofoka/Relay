import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY environment variables."
    );
  }

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called inside a Server Component render where cookies are read-only;
          // proxy.ts handles token refresh writes cleanly.
        }
      },
    },
  });
}

export interface WorkspaceSummary {
  workspace_id: string;
  name: string;
  slug: string;
  type: string;
  role: string;
}

/**
 * Validates the user strictly with Supabase Auth (`getUser()`, never `getSession()`),
 * then loads authoritative workspace memberships from `public.memberships`.
 */
export async function getAuthenticatedSession() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase, user: null, workspaces: [] as WorkspaceSummary[] };
  }

  const { data: rows } = await supabase
    .from("memberships")
    .select("role, workspace_id, workspaces(workspace_id, name, slug, type)")
    .eq("user_id", user.id)
    .eq("status", "ACTIVE");

  const workspaces: WorkspaceSummary[] = (rows ?? [])
    .map((r) => {
      const ws = r.workspaces as unknown as {
        workspace_id: string;
        name: string;
        slug: string;
        type: string;
      } | null;
      if (!ws) return null;
      return {
        workspace_id: ws.workspace_id,
        name: ws.name,
        slug: ws.slug,
        type: ws.type,
        role: r.role,
      };
    })
    .filter((w): w is WorkspaceSummary => w !== null);

  return { supabase, user, workspaces };
}
