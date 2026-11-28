"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Webhook,
  Zap,
} from "lucide-react";

type ScenarioId = "reroute" | "safe_pause" | "clean";
type StepState = "idle" | "running" | "saved" | "stalled" | "paused_safe" | "done";

interface CircuitState {
  s1: StepState;
  s2: StepState;
  s3: StepState;
  s3b: "idle" | "active" | "done";
  s4: StepState;
  s5: StepState;
  rerouteActive: boolean;
  headline: string;
}

interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
}

interface MeasuredCircuit {
  width: number;
  height: number;
  steps: RectBox[];
  backup: RectBox;
  isDesktop: boolean;
}

function measureBox(el: HTMLElement, container: DOMRect): RectBox {
  const r = el.getBoundingClientRect();
  const left = r.left - container.left;
  const right = r.right - container.left;
  const top = r.top - container.top;
  const bottom = r.bottom - container.top;
  return {
    left,
    right,
    top,
    bottom,
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
  };
}

const INITIAL_CIRCUIT: CircuitState = {
  s1: "idle",
  s2: "idle",
  s3: "idle",
  s3b: "idle",
  s4: "idle",
  s5: "idle",
  rerouteActive: false,
  headline:
    "Choose a scenario to watch how RELAY reroutes failures without restarting finished steps.",
};

