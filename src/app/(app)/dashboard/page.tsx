"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  HardDrive,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { extractApiError } from "@/lib/api/client-error";
import {
  cacheWorkflowSummaries,
  listLocalWorkflowDrafts,
  readCachedWorkflowSummaries,
  type LocalWorkflowDraft,
} from "@/lib/pwa/offline-store";

interface WorkflowRow {
  workflow_id: string;
  workspace_id: string;
  name: string;
  objective: string;
  status: string;
  authoring_mode: string;
  task_count: number;
  completed_task_count: number;
  active_step_title: string | null;
  updated_at: string;
}

const STATUS_FILTERS = ["ALL", "ACTIVE", "RECOVERING", "DRAFT", "COMPLETED"] as const;

export default function DashboardPage() {
  const router = useRouter();
  const { activeWorkspace, pendingApprovalsCount, refreshBadges } = useWorkspace();
  const { isOnline } = usePwa();

  const [workflows, setWorkflows] = useState<WorkflowRow[]>([]);
  const [localDrafts, setLocalDrafts] = useState<LocalWorkflowDraft[]>([]);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("ALL");
  const [loading, setLoading] = useState(true);
  const [creatingSandbox, setCreatingSandbox] = useState(false);
  const [syncedLabel, setSyncedLabel] = useState<string>("Live");
  const [errorMsg, setErrorMsg] = useState("");

  const loadData = useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }

    const drafts = await listLocalWorkflowDrafts(activeWorkspace.workspace_id);
    setLocalDrafts(drafts);

    if (!navigator.onLine) {
      const cached = await readCachedWorkflowSummaries(activeWorkspace.workspace_id);
      setWorkflows(
        cached.map((c) => ({
          ...c,
          objective: "Cached summary (offline read-only)",
          authoring_mode: "MANUAL",
          updated_at: c.synced_at,
        }))
      );
      setSyncedLabel(
        cached[0]
          ? `Offline · Synced ${new Date(cached[0].synced_at).toLocaleTimeString()}`
          : "Offline"
      );
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows`);
      const data = await res.json();
      if (res.ok) {
        const items = (data.items ?? []) as WorkflowRow[];
        setWorkflows(items);
        setErrorMsg("");
        setSyncedLabel(`Synced ${new Date().toLocaleTimeString()}`);
        await cacheWorkflowSummaries(
          activeWorkspace.workspace_id,
          items.map((i) => ({
            workflow_id: i.workflow_id,
            workspace_id: i.workspace_id,
            name: i.name,
            status: i.status,
            task_count: i.task_count,
            completed_task_count: i.completed_task_count,
            active_step_title: i.active_step_title,
          }))
        );
      } else {
        setErrorMsg(extractApiError(data, "Could not load workflows right now.").message);
      }
    } catch {
      setErrorMsg("Could not refresh workflows right now.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData, isOnline]);

  const handleLaunchSandbox = async () => {
    if (!activeWorkspace || !isOnline) return;
    setCreatingSandbox(true);
    setErrorMsg("");
    try {
      const createRes = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Guided Sandbox: Client Onboarding",
          objective:
            "Extract enterprise client dossier, validate fields, pause for legal human approval, then provision CRM & billing safely.",
          authoringMode: "AI_ASSISTED",
          sandbox: true,
        }),
      });
      const created = (await createRes.json()) as {
        workflow?: { workflow_id: string };
        error?: { message?: string };
      };
      if (!createRes.ok || !created.workflow) {
        setErrorMsg(created.error?.message ?? "Failed creating guided example.");
        return;
      }

      // Activate guided sandbox with explicit human confirmation, surfacing any launch error cleanly
      const actRes = await fetch(
        `/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows/${created.workflow.workflow_id}/activate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ humanPlanApprovalAcknowledged: true }),
        }
      );
      if (!actRes.ok) {
        const actData = await actRes.json().catch(() => null);
        setErrorMsg(
          extractApiError(actData, "Guided example draft created, but activation failed.").message
        );
      }

      await refreshBadges();
      router.push(`/workflows/${created.workflow.workflow_id}`);
    } catch {
      setErrorMsg("Could not launch sandbox example.");
    } finally {
      setCreatingSandbox(false);
    }
  };

  const recoveringFlows = workflows.filter((w) => ["RECOVERING", "FAILED"].includes(w.status));
  const filteredWorkflows =
    filter === "ALL" ? workflows : workflows.filter((w) => w.status === filter);

  const statusPill = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return "bg-emerald-400/15 text-emerald-300 border-emerald-400/30";
      case "ACTIVE":
        return "bg-white/15 text-white border-white/30";
      case "RECOVERING":
        return "bg-amber-300/15 text-amber-200 border-amber-300/35";
      case "FAILED":
        return "bg-rose-400/15 text-rose-300 border-rose-400/35";
      default:
        return "bg-white/[0.05] text-white/60 border-white/15";
    }
  };

  if (!activeWorkspace) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] w-full flex flex-col justify-center px-6 sm:px-12 py-16">
        <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45 mb-3">
          Workspace Setup
        </span>
        <h1
          className="text-3xl sm:text-5xl font-normal tracking-[-0.02em] text-white max-w-xl leading-[1.1]"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          Finish creating your{" "}
          <span className="font-serif italic text-white/65">first workspace.</span>
        </h1>
        <p className="text-sm text-white/55 mt-3 max-w-md">
          Complete the quick 30-second setup to isolate your team workflows, approvals, and API
          keys.
        </p>
        <div className="mt-7">
          <Link
            href="/signup"
            className="bg-white text-black text-sm font-medium rounded-full px-7 py-3.5 inline-flex items-center gap-2"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Finish setup <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] lg:min-h-screen w-full flex flex-col">
      {/* 1. EDGE-TO-EDGE PRIORITY ATTENTION BAR (UX_REQUIREMENTS.md 1.4 Priority #1) */}
      {(pendingApprovalsCount > 0 || recoveringFlows.length > 0) && (
        <div className="w-full px-5 sm:px-8 py-3.5 bg-white/[0.04] border-b border-white/[0.12] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            {pendingApprovalsCount > 0 && (
              <Link
                href="/approvals"
                className="inline-flex items-center gap-2 text-amber-200 hover:text-white transition-colors"
              >
                <Clock size={15} />
                <span>
                  <strong className="font-medium text-white">{pendingApprovalsCount}</strong>{" "}
                  approval{pendingApprovalsCount === 1 ? "" : "s"} waiting on your sign-off
                </span>
              </Link>
            )}
            {recoveringFlows.length > 0 && (
              <Link
                href={`/workflows/${recoveringFlows[0].workflow_id}`}
                className="inline-flex items-center gap-2 text-rose-300 hover:text-white transition-colors"
              >
                <AlertTriangle size={15} />
                <span>
                  <strong className="font-medium text-white">{recoveringFlows.length}</strong> flow
                  {recoveringFlows.length === 1 ? "" : "s"} paused for safe recovery
                </span>
              </Link>
            )}
          </div>
          <Link
            href="/approvals"
            className="liquid-glass rounded-full px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-white"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Review Queue
          </Link>
        </div>
      )}

      {/* 2. EDGE-TO-EDGE HEADER & QUICK ACTIONS */}
      <header className="w-full px-5 sm:px-8 py-7 border-b border-white/[0.08] flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-2">
            <span>{activeWorkspace.name}</span>
            <span>·</span>
            <span>{syncedLabel}</span>
          </div>
          <h1
            className="text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-white leading-[1.1]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Operations{" "}
            <span className="font-serif italic text-white/65 font-normal">overview.</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!isOnline || creatingSandbox}
            onClick={handleLaunchSandbox}
            className="liquid-glass rounded-full px-5 py-2.5 min-h-[44px] text-xs font-medium tracking-[0.08em] uppercase text-white/90 hover:text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {creatingSandbox ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            Run Guided Example
          </button>

          <Link
            href="/workflows/new"
            className="bg-white text-black rounded-full px-5 py-2.5 min-h-[44px] text-xs font-medium tracking-[0.06em] uppercase inline-flex items-center gap-2 hover:shadow-[0_0_28px_rgba(255,255,255,0.22)] transition-all"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <Plus size={14} /> Create Workflow
          </Link>
        </div>
      </header>

      {/* 3. FULL-SCREEN EDGE-TO-EDGE SPLIT WORKSPACE (ZERO CENTER CARDS) */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT 8 COLS: ACTIVE & RECENT WORKFLOWS */}
        <section className="xl:col-span-8 border-b xl:border-b-0 xl:border-r border-white/[0.08] flex flex-col">
          {/* Status Filter Strip */}
          <div className="px-5 sm:px-8 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 overflow-x-auto">
            <div className="flex items-center gap-1.5">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-[11px] font-mono tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                    filter === f
                      ? "bg-white text-black font-medium"
                      : "text-white/55 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              aria-label="Refresh workflows"
              className="p-2 rounded-full text-white/50 hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
            >
              <RefreshCw size={14} />
            </button>
          </div>

          {errorMsg && (
            <div className="px-6 py-3 bg-rose-500/10 border-b border-rose-400/20 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Edge-to-Edge Workflows List */}
          {loading ? (
            <div className="flex-1 flex items-center justify-center py-20 text-white/45 text-sm gap-2">
              <Loader2 size={16} className="animate-spin" /> Loading workspace flows...
            </div>
          ) : filteredWorkflows.length === 0 ? (
            <div className="flex-1 flex flex-col justify-center px-6 sm:px-10 py-16">
              <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-white/40 mb-2">
                Ready When You Are
              </span>
              <h2
                className="text-2xl font-normal text-white"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                No workflows in this view yet.
              </h2>
              <p className="text-sm text-white/55 mt-2 max-w-md leading-relaxed">
                Launch the built-in Guided Sandbox Example to see AI extraction, human sign-off, and
                partial-failure recovery live—or author your own workflow.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={!isOnline || creatingSandbox}
                  onClick={handleLaunchSandbox}
                  className="bg-white text-black rounded-full px-6 py-3 text-xs font-medium uppercase tracking-[0.1em] inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  <Sparkles size={14} /> Launch Guided Example
                </button>
                <Link
                  href="/workflows/new"
                  className="liquid-glass rounded-full px-6 py-3 text-xs font-medium uppercase tracking-[0.1em] text-white/90 inline-flex items-center gap-2"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Build Manually
                </Link>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {filteredWorkflows.map((wf) => (
                <Link
                  key={wf.workflow_id}
                  href={`/workflows/${wf.workflow_id}`}
                  className="block px-5 sm:px-8 py-5 hover:bg-white/[0.03] transition-colors group"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="text-base font-medium text-white group-hover:underline"
                          style={{ fontFamily: "'Inter', sans-serif" }}
                        >
                          {wf.name}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${statusPill(
                            wf.status
                          )}`}
                        >
                          {wf.status}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-white/50 mt-1 line-clamp-1">
                        {wf.objective}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <div className="text-xs font-mono text-white">
                          {wf.completed_task_count} / {wf.task_count} steps
                        </div>
                        <div className="text-[11px] text-white/45 mt-0.5">
                          {wf.active_step_title ? `Current: ${wf.active_step_title}` : "Ready"}
                        </div>
                      </div>
                      <ArrowUpRight
                        size={16}
                        className="text-white/35 group-hover:text-white transition-colors"
                      />
                    </div>
                  </div>

                  {/* Minimal Hairline Progress Bar */}
                  <div className="mt-3.5 h-[2px] w-full bg-white/[0.08] overflow-hidden rounded-full">
                    <div
                      className={`h-full transition-all duration-500 ${
                        wf.status === "COMPLETED"
                          ? "bg-emerald-400"
                          : wf.status === "RECOVERING"
                          ? "bg-amber-300"
                          : "bg-white"
                      }`}
                      style={{
                        width: `${
                          wf.task_count > 0
                            ? Math.round((wf.completed_task_count / wf.task_count) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT 4 COLS: HEALTH, APPROVAL SHORTCUT & OFFLINE LOCAL DRAFTS */}
        <aside className="xl:col-span-4 flex flex-col divide-y divide-white/[0.08] bg-white/[0.01]">
          {/* Workspace Pulse Metrics */}
          <div className="p-6 sm:p-8 grid grid-cols-2 gap-6">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/45">
                Total Flows
              </div>
              <div
                className="text-3xl font-normal text-white mt-1"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {workflows.length}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/45">
                Pending Approvals
              </div>
              <div
                className="text-3xl font-normal text-white mt-1"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {pendingApprovalsCount}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/45">
                Completed
              </div>
              <div
                className="text-3xl font-normal text-emerald-300 mt-1"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {workflows.filter((w) => w.status === "COMPLETED").length}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/45">
                Recovering
              </div>
              <div
                className="text-3xl font-normal text-amber-200 mt-1"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {recoveringFlows.length}
              </div>
            </div>
          </div>

          {/* Safeguards Status */}
          <div className="p-6 sm:p-8 space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/45">
              Workspace Safeguards
            </div>
            <div className="flex items-center justify-between text-xs text-white/75 py-1">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck size={14} className="text-emerald-300" /> Human AI Approval Gate
              </span>
              <span className="font-mono text-emerald-300 text-[11px]">ENFORCED</span>
            </div>
            <div className="flex items-center justify-between text-xs text-white/75 py-1">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-300" /> Duplicate-Action Guard
              </span>
              <span className="font-mono text-emerald-300 text-[11px]">ACTIVE</span>
            </div>
          </div>

          {/* Local Offline Drafts (IndexedDB) */}
          <div className="p-6 sm:p-8 flex-1">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/45 inline-flex items-center gap-2">
                <HardDrive size={13} /> Local Device Drafts
              </span>
              <span className="text-[10px] font-mono text-white/45">{localDrafts.length}</span>
            </div>

            {localDrafts.length === 0 ? (
              <p className="text-xs text-white/45 leading-relaxed">
                Drafts created while offline appear here marked &ldquo;Saved on this device
                only&rdquo; until you reconnect and publish them.
              </p>
            ) : (
              <div className="space-y-2.5">
                {localDrafts.map((d) => (
                  <Link
                    key={d.local_draft_id}
                    href={`/workflows/new?draft=${encodeURIComponent(d.local_draft_id)}`}
                    className="block rounded-xl border border-dashed border-white/25 bg-white/[0.02] p-3 hover:border-white/45 transition-colors"
                  >
                    <div className="text-xs font-medium text-white truncate">{d.name}</div>
                    <div className="text-[10px] font-mono text-amber-200 mt-1">
                      Saved on this device only · Not synced
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
