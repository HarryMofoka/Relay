"use client";

import { Bot, Cpu, Database, FileCheck2, Lock, ShieldCheck, Smartphone, Webhook } from "lucide-react";

const ECOSYSTEM_ITEMS = [
  { label: "AI Models & Autonomous Agents", icon: Bot },
  { label: "Connected Tool Integrations", icon: Cpu },
  { label: "REST APIs & Webhooks", icon: Webhook },
  { label: "Human Approval Desks", icon: ShieldCheck },
  { label: "Crash-Safe Progress Saving", icon: Database },
  { label: "Encrypted API Key Manager", icon: Lock },
  { label: "Responsive Web & Mobile App", icon: Smartphone },
  { label: "Complete Activity History", icon: FileCheck2 },
];

export function LogoMarqueeStrip() {
  return (
    <section
      aria-label="Supported execution layers"
      className="w-full bg-black border-y border-white/10 py-6 overflow-hidden relative"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-8 mb-3.5 text-center">
        <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-zinc-500">
          One Resilient Coordination Layer Across Every Team, Tool &amp; Agent
        </p>
      </div>

      <div className="relative flex overflow-hidden">
        <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-24 bg-gradient-to-r from-black to-transparent z-10" />
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-black to-transparent z-10" />

        <div className="flex items-center gap-3.5 animate-marquee whitespace-nowrap will-change-transform">
          {[...ECOSYSTEM_ITEMS, ...ECOSYSTEM_ITEMS].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={`${item.label}-${idx}`}
                className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/[0.04] border border-white/10 text-zinc-300 text-xs font-medium hover:border-orange-400/40 hover:bg-orange-500/10 hover:text-white transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
