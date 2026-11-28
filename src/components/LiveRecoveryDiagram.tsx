"use client";

import { useEffect, useRef, useState } from "react";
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

const INITIAL_CIRCUIT: CircuitState = {
  s1: "idle",
  s2: "idle",
  s3: "idle",
  s3b: "idle",
  s4: "idle",
  s5: "idle",
  rerouteActive: false,
  headline: "Choose a scenario to watch how RELAY reroutes failures without restarting finished steps.",
};

export function LiveRecoveryDiagram() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const [scenario, setScenario] = useState<ScenarioId>("reroute");
  const [circuit, setCircuit] = useState<CircuitState>(INITIAL_CIRCUIT);
  const [running, setRunning] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);

  const clearTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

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
    if (idx === 1) return circuit.s2 === "done" || circuit.s2 === "saved";
    if (idx === 2) return !circuit.rerouteActive && (circuit.s3 === "done" || circuit.s3 === "saved");
    if (idx === 3) return circuit.s4 === "done" || circuit.s4 === "saved";
    return false;
  };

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
        {/* Main 5-Step Row */}
        <div className="relative">
          {/* Desktop Fluid Connector Overlay */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 220"
            preserveAspectRatio="none"
            className="hidden md:block absolute inset-x-0 top-0 w-full h-[220px] pointer-events-none z-0"
          >
            <defs>
              <linearGradient id="rerouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(52,211,153,0.45)" />
                <stop offset="50%" stopColor="rgba(255,255,255,0.95)" />
                <stop offset="100%" stopColor="rgba(52,211,153,0.85)" />
              </linearGradient>
            </defs>

            {/* Straight step-to-step segments */}
            {[
              { x1: 185, x2: 215, idx: 0 },
              { x1: 385, x2: 415, idx: 1 },
              { x1: 585, x2: 615, idx: 2 },
              { x1: 785, x2: 815, idx: 3 },
            ].map((seg) => (
              <line
                key={seg.idx}
                x1={seg.x1}
                y1={56}
                x2={seg.x2}
                y2={56}
                stroke={mainPathLit(seg.idx) ? "rgba(110,231,183,0.8)" : "rgba(255,255,255,0.16)"}
                strokeWidth={mainPathLit(seg.idx) ? "2" : "1.4"}
                className={mainPathLit(seg.idx) ? "animate-flow-dash" : ""}
              />
            ))}

            {/* Curved Bypass Reroute Arc: Step 02 -> Backup Agent B -> Step 04 */}
            <path
              id="bypass-arc"
              d="M 355 96 C 370 175, 415 182, 500 182 C 585 182, 630 175, 645 96"
              fill="none"
              stroke={circuit.rerouteActive ? "url(#rerouteGrad)" : "rgba(255,255,255,0.12)"}
              strokeWidth={circuit.rerouteActive ? "2.2" : "1.2"}
              strokeDasharray={circuit.rerouteActive ? undefined : "5 6"}
              className={circuit.rerouteActive ? "animate-flow-dash" : ""}
            />

            {circuit.rerouteActive && (
              <circle r="4" fill="#ffffff">
                <animateMotion dur="1.8s" repeatCount="indefinite">
                  <mpath href="#bypass-arc" />
                </animateMotion>
              </circle>
            )}
          </svg>

          {/* 5 Step Nodes */}
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-5 gap-4">
            {mainSteps.map((step) => {
              const Icon = step.icon;
              const badge = badgeLabel(step.state);
              return (
                <div
                  key={step.id}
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
          <div className="relative z-10 mt-6 md:mt-10 flex justify-center">
            <div
              className={`liquid-glass-node rounded-2xl border px-5 py-3.5 flex items-center gap-4 max-w-sm w-full transition-all duration-500 ${
                circuit.s3b === "active"
                  ? "border-white/55 shadow-[0_0_36px_-6px_rgba(255,255,255,0.3)] scale-[1.02]"
                  : circuit.s3b === "done"
                  ? "border-emerald-400/45"
                  : "border-dashed border-white/15 opacity-55"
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
