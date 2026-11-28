"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { Bot, Check, RotateCcw, Sparkles, UserCheck, Webhook } from "lucide-react";

type FlowState = "awaiting_human" | "running_api" | "complete";

interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
}

interface MeasuredDiagram {
  width: number;
  height: number;
  goal: RectBox;
  lane1: RectBox;
  lane2: RectBox;
  lane3: RectBox;
  outcome: RectBox;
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

function smoothHorizontalCurve(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(24, (x2 - x1) * 0.52);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function FluidWorkflowDiagram() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const goalRef = useRef<HTMLDivElement>(null);
  const lane1Ref = useRef<HTMLDivElement>(null);
  const lane2Ref = useRef<HTMLDivElement>(null);
  const lane3Ref = useRef<HTMLDivElement>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);

  const [flowState, setFlowState] = useState<FlowState>("awaiting_human");
  const [geom, setGeom] = useState<MeasuredDiagram | null>(null);

  const updateGeometry = useCallback(() => {
    const stage = stageRef.current;
    const goal = goalRef.current;
    const l1 = lane1Ref.current;
    const l2 = lane2Ref.current;
    const l3 = lane3Ref.current;
    const outcome = outcomeRef.current;
    if (!stage || !goal || !l1 || !l2 || !l3 || !outcome) return;

    const cRect = stage.getBoundingClientRect();
    if (cRect.width === 0 || cRect.height === 0) return;

    const gBox = measureBox(goal, cRect);
    const l1Box = measureBox(l1, cRect);
    const l2Box = measureBox(l2, cRect);
    const l3Box = measureBox(l3, cRect);
    const oBox = measureBox(outcome, cRect);

    setGeom({
      width: cRect.width,
      height: cRect.height,
      goal: gBox,
      lane1: l1Box,
      lane2: l2Box,
      lane3: l3Box,
      outcome: oBox,
      isDesktop: l1Box.left > gBox.right + 8,
    });
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const raf = requestAnimationFrame(updateGeometry);
    const ro = new ResizeObserver(() => {
      requestAnimationFrame(updateGeometry);
    });
    ro.observe(stage);
    [goalRef, lane1Ref, lane2Ref, lane3Ref, outcomeRef].forEach((r) => {
      if (r.current) ro.observe(r.current);
    });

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
  }, [flowState, updateGeometry]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".flow-reveal", {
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

  const handleApprove = () => {
    if (flowState !== "awaiting_human") return;
    setFlowState("running_api");
    setTimeout(() => {
      setFlowState("complete");
    }, 1150);
  };

  const handleReset = () => {
    setFlowState("awaiting_human");
  };

  const apiUnlocked = flowState === "running_api" || flowState === "complete";
  const allComplete = flowState === "complete";

  const paths = geom?.isDesktop
    ? {
        inTop: smoothHorizontalCurve(geom.goal.right, geom.goal.cy, geom.lane1.left, geom.lane1.cy),
        inMid: smoothHorizontalCurve(geom.goal.right, geom.goal.cy, geom.lane2.left, geom.lane2.cy),
        inBot: smoothHorizontalCurve(geom.goal.right, geom.goal.cy, geom.lane3.left, geom.lane3.cy),
        outTop: smoothHorizontalCurve(
          geom.lane1.right,
          geom.lane1.cy,
          geom.outcome.left,
          geom.outcome.cy
        ),
        outMid: smoothHorizontalCurve(
          geom.lane2.right,
          geom.lane2.cy,
          geom.outcome.left,
          geom.outcome.cy
        ),
        outBot: smoothHorizontalCurve(
          geom.lane3.right,
          geom.lane3.cy,
          geom.outcome.left,
          geom.outcome.cy
        ),
      }
    : null;

  return (
    <section
      ref={sectionRef}
      id="flows"
      className="relative py-24 md:py-32 px-6 sm:px-10 max-w-6xl mx-auto"
    >
      {/* Minimal Editorial Header */}
      <div className="flow-reveal flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
        <div>
          <span
            className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/50 block mb-3"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            01 · Coordinated Flow
          </span>
          <h2
            className="text-3xl sm:text-5xl font-normal tracking-[-0.02em] text-white leading-[1.1]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            One plain-English goal.{" "}
            <span className="font-serif italic text-white/65 font-normal">
              Three fluid lanes.
            </span>
          </h2>
        </div>

        <p className="text-white/55 text-sm sm:text-[15px] max-w-sm leading-relaxed">
          AI drafts the work, people approve key decisions, and business APIs finish cleanly. Try
          clicking <span className="text-white">Approve</span> on the diagram.
        </p>
      </div>

      {/* Fluid Multi-Lane Diagram Canvas */}
      <div className="flow-reveal liquid-glass-panel rounded-[32px] p-6 sm:p-10">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-6 mb-8 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full ${
                allComplete ? "bg-emerald-400" : "bg-white animate-soft-beacon"
              }`}
            />
            <span
              className="text-xs tracking-[0.12em] uppercase text-white/75"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Client Onboarding Flow
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-white/50">
              {flowState === "awaiting_human"
                ? "Waiting on Legal approval"
                : flowState === "running_api"
                ? "Unlocking CRM & Billing..."
                : "All steps checked & saved"}
            </span>
            {allComplete && (
              <button
                type="button"
                onClick={handleReset}
                className="liquid-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] tracking-[0.1em] uppercase text-white/85 hover:text-white cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                <RotateCcw size={12} /> Replay
              </button>
            )}
          </div>
        </div>

        {/* Measured Interactive SVG + Nodes Stage */}
        <div ref={stageRef} className="relative">
          {/* 1:1 Pixel-Exact SVG Curves + Anchor Ports (Desktop) */}
          {geom && paths && (
            <svg
              aria-hidden="true"
              width={geom.width}
              height={geom.height}
              viewBox={`0 0 ${geom.width} ${geom.height}`}
              className="absolute inset-0 pointer-events-none z-20 overflow-visible"
            >
              <defs>
                <linearGradient id="flowWhiteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
                  <stop offset="50%" stopColor="rgba(255,255,255,0.85)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.4)" />
                </linearGradient>
                <linearGradient id="flowEmeraldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(52,211,153,0.35)" />
                  <stop offset="50%" stopColor="rgba(52,211,153,0.95)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.75)" />
                </linearGradient>
              </defs>

              {/* Left Goal -> 3 Lanes */}
              <path
                id="path-in-top"
                d={paths.inTop}
                fill="none"
                stroke="url(#flowEmeraldGrad)"
                strokeWidth="1.6"
                className="animate-flow-dash"
              />
              <path
                id="path-in-mid"
                d={paths.inMid}
                fill="none"
                stroke={apiUnlocked ? "url(#flowEmeraldGrad)" : "url(#flowWhiteGrad)"}
                strokeWidth="1.6"
                className="animate-flow-dash"
              />
              <path
                id="path-in-bot"
                d={paths.inBot}
                fill="none"
                stroke={apiUnlocked ? "url(#flowEmeraldGrad)" : "rgba(255,255,255,0.16)"}
                strokeWidth="1.5"
                strokeDasharray={apiUnlocked ? undefined : "4 6"}
                className={apiUnlocked ? "animate-flow-dash" : ""}
              />

              {/* 3 Lanes -> Right Outcome */}
              <path
                id="path-out-top"
                d={paths.outTop}
                fill="none"
                stroke="url(#flowEmeraldGrad)"
                strokeWidth="1.6"
                className="animate-flow-dash"
              />
              <path
                id="path-out-mid"
                d={paths.outMid}
                fill="none"
                stroke={apiUnlocked ? "url(#flowEmeraldGrad)" : "rgba(255,255,255,0.16)"}
                strokeWidth="1.6"
                strokeDasharray={apiUnlocked ? undefined : "4 6"}
                className={apiUnlocked ? "animate-flow-dash" : ""}
              />
              <path
                id="path-out-bot"
                d={paths.outBot}
                fill="none"
                stroke={allComplete ? "url(#flowEmeraldGrad)" : "rgba(255,255,255,0.16)"}
                strokeWidth="1.6"
                strokeDasharray={allComplete ? undefined : "4 6"}
                className={allComplete ? "animate-flow-dash" : ""}
              />

              {/* Crisp Edge Anchor Port Dots */}
              {[
                { x: geom.goal.right, y: geom.goal.cy, lit: true },
                { x: geom.lane1.left, y: geom.lane1.cy, lit: true },
                { x: geom.lane1.right, y: geom.lane1.cy, lit: true },
                { x: geom.lane2.left, y: geom.lane2.cy, lit: true },
                { x: geom.lane2.right, y: geom.lane2.cy, lit: apiUnlocked },
                { x: geom.lane3.left, y: geom.lane3.cy, lit: apiUnlocked },
                { x: geom.lane3.right, y: geom.lane3.cy, lit: allComplete },
                { x: geom.outcome.left, y: geom.outcome.cy, lit: allComplete },
              ].map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.2"
                  fill={pt.lit ? "#6ee7b7" : "#18181b"}
                  stroke={pt.lit ? "#ffffff" : "rgba(255,255,255,0.38)"}
                  strokeWidth="1.2"
                />
              ))}

              {/* Traveling Light Orbs */}
              <circle r="3" fill="#6ee7b7">
                <animateMotion dur="2.5s" repeatCount="indefinite">
                  <mpath href="#path-in-top" />
                </animateMotion>
              </circle>
              <circle r="3" fill="#ffffff">
                <animateMotion dur="2.1s" repeatCount="indefinite">
                  <mpath href="#path-in-mid" />
                </animateMotion>
              </circle>
              {apiUnlocked && (
                <circle r="3.2" fill="#6ee7b7">
                  <animateMotion dur="1.7s" repeatCount="indefinite">
                    <mpath href="#path-in-bot" />
                  </animateMotion>
                </circle>
              )}
              <circle r="3" fill="#6ee7b7">
                <animateMotion dur="2.5s" repeatCount="indefinite" begin="0.8s">
                  <mpath href="#path-out-top" />
                </animateMotion>
              </circle>
              {allComplete && (
                <circle r="3.2" fill="#ffffff">
                  <animateMotion dur="1.9s" repeatCount="indefinite">
                    <mpath href="#path-out-bot" />
                  </animateMotion>
                </circle>
              )}
            </svg>
          )}

          {/* Vertical Stacked Mobile Connectors */}
          {geom && !geom.isDesktop && (
            <svg
              aria-hidden="true"
              width={geom.width}
              height={geom.height}
              viewBox={`0 0 ${geom.width} ${geom.height}`}
              className="absolute inset-0 pointer-events-none z-20"
            >
              {[
                [geom.goal, geom.lane1, true],
                [geom.lane1, geom.lane2, true],
                [geom.lane2, geom.lane3, apiUnlocked],
                [geom.lane3, geom.outcome, allComplete],
              ].map(([a, b, lit], i) => {
                const from = a as RectBox;
                const to = b as RectBox;
                const active = lit as boolean;
                return (
                  <g key={i}>
                    <line
                      x1={from.cx}
                      y1={from.bottom}
                      x2={to.cx}
                      y2={to.top}
                      stroke={active ? "rgba(110,231,183,0.8)" : "rgba(255,255,255,0.2)"}
                      strokeWidth="1.5"
                      className={active ? "animate-flow-dash" : ""}
                    />
                    <circle
                      cx={from.cx}
                      cy={from.bottom}
                      r="3"
                      fill={active ? "#6ee7b7" : "#18181b"}
                      stroke="rgba(255,255,255,0.5)"
                      strokeWidth="1"
                    />
                    <circle
                      cx={to.cx}
                      cy={to.top}
                      r="3"
                      fill={active ? "#6ee7b7" : "#18181b"}
                      stroke="rgba(255,255,255,0.5)"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}
            </svg>
          )}

          {/* 3-Column Interactive Node Grid with Generous Curve Gutters */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-center">
            {/* Column 1: Goal Input */}
            <div className="lg:col-span-3">
              <div
                ref={goalRef}
                className="liquid-glass-node rounded-2xl border border-white/15 p-5"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white">
                    <Sparkles size={15} strokeWidth={1.6} />
                  </span>
                  <span className="text-[10px] font-mono uppercase text-white/50">Input</span>
                </div>
                <div
                  className="text-sm font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Plain-English Goal
                </div>
                <p className="text-xs text-white/55 mt-1 leading-relaxed">
                  &ldquo;Verify dossier, get legal approval, then set up CRM.&rdquo;
                </p>
                <div className="mt-3 pt-2.5 border-t border-white/[0.08] text-[10px] font-mono text-emerald-300/90">
                  Plan approved by team ✓
                </div>
              </div>
            </div>

            {/* Column 2: 3 Coordinated Actor Lanes */}
            <div className="lg:col-span-6 space-y-5">
              {/* Lane 1: AI Agent */}
              <div
                ref={lane1Ref}
                className="liquid-glass-node rounded-2xl border border-emerald-400/25 p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                    <Bot size={16} strokeWidth={1.6} />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-sm font-medium text-white truncate"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      AI Document Agent
                    </div>
                    <div className="text-xs text-white/50 truncate">
                      48 pages extracted · Format check passed
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-emerald-400/15 text-emerald-300 shrink-0">
                  SAVED ✓
                </span>
              </div>

              {/* Lane 2: Human Approval Desk (Interactive!) */}
              <div
                ref={lane2Ref}
                className={`liquid-glass-node rounded-2xl p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 transition-all duration-500 ${
                  apiUnlocked
                    ? "border border-emerald-400/30"
                    : "border border-white/35 shadow-[0_0_32px_-8px_rgba(255,255,255,0.22)]"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                      apiUnlocked
                        ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-300"
                        : "bg-white/10 border-white/30 text-white"
                    }`}
                  >
                    <UserCheck size={16} strokeWidth={1.6} />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-sm font-medium text-white truncate"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      Legal Sign-Off (Human)
                    </div>
                    <div className="text-xs text-white/55 truncate">
                      {apiUnlocked
                        ? "Approved by Sarah Chen · Activity recorded"
                        : "Pauses here until a reviewer confirms"}
                    </div>
                  </div>
                </div>

                {flowState === "awaiting_human" ? (
                  <button
                    type="button"
                    onClick={handleApprove}
                    className="bg-white text-black text-xs font-medium rounded-full px-4 py-1.5 hover:scale-[1.04] hover:shadow-[0_0_24px_rgba(255,255,255,0.3)] active:scale-[0.97] transition-all cursor-pointer shrink-0"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Approve
                  </button>
                ) : (
                  <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-emerald-400/15 text-emerald-300 shrink-0">
                    APPROVED ✓
                  </span>
                )}
              </div>

              {/* Lane 3: Business API */}
              <div
                ref={lane3Ref}
                className={`liquid-glass-node rounded-2xl p-4 flex items-center justify-between gap-4 transition-all duration-500 ${
                  allComplete
                    ? "border border-emerald-400/25"
                    : flowState === "running_api"
                    ? "border border-white/40"
                    : "border border-dashed border-white/15 opacity-70"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                      allComplete
                        ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-300"
                        : "bg-white/5 border-white/15 text-white/75"
                    }`}
                  >
                    <Webhook size={16} strokeWidth={1.6} />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-sm font-medium text-white truncate"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      CRM &amp; Billing API
                    </div>
                    <div className="text-xs text-white/50 truncate">
                      {flowState === "awaiting_human"
                        ? "Waiting for Legal sign-off"
                        : flowState === "running_api"
                        ? "Provisioning with duplicate protection..."
                        : "Account created cleanly · Zero duplicates"}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-mono px-2.5 py-1 rounded-full shrink-0 ${
                    allComplete
                      ? "bg-emerald-400/15 text-emerald-300"
                      : flowState === "running_api"
                      ? "bg-white/15 text-white"
                      : "bg-white/5 text-white/45"
                  }`}
                >
                  {allComplete ? "DONE ✓" : flowState === "running_api" ? "RUNNING" : "WAITING"}
                </span>
              </div>
            </div>

            {/* Column 3: Verified Outcome */}
            <div className="lg:col-span-3">
              <div
                ref={outcomeRef}
                className={`liquid-glass-node rounded-2xl p-5 transition-all duration-500 ${
                  allComplete
                    ? "border border-emerald-400/40 shadow-[0_0_40px_-10px_rgba(52,211,153,0.3)]"
                    : "border border-white/12"
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                      allComplete
                        ? "bg-emerald-400/20 border-emerald-400/40 text-emerald-300"
                        : "bg-white/5 border-white/15 text-white/60"
                    }`}
                  >
                    <Check size={15} strokeWidth={1.8} />
                  </span>
                  <span className="text-[10px] font-mono uppercase text-white/50">Outcome</span>
                </div>
                <div
                  className="text-sm font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {allComplete ? "Workflow Completed" : "Awaiting Checkpoints"}
                </div>
                <p className="text-xs text-white/55 mt-1 leading-relaxed">
                  {allComplete
                    ? "Every step verified, saved, and logged with zero manual glue work."
                    : "Downstream actions only unlock after independent checks pass."}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Ultra-Concise 3-Pillar Strip */}
        <div className="mt-8 pt-6 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-white/60">
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-white/70 shrink-0" />
            <span>AI plans stay in draft until a human approves.</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-white/70 shrink-0" />
            <span>Each step saves progress automatically.</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-white/70 shrink-0" />
            <span>One workspace for teams, AI, and APIs.</span>
          </div>
        </div>
      </div>
    </section>
  );
}
