"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { ArrowRight, CheckCircle2, ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "How is RELAY different from Zapier, Make, or n8n?",
    a: "Trigger-action builders excel at happy-path SaaS glue, but break down when step 4 fails after step 3 already ran or when an AI agent returns malformed output. RELAY adds a deterministic state machine, lease-bound fencing tokens, independent multi-gate verification, and safe partial-failure recovery that preserves verified upstream tasks.",
  },
  {
    q: "Can AI agents silently launch workflows or access my API keys?",
    a: "Never. AI planning outputs DRAFT proposals only—authenticated human approval is strictly required to activate an AI-generated workflow. During execution, AI agents invoke allowlisted tools through a server-side Credential Proxy and never receive raw OAuth refresh tokens or API secrets.",
  },
  {
    q: "Do my users need a crypto wallet to use RELAY?",
    a: "No. Standard onboarding, authoring, approvals, and digital execution run 100% off-chain with zero wallet setup. Optional Solana commitments and conditional escrow are strictly opt-in for cross-organization workflows that need verifiable hashes or milestone settlement—and zero PII ever goes on-chain.",
  },
  {
    q: "What happens if an external payment or publish API times out mid-request?",
    a: "Every capability declares a mandatory side-effect class (NONE, IDEMPOTENT_EXTERNAL, or NON_IDEMPOTENT_EXTERNAL). If a non-idempotent write times out ambiguously, RELAY refuses blind auto-retry, preserves all completed upstream tasks, and alerts an operator to reconcile safely.",
  },
];

export function FaqAndCtaSection() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".faq-cta-reveal", {
          y: 30,
          opacity: 0,
          duration: 0.75,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 82%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef }
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail("");
  };

  return (
    <section ref={sectionRef} className="pt-8 pb-12 px-6 sm:px-8 max-w-7xl mx-auto space-y-20">
      {/* FAQ Block */}
      <div id="faq" className="faq-cta-reveal grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5">
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-700 bg-cyan-50 border border-cyan-200/60 px-3 py-1 rounded-full">
            Questions &amp; Architecture
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 mt-4 leading-tight">
            Built for engineers who ask{" "}
            <span className="font-serif italic font-normal text-slate-600">
              &ldquo;what happens when it breaks?&rdquo;
            </span>
          </h2>
          <p className="text-slate-600 text-sm sm:text-base mt-3 leading-relaxed">
            Straight answers on permissions, side-effect safety, AI boundaries, and off-chain-first
            architecture.
          </p>
        </div>

        <div className="lg:col-span-7 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden transition-colors hover:border-slate-300"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 cursor-pointer"
                >
                  <span className="text-sm sm:text-base font-bold text-slate-950">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-300 ${
                      isOpen ? "rotate-180 text-cyan-700" : ""
                    }`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-300 ease-out ${
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* High-Contrast Pre-Footer CTA */}
      <div
        id="signup"
        className="faq-cta-reveal relative rounded-3xl sm:rounded-[2.5rem] hero-glow-bg text-white p-8 sm:p-14 overflow-hidden border border-slate-800 shadow-2xl"
      >
        <div className="absolute inset-0 beam-overlay opacity-75 pointer-events-none" />
        <div className="absolute -right-24 -bottom-24 w-96 h-96 bg-cyan-500/20 blur-[110px] rounded-full pointer-events-none" />

        <div className="relative z-10 max-w-3xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-300 bg-white/5 border border-white/10 px-3.5 py-1 rounded-full mb-6">
            Work That Keeps Moving
          </span>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Stop babysitting fragile AI &amp; API pipelines.
          </h2>
          <p className="text-slate-300 text-sm sm:text-base mt-4 max-w-xl mx-auto leading-relaxed">
            Request early workspace access to test deterministic DAG orchestration, human sign-off
            gates, and partial-failure recovery on your real workflows.
          </p>

          <div id="trial" className="mt-8 flex justify-center">
            {submitted ? (
              <div className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                You&apos;re on the early-access list. We&apos;ll reach out with your sandbox invite.
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="flex flex-col sm:flex-row items-center gap-2.5 bg-white/10 border border-white/15 p-1.5 rounded-2xl sm:rounded-full backdrop-blur-md w-full max-w-md"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your work email"
                  aria-label="Work email for early access"
                  className="w-full sm:flex-1 bg-transparent text-white placeholder-slate-400 text-sm px-4 py-2.5 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl sm:rounded-full bg-white hover:bg-slate-100 text-slate-950 font-bold text-sm transition-all hover:scale-105 active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  Request Access
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
