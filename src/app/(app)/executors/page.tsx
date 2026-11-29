"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Globe,
  Loader2,
  PauseCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";

interface ExecutorItem {
  executor_id: string;
  workspace_id: string;
  executor_type: "HUMAN" | "APP_SERVICE" | "AI_AGENT";
  name: string;
  transport_mode: "UI_INTERACTIVE" | "PULL_WORKER" | "HTTP_WEBHOOK" | "MANAGED_SANDBOX";
  endpoint_url: string | null;
  trust_status: "PENDING_APPROVAL" | "VERIFIED" | "SUSPENDED" | "REVOKED";
  health_status: string;
  max_concurrency: number;
  bound_capability_slugs: string[];
  last_heartbeat_at: string | null;
  created_at: string;
}

const CAPABILITY_CHOICES = [
  { slug: "docs.extract_entities@1.4.0", label: "Document Extraction" },
  { slug: "ai.draft_summary@1.2.0", label: "Executive Summary" },
  { slug: "rules.validate_dataset@1.0.0", label: "Rule Validation" },
  { slug: "http.fetch_data@1.0.0", label: "API Data Fetch" },
  { slug: "human.approval@1.0.0", label: "Human Review" },
  { slug: "billing.provision@2.1.0", label: "Billing & Payouts" },
  { slug: "cms.publish_entry@1.1.0", label: "Channel Publishing" },
];

const TYPE_FILTERS = ["ALL", "AI_AGENT", "HUMAN", "APP_SERVICE"] as const;

function trustMeta(status: ExecutorItem["trust_status"]) {
  switch (status) {
    case "VERIFIED":
      return {
        label: "Approved",
        classes: "border-emerald-400/35 bg-emerald-400/12 text-emerald-200",
        Icon: CheckCircle2,
      };
    case "SUSPENDED":
      return {
        label: "Suspended",
        classes: "border-amber-300/35 bg-amber-400/12 text-amber-200",
        Icon: PauseCircle,
      };
    case "REVOKED":
      return {
        label: "Revoked",
        classes: "border-red-400/35 bg-red-500/12 text-red-200",
        Icon: Ban,
      };
    default:
      return {
        label: "Pending Approval",
        classes: "border-white/25 bg-white/[0.06] text-white/80",
        Icon: Clock,
      };
  }
}

function transportLabel(mode: ExecutorItem["transport_mode"]): string {
  switch (mode) {
    case "MANAGED_SANDBOX":
      return "Isolated AI Runner";
    case "HTTP_WEBHOOK":
      return "HTTPS Webhook";
    case "PULL_WORKER":
      return "Background Worker";
    default:
      return "Web Workspace";
  }
}

