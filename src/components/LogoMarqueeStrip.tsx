"use client";

import { Bot, Cpu, Database, Globe, Lock, ShieldCheck, Smartphone, Webhook } from "lucide-react";

const ECOSYSTEM_ITEMS = [
  { label: "Claude & OpenAI Agents", icon: Bot },
  { label: "MCP Tool Servers", icon: Cpu },
  { label: "REST & Signed Webhooks", icon: Webhook },
  { label: "Human Approval Desks", icon: ShieldCheck },
  { label: "Transactional PostgreSQL", icon: Database },
  { label: "KMS Credential Proxy", icon: Lock },
  { label: "Installable Web & PWA", icon: Smartphone },
  { label: "Optional Solana Anchors", icon: Globe },
];

export function LogoMarqueeStrip() {
  return (
    <section
      aria-label="Supported execution layers"
      className="w-full bg-white border-b border-slate-200/80 py-6 overflow-hidden relative"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-8 mb-3 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          One Fault-Tolerant Coordination Layer Across Every Executor
        </p>
      </div>

      <div className="relative flex overflow-hidden">
        {/* Soft fade masks */}
        <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-24 bg-gradient-to-r from-white to-transparent z-10" />
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-white to-transparent z-10" />

        <div className="flex items-center gap-4 animate-marquee whitespace-nowrap will-change-transform">
          {[...ECOSYSTEM_ITEMS, ...ECOSYSTEM_ITEMS].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={`${item.label}-${idx}`}
                className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-50 border border-slate-200/80 text-slate-700 text-xs font-semibold shadow-2xs hover:border-cyan-300 hover:bg-cyan-50/40 transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
