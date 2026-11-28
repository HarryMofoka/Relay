"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { Check, Loader2, Shield, Zap } from "lucide-react";

export function BentoSection() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const [simState, setSimState] = useState<"idle" | "running" | "done">("idle");
  const [proofExpanded, setProofExpanded] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".bento-header", {
          y: 28,
          opacity: 0,
          duration: 0.7,
          ease: "power3.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 82%",
            once: true,
          },
        });

        gsap.from(".bento-card", {
          y: 42,
          opacity: 0,
          scale: 0.98,
          duration: 0.75,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: ".bento-grid",
            start: "top 80%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef }
  );

  const handleCardSpotlight = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
  };

  const runBundleSimulation = () => {
    if (simState === "running") return;
    setSimState("running");
    setTimeout(() => {
      setSimState("done");
    }, 950);
  };

  return (
    <section
      ref={sectionRef}
      className="py-20 md:py-28 px-6 sm:px-8 max-w-7xl mx-auto"
      data-purpose="bento-feature-grid"
      id="platform"
    >
      {/* Section Header */}
      <div className="bento-header max-w-3xl mb-14">
        <span className="text-[11px] font-display uppercase tracking-widest text-orange-300 bg-orange-500/10 border border-orange-400/25 px-3.5 py-1 rounded-full">
          Multi-Executor Core
        </span>
        <h2 className="font-display text-3xl sm:text-5xl tracking-tight text-white mt-4 leading-tight">
          Engineered for complete workflow resilience
        </h2>
        <p className="text-zinc-400 text-base sm:text-lg mt-4 leading-relaxed">
          Unlike fragile trigger-action scripts, RELAY manages the entire lifecycle with automatic
          failure recovery, independent validation, and explicit human oversight.
        </p>
      </div>

      {/* Bento Grid Container */}
      <div className="bento-grid grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        {/* Bento Card 1: Tall Left Card */}
        <div
          onMouseMove={handleCardSpotlight}
          className="bento-card spotlight-ember md:col-span-4 obsidian-surface text-white rounded-3xl p-7 flex flex-col justify-between border border-white/10 hover:border-orange-400/30 relative overflow-hidden group transition-all duration-300 hover:-translate-y-1"
        >
          <div>
            <div className="bg-black/50 p-4 rounded-2xl border border-white/10 space-y-2 mb-8">
              <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider mb-2">
                Automated Fallback Stack
              </div>
              <div className="bg-white/[0.04] text-zinc-200 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-white/5">
                <span>Legal_Entity_Audit.pdf</span>
                <span className="text-[10px] text-emerald-400 font-mono">Verified</span>
              </div>
              <div className="bg-orange-500/10 text-zinc-200 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-orange-400/25">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
                  AI Reasoning Agent
                </span>
                <span className="text-[10px] font-mono text-amber-300">Scoped</span>
              </div>
              <div className="bg-white/[0.04] text-zinc-300 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-white/5">
                <span>Transcript_Summary.docx</span>
                <span className="text-[10px] text-zinc-500 font-mono">Preserved</span>
              </div>
              <div className="bg-white/[0.04] text-zinc-400 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-white/5">
                <span>State_Snapshot.json</span>
                <span className="text-[10px] text-zinc-500 font-mono">Durable</span>
              </div>
            </div>

            <h3 className="font-display text-2xl tracking-tight text-white mb-3">
              Deterministic execution &amp; rapid recovery
            </h3>
            <p className="text-zinc-400 text-sm leading-relaxed">
              When an API times out or an AI agent returns malformed JSON, RELAY isolates the fault,
              preserves verified upstream outputs, and routes safe recovery paths automatically.
            </p>
          </div>

          <div className="mt-8 pt-4 border-t border-white/10">
            <a
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-white text-[#030103] font-display text-xs tracking-wide hover:shadow-[0_0_24px_rgba(255,140,40,0.7)] transition-all"
              href="#recovery"
            >
              Try Recovery Lab
            </a>
          </div>
        </div>

        {/* Bento Right Column */}
        <div className="md:col-span-8 flex flex-col gap-6">
          {/* Bento Card 2: Private & Enterprise-Ready */}
          <div
            onMouseMove={handleCardSpotlight}
            className="bento-card spotlight-ember obsidian-surface text-white rounded-3xl p-7 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 border border-white/10 hover:border-orange-400/30 transition-all duration-300 hover:-translate-y-1"
          >
            <div className="max-w-md">
              <h3 className="font-display text-2xl sm:text-3xl text-white mb-2 leading-snug">
                Private &amp; enterprise-ready by design
              </h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Turn unstructured documents and API responses into validated structured outputs.
                Keep credentials encrypted server-side—never leaked to AI prompts or browser caches.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <span className="text-xs bg-orange-500/10 text-amber-200 px-3 py-1 rounded-full border border-orange-400/25">
                  Zero-Secret AI Proxy
                </span>
                <span className="text-xs bg-white/5 text-zinc-300 px-3 py-1 rounded-full border border-white/10">
                  Strict Workspace Isolation
                </span>
              </div>
            </div>

            {/* Interactive Verification Module */}
            <div className="w-full md:w-64 bg-black/60 rounded-2xl p-4 border border-white/10 shadow-lg relative z-10">
              <p className="text-xs text-zinc-300 font-medium mb-3 leading-relaxed">
                Every output artifact is independently validated before downstream tasks unlock.
              </p>
              <div className="space-y-2">
                <div className="bg-white/[0.04] p-2.5 rounded-lg text-[11px] text-zinc-300 flex items-center justify-between border border-white/5">
                  <span>{simState === "done" ? "All 55 Files Valid" : "Output Bundle"}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      simState === "done" ? "text-emerald-400" : "text-orange-300"
                    }`}
                  >
                    {simState === "done" ? "CHECKSUM OK" : "55 Files"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={runBundleSimulation}
                  className="w-full py-2 bg-orange-500/20 hover:bg-orange-500/35 text-white text-xs font-display rounded-lg transition-colors border border-orange-400/30 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {simState === "running" && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                  )}
                  {simState === "done" && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  {simState === "idle" && "Run Verification"}
                  {simState === "running" && "Checking Bundle..."}
                  {simState === "done" && "Verified • Run Again"}
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Split Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 flex-1">
            {/* Bento Card 3: Plain English to Execution Graph */}
            <div
              onMouseMove={handleCardSpotlight}
              className="bento-card spotlight-ember obsidian-surface rounded-3xl p-7 border border-white/10 hover:border-orange-400/30 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-400/30 text-orange-300 flex items-center justify-center mb-5">
                  <Zap className="w-5 h-5" />
                </div>
                <h3 className="font-display text-2xl text-white mb-2">
                  Plain English to execution graph
                </h3>
                <p className="text-zinc-400 text-xs sm:text-sm leading-relaxed">
                  Describe outcomes naturally or author workflows manually. RELAY validates acyclic
                  dependencies, input/output schemas, and spend caps before anything runs.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-white/10">
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-zinc-200 bg-black/50 p-2.5 rounded-xl border border-white/10">
                    <span>Parse intent schema</span>
                    <span className="text-emerald-400 text-[11px] font-mono">12ms</span>
                  </div>
                  <div className="flex items-center justify-between text-zinc-200 bg-black/50 p-2.5 rounded-xl border border-white/10">
                    <span>Enforce human activation gate</span>
                    <span className="text-[#FAD53E] text-[11px] font-mono">Required</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bento Card 4: Human-in-the-Loop Sign-Off */}
            <div
              onMouseMove={handleCardSpotlight}
              className="bento-card spotlight-ember obsidian-surface rounded-3xl p-7 border border-white/10 hover:border-orange-400/30 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1"
            >
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-orange-300 mb-1.5">
                  Human-in-the-Loop
                </p>
                <h3 className="font-display text-2xl text-white mb-2">Audited team approvals</h3>
                <p className="text-zinc-400 text-xs sm:text-sm leading-relaxed">
                  Routine tasks run autonomously. High-impact actions pause with complete context
                  and escalate cleanly if a reviewer misses an SLA.
                </p>
              </div>
              <div className="mt-5 space-y-2 relative z-10">
                <div className="bg-black/50 p-2.5 rounded-xl border border-white/10 flex items-center justify-between text-xs">
                  <span className="text-zinc-200 font-medium truncate">
                    Legal_Review_Charter.doc
                  </span>
                  <span className="text-[10px] bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded font-mono">
                    Approved
                  </span>
                </div>
                <div className="bg-black/50 p-2.5 rounded-xl border border-white/10 flex items-center justify-between text-xs">
                  <span className="text-zinc-200 font-medium truncate">
                    Compliance_Escalation.pdf
                  </span>
                  <span className="text-[10px] bg-orange-500/20 text-[#FAD53E] px-2 py-0.5 rounded font-mono">
                    Pending
                  </span>
                </div>
                {proofExpanded && (
                  <div className="bg-black p-2.5 rounded-xl text-[10px] font-mono border border-orange-400/25 space-y-1 text-zinc-300">
                    <div className="text-amber-300 flex items-center gap-1.5">
                      <Shield className="w-3 h-3" /> Append-Only Audit Record
                    </div>
                    <div className="truncate text-zinc-400">event_id: aud_0193c9d1_8841</div>
                    <div className="text-emerald-400">actor: Legal_Lead • rationale logged</div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setProofExpanded((v) => !v)}
                  className="w-full py-2 bg-white text-[#030103] hover:shadow-[0_0_20px_rgba(255,140,40,0.65)] text-xs font-display rounded-xl transition-all cursor-pointer"
                >
                  {proofExpanded ? "Close Audit Trail" : "Inspect Audit Trail"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
