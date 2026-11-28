"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { ArrowRight, CheckCircle2, ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "How is RELAY different from Zapier, Make, or n8n?",
    a: "Simple trigger-action tools break down when step 4 fails after step 3 already ran. RELAY saves every finished step, checks outputs independently, and reroutes broken steps without starting over.",
  },
  {
    q: "Can AI agents silently launch workflows or see my API keys?",
    a: "Never. AI only drafts plans—explicit human approval launches them. During a run, agents call approved tools through an encrypted server bridge and never see your raw keys.",
  },
  {
    q: "Can RELAY work with our existing SaaS apps, internal APIs, and team?",
    a: "Yes. Connect your people, REST APIs, webhooks, and AI models inside one calm workspace with clear permissions.",
  },
  {
    q: "What happens if a payment or publish API times out mid-request?",
    a: "One-time actions pause safely on timeouts instead of blindly retrying. Completed steps stay saved while your team confirms status.",
  },
];

export function MinimalFaqAndCta() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".faq-reveal", {
          y: 26,
          opacity: 0,
          duration: 0.8,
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
    <section ref={sectionRef} className="relative py-20 md:py-28 px-6 sm:px-10 max-w-6xl mx-auto space-y-24">
      {/* Minimal FAQ */}
      <div id="faq" className="faq-reveal grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5">
          <span
            className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/50 block mb-3"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            04 · Common Questions
          </span>
          <h2
            className="text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-white leading-[1.15]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Built for teams who ask{" "}
            <span className="font-serif italic text-white/65 font-normal">
              &ldquo;what if it breaks?&rdquo;
            </span>
          </h2>
        </div>

        <div className="lg:col-span-7 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className={`liquid-glass-panel rounded-2xl transition-all duration-300 ${
                  isOpen ? "bg-white/[0.05]" : ""
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 cursor-pointer"
                >
                  <span
                    className="text-sm sm:text-[15px] font-medium text-white"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {item.q}
                  </span>
                  <ChevronDown
                    size={16}
                    className={`text-white/55 shrink-0 transition-transform duration-300 ${
                      isOpen ? "rotate-180 text-white" : ""
                    }`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-300 ease-out ${
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-5 text-sm text-white/60 leading-relaxed">{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Serene Liquid-Glass CTA */}
      <div
        id="signup"
        className="faq-reveal liquid-glass-panel rounded-[36px] p-10 sm:p-16 text-center relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[480px] h-[220px] rounded-full bg-white/[0.06] blur-3xl"
        />

        <div className="relative z-10 max-w-2xl mx-auto">
          <span
            className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/55 block mb-4"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Early Access
          </span>
          <h2
            className="text-3xl sm:text-5xl font-normal tracking-[-0.02em] text-white leading-[1.1]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Stop babysitting fragile{" "}
            <span className="font-serif italic text-white/70 font-normal">AI workflows.</span>
          </h2>
          <p className="text-white/55 text-sm sm:text-[15px] mt-4 max-w-md mx-auto leading-relaxed">
            Request early workspace access to run reliable multi-step workflows across your people,
            AI agents, and APIs.
          </p>

          <div className="mt-8 flex justify-center">
            {submitted ? (
              <div className="liquid-glass inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full text-emerald-300 text-sm">
                <CheckCircle2 size={16} />
                You&apos;re on the list. We&apos;ll send your workspace invite soon.
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="liquid-glass flex flex-col sm:flex-row items-center gap-2 p-1.5 rounded-2xl sm:rounded-full w-full max-w-md"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your work email"
                  aria-label="Work email for early access"
                  className="w-full sm:flex-1 bg-transparent text-white placeholder-white/45 text-sm px-4 py-2.5 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl sm:rounded-full bg-white text-black text-sm font-medium transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_0_28px_4px_rgba(255,255,255,0.22)] active:scale-[0.97] cursor-pointer whitespace-nowrap"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Start Free
                  <ArrowRight size={15} />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