export default function ExecutorsPage() {
  const { activeWorkspace } = useWorkspace();
  const { isOnline } = usePwa();

  const [items, setItems] = useState<ExecutorItem[]>([]);
  const [filter, setFilter] = useState<(typeof TYPE_FILTERS)[number]>("ALL");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Registration form
  const [name, setName] = useState("");
  const [executorType, setExecutorType] = useState<ExecutorItem["executor_type"]>("AI_AGENT");
  const [transportMode, setTransportMode] =
    useState<ExecutorItem["transport_mode"]>("MANAGED_SANDBOX");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [maxConcurrency, setMaxConcurrency] = useState(5);
  const [selectedCaps, setSelectedCaps] = useState<string[]>(["docs.extract_entities@1.4.0"]);

  const isAdmin =
    activeWorkspace?.role === "OWNER" || activeWorkspace?.role === "ADMIN";

  const loadExecutors = useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/executors`);
      const data = await res.json();
      if (res.ok) {
        setItems((data.items ?? []) as ExecutorItem[]);
        setErrorMsg("");
      } else {
        setErrorMsg(data.message || "Failed loading team and agents.");
      }
    } catch {
      setErrorMsg("Network interrupted while loading workers.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadExecutors();
    }, 0);
    return () => clearTimeout(t);
  }, [loadExecutors, isOnline]);

  const filteredItems = useMemo(() => {
    if (filter === "ALL") return items;
    return items.filter((i) => i.executor_type === filter);
  }, [items, filter]);

  const toggleCapability = (slug: string) => {
    setSelectedCaps((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !isOnline) return;
    setCreating(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/executors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          executorType,
          transportMode,
          endpointUrl: endpointUrl.trim() || undefined,
          capabilitySlugs: selectedCaps,
          maxConcurrency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || "Could not register worker.");
      } else {
        setName("");
        setEndpointUrl("");
        setSuccessMsg(
          `Registered "${data.item?.name ?? "worker"}" as Pending Approval. Approve it in the directory to let it accept tasks.`
        );
        await loadExecutors();
      }
    } catch {
      setErrorMsg("Network interrupted while registering worker.");
    } finally {
      setCreating(false);
    }
  };

  const handleTrustChange = async (
    executorId: string,
    trustStatus: "VERIFIED" | "SUSPENDED" | "REVOKED"
  ) => {
    if (!activeWorkspace || !isOnline) return;
    setBusyId(executorId);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/executors`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ executorId, trustStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || "Could not update status.");
      } else {
        setSuccessMsg(`Updated "${data.item?.name ?? "worker"}" status.`);
        await loadExecutors();
      }
    } catch {
      setErrorMsg("Network interrupted while updating worker.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* STICKY HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
            Worker Governance · {activeWorkspace?.name ?? "Workspace"}
          </div>
          <h1
            className="text-xl sm:text-2xl font-medium tracking-tight text-white mt-0.5"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Team &amp;{" "}
            <span
              className="italic font-normal text-white/90"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              AI agents
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="liquid-glass rounded-full p-1 inline-flex items-center gap-1">
            {TYPE_FILTERS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={`min-h-[34px] px-3 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === t ? "bg-white text-black" : "text-white/65 hover:text-white"
                }`}
              >
                {t === "ALL"
                  ? "All"
                  : t === "AI_AGENT"
                  ? "AI Agents"
                  : t === "HUMAN"
                  ? "People"
                  : "App Services"}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Refresh workers"
            onClick={() => void loadExecutors()}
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

      {/* FULL-SCREEN SPLIT */}
      <div className="flex-1 w-full grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT 7 COLS: DIRECTORY */}
        <section className="xl:col-span-7 border-b xl:border-b-0 xl:border-r border-white/[0.08]">
          {loading ? (
            <div className="p-8 flex items-center gap-2.5 text-xs text-white/50">
              <Loader2 size={15} className="animate-spin" /> Loading registered workers...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-10 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white/[0.05] flex items-center justify-center text-white/60">
                <Cpu size={18} />
              </div>
              <div className="text-sm font-medium text-white">No workers registered yet</div>
              <p className="text-xs text-white/55 max-w-md leading-relaxed">
                Register human reviewers, AI agents, or external HTTPS services on the right. Every
                new worker requires explicit admin approval before receiving workflow tasks.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {filteredItems.map((ex) => {
                const trust = trustMeta(ex.trust_status);
                const TIcon = trust.Icon;
                const TypeIcon =
                  ex.executor_type === "AI_AGENT"
                    ? Bot
                    : ex.executor_type === "HUMAN"
                    ? UserCheck
                    : Cpu;

                return (
                  <div key={ex.executor_id} className="px-5 sm:px-8 py-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                          <TypeIcon size={17} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">{ex.name}</div>
                          <div className="text-xs text-white/50 mt-0.5 flex flex-wrap items-center gap-2">
                            <span>{transportLabel(ex.transport_mode)}</span>
                            <span>·</span>
                            <span>Up to {ex.max_concurrency} concurrent tasks</span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full border ${trust.classes}`}
                      >
                        <TIcon size={12} /> {trust.label}
                      </span>
                    </div>

                    {ex.endpoint_url && (
                      <div className="text-xs font-mono text-white/55 inline-flex items-center gap-1.5 break-all">
                        <Globe size={12} className="shrink-0" /> {ex.endpoint_url}
                      </div>
                    )}

                    {ex.bound_capability_slugs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {ex.bound_capability_slugs.map((slug) => (
                          <span
                            key={slug}
                            className="text-[10px] font-mono px-2.5 py-0.5 rounded-full border border-white/[0.1] bg-white/[0.03] text-white/65"
                          >
                            {slug}
                          </span>
                        ))}
                      </div>
                    )}

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {ex.trust_status !== "VERIFIED" && (
                          <button
                            type="button"
                            disabled={!isOnline || busyId === ex.executor_id}
                            onClick={() => void handleTrustChange(ex.executor_id, "VERIFIED")}
                            className="bg-white text-black rounded-full min-h-[36px] px-4 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                          >
                            <CheckCircle2 size={13} /> Approve
                          </button>
                        )}
                        {ex.trust_status === "VERIFIED" && (
                          <button
                            type="button"
                            disabled={!isOnline || busyId === ex.executor_id}
                            onClick={() => void handleTrustChange(ex.executor_id, "SUSPENDED")}
                            className="liquid-glass rounded-full min-h-[36px] px-4 text-xs text-amber-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                          >
                            <PauseCircle size={13} /> Suspend
                          </button>
                        )}
                        {ex.trust_status !== "REVOKED" && (
                          <button
                            type="button"
                            disabled={!isOnline || busyId === ex.executor_id}
                            onClick={() => void handleTrustChange(ex.executor_id, "REVOKED")}
                            className="liquid-glass rounded-full min-h-[36px] px-4 text-xs text-red-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                          >
                            <Ban size={13} /> Revoke
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT 5 COLS: REGISTER FORM */}
        <aside className="xl:col-span-5 bg-white/[0.015] px-5 sm:px-8 py-6">
          <form onSubmit={handleRegister} className="space-y-5">
            <div>
              <h2
                className="text-base font-medium text-white"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Register Worker or AI Agent
              </h2>
              <p className="text-xs text-white/50 mt-1">
                Bind explicit capabilities so each agent or service can only perform approved work.
              </p>
            </div>

            <div>
              <label
                htmlFor="ex-name"
                className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
              >
                Display Name
              </label>
              <input
                id="ex-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Document Extraction Agent"
                className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ex-type"
                  className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
                >
                  Worker Type
                </label>
                <select
                  id="ex-type"
                  value={executorType}
                  onChange={(e) =>
                    setExecutorType(e.target.value as ExecutorItem["executor_type"])
                  }
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-3 text-base sm:text-xs text-white focus:outline-none focus:border-white/45"
                >
                  <option value="AI_AGENT" className="bg-black text-white">
                    AI Agent
                  </option>
                  <option value="HUMAN" className="bg-black text-white">
                    Human Reviewer
                  </option>
                  <option value="APP_SERVICE" className="bg-black text-white">
                    Connected Service
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="ex-transport"
                  className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
                >
                  Connection Method
                </label>
                <select
                  id="ex-transport"
                  value={transportMode}
                  onChange={(e) =>
                    setTransportMode(e.target.value as ExecutorItem["transport_mode"])
                  }
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-3 text-base sm:text-xs text-white focus:outline-none focus:border-white/45"
                >
                  <option value="MANAGED_SANDBOX" className="bg-black text-white">
                    Isolated AI Runner
                  </option>
                  <option value="HTTP_WEBHOOK" className="bg-black text-white">
                    HTTPS Webhook
                  </option>
                  <option value="PULL_WORKER" className="bg-black text-white">
                    Background Worker
                  </option>
                  <option value="UI_INTERACTIVE" className="bg-black text-white">
                    Web Workspace
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="ex-url"
                className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
              >
                HTTPS Endpoint URL (Optional)
              </label>
              <input
                id="ex-url"
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://api.example.com/relay-hook"
                className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
              />
              <p className="text-[11px] text-white/45 mt-1.5">
                Security filter: public HTTPS addresses only. Private network, localhost, and
                internal metadata URLs are automatically blocked.
              </p>
            </div>

            <div>
              <label
                htmlFor="ex-conc"
                className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
              >
                Max Concurrent Steps ({maxConcurrency})
              </label>
              <input
                id="ex-conc"
                type="range"
                min={1}
                max={25}
                value={maxConcurrency}
                onChange={(e) => setMaxConcurrency(Number(e.target.value))}
                className="w-full accent-white"
              />
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-2">
                Allowed Capabilities
              </div>
              <div className="flex flex-wrap gap-2">
                {CAPABILITY_CHOICES.map((c) => {
                  const selected = selectedCaps.includes(c.slug);
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => toggleCapability(c.slug)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                        selected
                          ? "bg-white text-black border-white font-medium"
                          : "bg-white/[0.02] text-white/65 border-white/[0.12] hover:border-white/30"
                      }`}
                    >
                      {selected ? "✓ " : "+ "}
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs text-white/60 flex items-start gap-2.5">
              <ShieldCheck size={15} className="shrink-0 mt-0.5 text-white/80" />
              <span>
                New workers start in Pending Approval so an admin can verify capabilities before any
                workflow routes tasks to them.
              </span>
            </div>

            <button
              type="submit"
              disabled={!isOnline || creating || name.trim().length < 2}
              className="w-full bg-white text-black rounded-full min-h-[46px] px-6 text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Register Worker
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