export function LiveRecoveryDiagram() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const backupRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const [scenario, setScenario] = useState<ScenarioId>("reroute");
  const [circuit, setCircuit] = useState<CircuitState>(INITIAL_CIRCUIT);
  const [running, setRunning] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [geom, setGeom] = useState<MeasuredCircuit | null>(null);

  const clearTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const updateGeometry = useCallback(() => {
    const stage = stageRef.current;
    const backup = backupRef.current;
    const els = stepRefs.current;
    if (!stage || !backup || els.length < 5 || els.some((e) => !e)) return;

    const cRect = stage.getBoundingClientRect();
    if (cRect.width === 0 || cRect.height === 0) return;

    const measuredSteps = els.slice(0, 5).map((el) => measureBox(el!, cRect));
    const measuredBackup = measureBox(backup, cRect);

    setGeom({
      width: cRect.width,
      height: cRect.height,
      steps: measuredSteps,
      backup: measuredBackup,
      isDesktop: measuredSteps[1].left > measuredSteps[0].right + 4,
    });
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const raf = requestAnimationFrame(updateGeometry);
    const ro = new ResizeObserver(() => requestAnimationFrame(updateGeometry));
    ro.observe(stage);
    stepRefs.current.forEach((el) => {
      if (el) ro.observe(el);
    });
    if (backupRef.current) ro.observe(backupRef.current);

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => requestAnimationFrame(updateGeometry));
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [updateGeometry]);

  useEffect(() => {
    const raf = requestAnimationFrame(updateGeometry);
    return () => cancelAnimationFrame(raf);
  }, [circuit.s3b, updateGeometry]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".recovery-reveal", {
          y: 28,
          opacity: 0,
          duration: 0.85,
          stagger: 0.12,
          ease: "power3.out",
          onComplete: updateGeometry,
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

  const schedule = (ms: number, fn: () => void) => {
    timersRef.current.push(setTimeout(fn, ms));
  };

  const runSimulation = (mode: ScenarioId) => {
    clearTimers();
    setScenario(mode);
    setRunning(true);
    setNeedsConfirm(false);
    setCircuit({ ...INITIAL_CIRCUIT, s1: "running", headline: "Step 01 · Gathering market data..." });

    schedule(650, () => {
      setCircuit((c) => ({
        ...c,
        s1: "done",
        s2: "running",
        headline: "Step 01 saved · Step 02 checking data rules...",
      }));
    });

    schedule(1350, () => {
      setCircuit((c) => ({
        ...c,
        s2: "done",
        s3: "running",
        headline: "Step 02 saved · AI Agent A drafting brief...",
      }));
    });

    if (mode === "reroute") {
      schedule(2200, () => {
        setCircuit((c) => ({
          ...c,
          s1: "saved",
          s2: "saved",
          s3: "stalled",
          headline: "AI Agent A stalled — Steps 01 & 02 stay saved. Rerouting to Backup Agent B...",
        }));
      });

      schedule(3150, () => {
        setCircuit((c) => ({
          ...c,
          s3b: "active",
          rerouteActive: true,
          headline: "Backup Agent B took over (Attempt #2). Late replies from Agent A are ignored.",
        }));
      });

      schedule(4250, () => {
        setCircuit((c) => ({
          ...c,
          s3b: "done",
          s4: "running",
          headline: "Backup Agent B passed quality checks · Routing to Human Review...",
        }));
      });

      schedule(5100, () => {
        setCircuit((c) => ({
          ...c,
          s4: "done",
          s5: "running",
          headline: "Approved · Publishing with duplicate protection on...",
        }));
      });

      schedule(5900, () => {
        setCircuit((c) => ({
          ...c,
          s5: "done",
          headline: "Recovered & finished cleanly — Steps 01 & 02 never ran twice.",
        }));
        setRunning(false);
      });
    } else if (mode === "safe_pause") {
      schedule(2050, () => {
        setCircuit((c) => ({
          ...c,
          s3: "done",
          s4: "running",
          headline: "Step 03 checked · Human reviewing draft...",
        }));
      });

      schedule(2800, () => {
        setCircuit((c) => ({
          ...c,
          s4: "done",
          s5: "running",
          headline: "Step 05 calling Publish API (one-time action)...",
        }));
      });

      schedule(3700, () => {
        setCircuit((c) => ({
          ...c,
          s1: "saved",
          s2: "saved",
          s3: "saved",
          s4: "saved",
          s5: "paused_safe",
          headline:
            "Publish API timed out — blind auto-retry blocked so it never publishes twice.",
        }));
        setNeedsConfirm(true);
        setRunning(false);
      });
    } else {
      schedule(2050, () => {
        setCircuit((c) => ({
          ...c,
          s3: "done",
          s4: "running",
          headline: "Step 03 checked · Human approving brief...",
        }));
      });

      schedule(2800, () => {
        setCircuit((c) => ({
          ...c,
          s4: "done",
          s5: "running",
          headline: "Approved · Publishing to CMS...",
        }));
      });

      schedule(3550, () => {
        setCircuit((c) => ({
          ...c,
          s5: "done",
          headline: "All 5 steps finished cleanly with zero retries required.",
        }));
        setRunning(false);
      });
    }
  };

  const confirmSafePause = () => {
    setNeedsConfirm(false);
    setCircuit((c) => ({
      ...c,
      s5: "done",
      headline: "Team confirmed publish went live — workflow closed with zero duplicates.",
    }));
  };

  const nodeStyle = (state: StepState) => {
    switch (state) {
      case "running":
        return "border-white/55 shadow-[0_0_28px_-6px_rgba(255,255,255,0.35)]";
      case "saved":
      case "done":
        return "border-emerald-400/40";
      case "stalled":
        return "border-rose-400/60 shadow-[0_0_28px_-6px_rgba(251,113,133,0.35)]";
      case "paused_safe":
        return "border-amber-300/65 shadow-[0_0_28px_-6px_rgba(252,211,77,0.3)]";
      default:
        return "border-white/12";
    }
  };

  const badgeLabel = (state: StepState) => {
    switch (state) {
      case "running":
        return { text: "ACTIVE", cls: "bg-white/15 text-white" };
      case "saved":
        return { text: "SAVED", cls: "bg-emerald-400/15 text-emerald-300" };
      case "done":
        return { text: "DONE", cls: "bg-emerald-400/15 text-emerald-300" };
      case "stalled":
        return { text: "STALLED", cls: "bg-rose-400/20 text-rose-300" };
      case "paused_safe":
        return { text: "SAFE PAUSE", cls: "bg-amber-300/20 text-amber-200" };
      default:
        return { text: "READY", cls: "bg-white/[0.06] text-white/45" };
    }
  };

  const mainSteps: {
    id: string;
    title: string;
    role: string;
    state: StepState;
    icon: typeof Database;
  }[] = [
    { id: "01", title: "Gather Data", role: "API", state: circuit.s1, icon: Database },
    { id: "02", title: "Validate", role: "Rules", state: circuit.s2, icon: Zap },
    { id: "03", title: "Draft Brief", role: "AI Agent A", state: circuit.s3, icon: Bot },
    { id: "04", title: "Approve", role: "Human", state: circuit.s4, icon: UserCheck },
    { id: "05", title: "Publish", role: "One-Time API", state: circuit.s5, icon: Webhook },
  ];

  const mainPathLit = (idx: number) => {
    if (idx === 0) return circuit.s1 === "done" || circuit.s1 === "saved";
    if (idx === 1) return !circuit.rerouteActive && (circuit.s2 === "done" || circuit.s2 === "saved");
    if (idx === 2) return !circuit.rerouteActive && (circuit.s3 === "done" || circuit.s3 === "saved");
    if (idx === 3) return circuit.s4 === "done" || circuit.s4 === "saved";
    return false;
  };

  /* Exact Bypass Entry & Exit Bezier Curves (Desktop) */
  const bypassPaths = geom?.isDesktop
    ? (() => {
        const s2 = geom.steps[1];
        const s4 = geom.steps[3];
        const bk = geom.backup;
        const entryD = `M ${s2.cx} ${s2.bottom} C ${s2.cx} ${bk.cy}, ${
          s2.cx + (bk.left - s2.cx) * 0.35
        } ${bk.cy}, ${bk.left} ${bk.cy}`;
        const exitD = `M ${bk.right} ${bk.cy} C ${
          bk.right + (s4.cx - bk.right) * 0.65
        } ${bk.cy}, ${s4.cx} ${bk.cy}, ${s4.cx} ${s4.bottom}`;
        return { entryD, exitD, s2, s4, bk };
      })()
    : null;

  return (
    <section
      ref={sectionRef}
      id="recovery"
      className="relative py-24 md:py-32 px-6 sm:px-10 max-w-6xl mx-auto"
    >
      {/* Minimal Header + Controls */}
      <div className="recovery-reveal flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-12">
        <div>
          <span
            className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/50 block mb-3"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            02 · Fluid Self-Healing
          </span>
          <h2
            className="text-3xl sm:text-5xl font-normal tracking-[-0.02em] text-white leading-[1.1]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            When a step breaks,{" "}
            <span className="font-serif italic text-white/65 font-normal">
              the flow reroutes.
            </span>
          </h2>
        </div>

        {/* Liquid-Glass Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={running}
            onClick={() => runSimulation("reroute")}
            className={`rounded-full px-4 py-2 text-[11px] font-medium tracking-[0.1em] uppercase inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-45 ${
              scenario === "reroute"
                ? "bg-white text-black hover:shadow-[0_0_24px_rgba(255,255,255,0.28)]"
                : "liquid-glass text-white/85 hover:text-white"
            }`}
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <RefreshCw size={12} /> Crash Reroute
          </button>

          <button
            type="button"
            disabled={running}
            onClick={() => runSimulation("safe_pause")}
            className={`rounded-full px-4 py-2 text-[11px] font-medium tracking-[0.1em] uppercase inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-45 ${
              scenario === "safe_pause"
                ? "bg-white text-black hover:shadow-[0_0_24px_rgba(255,255,255,0.28)]"
                : "liquid-glass text-white/85 hover:text-white"
            }`}
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <ShieldAlert size={12} /> Timeout Pause
          </button>

          <button
            type="button"
            disabled={running}
            onClick={() => runSimulation("clean")}
            className={`rounded-full px-4 py-2 text-[11px] font-medium tracking-[0.1em] uppercase inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-45 ${
              scenario === "clean"
                ? "bg-white text-black hover:shadow-[0_0_24px_rgba(255,255,255,0.28)]"
                : "liquid-glass text-white/85 hover:text-white"
            }`}
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <Play size={12} /> Clean Run
          </button>
        </div>
      </div>

      {/* Fluid Circuit Diagram Panel */}
      <div className="recovery-reveal liquid-glass-panel rounded-[32px] p-6 sm:p-10">
        <div ref={stageRef} className="relative">
          {/* 1:1 Pixel-Exact Measured SVG Circuit (Desktop) */}
          {geom && geom.isDesktop && bypassPaths && (
            <svg
              aria-hidden="true"
              width={geom.width}
              height={geom.height}
              viewBox={`0 0 ${geom.width} ${geom.height}`}
              className="absolute inset-0 pointer-events-none z-20 overflow-visible"
            >
              <defs>
                <linearGradient id="rerouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(52,211,153,0.65)" />
                  <stop offset="50%" stopColor="rgba(255,255,255,0.95)" />
                  <stop offset="100%" stopColor="rgba(52,211,153,0.85)" />
                </linearGradient>
              </defs>

              {/* Exact Horizontal Edge-to-Edge Connectors Between Steps 01 -> 05 */}
              {[0, 1, 2, 3].map((idx) => {
                const a = geom.steps[idx];
                const b = geom.steps[idx + 1];
                const lit = mainPathLit(idx);
                const dimmedByReroute = circuit.rerouteActive && (idx === 1 || idx === 2);
                return (
                  <g key={idx}>
                    <line
                      x1={a.right}
                      y1={a.cy}
                      x2={b.left}
                      y2={b.cy}
                      stroke={
                        lit
                          ? "rgba(110,231,183,0.85)"
                          : dimmedByReroute
                          ? "rgba(251,113,133,0.25)"
                          : "rgba(255,255,255,0.18)"
                      }
                      strokeWidth={lit ? "1.8" : "1.4"}
                      strokeDasharray={dimmedByReroute ? "3 5" : undefined}
                      className={lit ? "animate-flow-dash" : ""}
                    />
                    <circle
                      cx={a.right}
                      cy={a.cy}
                      r="3"
                      fill={lit ? "#6ee7b7" : "#18181b"}
                      stroke={lit ? "#ffffff" : "rgba(255,255,255,0.35)"}
                      strokeWidth="1.1"
                    />
                    <circle
                      cx={b.left}
                      cy={b.cy}
                      r="3"
                      fill={lit ? "#6ee7b7" : "#18181b"}
                      stroke={lit ? "#ffffff" : "rgba(255,255,255,0.35)"}
                      strokeWidth="1.1"
                    />
                  </g>
                );
              })}

              {/* Bypass Entry Curve: Step 02 Bottom -> Backup Agent B Left */}
              <path
                id="bypass-entry"
                d={bypassPaths.entryD}
                fill="none"
                stroke={circuit.rerouteActive ? "url(#rerouteGrad)" : "rgba(255,255,255,0.14)"}
                strokeWidth={circuit.rerouteActive ? "2" : "1.2"}
                strokeDasharray={circuit.rerouteActive ? undefined : "4 6"}
                className={circuit.rerouteActive ? "animate-flow-dash" : ""}
              />

              {/* Bypass Exit Curve: Backup Agent B Right -> Step 04 Bottom */}
              <path
                id="bypass-exit"
                d={bypassPaths.exitD}
                fill="none"
                stroke={
                  circuit.s3b === "done"
                    ? "url(#rerouteGrad)"
                    : circuit.rerouteActive
                    ? "rgba(255,255,255,0.45)"
                    : "rgba(255,255,255,0.14)"
                }
                strokeWidth={circuit.rerouteActive ? "2" : "1.2"}
                strokeDasharray={circuit.rerouteActive ? undefined : "4 6"}
                className={circuit.rerouteActive ? "animate-flow-dash" : ""}
              />

              {/* Exact Bypass Port Anchor Dots */}
              {[
                { x: bypassPaths.s2.cx, y: bypassPaths.s2.bottom, lit: circuit.rerouteActive },
                { x: bypassPaths.bk.left, y: bypassPaths.bk.cy, lit: circuit.rerouteActive },
                { x: bypassPaths.bk.right, y: bypassPaths.bk.cy, lit: circuit.s3b === "done" },
                { x: bypassPaths.s4.cx, y: bypassPaths.s4.bottom, lit: circuit.s3b === "done" },
              ].map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.2"
                  fill={pt.lit ? "#6ee7b7" : "#18181b"}
                  stroke={pt.lit ? "#ffffff" : "rgba(255,255,255,0.35)"}
                  strokeWidth="1.1"
                />
              ))}

              {/* Animated Traveling Orbs along Bypass Curves */}
              {circuit.rerouteActive && (
                <>
                  <circle r="3.4" fill="#ffffff">
                    <animateMotion dur="1.4s" repeatCount="indefinite">
                      <mpath href="#bypass-entry" />
                    </animateMotion>
                  </circle>
                  <circle r="3.4" fill="#6ee7b7">
                    <animateMotion dur="1.4s" repeatCount="indefinite" begin="0.7s">
                      <mpath href="#bypass-exit" />
                    </animateMotion>
                  </circle>
                </>
              )}
            </svg>
          )}

          {/* Stacked Vertical Mobile Connectors */}
          {geom && !geom.isDesktop && (
            <svg
              aria-hidden="true"
              width={geom.width}
              height={geom.height}
              viewBox={`0 0 ${geom.width} ${geom.height}`}
              className="absolute inset-0 pointer-events-none z-20"
            >
              {[0, 1, 2, 3].map((idx) => {
                const a = geom.steps[idx];
                const b = geom.steps[idx + 1];
                const lit = mainPathLit(idx);
                return (
                  <g key={idx}>
                    <line
                      x1={a.cx}
                      y1={a.bottom}
                      x2={b.cx}
                      y2={b.top}
                      stroke={lit ? "rgba(110,231,183,0.8)" : "rgba(255,255,255,0.2)"}
                      strokeWidth="1.5"
                      className={lit ? "animate-flow-dash" : ""}
                    />
                    <circle
                      cx={a.cx}
                      cy={a.bottom}
                      r="3"
                      fill={lit ? "#6ee7b7" : "#18181b"}
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="1"
                    />
                    <circle
                      cx={b.cx}
                      cy={b.top}
                      r="3"
                      fill={lit ? "#6ee7b7" : "#18181b"}
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}
            </svg>
          )}

          {/* 5 Step Nodes with Generous Horizontal Gutters */}
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-5 gap-6 md:gap-7">
            {mainSteps.map((step, index) => {
              const Icon = step.icon;
              const badge = badgeLabel(step.state);
              return (
                <div
                  key={step.id}
                  ref={(el) => {
                    stepRefs.current[index] = el;
                  }}
                  className={`liquid-glass-node rounded-2xl border p-4 transition-all duration-400 ${nodeStyle(
                    step.state
                  )}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-white/60">
                      <Icon size={13} className="text-white/80" />
                      {step.id}
                    </span>
                    <span className={`text-[9px] font-mono px-2 py-0.5 rounded-full ${badge.cls}`}>
                      {badge.text}
                    </span>
                  </div>
                  <div
                    className="text-sm font-medium text-white"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {step.title}
                  </div>
                  <div className="text-[11px] text-white/45 mt-0.5">{step.role}</div>
                </div>
              );
            })}
          </div>

          {/* Curved Bypass Lane: Backup Agent B */}
          <div className="relative z-10 mt-7 md:mt-14 flex justify-center">
            <div
              ref={backupRef}
              className={`liquid-glass-node rounded-2xl border px-5 py-3.5 flex items-center gap-4 max-w-sm w-full transition-all duration-500 ${
                circuit.s3b === "active"
                  ? "border-white/55 shadow-[0_0_36px_-6px_rgba(255,255,255,0.3)]"
                  : circuit.s3b === "done"
                  ? "border-emerald-400/45"
                  : "border-dashed border-white/15 opacity-60"
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center border shrink-0 ${
                  circuit.s3b === "done"
                    ? "bg-emerald-400/15 border-emerald-400/40 text-emerald-300"
                    : circuit.s3b === "active"
                    ? "bg-white/15 border-white/40 text-white"
                    : "bg-white/5 border-white/15 text-white/50"
                }`}
              >
                <RefreshCw
                  size={14}
                  className={circuit.s3b === "active" ? "animate-spin" : ""}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="text-xs font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Backup Agent B · Automatic Reroute
                </div>
                <div className="text-[11px] text-white/50 truncate">
                  {circuit.s3b === "active"
                    ? "Running Attempt #2 cleanly..."
                    : circuit.s3b === "done"
                    ? "Completed · Passed back to Step 04"
                    : "Stands by if Step 03 stalls"}
                </div>
              </div>
              <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-white/[0.07] text-white/70 shrink-0">
                {circuit.s3b === "done" ? "PASSED" : circuit.s3b === "active" ? "#2" : "STANDBY"}
              </span>
            </div>
          </div>
        </div>

        {/* Clean 1-Line Live Status Footer */}
        <div className="mt-8 pt-5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-white/75">
            {needsConfirm ? (
              <AlertCircle size={15} className="text-amber-300 shrink-0" />
            ) : circuit.s5 === "done" ? (
              <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
            ) : (
              <ShieldCheck size={15} className="text-white/60 shrink-0" />
            )}
            <span>{circuit.headline}</span>
          </div>

          {needsConfirm && (
            <button
              type="button"
              onClick={confirmSafePause}
              className="bg-white text-black text-xs font-medium rounded-full px-4 py-2 hover:scale-[1.03] hover:shadow-[0_0_24px_rgba(255,255,255,0.25)] transition-all cursor-pointer shrink-0"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Confirm Publish &amp; Finish
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
