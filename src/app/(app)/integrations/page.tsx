"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Globe,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { extractApiError } from "@/lib/api/client-error";

interface IntegrationItem {
  integration_id: string;
  workspace_id: string;
  provider_key: string;
  display_name: string;
  base_url: string | null;
  auth_type: "API_KEY" | "OAUTH2" | "HMAC_WEBHOOK" | "MTLS" | "NONE";
  masked_hint: string | null;
  status: string;
  circuit_breaker_state: string;
  last_health_check_at: string | null;
  created_at: string;
}

const PROVIDER_PRESETS = [
  { key: "stripe", name: "Stripe Billing", url: "https://api.stripe.com" },
  { key: "slack", name: "Slack Workspace", url: "https://slack.com/api" },
  { key: "hubspot", name: "HubSpot CRM", url: "https://api.hubapi.com" },
  { key: "linear", name: "Linear Issues", url: "https://api.linear.app" },
  { key: "webhook", name: "Custom HTTPS Service", url: "" },
];

function authLabel(auth: IntegrationItem["auth_type"]): string {
  switch (auth) {
    case "API_KEY":
      return "API Key";
    case "OAUTH2":
      return "OAuth 2.0";
    case "HMAC_WEBHOOK":
      return "Webhook Secret";
    case "MTLS":
      return "Mutual TLS";
    default:
      return "No Auth";
  }
}

