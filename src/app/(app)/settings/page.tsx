"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  HardDrive,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  clearAllRelayLocalData,
  listLocalWorkflowDrafts,
  readCachedWorkflowSummaries,
} from "@/lib/pwa/offline-store";
import {
  detectInjectedSolanaProvider,
  uint8ToBase64,
} from "@/lib/solana/browser-wallet";
import { extractApiError } from "@/lib/api/client-error";

interface LinkedSigningKey {
  wallet_id: string;
  solana_pubkey: string;
  wallet_label: string;
  cluster: string;
  verified_at: string;
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => undefined;
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getIsStandalone(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(display-mode: standalone)").matches;
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, workspaces, activeWorkspace, setActiveWorkspaceId } = useWorkspace();
  const { isOnline, canInstall, updateAvailable, promptInstall, applyUpdate } = usePwa();
  const isStandalone = useSyncExternalStore(subscribeStandalone, getIsStandalone, () => false);

  const [cachedSummaryCount, setCachedSummaryCount] = useState(0);
  const [localDraftCount, setLocalDraftCount] = useState(0);
  const [clearingStorage, setClearingStorage] = useState(false);

  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);
  const [linkedKeys, setLinkedKeys] = useState<LinkedSigningKey[]>([]);
  const [linkingKey, setLinkingKey] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const refreshLocalCounts = useCallback(async () => {
    const [summaries, drafts] = await Promise.all([
      readCachedWorkflowSummaries(),
      listLocalWorkflowDrafts(),
    ]);
    setCachedSummaryCount(summaries.length);
    setLocalDraftCount(drafts.length);
    if (navigator.onLine) {
      try {
        const wRes = await fetch("/api/v1/auth/wallet");
        if (wRes.ok) {
          const wData = (await wRes.json()) as { items?: LinkedSigningKey[] };
          setLinkedKeys(wData.items ?? []);
        }
      } catch {
        // Offline or transient
      }
    }
  }, []);

  const handleLinkSigningKey = async () => {
    if (!isOnline) return;
    setErrorMsg("");
    setNotice("");
    const detected = detectInjectedSolanaProvider();
    if (!detected) {
      setErrorMsg(
        "No browser signing extension (Phantom, Solflare, or Backpack) was detected on this device. Standard workflows continue working without one."
      );
      return;
    }

    setLinkingKey(true);
    try {
      const conn = await detected.provider.connect();
      // Compatible with Phantom (returns { publicKey }) AND Solflare (returns boolean, populates provider.publicKey)
      const resolvedKey =
        (conn && typeof conn === "object" && "publicKey" in conn ? conn.publicKey : null) ??
        detected.provider.publicKey;
      if (!resolvedKey) {
        setErrorMsg("Signing extension connected without returning a public key.");
        return;
      }
      const pubkey = resolvedKey.toBase58();
      const chRes = await fetch("/api/v1/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "challenge", solanaPubkey: pubkey, cluster: "devnet" }),
      });
      const chData = (await chRes.json()) as {
        nonce?: string;
        message?: string;
      };
      if (!chRes.ok || !chData.nonce || !chData.message) {
        setErrorMsg(
          extractApiError(chData, "Could not initiate ownership verification challenge.").message
        );
        return;
      }

      const rawSig = await detected.provider.signMessage(
        new TextEncoder().encode(chData.message),
        "utf8"
      );
      const sigBytes = rawSig instanceof Uint8Array ? rawSig : rawSig.signature;

      const verRes = await fetch("/api/v1/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          solanaPubkey: pubkey,
          nonce: chData.nonce,
          signatureBase64: uint8ToBase64(sigBytes),
          walletLabel: detected.label,
          cluster: "devnet",
        }),
      });
      const verData = await verRes.json();
      if (!verRes.ok) {
        setErrorMsg(
          extractApiError(verData, "Ownership signature could not be verified.").message
        );
        return;
      }

      setNotice(`Linked ${detected.label} signing key (${pubkey.slice(0, 6)}...${pubkey.slice(-4)}).`);
      await refreshLocalCounts();
    } catch {
      setErrorMsg("Signing request was cancelled or interrupted.");
    } finally {
      setLinkingKey(false);
    }
  };

  const handleRemoveSigningKey = async (walletId: string) => {
    if (!isOnline) return;
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/auth/wallet?walletId=${encodeURIComponent(walletId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not disconnect signing key.").message);
        return;
      }
      setNotice("Disconnected signing key from your profile.");
      await refreshLocalCounts();
    } catch {
      setErrorMsg("Network interrupted while disconnecting signing key.");
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void refreshLocalCounts();
    }, 0);
    return () => clearTimeout(t);
  }, [refreshLocalCounts]);

  const handleClearLocalData = async () => {
    setClearingStorage(true);
    setNotice("");
    setErrorMsg("");
    await clearAllRelayLocalData();
    await refreshLocalCounts();
    setClearingStorage(false);
    setNotice("Cleared all cached workflow summaries and local drafts on this device.");
  };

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

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || newWorkspaceName.trim().length < 2) return;
    setCreatingWs(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/v1/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newWorkspaceName.trim(),
          type: "TEAM",
          display_name: user.display_name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not create workspace.").message);
      } else {
        setNewWorkspaceName("");
        setNotice("New isolated workspace created. Refreshing workspace list...");
        router.refresh();
      }
    } catch {
      setErrorMsg("Network interrupted while creating workspace.");
    } finally {
      setCreatingWs(false);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* FULL-BLEED STICKY HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
            Preferences &amp; Device Hygiene · {activeWorkspace?.name ?? "Workspace"}
          </div>
          <h1
            className="text-xl sm:text-2xl font-medium tracking-tight text-white mt-0.5"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Workspace &amp;{" "}
            <span
              className="italic font-normal text-white/90"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              device settings
            </span>
          </h1>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="liquid-glass rounded-full min-h-[40px] px-4 text-xs text-white/85 hover:text-white inline-flex items-center gap-2 cursor-pointer"
        >
          <LogOut size={14} /> Sign Out &amp; Purge Device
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

      {notice && (
        <div className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-emerald-400/25 bg-emerald-400/10 text-xs text-emerald-100 flex items-center gap-2">
          <CheckCircle2 size={14} className="shrink-0" />
          {notice}
        </div>
      )}

      {/* EDGE-TO-EDGE FULL-SCREEN SPLIT */}
      <div className="flex-1 w-full grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT 6 COLS: ACCOUNT, WORKSPACES & PRIVACY */}
        <section className="xl:col-span-6 border-b xl:border-b-0 xl:border-r border-white/[0.08] divide-y divide-white/[0.08]">
          {/* Account & Security */}
          <div className="px-5 sm:px-8 lg:px-10 py-7 space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <User size={15} className="text-white/70" /> Profile &amp; Session Security
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                  Name
                </div>
                <div className="text-sm font-medium text-white mt-1">{user.display_name}</div>
              </div>
              <div className="p-4 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                  Email
                </div>
                <div className="text-sm text-white/85 mt-1 truncate">{user.email}</div>
              </div>
            </div>
            <p className="text-xs text-white/55 leading-relaxed">
              Your session uses server-verified secure cookies. Signing out automatically purges
              local offline drafts and cached summaries from this browser.
            </p>
          </div>

          {/* Workspaces & Roles */}
          <div className="px-5 sm:px-8 lg:px-10 py-7 space-y-5">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <Building2 size={15} className="text-white/70" /> Workspaces &amp; Access Roles
            </div>

            <div className="space-y-2">
              {workspaces.map((ws) => {
                const isActive = ws.workspace_id === activeWorkspace?.workspace_id;
                return (
                  <button
                    key={ws.workspace_id}
                    type="button"
                    onClick={() => setActiveWorkspaceId(ws.workspace_id)}
                    className={`w-full text-left p-4 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isActive
                        ? "border-white/45 bg-white/[0.07]"
                        : "border-white/[0.08] bg-white/[0.02] hover:border-white/25"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{ws.name}</div>
                      <div className="text-[11px] font-mono text-white/45 truncate">/{ws.slug}</div>
                    </div>
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-1 rounded-full bg-white/10 text-white shrink-0">
                      {ws.role}
                    </span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleCreateWorkspace} className="pt-2 space-y-3">
              <label
                htmlFor="new-ws-name"
                className="block text-[10px] font-mono uppercase tracking-[0.15em] text-white/45"
              >
                Create Isolated Workspace
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="new-ws-name"
                  type="text"
                  minLength={2}
                  value={newWorkspaceName}
                  onChange={(e) => setNewWorkspaceName(e.target.value)}
                  placeholder="e.g., Finance Operations"
                  className="flex-1 bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
                />
                <button
                  type="submit"
                  disabled={!isOnline || creatingWs || newWorkspaceName.trim().length < 2}
                  className="bg-white text-black rounded-xl min-h-[46px] px-5 text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {creatingWs ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  Create
                </button>
              </div>
            </form>
          </div>

          {/* Privacy & Data Governance */}
          <div className="px-5 sm:px-8 lg:px-10 py-7 space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <ShieldCheck size={15} className="text-white/70" /> Privacy &amp; Data Governance
            </div>
            <ul className="space-y-2 text-xs text-white/60 leading-relaxed">
              <li>
                • <strong className="text-white/85 font-medium">Strict workspace isolation:</strong>{" "}
                Every workflow, approval, and worker is isolated at the database layer to your
                active workspace.
              </li>
              <li>
                • <strong className="text-white/85 font-medium">Zero secret exposure:</strong>{" "}
                Connected app credentials are encrypted server-side and never sent to browsers,
                offline storage, or AI models.
              </li>
              <li>
                • <strong className="text-white/85 font-medium">POPIA &amp; GDPR readiness:</strong>{" "}
                Activity logs store minimal operational records and can be exported anytime from the
                Activity Log page.
              </li>
            </ul>
          </div>
        </section>

        {/* RIGHT 6 COLS: PWA APP STATUS & DEVICE STORAGE */}
        <aside className="xl:col-span-6 bg-white/[0.015] divide-y divide-white/[0.08]">
          {/* App & Connectivity */}
          <div className="px-5 sm:px-8 lg:px-10 py-7 space-y-5">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <Smartphone size={15} className="text-white/70" /> Installable App &amp; Connectivity
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-white/[0.08] bg-black/50">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                  Connection
                </div>
                <div className="text-sm font-medium text-white mt-1.5 inline-flex items-center gap-2">
                  {isOnline ? (
                    <>
                      <Wifi size={14} className="text-emerald-300" /> Online
                    </>
                  ) : (
                    <>
                      <WifiOff size={14} className="text-amber-300" /> Offline
                    </>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl border border-white/[0.08] bg-black/50">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                  Display Mode
                </div>
                <div className="text-sm font-medium text-white mt-1.5">
                  {isStandalone ? "Installed App" : "Browser Tab"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {canInstall && (
                <button
                  type="button"
                  onClick={promptInstall}
                  className="bg-white text-black rounded-full min-h-[44px] px-5 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  <Download size={14} /> Install RELAY App
                </button>
              )}

              {updateAvailable && (
                <button
                  type="button"
                  onClick={applyUpdate}
                  className="liquid-glass rounded-full min-h-[44px] px-5 text-xs font-medium text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw size={14} /> Reload to Apply Update
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs text-white/65 space-y-2 leading-relaxed">
              <div className="font-medium text-white">Install on Mobile (iOS &amp; Android)</div>
              <p>
                On iPhone or iPad Safari, tap the <strong className="text-white">Share</strong>{" "}
                button and choose <strong className="text-white">Add to Home Screen</strong>. On
                Android or Desktop Chrome/Edge, click{" "}
                <strong className="text-white">Install RELAY App</strong> above or use your
                browser&apos;s address bar install icon.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs text-white/65 space-y-1.5 leading-relaxed">
              <div className="font-medium text-white">Honest Offline Boundaries</div>
              <p>
                Offline mode lets you read recently synced workflow summaries and draft new ideas on
                this device. Approvals, workflow launches, and integration changes always require a
                live server connection so nothing is silently queued or duplicated.
              </p>
            </div>
          </div>

          {/* Local Device Storage */}
          <div className="px-5 sm:px-8 lg:px-10 py-7 space-y-5">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <HardDrive size={15} className="text-white/70" /> Device Storage &amp; Shared-Device
              Hygiene
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-white/[0.08] bg-black/50">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                  Cached Summaries
                </div>
                <div className="text-xl font-medium text-white mt-1">{cachedSummaryCount}</div>
              </div>
              <div className="p-4 rounded-xl border border-white/[0.08] bg-black/50">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                  Local Device Drafts
                </div>
                <div className="text-xl font-medium text-white mt-1">{localDraftCount}</div>
              </div>
            </div>

            <button
              type="button"
              disabled={clearingStorage}
              onClick={() => void handleClearLocalData()}
              className="liquid-glass rounded-full min-h-[46px] px-6 text-xs font-medium text-red-200 hover:text-white inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {clearingStorage ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Trash2 size={14} />
              )}
              Clear Local Device Data
            </button>
          </div>

          {/* Opt-In Verifiable Signing Keys */}
          <div className="px-5 sm:px-8 lg:px-10 py-7 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <KeyRound size={15} className="text-white/70" /> Verifiable Signing Keys (Optional)
              </div>
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-white/[0.06] text-white/60">
                Opt-In
              </span>
            </div>

            <p className="text-xs text-white/55 leading-relaxed">
              Standard RELAY workflows run with zero setup. Link an external signing key only if
              your organization enables verifiable workflow commitments and delegated executor
              permissions.
            </p>

            {linkedKeys.length > 0 && (
              <div className="space-y-2">
                {linkedKeys.map((k) => (
                  <div
                    key={k.wallet_id}
                    className="p-3.5 rounded-xl border border-white/[0.1] bg-black/50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white">
                        {k.wallet_label}{" "}
                        <span className="text-[10px] font-mono text-white/45 uppercase">
                          · {k.cluster}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-white/55 truncate">
                        {k.solana_pubkey}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => void handleRemoveSigningKey(k.wallet_id)}
                      className="liquid-glass rounded-full px-3.5 py-1.5 text-[11px] text-red-200 hover:text-white cursor-pointer shrink-0"
                    >
                      Unlink
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={!isOnline || linkingKey}
              onClick={() => void handleLinkSigningKey()}
              className="liquid-glass rounded-full min-h-[44px] px-5 text-xs font-medium text-white inline-flex items-center gap-2 hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {linkingKey ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
              Connect Signing Key
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
