"use client";

import { useEffect, useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import {
  AlertOctagon,
  Bot,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  UserCheck,
  Webhook,
  Zap,
} from "lucide-react";

type ScenarioId = "crash_recover" | "ambiguous_write" | "happy";
type NodeStatus =
  | "pending"
  | "running"
  | "preserved"
  | "failed"
  | "recovering"
  | "halted_safe"
  | "completed";

interface SimNode {
  id: string;
  key: string;
  title: string;
  executor: string;
  sideEffect: "NONE" | "IDEMPOTENT" | "NON_IDEMPOTENT";
  status: NodeStatus;
  fencingToken: number;
  note: string;
}

interface TelemetryEvent {
  id: string;
  ts: string;
  level: "INFO" | "WARN" | "ERR" | "OK";
  event: string;
  detail: string;
}

const INITIAL_NODES: SimNode[] = [
  {
    id: "T1",
    key: "gather_research",
    title: "Gather Market Data",
    executor: "HTTP Data Connector",
    sideEffect: "IDEMPOTENT",
    status: "pending",
    fencingToken: 0,
    note: "Awaiting activation",
  },
  {
    id: "T2",
    key: "normalize_schema",
    title: "Normalize Dataset",
    executor: "Deterministic Worker",
    sideEffect: "NONE",
    status: "pending",
    fencingToken: 0,
    note: "Depends on T1",
  },
  {
    id: "T3",
    key: "draft_report",
    title: "Generate Brief",
    executor: "AI Agent A (Primary)",
    sideEffect: "NONE",
    status: "pending",
    fencingToken: 0,
    note: "Depends on T2",
  },
  {
    id: "T4",
    key: "human_signoff",
    title: "Human Sign-Off",
    executor: "Compliance Reviewer",
    sideEffect: "NONE",
    status: "pending",
    fencingToken: 0,
    note: "Approval Checkpoint",
  },
  {
    id: "T5",
    key: "publish_cms",
    title: "Publish & Notify",
    executor: "External CMS API",
    sideEffect: "NON_IDEMPOTENT",
    status: "pending",
    fencingToken: 0,
    note: "External Write Guard",
  },
];

const NODE_ICONS = [Database, Zap, Bot, UserCheck, Webhook];

export function FailureRecoverySimulator() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const [scenario, setScenario] = useState<ScenarioId>("crash_recover");
  const [nodes, setNodes] = useState<SimNode[]>(INITIAL_NODES);
  const [events, setEvents] = useState<TelemetryEvent[]>([
    {
      id: "init",
      ts: "00:00.00",
      level: "INFO",
      event: "workflow.ready",
      detail: "Execution graph verified cycle-free • Choose a scenario to watch live recovery.",
    },
  ]);
  const [isRunning, setIsRunning] = useState(false);
  const [awaitingManualResolve, setAwaitingManualResolve] = useState(false);
  const [workflowBadge, setWorkflowBadge] = useState("READY");

  const clearTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".sim-reveal", {
          y: 34,
          opacity: 0,
          duration: 0.75,
          stagger: 0.1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef }
  );

  const pulseNode = (id: string, shake = false) => {
    const el = sectionRef.current?.querySelector(`[data-node="${id}"]`);
    if (!el) return;
    if (shake) {
      gsap.fromTo(el, { x: -6 }, { x: 0, duration: 0.45, ease: "elastic.out(1.2, 0.25)" });
    } else {
      gsap.fromTo(el, { scale: 0.97 }, { scale: 1, duration: 0.35, ease: "back.out(1.8)" });
    }
  };

  const pushEvent = (level: TelemetryEvent["level"], event: string, detail: string, ts: string) => {
    setEvents((prev) => [
      { id: `${Date.now()}-${Math.random()}`, ts, level, event, detail },
      ...prev.slice(0, 7),
    ]);
  };

  const updateNode = (id: string, patch: Partial<SimNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const schedule = (ms: number, fn: () => void) => {
    const t = setTimeout(fn, ms);
    timersRef.current.push(t);
  };

  const runScenario = (mode: ScenarioId) => {
    clearTimers();
    setScenario(mode);
    setNodes(INITIAL_NODES);
    setIsRunning(true);
    setAwaitingManualResolve(false);
    setWorkflowBadge("ACTIVE");
    setEvents([
      {
        id: "start",
        ts: "00:00.01",
        level: "INFO",
        event: "workflow.activated",
        detail: `Human plan approval recorded • Starting simulation=${mode}`,
      },
    ]);

    schedule(250, () => {
      updateNode("T1", { status: "running", fencingToken: 1, note: "Lease acquired • 30s TTL" });
      pulseNode("T1");
      pushEvent("INFO", "task.assigned", "T1 claimed atomically (lease_epoch=1)", "00:00.25");
    });

    schedule(950, () => {
      updateNode("T1", { status: "completed", note: "Schema Gate 1 PASSED • Artifact stored" });
      pulseNode("T1");
      pushEvent("OK", "task.completed", "T1 verified & locked • Unlocking T2", "00:00.95");
      updateNode("T2", { status: "running", fencingToken: 1, note: "Validating 1,420 records..." });
      pulseNode("T2");
    });

    schedule(1750, () => {
      updateNode("T2", { status: "completed", note: "Deterministic assertions PASSED" });
      pulseNode("T2");
      pushEvent("OK", "task.completed", "T2 verified & locked • Unlocking T3", "00:01.75");
      updateNode("T3", {
        status: "running",
        fencingToken: 1,
        note: "AI Agent A drafting executive brief...",
      });
      pulseNode("T3");
    });

    if (mode === "crash_recover") {
      schedule(2650, () => {
        setWorkflowBadge("RECOVERING");
        updateNode("T1", { status: "preserved", note: "PRESERVED • Never Re-Run" });
        updateNode("T2", { status: "preserved", note: "PRESERVED • Never Re-Run" });
        updateNode("T3", {
          status: "failed",
          note: "Agent A crashed • Lease expired (epoch=1 revoked)",
        });
        pulseNode("T3", true);
        pushEvent(
          "ERR",
          "task.lease_expired",
          "T3 missed heartbeat! T1 & T2 preserved intact without re-running.",
          "00:02.65"
        );
      });

      schedule(3750, () => {
        updateNode("T3", {
          status: "recovering",
          executor: "AI Agent B (Fallback)",
          fencingToken: 2,
          note: "Safe retry verified • Reassigned with lease epoch #2",
        });
        pulseNode("T3");
        pushEvent(
          "WARN",
          "recovery.reassigned",
          "Agent B claimed T3 (epoch=2). Any late Agent A response is rejected 409.",
          "00:03.75"
        );
      });

      schedule(4850, () => {
        setWorkflowBadge("ACTIVE");
        updateNode("T3", {
          status: "completed",
          note: "Schema + Rule Gates PASSED • Recovery succeeded",
        });
        pulseNode("T3");
        pushEvent("OK", "recovery.succeeded", "T3 verified on attempt #2 • Resuming T4", "00:04.85");
        updateNode("T4", {
          status: "running",
          fencingToken: 1,
          note: "Reviewer inspecting T3 draft...",
        });
        pulseNode("T4");
      });

      schedule(5750, () => {
        updateNode("T4", { status: "completed", note: "Approved by Compliance Lead" });
        pulseNode("T4");
        pushEvent("OK", "approval.approved", "T4 human gate passed • Unlocking T5", "00:05.75");
        updateNode("T5", {
          status: "running",
          fencingToken: 1,
          note: "Dispatching CMS API (Idempotency-Key attached)",
        });
        pulseNode("T5");
      });

      schedule(6600, () => {
        setWorkflowBadge("COMPLETED");
        updateNode("T5", { status: "completed", note: "HTTP 200 • Published with zero duplicates" });
        pulseNode("T5");
        pushEvent(
          "OK",
          "workflow.completed",
          "All 5 tasks verified • T1 & T2 executed strictly once.",
          "00:06.60"
        );
        setIsRunning(false);
      });
    } else if (mode === "ambiguous_write") {
      schedule(2500, () => {
        updateNode("T3", { status: "completed", note: "Verified independently (Gate 1+2)" });
        pulseNode("T3");
        updateNode("T4", { status: "running", fencingToken: 1, note: "Human reviewing draft..." });
        pulseNode("T4");
      });

      schedule(3250, () => {
        updateNode("T4", { status: "completed", note: "Approved by Ops Lead" });
        pulseNode("T4");
        updateNode("T5", {
          status: "running",
          fencingToken: 1,
          note: "POST /cms/publish (NON_IDEMPOTENT)...",
        });
        pulseNode("T5");
        pushEvent("INFO", "task.running", "T5 dispatching external write via Secret Proxy", "00:03.25");
      });

      schedule(4250, () => {
        setWorkflowBadge("PAUSED • SAFE GUARD");
        updateNode("T1", { status: "preserved", note: "PRESERVED" });
        updateNode("T2", { status: "preserved", note: "PRESERVED" });
        updateNode("T3", { status: "preserved", note: "PRESERVED" });
        updateNode("T4", { status: "preserved", note: "PRESERVED" });
        updateNode("T5", {
          status: "halted_safe",
          note: "Timeout after send • Auto-retry BLOCKED",
        });
        pulseNode("T5", true);
        pushEvent(
          "ERR",
          "task.ambiguous_side_effect",
          "T5 timed out after external write. Blind auto-retry BLOCKED to prevent duplicate publish.",
          "00:04.25"
        );
        setAwaitingManualResolve(true);
        setIsRunning(false);
      });
    } else {
      schedule(2450, () => {
        updateNode("T3", { status: "completed", note: "Schema + Deterministic rules PASSED" });
        pulseNode("T3");
        updateNode("T4", { status: "running", fencingToken: 1, note: "Human reviewer signing..." });
        pulseNode("T4");
      });

      schedule(3250, () => {
        updateNode("T4", { status: "completed", note: "Approved cleanly" });
        pulseNode("T4");
        updateNode("T5", { status: "running", fencingToken: 1, note: "Dispatching CMS webhook..." });
        pulseNode("T5");
      });

      schedule(4050, () => {
        setWorkflowBadge("COMPLETED");
        updateNode("T5", { status: "completed", note: "HTTP 200 • Audit log finalized" });
        pulseNode("T5");
        pushEvent("OK", "workflow.completed", "5/5 verified in 4.05s • 0 retries required", "00:04.05");
        setIsRunning(false);
      });
    }
  };

  const resolveAmbiguousWrite = () => {
    setAwaitingManualResolve(false);
    setWorkflowBadge("COMPLETED");
    updateNode("T5", {
      status: "completed",
      note: "Operator confirmed external state • Reconciled",
    });
    pulseNode("T5");
    pushEvent(
      "OK",
      "recovery.operator_reconciled",
      "Operator verified external CMS record exists • Zero duplicate writes created.",
      "00:05.10"
    );
  };

  const statusStyles: Record<NodeStatus, { border: string; badge: string; label: string }> = {
    pending: {
      border: "border-white/10 bg-white/[0.02]",
      badge: "bg-white/5 text-zinc-400",
      label: "PENDING",
    },
    running: {
      border: "border-orange-400/75 bg-orange-500/12 shadow-[0_0_28px_-6px_rgba(255,145,65,0.45)]",
      badge: "bg-orange-500/20 text-amber-200",
      label: "RUNNING",
    },
    preserved: {
      border:
        "border-emerald-400/65 bg-emerald-950/35 shadow-[0_0_24px_-8px_rgba(52,211,153,0.35)]",
      badge: "bg-emerald-500/20 text-emerald-300",
      label: "PRESERVED",
    },
    completed: {
      border: "border-emerald-500/45 bg-emerald-950/25",
      badge: "bg-emerald-500/20 text-emerald-300",
      label: "COMPLETED",
    },
    failed: {
      border: "border-rose-500/80 bg-rose-950/45 shadow-[0_0_30px_-6px_rgba(244,63,94,0.45)]",
      badge: "bg-rose-500/20 text-rose-300",
      label: "EXPIRED",
    },
    recovering: {
      border: "border-amber-400/80 bg-amber-950/40 shadow-[0_0_30px_-6px_rgba(250,213,62,0.35)]",
      badge: "bg-amber-400/20 text-[#FAD53E]",
      label: "RECOVERING",
    },
    halted_safe: {
      border: "border-amber-400/90 bg-amber-950/45 shadow-[0_0_30px_-6px_rgba(255,150,70,0.45)]",
      badge: "bg-amber-400/25 text-[#FAD53E]",
      label: "SAFE HALT",
    },
  };

  return (
    <section
      ref={sectionRef}
      id="recovery"
      className="relative w-full ember-section-bg text-white py-24 md:py-32 overflow-hidden border-y border-white/10"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-8 relative z-10">
        {/* Header */}
        <div className="sim-reveal flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-12">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 text-[11px] font-display uppercase tracking-widest text-orange-300 bg-orange-500/10 border border-orange-400/25 px-3.5 py-1 rounded-full">
              <RefreshCw className="w-3.5 h-3.5" /> Interactive Recovery Lab
            </span>
            <h2 className="font-display text-3xl sm:text-5xl tracking-tight text-white mt-4 leading-tight">
              A workflow shouldn&apos;t collapse when{" "}
              <span className="text-orange-300">one step fails.</span>
            </h2>
            <p className="text-zinc-400 text-base mt-4 leading-relaxed">
              Test RELAY&apos;s resilience right here. Watch verified steps stay preserved while a
              crashed agent hot-swaps—or see how RELAY blocks unsafe duplicate retries on external
              API timeouts.
            </p>
          </div>

          {/* Scenario Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => runScenario("crash_recover")}
              disabled={isRunning}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-display transition-all cursor-pointer disabled:opacity-50 ${
                scenario === "crash_recover"
                  ? "bg-white text-[#030103] hover:shadow-[0_0_24px_rgba(255,140,40,0.7)]"
                  : "bg-orange-500/15 text-white border border-orange-400/30 hover:bg-orange-500/25"
              }`}
            >
              <AlertOctagon className="w-3.5 h-3.5 text-rose-500" />
              Inject Step 3 Crash
            </button>
            <button
              type="button"
              onClick={() => runScenario("ambiguous_write")}
              disabled={isRunning}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-display transition-all cursor-pointer disabled:opacity-50 ${
                scenario === "ambiguous_write"
                  ? "bg-[#FAD53E] text-[#030103] shadow-lg"
                  : "bg-orange-500/15 text-white border border-orange-400/30 hover:bg-orange-500/25"
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Simulate API Timeout
            </button>
            <button
              type="button"
              onClick={() => runScenario("happy")}
              disabled={isRunning}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-display transition-all cursor-pointer disabled:opacity-50 ${
                scenario === "happy"
                  ? "bg-orange-400 text-[#030103] shadow-lg"
                  : "bg-orange-500/15 text-white border border-orange-400/30 hover:bg-orange-500/25"
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              Happy Path
            </button>
          </div>
        </div>

        {/* Main Interactive Stage */}
        <div className="sim-reveal rounded-3xl bg-[#0A0807]/95 border border-white/10 p-6 md:p-8 shadow-2xl">
          {/* Status Ribbon */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-zinc-500">WORKFLOW:</span>
              <span className="font-mono text-xs font-bold text-white">
                wf_q4_executive_release
              </span>
              <span
                className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                  workflowBadge.includes("COMPLETED")
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : workflowBadge.includes("RECOVERING") || workflowBadge.includes("SAFE")
                    ? "bg-amber-400/20 text-[#FAD53E] border border-amber-400/30"
                    : "bg-orange-500/20 text-orange-200 border border-orange-400/30"
                }`}
              >
                {workflowBadge}
              </span>
            </div>

            {awaitingManualResolve ? (
              <button
                type="button"
                onClick={resolveAmbiguousWrite}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white text-[#030103] text-xs font-display hover:shadow-[0_0_24px_rgba(255,140,40,0.7)] transition-all cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Confirm External CMS Write &amp; Reconcile
              </button>
            ) : (
              <div className="flex items-center gap-4 text-[11px] font-mono text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Preserves Verified Steps
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-orange-400" />
                  Blocks Duplicate Writes
                </span>
              </div>
            )}
          </div>

          {/* 5-Node Pipeline */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 relative">
            {nodes.map((node, index) => {
              const style = statusStyles[node.status];
              const Icon = NODE_ICONS[index];
              const isActiveEdge =
                node.status === "completed" ||
                node.status === "preserved" ||
                node.status === "running" ||
                node.status === "recovering";

              return (
                <div key={node.id} className="relative flex flex-col">
                  {index < nodes.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="hidden md:block absolute top-1/2 -right-4 w-4 h-6 -translate-y-1/2 z-0"
                    >
                      <svg className="w-full h-full" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M0 12 H24"
                          stroke={isActiveEdge ? "#FF9646" : "#27272A"}
                          strokeWidth="2.5"
                          className={isActiveEdge ? "animate-signal-flow" : ""}
                        />
                      </svg>
                    </div>
                  )}

                  <div
                    data-node={node.id}
                    className={`relative z-10 h-full rounded-2xl border p-4 transition-all duration-300 flex flex-col justify-between ${style.border}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-white">
                          <Icon className="w-3.5 h-3.5 text-orange-300" />
                          {node.id}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${style.badge}`}
                        >
                          {style.label}
                        </span>
                      </div>

                      <h3 className="font-display text-sm text-white leading-snug">{node.title}</h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5">{node.executor}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                      <p className="text-[11px] text-zinc-200 leading-snug min-h-[30px]">
                        {node.note}
                      </p>
                      <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                        <span>epoch: #{node.fencingToken}</span>
                        <span
                          className={
                            node.sideEffect === "NON_IDEMPOTENT"
                              ? "text-[#FAD53E]"
                              : "text-zinc-500"
                          }
                        >
                          {node.sideEffect}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Structured Telemetry Feed */}
          <div className="mt-6 rounded-2xl bg-black border border-white/10 p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-zinc-300">
                <Terminal className="w-3.5 h-3.5 text-orange-400" />
                Live Execution Telemetry (Secrets Redacted)
              </span>
              <span className="text-[10px] font-mono text-zinc-500">
                correlation_id: 0193c9d1-8c2f
              </span>
            </div>
            <div className="space-y-1.5 font-mono text-[11px] max-h-44 overflow-y-auto pr-1">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap sm:flex-nowrap items-baseline gap-2.5 py-1 border-b border-white/5 last:border-none"
                >
                  <span className="text-zinc-600 shrink-0">{ev.ts}</span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      ev.level === "OK"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : ev.level === "ERR"
                        ? "bg-rose-500/20 text-rose-300"
                        : ev.level === "WARN"
                        ? "bg-amber-400/20 text-[#FAD53E]"
                        : "bg-orange-500/15 text-orange-300"
                    }`}
                  >
                    {ev.level}
                  </span>
                  <span className="text-orange-300 shrink-0">{ev.event}</span>
                  <span className="text-zinc-300 truncate sm:whitespace-normal">{ev.detail}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
