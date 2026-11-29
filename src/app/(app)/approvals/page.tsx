"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  WifiOff,
  XCircle,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { extractApiError } from "@/lib/api/client-error";

interface ApprovalItem {
  approval_id: string;
  workspace_id: string;
  workflow_id: string;
  task_id: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "CANCELLED";
  timeout_policy: string;
  expires_at: string | null;
  decision_rationale: string | null;
  decided_at: string | null;
  created_at: string;
  workflows: {
    workflow_id: string;
    name: string;
    objective: string;
    status: string;
  } | null;
  tasks: {
    task_id: string;
    task_key: string;
    title: string;
    description: string;
    side_effect_class: string;
    last_output: Record<string, unknown> | null;
    status: string;
  } | null;
}

const FILTER_TABS = ["PENDING", "DECIDED", "ALL"] as const;

function approvalBadge(status: ApprovalItem["status"]) {
  if (status === "APPROVED") {
    return {
      label: "Approved",
      classes: "border-emerald-400/35 bg-emerald-400/12 text-emerald-200",
      Icon: CheckCircle2,
    };
  }
  if (status === "REJECTED") {
    return {
      label: "Rejected",
      classes: "border-red-400/35 bg-red-500/12 text-red-200",
      Icon: XCircle,
    };
  }
  if (status === "PENDING") {
    return {
      label: "Awaiting Decision",
      classes: "border-amber-300/35 bg-amber-400/12 text-amber-200",
      Icon: Clock,
    };
  }
  return {
    label: status.toLowerCase(),
    classes: "border-white/15 bg-white/[0.04] text-white/60",
    Icon: Clock,
  };
}

function formatDeadline(expiresAt: string | null, timeoutPolicy: string): string {
  if (!expiresAt) {
    return timeoutPolicy === "ESCALATE"
      ? "Escalates automatically if left waiting"
      : "No automatic expiration set";
  }
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return "Deadline reached — overdue";
  const hours = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return hours > 0 ? `Due in ${hours}h ${mins}m` : `Due in ${mins}m`;
}

