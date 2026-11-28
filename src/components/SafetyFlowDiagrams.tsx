"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { Bot, Check, KeyRound, Lock, ShieldCheck } from "lucide-react";

const QUALITY_CHECKS = [
  { num: "01", label: "Data Format", detail: "Strict structure check" },
  { num: "02", label: "Business Rules", detail: "Budget & field limits" },
  { num: "03", label: "File Integrity", detail: "Complete, non-empty output" },
  { num: "04", label: "API Confirmation", detail: "External status verified" },
  { num: "05", label: "Human Review", detail: "Sign-off on sensitive steps" },
  { num: "06", label: "Next Step Unlocked", detail: "Saved & ready to proceed" },
];

const STATS = [
  { value: 0, prefix: "", suffix: "", label: "Finished steps lost" },
  { value: 6, prefix: "", suffix: "", label: "Quality check layers" },
  { value: 100, prefix: "", suffix: "%", label: "Duplicate-safe actions" },
  { value: 50, prefix: "<", suffix: "ms", label: "Pre-flight check" },
];

interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
}

interface IsolationGeom {
  width: number;
  height: number;
  keys: RectBox;
  bridge: RectBox;
  agent: RectBox;
  isHorizontal: boolean;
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

export function SafetyFlowDiagrams() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const isoStageRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<HTMLDivElement>(null);
  const bridgeRef = useRef<HTMLDivElement>(null);
  const agentRef = useRef<HTMLDivElement>(null);

  const [isoGeom, setIsoGeom] = useState<IsolationGeom | null>(null);

  const updateIsoGeom = useCallback(() => {
    const stage = isoStageRef.current;
    const keys = keysRef.current;
    const bridge = bridgeRef.current;
    const agent = agentRef.current;
    if (!stage || !keys || !bridge || !agent) return;

    const cRect = stage.getBoundingClientRect();
    if (cRect.width === 0 || cRect.height === 0) return;

    const kBox = measureBox(keys, cRect);
    const bBox = measureBox(bridge, cRect);
    const aBox = measureBox(agent, cRect);

    setIsoGeom({
      width: cRect.width,
      height: cRect.height,
      keys: kBox,
      bridge: bBox,
      agent: aBox,
      isHorizontal: bBox.left > kBox.right + 4,
    });
  }, []);

