"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { extractApiError } from "@/lib/api/client-error";

interface NotificationRow {
  notification_id: string;
  workspace_id: string;
  category: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  title: string;
  summary_safe: string;
  deep_link_path: string | null;
  read_at: string | null;
  created_at: string;
}

const FILTERS = ["ALL", "UNREAD", "CRITICAL", "WARNING", "INFO"] as const;

function severityMeta(severity: NotificationRow["severity"]) {
  if (severity === "CRITICAL") {
    return {
      label: "Critical",
      classes: "border-red-400/40 bg-red-500/15 text-red-200",
      Icon: AlertOctagon,
    };
  }
  if (severity === "WARNING") {
    return {
      label: "Attention",
      classes: "border-amber-300/40 bg-amber-400/12 text-amber-200",
      Icon: AlertTriangle,
    };
  }
  return {
    label: "Update",
    classes: "border-white/20 bg-white/[0.05] text-white/75",
    Icon: Info,
  };
}

export default function NotificationsPage() {
  const { refreshBadges } = useWorkspace();
  const { isOnline } = usePwa();

  const [items, setItems] = useState<NotificationRow[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const loadNotifications = useCallback(async () => {
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/v1/notifications");
      const data = await res.json();
      if (res.ok) {
        setItems((data.items ?? []) as NotificationRow[]);
        setErrorMsg("");
      } else {
        setErrorMsg(extractApiError(data, "Could not load alerts.").message);
      }
    } catch {
      setErrorMsg("Network interrupted while loading alerts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => clearTimeout(t);
  }, [loadNotifications, isOnline]);

  const unreadCount = useMemo(() => items.filter((i) => !i.read_at).length, [items]);

  const filtered = useMemo(() => {
    if (filter === "ALL") return items;
    if (filter === "UNREAD") return items.filter((i) => !i.read_at);
    return items.filter((i) => i.severity === filter);
  }, [items, filter]);

  const markRead = async (notificationId: string) => {
    if (!isOnline) return;
    const snapshot = items;
    setItems((prev) =>
      prev.map((n) =>
        n.notification_id === notificationId
          ? { ...n, read_at: new Date().toISOString() }
          : n
      )
    );
    try {
      const res = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setItems(snapshot);
        setErrorMsg(extractApiError(data, "Could not update alert status.").message);
        return;
      }
      await refreshBadges();
    } catch {
      setItems(snapshot);
      setErrorMsg("Network interrupted while marking alert read.");
    }
  };

  const markAllRead = async () => {
    if (!isOnline || unreadCount === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        const now = new Date().toISOString();
        setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
        await refreshBadges();
      } else {
        const data = await res.json().catch(() => null);
        setErrorMsg(extractApiError(data, "Could not mark all alerts read.").message);
      }
    } catch {
      setErrorMsg("Could not mark all alerts read.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* FULL-BLEED STICKY HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
            Operational Alerts · {unreadCount} Unread
          </div>
          <h1
            className="text-xl sm:text-2xl font-medium tracking-tight text-white mt-0.5"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Alert{" "}
            <span
              className="italic font-normal text-white/90"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              inbox
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isOnline || busy || unreadCount === 0}
            onClick={() => void markAllRead()}
            className="liquid-glass rounded-full min-h-[40px] px-4 text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCheck size={14} />}
            Mark all read
          </button>
          <button
            type="button"
            aria-label="Refresh alerts"
            onClick={() => void loadNotifications()}
            className="liquid-glass rounded-full min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </header>

      {/* FILTER BAR */}
      <div className="w-full px-5 sm:px-8 lg:px-10 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`min-h-[34px] px-3.5 rounded-full text-xs border transition-colors cursor-pointer ${
              filter === f
                ? "bg-white text-black border-white font-medium"
                : "bg-white/[0.02] text-white/65 border-white/[0.1] hover:border-white/30"
            }`}
          >
            {f === "ALL"
              ? "All"
              : f === "UNREAD"
              ? `Unread (${unreadCount})`
              : f === "CRITICAL"
              ? "Critical"
              : f === "WARNING"
              ? "Attention"
              : "Updates"}
          </button>
        ))}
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

      {/* EDGE-TO-EDGE FULL-WIDTH LIST */}
      <section className="flex-1 w-full">
        {loading ? (
          <div className="p-8 flex items-center gap-2.5 text-xs text-white/50">
            <Loader2 size={15} className="animate-spin" /> Loading alerts...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-white/[0.05] flex items-center justify-center text-white/60">
              <Bell size={18} />
            </div>
            <div className="text-sm font-medium text-white">No alerts to show</div>
            <p className="text-xs text-white/50 max-w-md">
              Approval requests, recovery alerts, and completed workflow summaries appear here in
              real time without exposing sensitive data.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.08]">
            {filtered.map((item) => {
              const sev = severityMeta(item.severity);
              const SIcon = sev.Icon;
              const unread = !item.read_at;

              return (
                <div
                  key={item.notification_id}
                  className={`px-5 sm:px-8 lg:px-10 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                    unread ? "bg-white/[0.03]" : "bg-transparent"
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {unread && (
                        <span
                          className="w-2 h-2 rounded-full bg-white shrink-0"
                          aria-label="Unread"
                        />
                      )}
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${sev.classes}`}
                      >
                        <SIcon size={11} /> {sev.label}
                      </span>
                      <span className="text-[11px] font-mono text-white/40">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="text-sm font-medium text-white">{item.title}</div>
                    <p className="text-xs text-white/65 leading-relaxed max-w-2xl">
                      {item.summary_safe}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {unread && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => void markRead(item.notification_id)}
                        className="liquid-glass rounded-full min-h-[40px] px-4 text-xs text-white/80 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                      >
                        <Check size={13} /> Mark read
                      </button>
                    )}

                    {item.deep_link_path && (
                      <Link
                        href={item.deep_link_path}
                        onClick={() => {
                          if (unread) void markRead(item.notification_id);
                        }}
                        className="bg-white text-black rounded-full min-h-[40px] px-4 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/90"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        Open <ArrowUpRight size={13} />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
