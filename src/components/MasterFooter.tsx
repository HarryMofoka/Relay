"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { RelayLogoMark } from "@/components/CinematicHero";

export function MasterFooter() {
  ensureGsapPlugins();

  const footerRef = useRef<HTMLElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);
  const floatLogoRef = useRef<HTMLDivElement>(null);

  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (watermarkRef.current && footerRef.current) {
          gsap.fromTo(
            watermarkRef.current,
            { y: 36, opacity: 0.16 },
            {
              y: -10,
              opacity: 0.48,
              ease: "none",
              scrollTrigger: {
                trigger: footerRef.current,
                start: "top bottom",
                end: "bottom bottom",
                scrub: 1,
              },
            }
          );
        }

        if (floatLogoRef.current) {
          gsap.to(floatLogoRef.current, {
            y: -8,
            duration: 2.6,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
          });
        }
      });
    },
    { scope: footerRef }
  );

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  };

  return (
    <footer
      ref={footerRef}
      className="relative z-10 pt-8 pb-20 px-4 sm:px-8 max-w-7xl mx-auto"
      data-purpose="master-footer"
    >
      <div className="relative liquid-glass-panel rounded-3xl sm:rounded-[2.5rem] shadow-2xl p-3 sm:p-5 overflow-hidden">
        {/* Watermark background brand typography */}
        <div
          ref={watermarkRef}
          className="absolute -bottom-10 left-1/2 -translate-x-1/2 text-[100px] sm:text-[160px] md:text-[210px] font-semibold text-white/[0.045] tracking-tight watermark-text z-0 select-none"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          RELAY
        </div>

        {/* Main Split Content */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Brushed Obsidian & Liquid Silver Card (Same layout, monochrome colors) */}
          <div className="lg:col-span-4 bg-gradient-to-b from-white/[0.15] via-zinc-900/95 to-black text-white rounded-2xl sm:rounded-3xl p-8 sm:p-10 flex flex-col justify-between shadow-md border border-white/15 relative overflow-hidden min-h-[360px]">
            <div className="absolute -right-12 -top-12 w-44 h-44 bg-white/15 rounded-full blur-2xl pointer-events-none" />

            <div>
              {/* Brand Logo */}
              <div className="flex items-center gap-3">
                <RelayLogoMark className="w-7 h-7" />
                <span
                  className="text-2xl font-semibold tracking-tight"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  RELAY
                </span>
              </div>

              {/* Value Proposition Statement */}
              <p className="mt-8 text-white/80 text-sm sm:text-base font-normal leading-relaxed max-w-xs">
                Work that keeps moving. Coordinate AI, people, and APIs with resilient workflows.
              </p>
            </div>

            {/* Stay in touch & Socials */}
            <div className="mt-12">
              <span
                className="text-white/65 block mb-3 text-xs tracking-[0.12em] uppercase font-medium"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Stay in touch
              </span>
              <div className="flex items-center gap-2">
                {/* X / Twitter */}
                <a
                  aria-label="X Twitter"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-white transition-all hover:scale-105"
                  href="#signup"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                {/* LinkedIn */}
                <a
                  aria-label="LinkedIn"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-white transition-all hover:scale-105"
                  href="#signup"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                  </svg>
                </a>
                {/* GitHub */}
                <a
                  aria-label="GitHub"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-white transition-all hover:scale-105"
                  href="#safety"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                      fillRule="evenodd"
                    />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Right Side: Links + Floating Emblem + Newsletter */}
          <div className="lg:col-span-8 p-4 sm:p-8 flex flex-col justify-between">
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-8">
              {/* Column 1 */}
              <div>
                <span
                  className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/55 mb-4 block"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Navigation
                </span>
                <ul className="space-y-2.5 text-xs sm:text-sm font-medium text-white/55">
                  <li>
                    <a className="hover:text-white transition-colors" href="#top">
                      Overview
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#flows">
                      Live Flows
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#recovery">
                      Self-Healing
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#safety">
                      Safeguards
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#faq">
                      FAQ
                    </a>
                  </li>
                </ul>
              </div>

              {/* Column 2 */}
              <div>
                <span
                  className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/55 mb-4 block"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Company
                </span>
                <ul className="space-y-2.5 text-xs sm:text-sm font-medium text-white/55">
                  <li>
                    <a className="hover:text-white transition-colors" href="#flows">
                      About RELAY
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#safety">
                      Security
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#recovery">
                      Reliability
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#faq">
                      Terms of Service
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-white transition-colors" href="#faq">
                      Privacy Policy
                    </a>
                  </li>
                </ul>
              </div>

              {/* Column 3: Floating Monochrome Liquid-Glass Badge */}
              <div className="hidden md:flex justify-end items-start">
                <div
                  ref={floatLogoRef}
                  className="w-24 h-24 rounded-2xl bg-gradient-to-br from-white/20 via-zinc-900 to-black border border-white/20 p-0.5 shadow-[0_18px_50px_rgba(255,255,255,0.1)] transform rotate-6 hover:rotate-0 transition-transform duration-300 flex items-center justify-center relative"
                >
                  <RelayLogoMark className="w-12 h-12" />
                  <span className="absolute -bottom-6 text-[10px] tracking-[0.1em] uppercase text-white/45 whitespace-nowrap">
                    Always moving
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Row: Copyright + Newsletter */}
            <div className="mt-12 pt-8 border-t border-white/10 flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
              <p className="text-[11px] text-white/45 font-medium">
                © 2026 RELAY. All rights reserved.
              </p>

              <div className="w-full md:w-auto" data-purpose="footer-newsletter">
                <div className="text-right hidden sm:block mb-2">
                  <span className="text-xs text-white/45 block leading-tight">
                    Workflows move fast.
                  </span>
                  <span
                    className="text-xs font-medium text-white leading-tight"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Stay ahead with RELAY.
                  </span>
                </div>
                {subscribed ? (
                  <div className="text-xs font-medium text-emerald-300 bg-emerald-400/15 border border-emerald-400/30 px-4 py-2 rounded-full">
                    Subscribed! Welcome to RELAY updates.
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubscribe}
                    className="liquid-glass flex items-center gap-2 p-1 rounded-full w-full sm:w-80"
                  >
                    <input
                      className="bg-transparent border-none text-xs text-white px-3 py-1.5 focus:outline-none focus:ring-0 flex-1 placeholder-white/45"
                      placeholder="Enter work email"
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <button
                      className="bg-white hover:shadow-[0_0_24px_rgba(255,255,255,0.3)] text-black font-medium text-xs px-4 py-1.5 rounded-full transition-all whitespace-nowrap cursor-pointer"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                      type="submit"
                    >
                      Subscribe
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
