"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  CheckSquare,
  Cpu,
  Download,
  FileClock,
  GitBranch,
  LayoutGrid,
  LogOut,
  MoreHorizontal,
  Plug,
  Plus,
  RefreshCw,
  Settings,
  WifiOff,
  X,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { clearAllRelayLocalData } from "@/lib/pwa/offline-store";
import { usePwa } from "@/components/PwaRegistrar";
import type { WorkspaceSummary } from "@/lib/supabase/server";

interface AppWorkspaceContextValue {
  user: { user_id: string; email: string; display_name: string };
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  setActiveWorkspaceId: (id: string) => void;
  refreshBadges: () => Promise<void>;
  pendingApprovalsCount: number;
  unreadNotificationsCount: number;
}

const AppWorkspaceContext = createContext<AppWorkspaceContextValue | null>(null);

export function useWorkspace() {
  const ctx = useContext(AppWorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside AppShell.");
  return ctx;
}

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/workflows/new", label: "New Flow", icon: Plus },
  { href: "/approvals", label: "Approvals", icon: CheckSquare, badgeKey: "approvals" as const },
  { href: "/executors", label: "Team & Agents", icon: Cpu },
  { href: "/integrations", label: "Integrations", icon: Plug },
  { href: "/audit", label: "Activity Log", icon: FileClock },
  { href: "/notifications", label: "Alerts", icon: Bell, badgeKey: "alerts" as const },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  initialUser,
  initialWorkspaces,
  children,
}: {
  initialUser: { user_id: string; email: string; display_name: string };
  initialWorkspaces: WorkspaceSummary[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isOnline, updateAvailable, canInstall, applyUpdate, promptInstall } = usePwa();

  // Keep workspace list synced whenever Server Layout refreshes (e.g. after creating a workspace)
  const workspaces = initialWorkspaces;
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    initialWorkspaces[0]?.workspace_id ?? ""
  );
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const activeWorkspace =
    workspaces.find((w) => w.workspace_id === activeWorkspaceId) ?? workspaces[0] ?? null;

  const refreshBadges = useCallback(async () => {
    if (!activeWorkspace || !navigator.onLine) return;
    try {
      const [appRes, notifRes] = await Promise.all([
        fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/approvals`),
        fetch("/api/v1/notifications"),
      ]);
      if (appRes.ok) {
        const d = (await appRes.json()) as { items?: { status: string }[] };
        setPendingApprovalsCount((d.items ?? []).filter((a) => a.status === "PENDING").length);
      }
      if (notifRes.ok) {
        const n = (await notifRes.json()) as { items?: { read_at: string | null }[] };
        setUnreadNotificationsCount((n.items ?? []).filter((x) => !x.read_at).length);
      }
    } catch {
      // Offline or transient failure
    }
  }, [activeWorkspace]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshBadges();
    }, 0);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshBadges();
    };
    const onOnline = () => void refreshBadges();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [refreshBadges]);

  const handleSignOut = async () => {
    try {
      await clearAllRelayLocalData();
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Proceed to login even if offline during local sign-out
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <AppWorkspaceContext.Provider
      value={{
        user: initialUser,
        workspaces,
        activeWorkspace,
        setActiveWorkspaceId,
        refreshBadges,
        pendingApprovalsCount,
        unreadNotificationsCount,
      }}
    >
      <div
        className="min-h-screen w-full bg-black text-white flex flex-col lg:flex-row relative"
        style={{ fontFamily: "'Barlow', sans-serif" }}
      >
        {/* Subtle full-screen atmospheric ambient gradient */}
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_-15%,rgba(255,255,255,0.065),transparent_70%)]"
        />

        {/* Skip link (WCAG 2.1 AA) */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-white focus:text-black focus:px-4 focus:py-2 focus:rounded-full focus:text-xs focus:font-medium"
        >
          Skip to main content
        </a>

        {/* DESKTOP LEFT EDGE-TO-EDGE FROSTED SIDEBAR */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen z-20 border-r border-white/[0.1] bg-[#060608]/90 backdrop-blur-2xl">
          <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between">
            <Link
              href="/dashboard"
              className="text-[17px] font-semibold tracking-tight text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-75">TM</sup>
            </Link>
            <span
              className={`w-2 h-2 rounded-full ${isOnline ? "bg-emerald-400" : "bg-amber-300"}`}
              title={isOnline ? "Online" : "Offline"}
            />
          </div>

          {/* Workspace Switcher */}
          <div className="px-4 py-3.5 border-b border-white/[0.08]">
            <label
              htmlFor="desktop-ws-select"
              className="block text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 mb-1.5 px-1"
            >
              Workspace
            </label>
            {workspaces.length > 0 ? (
              <select
                id="desktop-ws-select"
                value={activeWorkspace?.workspace_id ?? ""}
                onChange={(e) => setActiveWorkspaceId(e.target.value)}
                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-white/40 cursor-pointer"
              >
                {workspaces.map((ws) => (
                  <option key={ws.workspace_id} value={ws.workspace_id} className="bg-black text-white">
                    {ws.name} ({ws.role})
                  </option>
                ))}
              </select>
            ) : (
              <Link
                href="/signup"
                className="block text-xs text-white/75 hover:text-white px-2 py-1.5"
              >
                + Create Workspace
              </Link>
            )}
          </div>

          {/* Navigation */}
          <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href === "/dashboard" && pathname.startsWith("/workflows/") && pathname !== "/workflows/new");
              const count =
                item.badgeKey === "approvals"
                  ? pendingApprovalsCount
                  : item.badgeKey === "alerts"
                  ? unreadNotificationsCount
                  : 0;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors min-h-[42px] ${
                    active
                      ? "bg-white text-black"
                      : "text-white/65 hover:text-white hover:bg-white/[0.05]"
                  }`}
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  <span className="flex items-center gap-3">
                    <Icon size={15} strokeWidth={1.7} />
                    {item.label}
                  </span>
                  {count > 0 && (
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        active ? "bg-black/15 text-black" : "bg-white/15 text-white"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Subtle PWA Install + User Footer */}
          <div className="p-4 border-t border-white/[0.08] space-y-2.5">
            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                className="w-full liquid-glass rounded-full py-2 px-3 text-[11px] font-medium text-white/85 hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                <Download size={13} /> Install RELAY App
              </button>
            )}

            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">
                  {initialUser.display_name}
                </div>
                <div className="text-[11px] text-white/45 truncate">{initialUser.email}</div>
              </div>
              <button
                type="button"
                aria-label="Sign out"
                onClick={handleSignOut}
                className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </aside>

        {/* MOBILE TOP BAR */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 border-b border-white/[0.1] bg-black/88 backdrop-blur-2xl flex items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="text-[16px] font-semibold tracking-tight text-white shrink-0"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            RELAY<sup className="text-[9px] font-medium ml-0.5 opacity-75">TM</sup>
          </Link>

          <div className="flex items-center gap-2 min-w-0">
            {activeWorkspace && (
              <span className="text-xs text-white/60 truncate max-w-[140px]">
                {activeWorkspace.name}
              </span>
            )}
            <Link
              href="/workflows/new"
              aria-label="Create workflow"
              className="bg-white text-black rounded-full min-w-[44px] min-h-[36px] px-3.5 text-xs font-medium inline-flex items-center justify-center gap-1"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              <Plus size={14} /> New
            </Link>
          </div>
        </header>

        {/* FULL-SCREEN MAIN WORKSPACE AREA */}
        <div className="flex-1 min-w-0 flex flex-col relative z-10 pb-20 lg:pb-0">
          {/* Honest Offline Banner */}
          {!isOnline && (
            <div
              role="status"
              aria-live="assertive"
              className="w-full px-6 py-2.5 bg-amber-400/15 border-b border-amber-300/30 text-amber-100 text-xs flex items-center justify-between gap-3"
            >
              <span className="inline-flex items-center gap-2">
                <WifiOff size={14} className="shrink-0" />
                Offline — Viewing cached read-only summaries. Approvals and workflow launches require
                connectivity.
              </span>
            </div>
          )}

          {/* Safe Service Worker Update Banner */}
          {updateAvailable && (
            <div
              role="status"
              className="w-full px-6 py-2.5 bg-white/[0.08] border-b border-white/[0.15] text-white text-xs flex items-center justify-between gap-3"
            >
              <span className="inline-flex items-center gap-2">
                <RefreshCw size={13} /> A new RELAY version is ready.
              </span>
              <button
                type="button"
                onClick={applyUpdate}
                className="bg-white text-black rounded-full px-3.5 py-1 text-[11px] font-medium cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Reload to apply
              </button>
            </div>
          )}

          <main id="main-content" className="flex-1 w-full">
            {children}
          </main>
        </div>

        {/* MOBILE FIXED BOTTOM TAB BAR (>= 44x44px touch targets, safe-area inset) */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-black/92 backdrop-blur-2xl border-t border-white/[0.12] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5"
        >
          {[
            { href: "/dashboard", label: "Home", icon: LayoutGrid },
            {
              href: "/approvals",
              label: "Approvals",
              icon: CheckSquare,
              count: pendingApprovalsCount,
            },
            { href: "/workflows/new", label: "Build", icon: GitBranch },
            {
              href: "/notifications",
              label: "Alerts",
              icon: Bell,
              count: unreadNotificationsCount,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active =
              pathname === tab.href ||
              (tab.href === "/dashboard" &&
                pathname.startsWith("/workflows/") &&
                pathname !== "/workflows/new");
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl relative ${
                  active ? "text-white" : "text-white/45"
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2 : 1.6} />
                <span className="text-[10px] font-medium">{tab.label}</span>
                {(tab.count ?? 0) > 0 && (
                  <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-white" />
                )}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            className="min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl text-white/55 cursor-pointer"
          >
            <MoreHorizontal size={18} />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </nav>

        {/* MOBILE FULL-SCREEN SLIDE-UP SHEET FOR SECONDARY ROUTES */}
        {mobileMoreOpen && (
          <div className="lg:hidden fixed inset-0 z-50 bg-black/95 backdrop-blur-2xl flex flex-col justify-between p-6">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.1]">
              <span
                className="text-sm font-medium uppercase tracking-[0.14em] text-white/70"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Workspace Menu
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMoreOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-full liquid-glass flex items-center justify-center text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 py-6 space-y-3 overflow-y-auto">
              {/* Mobile workspace switcher */}
              {workspaces.length > 0 && (
                <div className="pb-2">
                  <label
                    htmlFor="mobile-ws-select"
                    className="block text-[10px] font-mono uppercase tracking-[0.14em] text-white/45 mb-1.5 px-1"
                  >
                    Active Workspace
                  </label>
                  <select
                    id="mobile-ws-select"
                    value={activeWorkspace?.workspace_id ?? ""}
                    onChange={(e) => {
                      setActiveWorkspaceId(e.target.value);
                      setMobileMoreOpen(false);
                    }}
                    className="w-full bg-white/[0.05] border border-white/[0.12] rounded-2xl px-4 py-3 text-base text-white focus:outline-none focus:border-white/40 cursor-pointer"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.workspace_id} value={ws.workspace_id} className="bg-black text-white">
                        {ws.name} ({ws.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {canInstall && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    void promptInstall();
                  }}
                  className="w-full liquid-glass rounded-2xl px-4 py-3.5 text-sm font-medium text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download size={16} /> Install RELAY App
                </button>
              )}

              {[
                { href: "/executors", label: "Team & AI Agents", icon: Cpu },
                { href: "/integrations", label: "Connected Integrations", icon: Plug },
                { href: "/audit", label: "Activity & Audit Log", icon: Activity },
                { href: "/settings", label: "Workspace & PWA Settings", icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMoreOpen(false)}
                    className="flex items-center gap-3.5 px-4 py-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] text-sm text-white"
                  >
                    <Icon size={18} className="text-white/70" />
                    {item.label}
                  </Link>
                );
              })}
            </div>

            <div className="pt-4 border-t border-white/[0.1] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium text-white truncate">
                  {initialUser.display_name}
                </div>
                <div className="text-xs text-white/45 truncate">{initialUser.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="liquid-glass rounded-full px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-white cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </AppWorkspaceContext.Provider>
  );
}
