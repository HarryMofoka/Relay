"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Download,
  FileClock,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { extractApiError } from "@/lib/api/client-error";

interface AuditEntry {
  audit_id: string;
  workspace_id: string;
  actor_type: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string;
  previous_state: Record<string, unknown> | null;
  new_state: Record<string, unknown> | null;
  created_at: string;
}

const CATEGORY_FILTERS = [
  { key: "", label: "All Activity" },
  { key: "workflow", label: "Workflows" },
  { key: "approval", label: "Approvals" },
  { key: "task", label: "Recovery" },
  { key: "executor", label: "Workers" },
  { key: "integration", label: "Integrations" },
] as const;

function humanizeAction(action: string): string {
  switch (action) {
    case "workspace.created":
      return "Isolated workspace created";
    case "workflow.created":
      return "Workflow draft created";
    case "workflow.definition_updated":
      return "Workflow draft steps updated";
    case "workflow.activated":
      return "Workflow approved & launched";
    case "workflow.resilience_drill":
      return "Resilience failure drill triggered";
    case "workflow.pause":
      return "Workflow paused";
    case "workflow.resume":
      return "Workflow resumed";
    case "workflow.cancel":
      return "Workflow cancelled";
    case "approval.approved":
      return "Human approval accepted";
    case "approval.rejected":
      return "Human approval rejected";
    case "task.recovered":
      return "Operator recovered halted step";
    case "executor.registered":
      return "Worker or AI agent registered";
    case "executor.verified":
      return "Worker approved for tasks";
    case "executor.suspended":
      return "Worker suspended";
    case "executor.revoked":
      return "Worker access revoked";
    case "integration.connected":
      return "External app connected";
    case "integration.disconnected":
      return "External app disconnected";
    default:
      if (action.startsWith("solana.")) {
        return `Verifiable record confirmed (${action.slice(7).replace(/_/g, " ")})`;
      }
      return action.replace(/[._]/g, " ");
  }
}

