"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { ArrowRight, CheckCircle2, ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "How is RELAY different from Zapier, Make, or n8n?",
    a: "Simple trigger-action builders work well on the happy path, but collapse when step 4 fails after step 3 already ran or when an AI agent returns bad output. RELAY provides a deterministic state machine, lease-bound fencing tokens, independent verification gates, and partial-failure recovery that preserves completed tasks.",
  },
  {
    q: "Can AI agents silently launch workflows or read my API credentials?",
    a: "Never. AI planning outputs draft proposals only—explicit human approval is required before an AI-generated workflow can activate. During execution, agents invoke allowlisted tools through a server-side Secret Proxy and never receive raw OAuth refresh tokens or API keys.",
  },
  {
    q: "Can RELAY coordinate our existing SaaS tools, internal APIs, and human teams?",
    a: "Yes. Every human desk, REST endpoint, webhook, MCP server, or AI model registers as a typed capability with explicit input/output JSON Schemas and permission scopes—so your team coordinates everything through one unified control plane.",
  },
  {
    q: "What happens if a payment or publishing API times out mid-request?",
    a: "Every task declares a side-effect class (NONE, IDEMPOTENT_EXTERNAL, or NON_IDEMPOTENT_EXTERNAL). If a non-idempotent external call times out ambiguously, RELAY refuses blind auto-retry, preserves all completed upstream tasks, and alerts an operator to verify safely.",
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
          <span className="text-[11px] font-display uppercase tracking-widest text-orange-300 bg-orange-500/10 border border-orange-400/25 px-3.5 py-1 rounded-full">
            Questions &amp; Architecture
          </span>
          <h2 className="font-display text-3xl sm:text-4xl tracking-tight text-white mt-4 leading-tight">
            Built for teams who ask{" "}
            <span className="text-zinc-400">&ldquo;what happens when it breaks?&rdquo;</span>
          </h2>
          <p className="text-zinc-400 text-sm sm:text-base mt-3 leading-relaxed">
            Straight answers on permissions, side-effect safety, human oversight, and crash
            recovery.
          </p>
        </div>

        <div className="lg:col-span-7 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className={`obsidian-surface rounded-2xl border overflow-hidden transition-colors ${
                  isOpen ? "border-orange-400/35" : "border-white/10 hover:border-white/20"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 cursor-pointer"
                >
                  <span className="font-display text-sm sm:text-base text-white">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-300 ${
                      isOpen ? "rotate-180 text-orange-300" : ""
                    }`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-300 ease-out ${
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* High-Contrast Molten Ember Pre-Footer CTA */}
      <div
        id="signup"
        className="faq-cta-reveal relative rounded-3xl sm:rounded-[2.5rem] ember-cta-bg text-white p-8 sm:p-16 overflow-hidden border border-orange-400/25 shadow-2xl"
      >
        <div className="relative z-10 max-w-3xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 text-[11px] font-display uppercase tracking-widest text-[#FAD53E] bg-orange-500/15 border border-orange-400/30 px-3.5 py-1 rounded-full mb-6">
            Work That Keeps Moving
          </span>
          <h2 className="font-display text-3xl sm:text-5xl tracking-tight leading-tight">
            Stop babysitting fragile AI &amp; API pipelines.
          </h2>
          <p className="text-zinc-300 text-sm sm:text-base mt-4 max-w-xl mx-auto leading-relaxed">
            Request early workspace access to test deterministic workflow graphs, human sign-off
            gates, and automatic partial-failure recovery on your real operations.
          </p>

          <div id="trial" className="mt-8 flex justify-center">
            {submitted ? (
              <div className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                You&apos;re on the early-access list. We&apos;ll send your workspace invite soon.
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="flex flex-col sm:flex-row items-center gap-2.5 bg-black/55 border border-orange-400/30 p-1.5 rounded-2xl sm:rounded-full backdrop-blur-md w-full max-w-md"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your work email"
                  aria-label="Work email for early access"
                  className="w-full sm:flex-1 bg-transparent text-white placeholder-zinc-400 text-sm px-4 py-2.5 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl sm:rounded-full bg-white hover:shadow-[0_0_28px_rgba(255,140,40,0.75)] text-[#030103] font-display text-sm transition-all cursor-pointer whitespace-nowrap"
                >
                  Start Free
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