  useEffect(() => {
    const stage = isoStageRef.current;
    if (!stage) return;

    const raf = requestAnimationFrame(updateIsoGeom);
    const ro = new ResizeObserver(() => requestAnimationFrame(updateIsoGeom));
    ro.observe(stage);
    [keysRef, bridgeRef, agentRef].forEach((r) => {
      if (r.current) ro.observe(r.current);
    });

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => requestAnimationFrame(updateIsoGeom));
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [updateIsoGeom]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".safety-reveal", {
          y: 28,
          opacity: 0,
          duration: 0.8,
          stagger: 0.12,
          ease: "power3.out",
          onComplete: updateIsoGeom,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            once: true,
          },
        });

        if (beamRef.current) {
          gsap.fromTo(
            beamRef.current,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: "none",
              scrollTrigger: {
                trigger: ".quality-funnel",
                start: "top 75%",
                end: "bottom 70%",
                scrub: 0.7,
              },
            }
          );
        }

        gsap.utils.toArray<HTMLElement>(".stat-num").forEach((el) => {
          const target = Number(el.dataset.target ?? "0");
          const prefix = el.dataset.prefix ?? "";
          const suffix = el.dataset.suffix ?? "";
          const obj = { val: 0 };

          gsap.to(obj, {
            val: target,
            duration: 1.25,
            ease: "power2.out",
            scrollTrigger: {
              trigger: ".stats-strip",
              start: "top 88%",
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
      id="safety"
      className="relative py-24 md:py-32 px-6 sm:px-10 max-w-6xl mx-auto"
    >
      {/* Minimal Header */}
      <div className="safety-reveal mb-12 max-w-2xl">
        <span
          className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/50 block mb-3"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          03 · Built-In Safeguards
        </span>
        <h2
          className="text-3xl sm:text-5xl font-normal tracking-[-0.02em] text-white leading-[1.1]"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          Protected credentials.{" "}
          <span className="font-serif italic text-white/65 font-normal">
            Verified outcomes.
          </span>
        </h2>
      </div>

      {/* Side-by-Side Visual Diagrams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Diagram 3: Credential Isolation Flow */}
        <div className="safety-reveal lg:col-span-7 liquid-glass-panel rounded-[32px] p-7 sm:p-9 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <h3
                className="text-xl sm:text-2xl font-normal text-white tracking-tight"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                AI never touches your keys
              </h3>
              <span className="text-[10px] font-mono uppercase tracking-wider text-white/55 px-2.5 py-1 rounded-full bg-white/[0.06]">
                Isolation Flow
              </span>
            </div>
            <p className="text-sm text-white/55">
              Agents only invoke approved actions through an encrypted server bridge.
            </p>
          </div>

          {/* Measured Fluid Isolation Diagram */}
          <div ref={isoStageRef} className="relative my-8 py-6">
            {isoGeom && isoGeom.isHorizontal && (
              <svg
                aria-hidden="true"
                width={isoGeom.width}
                height={isoGeom.height}
                viewBox={`0 0 ${isoGeom.width} ${isoGeom.height}`}
                className="absolute inset-0 pointer-events-none z-20 overflow-visible"
              >
                {/* Exact Centered Security Boundary Line Above & Below Bridge */}
                <line
                  x1={isoGeom.bridge.cx}
                  y1={0}
                  x2={isoGeom.bridge.cx}
                  y2={Math.max(0, isoGeom.bridge.top - 8)}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1.2"
                  strokeDasharray="4 5"
                />
                <line
                  x1={isoGeom.bridge.cx}
                  y1={isoGeom.bridge.bottom + 8}
                  x2={isoGeom.bridge.cx}
                  y2={isoGeom.height}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1.2"
                  strokeDasharray="4 5"
                />

                {/* Keys Right -> Bridge Left */}
                <path
                  id="cred-in"
                  d={`M ${isoGeom.keys.right} ${isoGeom.keys.cy} L ${isoGeom.bridge.left} ${isoGeom.bridge.cy}`}
                  fill="none"
                  stroke="rgba(255,255,255,0.38)"
                  strokeWidth="1.6"
                  className="animate-flow-dash"
                />

                {/* Bridge Right -> AI Agent Left */}
                <path
                  id="cred-out"
                  d={`M ${isoGeom.bridge.right} ${isoGeom.bridge.cy} L ${isoGeom.agent.left} ${isoGeom.agent.cy}`}
                  fill="none"
                  stroke="rgba(110,231,183,0.8)"
                  strokeWidth="1.8"
                  className="animate-flow-dash"
                />

                {/* Edge Port Anchor Dots */}
                {[
                  { x: isoGeom.keys.right, y: isoGeom.keys.cy, emerald: false },
                  { x: isoGeom.bridge.left, y: isoGeom.bridge.cy, emerald: false },
                  { x: isoGeom.bridge.right, y: isoGeom.bridge.cy, emerald: true },
                  { x: isoGeom.agent.left, y: isoGeom.agent.cy, emerald: true },
                ].map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r="3.2"
                    fill={pt.emerald ? "#6ee7b7" : "#ffffff"}
                    stroke="#000000"
                    strokeWidth="1"
                  />
                ))}

                {/* Traveling Signals */}
                <circle r="3" fill="#ffffff">
                  <animateMotion dur="1.8s" repeatCount="indefinite">
                    <mpath href="#cred-in" />
                  </animateMotion>
                </circle>
                <circle r="3.2" fill="#6ee7b7">
                  <animateMotion dur="1.8s" repeatCount="indefinite" begin="0.5s">
                    <mpath href="#cred-out" />
                  </animateMotion>
                </circle>
              </svg>
            )}

            {/* Vertical Mobile Connectors */}
            {isoGeom && !isoGeom.isHorizontal && (
              <svg
                aria-hidden="true"
                width={isoGeom.width}
                height={isoGeom.height}
                viewBox={`0 0 ${isoGeom.width} ${isoGeom.height}`}
                className="absolute inset-0 pointer-events-none z-20"
              >
                <line
                  x1={isoGeom.keys.cx}
                  y1={isoGeom.keys.bottom}
                  x2={isoGeom.bridge.cx}
                  y2={isoGeom.bridge.top}
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="1.6"
                  className="animate-flow-dash"
                />
                <line
                  x1={isoGeom.bridge.cx}
                  y1={isoGeom.bridge.bottom}
                  x2={isoGeom.agent.cx}
                  y2={isoGeom.agent.top}
                  stroke="rgba(110,231,183,0.8)"
                  strokeWidth="1.6"
                  className="animate-flow-dash"
                />
              </svg>
            )}

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-7 sm:gap-8 items-center">
              {/* Left: Encrypted Keys */}
              <div
                ref={keysRef}
                className="liquid-glass-node rounded-2xl border border-white/15 p-4 space-y-2"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                  <KeyRound size={14} className="text-white/75" />
                  Your API Keys
                </div>
                <div className="space-y-1.5 text-[10px] font-mono text-white/55">
                  <div className="px-2 py-1 rounded bg-white/[0.04]">CRM_KEY · ••••</div>
                  <div className="px-2 py-1 rounded bg-white/[0.04]">BILLING · ••••</div>
                </div>
              </div>

              {/* Center: Encrypted Bridge */}
              <div
                ref={bridgeRef}
                className="liquid-glass-node rounded-2xl border border-white/30 p-4 text-center shadow-[0_0_32px_-12px_rgba(255,255,255,0.25)]"
              >
                <div className="w-9 h-9 mx-auto rounded-full bg-white/10 border border-white/25 flex items-center justify-center text-white mb-2">
                  <Lock size={15} strokeWidth={1.6} />
                </div>
                <div
                  className="text-xs font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Encrypted Bridge
                </div>
                <div className="text-[10px] text-white/50 mt-0.5">Raw keys stay here</div>
              </div>

              {/* Right: Guarded AI Agent */}
              <div
                ref={agentRef}
                className="liquid-glass-node rounded-2xl border border-emerald-400/30 p-4 space-y-2"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                  <Bot size={14} className="text-emerald-300" />
                  AI Agent
                </div>
                <div className="text-[10px] text-emerald-300/90 font-mono bg-emerald-400/10 px-2 py-1 rounded">
                  Approved tools only
                </div>
                <div className="text-[10px] text-white/45">0 raw credentials visible</div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-white/55">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={14} className="text-white/75" />
              Strict workspace permissions on every run
            </span>
            <span className="font-mono text-[11px] text-white/45">Keys hidden from prompts</span>
          </div>
        </div>

        {/* Diagram 4: Scroll-Scrubbed 6-Layer Quality Funnel (Exact Rail-Center Alignment) */}
        <div className="safety-reveal quality-funnel lg:col-span-5 liquid-glass-panel rounded-[32px] p-7 sm:p-9 flex flex-col justify-between">
          <div className="mb-6">
            <h3
              className="text-xl sm:text-2xl font-normal text-white tracking-tight"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Checked six ways
            </h3>
            <p className="text-sm text-white/55 mt-1">
              Never trust AI guesswork alone before moving on.
            </p>
          </div>

          <div className="relative pl-8 space-y-3">
            {/* Vertical Scrubbed Light Beam centered at x=12px */}
            <div
              aria-hidden="true"
              className="absolute left-[11px] top-4 bottom-4 w-[2px] bg-white/10 overflow-hidden rounded-full"
            >
              <div
                ref={beamRef}
                className="w-full h-full bg-gradient-to-b from-white via-white/80 to-emerald-300 origin-top"
              />
            </div>

            {QUALITY_CHECKS.map((step, i) => (
              <div
                key={step.num}
                className="relative flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-2.5"
              >
                {/* 10px dot at left=-25px relative to pl-8 (32 - 25 = 7px, center at 7 + 5 = 12px!) */}
                <span
                  aria-hidden="true"
                  className={`absolute -left-[25px] top-1/2 -translate-y-1/2 w-[10px] h-[10px] rounded-full border z-10 ${
                    i === QUALITY_CHECKS.length - 1
                      ? "bg-emerald-400 border-emerald-200"
                      : "bg-black border-white/80"
                  }`}
                />
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[10px] font-mono text-white/40">{step.num}</span>
                  <span
                    className="text-xs font-medium text-white truncate"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {step.label}
                  </span>
                </div>
                <span className="text-[11px] text-white/45 truncate flex items-center gap-1">
                  {i === QUALITY_CHECKS.length - 1 && (
                    <Check size={12} className="text-emerald-300 shrink-0" />
                  )}
                  {step.detail}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Minimal 4-Stat Monochrome Strip */}
      <div className="stats-strip safety-reveal mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STATS.map((s) => (
          <div key={s.label} className="liquid-glass-panel rounded-2xl p-5">
            <div
              className="stat-num text-3xl sm:text-4xl font-normal tracking-tight text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
              data-target={s.value}
              data-prefix={s.prefix}
              data-suffix={s.suffix}
            >
              {s.prefix}
              {s.value}
              {s.suffix}
            </div>
            <div className="text-xs text-white/50 mt-1.5">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
