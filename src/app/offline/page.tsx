"use client";

import { useEffect, useState } from "react";
import { FileText, RefreshCw, WifiOff } from "lucide-react";
import {
  listLocalWorkflowDrafts,
  readCachedWorkflowSummaries,
  type CachedWorkflowSummary,
  type LocalWorkflowDraft,
} from "@/lib/pwa/offline-store";

export default function OfflinePage() {
  const [summaries, setSummaries] = useState<CachedWorkflowSummary[]>([]);
  const [drafts, setDrafts] = useState<LocalWorkflowDraft[]>([]);

  useEffect(() => {
    void Promise.all([readCachedWorkflowSummaries(), listLocalWorkflowDrafts()]).then(
      ([s, d]) => {
        setSummaries(s);
        setDrafts(d);
      }
    );
  }, []);

  return (
    <div
      className="min-h-screen w-full bg-black text-white flex flex-col justify-between"
      style={{ fontFamily: "'Barlow', sans-serif" }}
    >
      <header className="px-6 sm:px-10 py-6 border-b border-white/[0.1] flex items-center justify-between">
        <span
          className="text-[17px] font-semibold tracking-tight"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-80">TM</sup>
        </span>
        <span className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-amber-200 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/30">
          <WifiOff size={12} /> Offline Mode
        </span>
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        <section className="lg:col-span-5 p-6 sm:p-12 border-b lg:border-b-0 lg:border-r border-white/[0.1] flex flex-col justify-center">
          <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45 mb-3">
            Connection Interrupted
          </span>
          <h1
            className="text-3xl sm:text-5xl font-normal tracking-[-0.02em] leading-[1.1]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            You&apos;re offline.{" "}
            <span className="font-serif italic text-white/65 block">
              Saved summaries remain readable.
            </span>
          </h1>
          <p className="text-sm text-white/55 mt-4 leading-relaxed max-w-md">
            Authoritative actions—approvals, workflow launches, and recovery decisions—require a
            live connection so nothing executes on stale state.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="bg-white text-black text-sm font-medium rounded-full px-6 py-3 inline-flex items-center gap-2 cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              <RefreshCw size={14} /> Try reconnecting
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 p-6 sm:p-12 bg-white/[0.015] space-y-10">
          <div>
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-white/[0.08]">
              <h2
                className="text-sm font-medium uppercase tracking-[0.14em] text-white/75"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Last Synced Summaries (Read-Only)
              </h2>
              <span className="text-[11px] font-mono text-white/45">
                {summaries.length} cached
              </span>
            </div>

            {summaries.length === 0 ? (
              <p className="text-sm text-white/50">
                No workflow summaries have been synced to this device yet. Reconnect to load your
                active workspace.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08]">
                {summaries.map((wf) => (
                  <div
                    key={wf.workflow_id}
                    className="py-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div
                        className="text-sm font-medium text-white truncate"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        {wf.name}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {wf.completed_task_count}/{wf.task_count} steps completed · Synced{" "}
                        {new Date(wf.synced_at).toLocaleTimeString()}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-white/[0.07] text-white/75 shrink-0">
                      {wf.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {drafts.length > 0 && (
            <div>
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-white/[0.08]">
                <h2
                  className="text-sm font-medium uppercase tracking-[0.14em] text-white/75 inline-flex items-center gap-2"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  <FileText size={14} /> Saved Local Drafts (Unconfirmed)
                </h2>
                <span className="text-[11px] font-mono text-amber-200/80">
                  {drafts.length} on device
                </span>
              </div>
              <div className="divide-y divide-white/[0.08]">
                {drafts.map((d) => (
                  <div
                    key={d.local_draft_id}
                    className="py-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div
                        className="text-sm font-medium text-white truncate"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        {d.name}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5 truncate">
                        {d.tasks?.length ? `${d.tasks.length} steps · ` : ""}
                        Saved locally {new Date(d.saved_at).toLocaleTimeString()} — reconnect to
                        sync
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-amber-400/12 border border-amber-300/30 text-amber-200 shrink-0">
                      LOCAL ONLY
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
