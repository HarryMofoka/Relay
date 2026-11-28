"use client";

import { useRef } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { GitBranch, KeyRound, Layers, ShieldCheck } from "lucide-react";

const PROTOCOL_STAGES = [
  {
    num: "01",
    tag: "PLANNING & VALIDATION",
    title: "Natural Intent to Verified DAG",
    description:
      "Describe an objective in plain language or author a manifest directly. AI proposes a draft graph—never silently executing it. RELAY runs Kahn's topological cycle detection, verifies I/O JSON Schemas, and requires explicit human approval before activation.",
    highlights: ["Mandatory human plan gate", "Zero cyclic graphs", "Unresolved capability flags"],
    icon: GitBranch,
    metric: "O(V + E) Pre-Flight Validation",
  },
  {
    num: "02",
    tag: "EXECUTION & ISOLATION",
    title: "Lease-Bound Multi-Executor Dispatch",
    description:
      "Tasks are claimed atomically via relational row locks with bounded heartbeat leases and monotonically increasing fencing tokens. AI agents call external APIs exclusively through RELAY's Credential & Tool Proxy—never touching raw user OAuth secrets.",
    highlights: ["Atomic SKIP LOCKED claims", "Zero raw secrets to AI", "Default-deny tool allowlists"],
    icon: KeyRound,
    metric: "Effectively-Once Internal State",
  },
  {
    num: "03",
    tag: "INDEPENDENT VERIFICATION",
    title: "Six-Gate Proof Before Advancement",
    description:
      "RELAY never treats an executor's self-report or an LLM's confidence score as proof. Outputs clear fast deterministic gates—JSON Schema, business rules, SHA-256 artifact checks, external API confirmation, and human sign-off—before unlocking downstream work.",
    highlights: ["Confidence scores ignored", "SHA-256 artifact integrity", "Escalating approval SLAs"],
    icon: ShieldCheck,
    metric: "6 Ordered Verification Gates",
  },
  {
    num: "04",
    tag: "RECOVERY & SELECTIVE ANCHORING",
    title: "Partial-Failure Healing & Auditability",
    description:
      "Crashed workers, expired leases, and transient 503s recover automatically via backoff or alternate executors while preserving verified upstream tasks. Where cross-org trust demands it, opt-in Solana anchors commit zero-PII verification hashes and conditional escrow.",
    highlights: ["Preserves completed tasks", "Blocks blind non-idempotent retries", "Zero PII on-chain"],
    icon: Layers,
    metric: "Off-Chain Speed • On-Chain Proof",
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
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-3 py-1 rounded-full">
          Protocol Lifecycle
        </span>
        <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950 mt-4 leading-tight">
          Built like distributed systems infrastructure,{" "}
          <span className="font-serif italic font-normal text-slate-600">
            designed for everyday operators.
          </span>
        </h2>
      </div>

      <div className="journey-list relative">
        {/* Scrubbed vertical rail */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute left-8 top-4 bottom-4 w-0.5 bg-slate-200 rounded-full overflow-hidden"
        >
          <div
            ref={progressLineRef}
            className="w-full h-full bg-gradient-to-b from-cyan-500 via-blue-600 to-emerald-500 origin-top"
          />
        </div>

        <div className="space-y-8">
          {PROTOCOL_STAGES.map((stage) => {
            const Icon = stage.icon;
            return (
              <div
                key={stage.num}
                className="journey-card relative md:pl-24 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Node Circle on Rail */}
                <div className="hidden md:flex absolute left-2 top-7 w-12 h-12 rounded-2xl bg-slate-950 text-white border-4 border-[#F8F9FA] shadow-md items-center justify-center font-mono text-sm font-bold z-10">
                  {stage.num}
                </div>

                <div className="lg:col-span-12 bg-white rounded-3xl border border-slate-200/80 p-7 sm:p-8 shadow-subtle-card hover:border-slate-300 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-8">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="md:hidden inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-950 text-white font-mono text-xs font-bold">
                        {stage.num}
                      </span>
                      <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-700">
                        {stage.tag}
                      </span>
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 mb-3">
                      {stage.title}
                    </h3>
                    <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                      {stage.description}
                    </p>
                  </div>

                  <div className="lg:col-span-4 bg-brand-softWhite rounded-2xl p-5 border border-brand-borderLight space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-slate-900 text-cyan-300 flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-slate-600 bg-white px-2.5 py-1 rounded-full border border-slate-200/80">
                        {stage.metric}
                      </span>
                    </div>
                    <ul className="space-y-2 pt-2 border-t border-slate-200/80">
                      {stage.highlights.map((h) => (
                        <li
                          key={h}
                          className="flex items-center gap-2 text-xs font-medium text-slate-700"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-600 shrink-0" />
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
