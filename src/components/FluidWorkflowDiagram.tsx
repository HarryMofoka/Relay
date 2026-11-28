"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { Bot, Check, RotateCcw, Sparkles, UserCheck, Webhook } from "lucide-react";

type FlowState = "awaiting_human" | "running_api" | "complete";

export function FluidWorkflowDiagram() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const [flowState, setFlowState] = useState<FlowState>("awaiting_human");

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

        {/* Desktop Interactive SVG + Nodes Fluid Stage */}
        <div className="relative">
          {/* Background Fluid Bezier Curves (Desktop) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 360"
            preserveAspectRatio="none"
            className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-0"
          >
            <defs>
              <linearGradient id="flowWhiteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.18)" />
                <stop offset="50%" stopColor="rgba(255,255,255,0.85)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.35)" />
              </linearGradient>
              <linearGradient id="flowEmeraldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(52,211,153,0.25)" />
                <stop offset="50%" stopColor="rgba(52,211,153,0.9)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.75)" />
              </linearGradient>
              <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Left Goal -> 3 Lanes */}
            <path
              id="path-in-top"
              d="M 225 180 C 295 180, 295 62, 365 62"
              fill="none"
              stroke="url(#flowEmeraldGrad)"
              strokeWidth="1.6"
              className="animate-flow-dash"
            />
            <path
              id="path-in-mid"
              d="M 225 180 L 365 180"
              fill="none"
              stroke={apiUnlocked ? "url(#flowEmeraldGrad)" : "url(#flowWhiteGrad)"}
              strokeWidth="1.6"
              className="animate-flow-dash"
            />
            <path
              id="path-in-bot"
              d="M 225 180 C 295 180, 295 298, 365 298"
              fill="none"
              stroke={apiUnlocked ? "url(#flowEmeraldGrad)" : "rgba(255,255,255,0.14)"}
              strokeWidth="1.5"
              strokeDasharray={apiUnlocked ? undefined : "4 6"}
              className={apiUnlocked ? "animate-flow-dash" : ""}
            />

            {/* 3 Lanes -> Right Outcome */}
            <path
              id="path-out-top"
              d="M 645 62 C 715 62, 715 180, 775 180"
              fill="none"
              stroke="url(#flowEmeraldGrad)"
              strokeWidth="1.6"
              className="animate-flow-dash"
            />
            <path
              id="path-out-mid"
              d="M 645 180 L 775 180"
              fill="none"
              stroke={apiUnlocked ? "url(#flowEmeraldGrad)" : "rgba(255,255,255,0.14)"}
              strokeWidth="1.6"
              strokeDasharray={apiUnlocked ? undefined : "4 6"}
              className={apiUnlocked ? "animate-flow-dash" : ""}
            />
            <path
              id="path-out-bot"
              d="M 645 298 C 715 298, 715 180, 775 180"
              fill="none"
              stroke={allComplete ? "url(#flowEmeraldGrad)" : "rgba(255,255,255,0.14)"}
              strokeWidth="1.6"
              strokeDasharray={allComplete ? undefined : "4 6"}
              className={allComplete ? "animate-flow-dash" : ""}
            />

            {/* Traveling Light Orbs */}
            <circle r="3" fill="#6ee7b7" filter="url(#softGlow)">
              <animateMotion dur="2.6s" repeatCount="indefinite">
                <mpath href="#path-in-top" />
              </animateMotion>
            </circle>
            <circle r="3" fill="#ffffff" filter="url(#softGlow)">
              <animateMotion dur="2.2s" repeatCount="indefinite">
                <mpath href="#path-in-mid" />
              </animateMotion>
            </circle>
            {apiUnlocked && (
              <circle r="3.5" fill="#6ee7b7" filter="url(#softGlow)">
                <animateMotion dur="1.7s" repeatCount="indefinite">
                  <mpath href="#path-in-bot" />
                </animateMotion>
              </circle>
            )}
            <circle r="3" fill="#6ee7b7" filter="url(#softGlow)">
              <animateMotion dur="2.6s" repeatCount="indefinite" begin="0.8s">
                <mpath href="#path-out-top" />
              </animateMotion>
            </circle>
            {allComplete && (
              <circle r="3.5" fill="#ffffff" filter="url(#softGlow)">
                <animateMotion dur="1.9s" repeatCount="indefinite">
                  <mpath href="#path-out-bot" />
                </animateMotion>
              </circle>
            )}
          </svg>

          {/* 3-Column Interactive Node Grid */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center lg:min-h-[360px]">
            {/* Column 1: Goal Input */}
            <div className="lg:col-span-3">
              <div className="liquid-glass-node rounded-2xl border border-white/15 p-5">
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
            <div className="lg:col-span-6 space-y-4">
              {/* Lane 1: AI Agent */}
              <div className="liquid-glass-node rounded-2xl border border-emerald-400/25 p-4 flex items-center justify-between gap-4">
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
