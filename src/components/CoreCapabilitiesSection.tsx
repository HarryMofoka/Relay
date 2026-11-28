"use client";

import { useRef } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { RefreshCcw, ShieldCheck, Users } from "lucide-react";

const METRICS = [
  { value: 0, suffix: "", label: "Verified Tasks Lost on Recovery", mono: "PRESERVED" },
  { value: 6, suffix: "", label: "Independent Verification Gates", mono: "VERIFIED" },
  { value: 100, suffix: "%", label: "Idempotent State Transitions", mono: "DURABLE" },
  { value: 50, prefix: "<", suffix: "ms", label: "Dependency Cycle Check Target", mono: "O(V + E)" },
];

export function CoreCapabilitiesSection() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".cap-card", {
          y: 34,
          opacity: 0,
          duration: 0.7,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: ".cap-grid",
            start: "top 82%",
            once: true,
          },
        });

        gsap.utils.toArray<HTMLElement>(".metric-counter").forEach((el) => {
          const target = Number(el.dataset.target ?? "0");
          const prefix = el.dataset.prefix ?? "";
          const suffix = el.dataset.suffix ?? "";
          const obj = { val: 0 };

          gsap.to(obj, {
            val: target,
            duration: 1.4,
            ease: "power2.out",
            scrollTrigger: {
              trigger: ".metrics-bar",
              start: "top 86%",
              once: true,
            },
            onUpdate: () => {
              el.textContent = `${prefix}${Math.round(obj.val)}${suffix}`;
            },
          });
        });
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      className="py-20 md:py-28 bg-[#050404] border-y border-white/10"
      data-purpose="capabilities-section"
      id="executors"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-8">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-[11px] font-display uppercase tracking-widest text-orange-300">
            Autonomous Reliability
          </span>
          <h2 className="font-display text-3xl sm:text-5xl tracking-tight text-white mt-3 leading-tight">
            Engineered for mission-critical operations
          </h2>
          <p className="text-zinc-400 text-sm sm:text-base mt-3 leading-relaxed">
            A fault-tolerant runtime bringing predictable reliability to AI agents, cloud APIs, and
            human approval workflows.
          </p>
        </div>

        <div className="cap-grid grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Feature 1 */}
          <div className="cap-card p-7 rounded-3xl obsidian-surface border border-white/10 hover:border-orange-400/35 transition-all duration-300 group hover:-translate-y-1">
            <div className="w-11 h-11 rounded-xl bg-orange-500/15 border border-orange-400/25 text-orange-300 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform">
              <RefreshCcw className="w-5 h-5" />
            </div>
            <h3 className="font-display text-xl text-white mb-2.5">Automated Self-Healing</h3>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              When an agent produces invalid output or an endpoint times out, RELAY isolates the
              step, switches to a healthy fallback executor, or triggers clean compensation paths.
            </p>
          </div>

          {/* Feature 2 */}
          <div className="cap-card p-7 rounded-3xl obsidian-surface border border-white/10 hover:border-orange-400/35 transition-all duration-300 group hover:-translate-y-1">
            <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/25 text-[#FAD53E] flex items-center justify-center mb-5 group-hover:scale-110 transition-transform">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-display text-xl text-white mb-2.5">Deterministic State Engine</h3>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Every transition commits atomically inside a strict workflow state machine. Pause,
              resume, inspect, and audit runs across server restarts without corrupting progress.
            </p>
          </div>

          {/* Feature 3 */}
          <div className="cap-card p-7 rounded-3xl obsidian-surface border border-white/10 hover:border-orange-400/35 transition-all duration-300 group hover:-translate-y-1">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="font-display text-xl text-white mb-2.5">Unified Human &amp; AI Pool</h3>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Combine leading LLMs, internal microservices, third-party SaaS connectors, and human
              review desks inside one predictable execution graph.
            </p>
          </div>
        </div>

        {/* Kinetic Protocol Invariant Metrics Strip */}
        <div className="metrics-bar mt-14 pt-12 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-5">
          {METRICS.map((m) => (
            <div
              key={m.label}
              className="rounded-2xl bg-black/70 border border-white/10 p-5 flex flex-col justify-between"
            >
              <div className="mb-3">
                <span className="text-[10px] font-mono uppercase tracking-wider text-orange-300 bg-orange-500/10 px-2 py-0.5 rounded border border-orange-400/20">
                  {m.mono}
                </span>
              </div>
              <div
                className="metric-counter font-display text-3xl sm:text-4xl tracking-tight text-white"
                data-target={m.value}
                data-prefix={m.prefix ?? ""}
                data-suffix={m.suffix}
              >
                {m.prefix ?? ""}
                {m.value}
                {m.suffix}
              </div>
              <p className="text-xs text-zinc-400 mt-1.5">{m.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