export default function IntegrationsPage() {
  const { activeWorkspace } = useWorkspace();
  const { isOnline } = usePwa();

  const [items, setItems] = useState<IntegrationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [latencyById, setLatencyById] = useState<Record<string, number>>({});
  const [disconnectWarning, setDisconnectWarning] = useState<{
    integrationId: string;
    message: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Form state
  const [providerKey, setProviderKey] = useState("stripe");
  const [displayName, setDisplayName] = useState("Stripe Billing");
  const [baseUrl, setBaseUrl] = useState("https://api.stripe.com");
  const [authType, setAuthType] = useState<IntegrationItem["auth_type"]>("API_KEY");
  const [secretValue, setSecretValue] = useState("");

  const isAdmin =
    activeWorkspace?.role === "OWNER" || activeWorkspace?.role === "ADMIN";

  const loadIntegrations = useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/integrations`);
      const data = await res.json();
      if (res.ok) {
        setItems((data.items ?? []) as IntegrationItem[]);
        setErrorMsg("");
      } else {
        setErrorMsg(extractApiError(data, "Could not load connected integrations.").message);
      }
    } catch {
      setErrorMsg("Network interrupted while loading integrations.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadIntegrations();
    }, 0);
    return () => clearTimeout(t);
  }, [loadIntegrations, isOnline]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !isOnline) return;
    setCreating(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/integrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerKey: providerKey.trim(),
          displayName: displayName.trim(),
          baseUrl: baseUrl.trim() || undefined,
          authType,
          secretValue: secretValue.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not connect integration.").message);
      } else {
        setSecretValue("");
        setSuccessMsg(
          `Connected "${data.item?.display_name ?? displayName}". Credentials are protected server-side and masked to ${data.item?.masked_hint ?? "••••"}.`
        );
        await loadIntegrations();
      }
    } catch {
      setErrorMsg("Network interrupted while connecting integration.");
    } finally {
      setCreating(false);
    }
  };

  const handleTestConnection = async (integrationId: string) => {
    if (!activeWorkspace || !isOnline) return;
    setBusyId(integrationId);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/integrations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ integrationId, action: "test_connection" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Connection health check failed.").message);
      } else {
        setLatencyById((prev) => ({ ...prev, [integrationId]: data.latency_ms ?? 1 }));
        if (data.reachable === false) {
          setErrorMsg(
            `Endpoint check failed (${data.latency_ms ?? 0}ms). Integration marked Degraded — retry or disconnect below.`
          );
        } else {
          setSuccessMsg(`Connection healthy (${data.latency_ms ?? 1}ms response).`);
        }
        await loadIntegrations();
      }
    } catch {
      setErrorMsg("Network interrupted during connection test.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnect = async (integrationId: string, forceConfirm = false) => {
    if (!activeWorkspace || !isOnline) return;
    setBusyId(integrationId);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/integrations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ integrationId, action: "disconnect", forceConfirm }),
      });
      const data = await res.json();
      const apiErr = extractApiError(data, "Could not disconnect integration.");
      if (res.status === 409 && apiErr.code === "ACTIVE_WORKFLOWS_DEPENDENT") {
        setDisconnectWarning({
          integrationId,
          message:
            apiErr.message ||
            "Active workflows are currently running in this workspace. Confirm disconnect to proceed.",
        });
      } else if (!res.ok) {
        setErrorMsg(apiErr.message);
      } else {
        setDisconnectWarning(null);
        setSuccessMsg("Integration disconnected and credential access revoked.");
        await loadIntegrations();
      }
    } catch {
      setErrorMsg("Network interrupted while disconnecting integration.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* FULL-BLEED STICKY HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
            Encrypted Bridges · {activeWorkspace?.name ?? "Workspace"}
          </div>
          <h1
            className="text-xl sm:text-2xl font-medium tracking-tight text-white mt-0.5"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Connected{" "}
            <span
              className="italic font-normal text-white/90"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              integrations
            </span>
          </h1>
        </div>

        <button
          type="button"
          aria-label="Refresh integrations"
          onClick={() => void loadIntegrations()}
          className="liquid-glass rounded-full min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
        >
          <RefreshCw size={14} />
        </button>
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

      {/* EDGE-TO-EDGE FULL-SCREEN SPLIT */}
      <div className="flex-1 w-full grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT 7 COLS: CONNECTED APPS */}
        <section className="xl:col-span-7 border-b xl:border-b-0 xl:border-r border-white/[0.08]">
          {loading ? (
            <div className="p-8 flex items-center gap-2.5 text-xs text-white/50">
              <Loader2 size={15} className="animate-spin" /> Loading integrations...
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white/[0.05] flex items-center justify-center text-white/60">
                <Plug size={18} />
              </div>
              <div className="text-sm font-medium text-white">No apps connected yet</div>
              <p className="text-xs text-white/55 max-w-md leading-relaxed">
                Connect billing, messaging, CRM, or custom HTTPS services on the right. RELAY
                isolates credentials per workspace and never exposes raw keys to browsers or AI
                agents.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {items.map((item) => {
                const isActive = item.status === "ACTIVE";
                const isDegraded = item.status === "DEGRADED";
                const canOperate = isActive || isDegraded;
                const warn =
                  disconnectWarning?.integrationId === item.integration_id
                    ? disconnectWarning
                    : null;
                const latency = latencyById[item.integration_id];

                return (
                  <div key={item.integration_id} className="px-5 sm:px-8 py-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                          <Plug size={17} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">
                            {item.display_name}
                          </div>
                          <div className="text-xs text-white/50 mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="font-mono">{item.provider_key}</span>
                            <span>·</span>
                            <span>{authLabel(item.auth_type)}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-mono text-white/70">
                              <KeyRound size={11} /> {item.masked_hint || "••••"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full border ${
                          isActive
                            ? "border-emerald-400/35 bg-emerald-400/12 text-emerald-200"
                            : isDegraded
                            ? "border-amber-300/35 bg-amber-400/12 text-amber-200"
                            : "border-white/15 bg-white/[0.04] text-white/50"
                        }`}
                      >
                        {isActive ? (
                          <CheckCircle2 size={12} />
                        ) : isDegraded ? (
                          <AlertTriangle size={12} />
                        ) : (
                          <Unplug size={12} />
                        )}
                        {isActive ? "Connected" : isDegraded ? "Degraded" : "Disconnected"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-white/50">
                      {item.base_url && (
                        <span className="inline-flex items-center gap-1.5 font-mono break-all">
                          <Globe size={12} className="shrink-0" /> {item.base_url}
                        </span>
                      )}
                      {item.last_health_check_at && (
                        <span className="inline-flex items-center gap-1.5">
                          <Activity size={12} />
                          Checked {new Date(item.last_health_check_at).toLocaleTimeString()}
                          {latency ? ` · ${latency}ms` : ""}
                        </span>
                      )}
                    </div>

                    {/* Active-Workflow Disconnect Guard */}
                    {warn && (
                      <div className="p-4 rounded-xl border border-amber-300/35 bg-amber-400/10 space-y-3">
                        <div className="text-xs text-amber-100 flex items-start gap-2">
                          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                          <span>{warn.message}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDisconnectWarning(null)}
                            className="liquid-glass rounded-full min-h-[36px] px-4 text-xs text-white cursor-pointer"
                          >
                            Keep Connected
                          </button>
                          <button
                            type="button"
                            disabled={!isOnline || busyId === item.integration_id}
                            onClick={() => void handleDisconnect(item.integration_id, true)}
                            className="bg-red-500 text-white rounded-full min-h-[36px] px-4 text-xs font-medium disabled:opacity-40 cursor-pointer"
                          >
                            Confirm Disconnect Anyway
                          </button>
                        </div>
                      </div>
                    )}

                    {isAdmin && canOperate && !warn && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={!isOnline || busyId === item.integration_id}
                          onClick={() => void handleTestConnection(item.integration_id)}
                          className="liquid-glass rounded-full min-h-[38px] px-4 text-xs text-white inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          {busyId === item.integration_id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Activity size={13} />
                          )}
                          Test Connection
                        </button>
                        <button
                          type="button"
                          disabled={!isOnline || busyId === item.integration_id}
                          onClick={() => void handleDisconnect(item.integration_id, false)}
                          className="liquid-glass rounded-full min-h-[38px] px-4 text-xs text-red-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          <Unplug size={13} /> Disconnect
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT 5 COLS: CONNECT NEW APP */}
        <aside className="xl:col-span-5 bg-white/[0.015] px-5 sm:px-8 py-6">
          <form onSubmit={handleConnect} className="space-y-5">
            <div>
              <h2
                className="text-base font-medium text-white"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Connect an External App
              </h2>
              <p className="text-xs text-white/50 mt-1">
                Store encrypted API credentials safely per workspace with automatic circuit-breaker
                protection.
              </p>
            </div>

            {/* Quick Provider Presets */}
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.15em] text-white/40 mb-2">
                Quick Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PROVIDER_PRESETS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      setProviderKey(p.key);
                      setDisplayName(p.name);
                      setBaseUrl(p.url);
                    }}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                      providerKey === p.key
                        ? "bg-white text-black border-white font-medium"
                        : "bg-white/[0.02] text-white/65 border-white/[0.12] hover:border-white/30"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="int-display"
                  className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="int-display"
                  type="text"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white focus:outline-none focus:border-white/45"
                />
              </div>

              <div>
                <label
                  htmlFor="int-key"
                  className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
                >
                  Provider Key
                </label>
                <input
                  id="int-key"
                  type="text"
                  required
                  minLength={2}
                  value={providerKey}
                  onChange={(e) => setProviderKey(e.target.value)}
                  className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm font-mono text-white focus:outline-none focus:border-white/45"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="int-url"
                className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
              >
                HTTPS Base URL
              </label>
              <input
                id="int-url"
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.example.com"
                className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
              />
            </div>

            <div>
              <label
                htmlFor="int-auth"
                className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
              >
                Authentication Method
              </label>
              <select
                id="int-auth"
                value={authType}
                onChange={(e) => setAuthType(e.target.value as IntegrationItem["auth_type"])}
                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-3 text-base sm:text-xs text-white focus:outline-none focus:border-white/45"
              >
                <option value="API_KEY" className="bg-black text-white">
                  API Key
                </option>
                <option value="OAUTH2" className="bg-black text-white">
                  OAuth 2.0
                </option>
                <option value="HMAC_WEBHOOK" className="bg-black text-white">
                  Webhook Secret
                </option>
                <option value="MTLS" className="bg-black text-white">
                  Mutual TLS
                </option>
                <option value="NONE" className="bg-black text-white">
                  None
                </option>
              </select>
            </div>

            {authType !== "NONE" && (
              <div>
                <label
                  htmlFor="int-secret"
                  className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45 mb-1.5"
                >
                  API Key or Secret
                </label>
                <input
                  id="int-secret"
                  type="password"
                  autoComplete="new-password"
                  value={secretValue}
                  onChange={(e) => setSecretValue(e.target.value)}
                  placeholder="Paste credential (masked immediately after saving)"
                  className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
                />
              </div>
            )}

            <div className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs text-white/60 flex items-start gap-2.5">
              <ShieldCheck size={15} className="shrink-0 mt-0.5 text-white/80" />
              <span>
                Write-only secret isolation: credentials are encrypted per workspace and never
                returned to browsers, activity logs, or AI agents.
              </span>
            </div>

            <button
              type="submit"
              disabled={!isOnline || !isAdmin || creating || displayName.trim().length < 2}
              className="w-full bg-white text-black rounded-full min-h-[46px] px-6 text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              {isAdmin ? "Connect Integration" : "Admin Role Required"}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