export default function AuditLogPage() {
  const { activeWorkspace } = useWorkspace();
  const { isOnline } = usePwa();

  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [category, setCategory] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadAudit = useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const qs = category ? `?action=${encodeURIComponent(category)}` : "";
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/audit${qs}`);
      const data = await res.json();
      if (res.ok) {
        const rows = (data.items ?? []) as AuditEntry[];
        setEntries(rows);
        setSelectedId((prev) =>
          prev && rows.some((r) => r.audit_id === prev) ? prev : rows[0]?.audit_id ?? null
        );
        setErrorMsg("");
      } else {
        setErrorMsg(extractApiError(data, "Could not load activity history.").message);
      }
    } catch {
      setErrorMsg("Network interrupted while loading activity log.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, category]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAudit();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAudit, isOnline]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.action.toLowerCase().includes(q) ||
        humanizeAction(e.action).toLowerCase().includes(q) ||
        e.resource_type.toLowerCase().includes(q) ||
        e.resource_id.toLowerCase().includes(q)
    );
  }, [entries, searchQuery]);

  const selected = useMemo(
    () =>
      filteredEntries.find((e) => e.audit_id === selectedId) ?? filteredEntries[0] ?? null,
    [filteredEntries, selectedId]
  );

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filteredEntries, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relay-activity-${activeWorkspace?.slug ?? "workspace"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderDetails = () => {
    if (!selected) {
      return (
        <div className="p-8 text-xs text-white/45">
          Select an activity entry to inspect its recorded state snapshot.
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full">
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
              {selected.resource_type} · {selected.actor_type}
            </div>
            <h2
              className="text-base font-medium text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {humanizeAction(selected.action)}
            </h2>
            <div className="text-xs font-mono text-white/45">
              {new Date(selected.created_at).toLocaleString()}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close detail"
            onClick={() => setMobileSheetOpen(false)}
            className="xl:hidden min-w-[40px] min-h-[40px] rounded-full liquid-glass inline-flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 gap-2.5 text-xs">
            <div className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02]">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                Action Code
              </div>
              <div className="font-mono text-white/85 mt-1">{selected.action}</div>
            </div>
            <div className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02]">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                Record Reference
              </div>
              <div className="font-mono text-white/75 mt-1 break-all">{selected.resource_id}</div>
            </div>
          </div>

          {selected.previous_state && (
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
                Before Change
              </div>
              <pre className="p-4 rounded-xl border border-white/[0.09] bg-black/75 text-xs font-mono text-white/70 overflow-x-auto whitespace-pre-wrap break-words">
                {JSON.stringify(selected.previous_state, null, 2)}
              </pre>
            </div>
          )}

          {selected.new_state && (
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
                Recorded Snapshot
              </div>
              <pre className="p-4 rounded-xl border border-white/[0.1] bg-black/75 text-xs font-mono text-white/90 overflow-x-auto whitespace-pre-wrap break-words">
                {JSON.stringify(selected.new_state, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* STICKY HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
            <Lock size={11} /> Permanent Read-Only History · {activeWorkspace?.name ?? "Workspace"}
          </div>
          <h1
            className="text-xl sm:text-2xl font-medium tracking-tight text-white mt-0.5"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Activity{" "}
            <span
              className="italic font-normal text-white/90"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              log
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={handleExportJson}
            className="liquid-glass rounded-full min-h-[40px] px-4 text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Download size={13} /> Export JSON
          </button>
          <button
            type="button"
            aria-label="Refresh activity log"
            onClick={() => void loadAudit()}
            className="liquid-glass rounded-full min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </header>

      {/* FILTER BAR */}
      <div className="w-full px-5 sm:px-8 lg:px-10 py-3.5 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat.key || "all"}
              type="button"
              onClick={() => setCategory(cat.key)}
              className={`min-h-[34px] px-3.5 rounded-full text-xs border transition-colors cursor-pointer ${
                category === cat.key
                  ? "bg-white text-black border-white font-medium"
                  : "bg-white/[0.02] text-white/65 border-white/[0.1] hover:border-white/30"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            size={14}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter activity..."
            className="w-full bg-white/[0.03] border border-white/[0.12] rounded-full pl-9 pr-4 py-2 text-base sm:text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/40"
          />
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-red-400/25 bg-red-500/10 text-xs text-red-200 flex items-center gap-2"
        >
          <AlertTriangle size={14} className="shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* EDGE-TO-EDGE SPLIT */}
      <div className="flex-1 w-full grid grid-cols-1 xl:grid-cols-12">
        <section className="xl:col-span-8 xl:border-r border-white/[0.08]">
          {loading ? (
            <div className="p-8 flex items-center gap-2.5 text-xs text-white/50">
              <Loader2 size={15} className="animate-spin" /> Loading activity log...
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-10 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white/[0.05] flex items-center justify-center text-white/60">
                <FileClock size={18} />
              </div>
              <div className="text-sm font-medium text-white">No activity entries match</div>
              <p className="text-xs text-white/50 max-w-md">
                Every workflow launch, human decision, recovery action, and integration change in
                your workspace is permanently recorded here and cannot be modified or deleted.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {filteredEntries.map((entry) => {
                const active = selected?.audit_id === entry.audit_id;
                return (
                  <button
                    key={entry.audit_id}
                    type="button"
                    onClick={() => {
                      setSelectedId(entry.audit_id);
                      setMobileSheetOpen(true);
                    }}
                    className={`w-full text-left px-5 sm:px-8 py-4 min-h-[68px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active ? "bg-white/[0.07]" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] px-2 py-0.5 rounded-full border border-white/[0.12] bg-white/[0.03] text-white/65">
                          {entry.resource_type}
                        </span>
                        <span className="text-sm font-medium text-white">
                          {humanizeAction(entry.action)}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-white/40 truncate">
                        {entry.action} · {entry.resource_id}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-white/45 shrink-0">
                      {new Date(entry.created_at).toLocaleString()}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="hidden xl:flex xl:flex-col xl:col-span-4 bg-white/[0.015] sticky top-16 h-[calc(100vh-4rem)]">
          {renderDetails()}
        </aside>
      </div>

      {/* MOBILE DETAIL SHEET */}
      {mobileSheetOpen && selected && (
        <div className="xl:hidden fixed inset-0 z-50 bg-black/95 backdrop-blur-2xl flex flex-col">
          {renderDetails()}
        </div>
      )}
    </div>
  );
}
