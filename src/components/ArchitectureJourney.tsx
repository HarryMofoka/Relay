"use client";

import { useRef } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { GitBranch, KeyRound, Layers, ShieldCheck } from "lucide-react";

const WORKFLOW_STAGES = [
  {
    num: "01",
    tag: "PLANNING & APPROVAL",
    title: "Plain English to Ready-to-Run Steps",
    description:
      "Describe your goal naturally or write a workflow blueprint directly. AI drafts a clear step-by-step plan—never launching it behind your back. RELAY checks step order, validates data formats, and waits for human approval before launch.",
    highlights: ["Mandatory human plan approval", "Automatic loop & error checks", "Pre-flight format validation"],
    icon: GitBranch,
    metric: "Instant Pre-Flight Check",
  },
  {
    num: "02",
    tag: "SAFE EXECUTION & SECURITY",
    title: "Protected Multi-Team & AI Task Routing",
    description:
      "Each step is locked to one active worker or AI agent at a time, with automatic health checks that catch stalls fast. AI agents call external apps through RELAY's Encrypted Credential Bridge—never seeing your raw API keys.",
    highlights: ["One active owner per task", "AI never sees raw API keys", "Strict per-step tool allowlists"],
    icon: KeyRound,
    metric: "Duplicate-Safe Execution",
  },
  {
    num: "03",
    tag: "INDEPENDENT QUALITY CHECKS",
    title: "Six Independent Checks Before Moving On",
    description:
      "RELAY never takes an AI model's confidence score at face value. Every output passes clear checks—data format validation, business rules, file integrity, external API confirmation, and human review—before unlocking the next step.",
    highlights: ["Independent output checks", "File & format integrity checks", "Escalating human approval SLAs"],
    icon: ShieldCheck,
    metric: "6 Ordered Quality Checks",
  },
  {
    num: "04",
    tag: "RECOVERY & VISIBILITY",
    title: "Automatic Recovery & Complete Activity History",
    description:
      "Crashed workers, stalled agents, and flaky APIs recover automatically using smart retries or backup agents while keeping finished steps intact. Every status change, approval, and recovery is saved in a searchable team activity log.",
    highlights: ["Preserves finished work", "Blocks unsafe duplicate retries", "Complete team activity log"],
    icon: Layers,
    metric: "Crash-Safe Progress Saving",
  },
];

export function ArchitectureJourney() {
  ensureGsapPlugins();

  const containerRef = useRef<HTMLElement>(null);
  const progressLineRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (progressLineRef.current) {
          gsap.fromTo(
            progressLineRef.current,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: "none",
              scrollTrigger: {
                trigger: ".journey-list",
                start: "top 65%",
                end: "bottom 65%",
                scrub: 0.8,
              },
            }
          );
        }

        gsap.utils.toArray<HTMLElement>(".journey-card").forEach((card) => {
          gsap.from(card, {
            y: 36,
            opacity: 0,
            duration: 0.75,
            ease: "power3.out",
            scrollTrigger: {
              trigger: card,
              start: "top 82%",
              once: true,
            },
          });
        });
      });
    },
    { scope: containerRef }
  );

  return (
    <section
      ref={containerRef}
      id="architecture"
      className="py-24 md:py-32 px-6 sm:px-8 max-w-7xl mx-auto"
    >
      <div className="max-w-3xl mb-16">
        <span className="text-[11px] font-display uppercase tracking-widest text-orange-300 bg-orange-500/10 border border-orange-400/25 px-3.5 py-1 rounded-full">
          How It Works
        </span>
        <h2 className="font-display text-3xl sm:text-5xl tracking-tight text-white mt-4 leading-tight">
          Built with enterprise-grade reliability,{" "}
          <span className="text-zinc-400">designed for everyday teams.</span>
        </h2>
      </div>

      <div className="journey-list relative">
        {/* Scrubbed vertical molten rail */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute left-8 top-4 bottom-4 w-0.5 bg-white/10 rounded-full overflow-hidden"
        >
          <div
            ref={progressLineRef}
            className="w-full h-full bg-gradient-to-b from-[#FAD53E] via-[#FF9646] to-[#DC6E28] origin-top"
          />
        </div>

        <div className="space-y-8">
          {WORKFLOW_STAGES.map((stage) => {
            const Icon = stage.icon;
            return (
              <div
                key={stage.num}
                className="journey-card relative md:pl-24 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Node Circle on Rail */}
                <div className="hidden md:flex absolute left-2 top-7 w-12 h-12 rounded-2xl bg-[#140C07] text-[#FAD53E] border border-orange-400/35 shadow-[0_0_24px_rgba(255,140,40,0.2)] items-center justify-center font-display text-sm z-10">
                  {stage.num}
                </div>

                <div className="lg:col-span-12 obsidian-surface rounded-3xl border border-white/10 hover:border-orange-400/30 p-7 sm:p-8 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-8">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="md:hidden inline-flex items-center justify-center w-7 h-7 rounded-lg bg-orange-500/20 text-[#FAD53E] border border-orange-400/30 font-display text-xs">
                        {stage.num}
                      </span>
                      <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-orange-300">
                        {stage.tag}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl tracking-tight text-white mb-3">
                      {stage.title}
                    </h3>
                    <p className="text-zinc-400 text-sm sm:text-base leading-relaxed">
                      {stage.description}
                    </p>
                  </div>

                  <div className="lg:col-span-4 bg-black/60 rounded-2xl p-5 border border-white/10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-400/25 text-orange-300 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-mono text-zinc-300 bg-white/5 px-2.5 py-1 rounded-full border border-white/10">
                        {stage.metric}
                      </span>
                    </div>
                    <ul className="space-y-2 pt-2 border-t border-white/10">
                      {stage.highlights.map((h) => (
                        <li
                          key={h}
                          className="flex items-center gap-2 text-xs font-medium text-zinc-300"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                          {h}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
