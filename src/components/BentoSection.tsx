"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { Check, Loader2, Shield } from "lucide-react";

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
    }, 1000);
  };

  return (
    <section
      ref={sectionRef}
      className="py-20 md:py-28 px-6 sm:px-8 max-w-7xl mx-auto"
      data-purpose="bento-feature-grid"
      id="platform"
    >
      {/* Section Header */}
      <div className="bento-header max-w-3xl mb-16">
        <span className="text-xs font-bold uppercase tracking-wider text-cyan-700 bg-cyan-50 border border-cyan-200/60 px-3 py-1 rounded-full">
          Robust Multi-Executor Core
        </span>
        <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950 mt-4 leading-tight">
          Engineered for Complete Workflow Resilience
        </h2>
        <p className="text-slate-600 text-base sm:text-lg mt-4 leading-relaxed font-normal">
          Unlike simple trigger-action automations, RELAY manages the entire lifecycle with failure
          recovery, deterministic validation, and human-in-the-loop oversight.
        </p>
      </div>

      {/* Bento Grid Container */}
      <div className="bento-grid grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        {/* Bento Card 1: Tall Left Dark Card */}
        <div
          onMouseMove={handleCardSpotlight}
          className="bento-card spotlight-card md:col-span-4 bg-brand-cardDark text-white rounded-3xl p-7 flex flex-col justify-between shadow-subtle-card border border-slate-800 relative overflow-hidden group transition-transform duration-300 hover:-translate-y-1"
        >
          <div>
            <div className="bg-white/5 p-4 rounded-2xl border border-white/10 backdrop-blur-sm space-y-2 mb-8">
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-2">
                Automated Fallback Stack
              </div>
              <div className="bg-[#1C1E24] text-slate-200 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-white/5 group-hover:border-emerald-500/20 transition-colors">
                <span>Legal Entity Audit.pdf</span>
                <span className="text-[10px] text-emerald-400">99.4% Verified</span>
              </div>
              <div className="bg-black/40 text-slate-300 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-cyan-500/20">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  AI Reasoning Agent
                </span>
                <span className="text-[10px] font-mono text-cyan-300">Claude-3.5</span>
              </div>
              <div className="bg-[#1C1E24] text-slate-300 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-white/5">
                <span>Transcript-analysis.docx</span>
                <span className="text-[10px] text-slate-500">Cached</span>
              </div>
              <div className="bg-[#1C1E24] text-slate-400 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border border-white/5">
                <span>State_Snapshot.json</span>
                <span className="text-[10px] text-slate-500">Immutable</span>
              </div>
            </div>

            <h3 className="text-2xl font-serif tracking-tight text-white mb-3">
              Deterministic Execution &amp; Rapid Recovery
            </h3>
            <p className="text-slate-400 text-sm leading-relaxed font-light">
              When an API breaks or an AI agent provides malformed output, RELAY halts cascade
              failures, generates automatic healing paths, and enforces strict criteria before
              continuing.
            </p>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-800">
            <a
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-white text-slate-950 font-bold text-xs tracking-wide hover:bg-slate-200 transition-all hover:scale-105 active:scale-95"
              href="#solutions"
            >
              Learn more
            </a>
          </div>
        </div>

        {/* Bento Right Column: 2 Rows */}
        <div className="md:col-span-8 flex flex-col gap-6">
          {/* Bento Card 2: Privatised & Project-Ready */}
          <div
            onMouseMove={handleCardSpotlight}
            className="bento-card spotlight-card bg-brand-cardDark text-white rounded-3xl p-7 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 border border-slate-800 shadow-subtle-card transition-transform duration-300 hover:-translate-y-1"
          >
            <div className="max-w-md">
              <h3 className="text-2xl sm:text-3xl font-serif text-white mb-2 leading-snug">
                Privatised &amp; Project-Ready
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Turn messy multimodal inputs into structured operational clarity. Enforce
                deterministic state anchors so downstream executors never drift.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <span className="text-xs bg-white/10 text-slate-300 px-3 py-1 rounded-full border border-white/10">
                  Zero Data Retention
                </span>
                <span className="text-xs bg-white/10 text-slate-300 px-3 py-1 rounded-full border border-white/10">
                  SOC2 Type II
                </span>
              </div>
            </div>

            {/* Interactive simulated card module */}
            <div className="w-full md:w-64 bg-[#1E2026] rounded-2xl p-4 border border-white/10 shadow-lg relative z-10">
              <p className="text-xs text-slate-300 font-medium mb-3 leading-relaxed">
                No deviations from standard operations permitted before the pipeline closes.
              </p>
              <div className="space-y-2">
                <div className="bg-black/30 p-2 rounded-lg text-[11px] text-slate-300 flex items-center justify-between border border-white/5">
                  <span>{simState === "done" ? "All 55 Checksums Valid" : "Verified Bundle"}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      simState === "done" ? "text-emerald-400" : "text-cyan-400"
                    }`}
                  >
                    {simState === "done" ? "SHA-256 OK" : "55 Files"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={runBundleSimulation}
                  className="w-full py-2 bg-slate-900 hover:bg-black text-white text-xs font-semibold rounded-lg transition-colors border border-white/10 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {simState === "running" && <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />}
                  {simState === "done" && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  {simState === "idle" && "Run Simulation"}
                  {simState === "running" && "Verifying Bundle..."}
                  {simState === "done" && "Verified • Run Again"}
                </button>
              </div>
            </div>
          </div>

          {/* Split Row within Right Column */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 flex-1">
            {/* Bento Card 3: Natural Intent to DAG */}
            <div
              onMouseMove={handleCardSpotlight}
              className="bento-card spotlight-card spotlight-card-light bg-brand-softWhite rounded-3xl p-7 border border-brand-borderLight flex flex-col justify-between shadow-sm transition-transform duration-300 hover:-translate-y-1"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-5 shadow-sm">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <h3 className="text-2xl font-serif text-slate-950 mb-2">Natural Intent to DAG</h3>
                <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">
                  Describe desired outcomes in plain English. RELAY compiles them into directed
                  acyclic graphs with bounded execution limits and precise retry policies.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-200/80">
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-700 bg-white p-2 rounded-lg border border-slate-200/60">
                    <span className="font-medium">Parse intent schema</span>
                    <span className="text-emerald-600 text-[11px] font-bold font-mono">12ms</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700 bg-white p-2 rounded-lg border border-slate-200/60">
                    <span className="font-medium">Map agent permissions</span>
                    <span className="text-cyan-600 text-[11px] font-bold">Safe</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bento Card 4: Cryptographic Approvals */}
            <div
              onMouseMove={handleCardSpotlight}
              className="bento-card spotlight-card spotlight-card-light bg-brand-softWhite rounded-3xl p-7 border border-brand-borderLight flex flex-col justify-between shadow-sm transition-transform duration-300 hover:-translate-y-1"
            >
              <div>
                <p className="text-xs text-slate-500 font-medium mb-1">Human-in-the-Loop</p>
                <h3 className="text-xl font-bold text-slate-950 mb-2">Cryptographic Approvals</h3>
                <p className="text-slate-600 text-xs leading-relaxed">
                  High-confidence actions run autonomously. Sensitive actions pause and await human
                  verification with full context logs.
                </p>
              </div>
              <div className="mt-5 space-y-2 relative z-10">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between text-xs">
                  <span className="text-slate-800 font-medium truncate">
                    Legal_Review_Charter.doc
                  </span>
                  <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono">
                    Signed
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between text-xs">
                  <span className="text-slate-800 font-medium truncate">
                    Compliance_Escalation.pdf
                  </span>
                  <span className="text-[10px] bg-amber-50 text-amber-700 font-semibold px-2 py-0.5 rounded">
                    Pending
                  </span>
                </div>
                {proofExpanded && (
                  <div className="bg-slate-950 text-slate-300 p-2.5 rounded-xl text-[10px] font-mono border border-slate-800 space-y-1">
                    <div className="text-cyan-400 flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Audit Hash Chain Verified
                    </div>
                    <div className="truncate">sha256: 7b91e0c4...39fa81d2</div>
                    <div className="text-emerald-400">actor: Legal_Lead • PII stripped</div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setProofExpanded((v) => !v)}
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {proofExpanded ? "Close Audit Proofs" : "Inspect Audit Proofs"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
