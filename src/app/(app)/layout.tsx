import { redirect } from "next/navigation";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { AppShell } from "@/components/app/AppShell";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, workspaces } = await getAuthenticatedSession();

  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell
      initialUser={{
        user_id: user.id,
        email: user.email ?? "",
        display_name:
          (user.user_metadata?.display_name as string | undefined) ??
          user.email?.split("@")[0] ??
          "Operator",
      }}
      initialWorkspaces={workspaces}
    >
      {children}
    </AppShell>
  );
}