export default function ApprovalsPage() {
  const { activeWorkspace, refreshBadges } = useWorkspace();
  const { isOnline } = usePwa();

  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [filter, setFilter] = useState<(typeof FILTER_TABS)[number]>("PENDING");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rationale, setRationale] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<"APPROVED" | "REJECTED" | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const loadApprovals = useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/approvals`);
      const data = await res.json();
      if (res.ok) {
        const rows = (data.items ?? []) as ApprovalItem[];
        setItems(rows);
        setSelectedId((prev) => {
          if (prev && rows.some((r) => r.approval_id === prev)) return prev;
          const firstPending = rows.find((r) => r.status === "PENDING");
          return firstPending?.approval_id ?? rows[0]?.approval_id ?? null;
        });
        setErrorMsg("");
      } else {
        setErrorMsg(extractApiError(data, "Could not load approvals.").message);
      }
    } catch {
      setErrorMsg("Network interrupted while loading approvals.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadApprovals();
    }, 0);
    return () => clearTimeout(t);
  }, [loadApprovals, isOnline]);

  const filteredItems = useMemo(() => {
    if (filter === "PENDING") return items.filter((i) => i.status === "PENDING");
    if (filter === "DECIDED") return items.filter((i) => i.status !== "PENDING");
    return items;
  }, [items, filter]);

  const selected = useMemo(
    () =>
      items.find((i) => i.approval_id === selectedId) ??
      filteredItems[0] ??
      null,
    [items, filteredItems, selectedId]
  );

  const pendingCount = useMemo(
    () => items.filter((i) => i.status === "PENDING").length,
    [items]
  );

  const handleDecision = async (decision: "APPROVED" | "REJECTED") => {
    if (!activeWorkspace || !selected || !isOnline) return;
    if (decision === "REJECTED" && rationale.trim().length < 3) {
      setErrorMsg("Enter a brief reason (at least 3 characters) before rejecting.");
      return;
    }

    setSubmitting(decision);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.workspace_id}/approvals/${selected.approval_id}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            rationale: rationale.trim() || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not submit decision.").message);
      } else {
        setRationale("");
        setSuccessMsg(
          decision === "APPROVED"
            ? "Approval accepted — downstream workflow steps resumed cleanly."
            : "Approval rejected — step halted safely while preserving completed upstream work."
        );
        await Promise.all([loadApprovals(), refreshBadges()]);
      }
    } catch {
      setErrorMsg("Network interrupted while submitting decision.");
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* FULL-BLEED STICKY HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
            Decision Queue · {activeWorkspace?.name ?? "Workspace"}
          </div>
          <h1
            className="text-xl sm:text-2xl font-medium tracking-tight text-white mt-0.5"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Human{" "}
            <span
              className="italic font-normal text-white/90"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              approvals
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="liquid-glass rounded-full p-1 inline-flex items-center gap-1">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[34px] px-3.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === tab ? "bg-white text-black" : "text-white/65 hover:text-white"
                }`}
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {tab === "PENDING"
                  ? `Pending (${pendingCount})`
                  : tab === "DECIDED"
                  ? "Decided"
                  : "All"}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-label="Refresh approvals"
            onClick={() => void loadApprovals()}
            className="liquid-glass rounded-full min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-red-400/25 bg-red-500/10 text-xs text-red-200 flex items-center gap-2"
        >
          <AlertTriangle size={14} className="shrink-0" />
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-emerald-400/25 bg-emerald-400/10 text-xs text-emerald-100 flex items-center gap-2">
          <CheckCircle2 size={14} className="shrink-0" />
          {successMsg}
        </div>
      )}

      {/* FULL-SCREEN SPLIT WORKSPACE */}
      <div className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT 4 COLS: APPROVAL QUEUE LIST */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col">
          {loading ? (
            <div className="p-8 flex items-center gap-2.5 text-xs text-white/50">
              <Loader2 size={15} className="animate-spin" /> Loading approval queue...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-8 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-white/[0.05] flex items-center justify-center text-white/60">
                <UserCheck size={18} />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-medium text-white">
                  {filter === "PENDING" ? "No pending approvals" : "No approvals recorded yet"}
                </div>
                <p className="text-xs text-white/50 leading-relaxed">
                  When a running workflow reaches a human checkpoint, it pauses here for your
                  review before triggering external actions.
                </p>
              </div>
              <Link
                href="/workflows/new"
                className="liquid-glass rounded-full px-4 py-2.5 text-xs text-white inline-flex items-center gap-1.5"
              >
                Create a workflow with review <ArrowUpRight size={13} />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {filteredItems.map((item) => {
                const badge = approvalBadge(item.status);
                const BIcon = badge.Icon;
                const active = selected?.approval_id === item.approval_id;
                return (
                  <button
                    key={item.approval_id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.approval_id);
                      setErrorMsg("");
                      setSuccessMsg("");
                    }}
                    className={`w-full text-left px-5 sm:px-6 py-4 min-h-[80px] transition-colors cursor-pointer space-y-1.5 ${
                      active ? "bg-white/[0.08]" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border ${badge.classes}`}
                      >
                        <BIcon size={11} /> {badge.label}
                      </span>
                      <span className="text-[10px] font-mono text-white/40">
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-white truncate">
                      {item.tasks?.title ?? "Human Checkpoint"}
                    </div>
                    <div className="text-xs text-white/50 truncate">
                      {item.workflows?.name ?? "Workflow"}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* RIGHT 8 COLS: FOCUSED DECISION SURFACE */}
        <section className="lg:col-span-8 flex flex-col justify-between bg-white/[0.015]">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
              <ShieldCheck size={24} className="text-white/40" />
              <div className="text-sm font-medium text-white/80">All caught up</div>
              <p className="text-xs text-white/45 max-w-sm">
                Select any approval item on the left to review its full workflow context, outputs,
                and downstream side effects.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-white/[0.08]">
                {/* Context Header */}
                <div className="px-6 sm:px-10 py-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {(() => {
                      const b = approvalBadge(selected.status);
                      const Icon = b.Icon;
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-mono px-3 py-1 rounded-full border ${b.classes}`}
                        >
                          <Icon size={13} /> {b.label}
                        </span>
                      );
                    })()}

                    <Link
                      href={`/workflows/${selected.workflow_id}`}
                      className="liquid-glass rounded-full px-4 py-2 text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5"
                    >
                      Inspect Full Workflow <ArrowUpRight size={13} />
                    </Link>
                  </div>

                  <div>
                    <div className="text-xs text-white/50">
                      Workflow: <span className="text-white/85">{selected.workflows?.name}</span>
                    </div>
                    <h2
                      className="text-2xl font-medium tracking-tight text-white mt-1"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      {selected.tasks?.title ?? "Human Review Step"}
                    </h2>
                    <p className="text-sm text-white/65 mt-2 leading-relaxed max-w-2xl">
                      {selected.tasks?.description || selected.workflows?.objective}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-white/50 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={13} />
                      {formatDeadline(selected.expires_at, selected.timeout_policy)}
                    </span>
                    <span>Requested {new Date(selected.created_at).toLocaleString()}</span>
                  </div>
                </div>

                {/* Downstream Side-Effect Warning */}
                <div className="px-6 sm:px-10 py-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl border border-amber-300/25 bg-amber-400/[0.06] space-y-1.5">
                    <div className="text-xs font-medium text-amber-100 flex items-center gap-2">
                      <ShieldAlert size={15} /> What Approving Unlocks
                    </div>
                    <p className="text-xs text-white/70 leading-relaxed">
                      Approving marks this checkpoint verified and lets downstream steps proceed
                      immediately — including any connected external payouts, provisioning, or
                      publishing actions.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl border border-white/[0.1] bg-white/[0.02] space-y-1.5">
                    <div className="text-xs font-medium text-white flex items-center gap-2">
                      <ShieldCheck size={15} /> What Rejecting Protects
                    </div>
                    <p className="text-xs text-white/65 leading-relaxed">
                      Rejecting halts this workflow before external actions fire. Previously
                      completed upstream work remains safely preserved for review and recovery.
                    </p>
                  </div>
                </div>

                {/* Submitted Output Context */}
                <div className="px-6 sm:px-10 py-6 space-y-3">
                  <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                    Context &amp; Step Data
                  </div>
                  {selected.tasks?.last_output ? (
                    <pre className="p-4 rounded-2xl border border-white/[0.1] bg-black/75 text-xs font-mono text-white/85 overflow-x-auto whitespace-pre-wrap break-words">
                      {JSON.stringify(selected.tasks.last_output, null, 2)}
                    </pre>
                  ) : (
                    <div className="p-4 rounded-2xl border border-white/[0.08] bg-black/40 text-xs text-white/55">
                      Upstream automated checks completed cleanly. Review the workflow objective
                      above and confirm whether downstream actions should execute.
                    </div>
                  )}
                </div>
              </div>

              {/* BOTTOM DECISION ACTION RAIL */}
              <div className="px-6 sm:px-10 py-6 border-t border-white/[0.1] bg-black/88 backdrop-blur-2xl space-y-4">
                {selected.status === "PENDING" ? (
                  <>
                    {!isOnline && (
                      <div
                        role="status"
                        className="p-3.5 rounded-xl border border-amber-300/35 bg-amber-400/12 text-xs text-amber-100 flex items-center gap-2.5"
                      >
                        <WifiOff size={15} className="shrink-0" />
                        You are offline. Reconnect to submit an authoritative approval decision.
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="approval-rationale"
                        className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-2"
                      >
                        Decision Note (Optional for Approve · Required for Reject)
                      </label>
                      <textarea
                        id="approval-rationale"
                        rows={2}
                        value={rationale}
                        onChange={(e) => setRationale(e.target.value)}
                        placeholder="Add verification notes or explain why this step is being rejected..."
                        className="w-full bg-white/[0.03] border border-white/[0.14] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-1">
                      <button
                        type="button"
                        disabled={!isOnline || submitting !== null}
                        onClick={() => void handleDecision("APPROVED")}
                        className="flex-1 bg-white text-black rounded-full min-h-[48px] px-6 text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 transition-all cursor-pointer"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        {submitting === "APPROVED" ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={15} />
                        )}
                        Approve &amp; Continue
                      </button>

                      <button
                        type="button"
                        disabled={!isOnline || submitting !== null}
                        onClick={() => void handleDecision("REJECTED")}
                        className="flex-1 rounded-full min-h-[48px] px-6 text-xs font-semibold uppercase tracking-[0.12em] border border-red-400/45 bg-red-500/12 text-red-100 hover:bg-red-500/20 disabled:opacity-40 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        {submitting === "REJECTED" ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <XCircle size={15} />
                        )}
                        Reject &amp; Halt
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                      Recorded Decision
                    </div>
                    <div className="text-sm font-medium text-white">
                      Marked {selected.status.toLowerCase()}{" "}
                      {selected.decided_at
                        ? `on ${new Date(selected.decided_at).toLocaleString()}`
                        : ""}
                    </div>
                    {selected.decision_rationale && (
                      <p className="text-xs text-white/65">
                        Note: &ldquo;{selected.decision_rationale}&rdquo;
                      </p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
