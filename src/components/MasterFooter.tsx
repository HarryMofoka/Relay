"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";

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
            { y: 40, opacity: 0.35 },
            {
              y: -12,
              opacity: 0.75,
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
      className="pt-10 pb-20 px-4 sm:px-8 max-w-7xl mx-auto"
      data-purpose="master-footer"
    >
      <div className="relative bg-white rounded-3xl sm:rounded-[2.5rem] shadow-xl border border-slate-200/80 p-3 sm:p-5 overflow-hidden">
        {/* Watermark background brand typography */}
        <div
          ref={watermarkRef}
          className="absolute -bottom-10 left-1/2 -translate-x-1/2 text-[100px] sm:text-[160px] md:text-[210px] font-black text-slate-100/70 tracking-tighter watermark-text z-0 select-none"
        >
          RELAY
        </div>

        {/* Main Split Content */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Electric Blue Card */}
          <div className="lg:col-span-4 bg-gradient-to-b from-[#1268F3] to-[#0A48BF] text-white rounded-2xl sm:rounded-3xl p-8 sm:p-10 flex flex-col justify-between shadow-md relative overflow-hidden min-h-[380px]">
            {/* Subtle sheen effect */}
            <div className="absolute -right-12 -top-12 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />

            <div>
              {/* Brand Logo */}
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-white p-1 flex items-center justify-center text-blue-700 shadow-sm">
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                </div>
                <span className="text-2xl font-extrabold tracking-tight">RELAY</span>
              </div>

              {/* Value Proposition Statement */}
              <p className="mt-8 text-white/90 text-sm sm:text-base font-normal leading-relaxed max-w-xs">
                Turn objectives into coordinated execution, powered by AI.
              </p>
            </div>

            {/* Stay in touch & Socials */}
            <div className="mt-12">
              <span className="font-serif italic text-white/80 block mb-3 text-[14px]">
                Stay in touch!
              </span>
              <div className="flex items-center gap-2">
                {/* Discord */}
                <a
                  aria-label="Discord"
                  className="w-9 h-9 rounded-xl bg-black/25 hover:bg-black/40 flex items-center justify-center text-white transition-all hover:scale-105"
                  href="#signup"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                  </svg>
                </a>
                {/* X / Twitter */}
                <a
                  aria-label="X Twitter"
                  className="w-9 h-9 rounded-xl bg-black/25 hover:bg-black/40 flex items-center justify-center text-white transition-all hover:scale-105"
                  href="#signup"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                {/* LinkedIn */}
                <a
                  aria-label="LinkedIn"
                  className="w-9 h-9 rounded-xl bg-black/25 hover:bg-black/40 flex items-center justify-center text-white transition-all hover:scale-105"
                  href="#signup"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                  </svg>
                </a>
                {/* GitHub */}
                <a
                  aria-label="GitHub"
                  className="w-9 h-9 rounded-xl bg-black/25 hover:bg-black/40 flex items-center justify-center text-white transition-all hover:scale-105"
                  href="#docs"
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

          {/* Right Side: Links + Newsletter + Legal */}
          <div className="lg:col-span-8 p-4 sm:p-8 flex flex-col justify-between">
            {/* Top Navigation Columns */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-8">
              {/* Column 1: Navigation */}
              <div>
                <span className="text-sm font-serif italic text-slate-500 mb-4 block">
                  Navigation
                </span>
                <ul className="space-y-2.5 text-xs sm:text-sm font-medium text-slate-700">
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#architecture">
                      How it works
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#platform">
                      Features
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#executors">
                      Agent Pool
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#solutions">
                      Approvals
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#signup">
                      Pricing
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#faq">
                      FAQ
                    </a>
                  </li>
                </ul>
              </div>

              {/* Column 2: Company */}
              <div>
                <span className="text-sm font-serif italic text-slate-500 mb-4 block">Company</span>
                <ul className="space-y-2.5 text-xs sm:text-sm font-medium text-slate-700">
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#platform">
                      About
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#docs">
                      Blog
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#docs">
                      Security
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#faq">
                      Terms and Condition
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-blue-600 transition-colors" href="#faq">
                      Privacy Policy
                    </a>
                  </li>
                </ul>
              </div>

              {/* Column 3: 3D App Accent Box */}
              <div className="hidden md:flex justify-end items-start">
                <div
                  ref={floatLogoRef}
                  className="w-24 h-24 rounded-2xl bg-gradient-to-br from-blue-400 to-blue-600 p-0.5 shadow-xl transform rotate-6 hover:rotate-0 transition-transform duration-300 flex items-center justify-center text-white relative"
                >
                  <svg
                    className="w-12 h-12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                  >
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                  <span className="absolute -bottom-5 text-[10px] font-serif italic text-slate-400 whitespace-nowrap">
                    Reliable sync
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Row: Newsletter Subscription + Copyright */}
            <div className="mt-12 pt-8 border-t border-slate-100 flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
              <p className="text-[11px] text-slate-400 font-medium">
                © 2025 RELAY Technologies Inc. All rights reserved.
              </p>

              {/* Newsletter Input Form */}
              <div className="w-full md:w-auto" data-purpose="footer-newsletter">
                <div className="text-right hidden sm:block mb-2">
                  <span className="text-xs text-slate-500 block leading-tight">
                    Workflows move fast.
                  </span>
                  <span className="text-xs font-bold text-slate-800 leading-tight">
                    Stay ahead with RELAY.
                  </span>
                </div>
                {subscribed ? (
                  <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-full">
                    Subscribed! Welcome to RELAY updates.
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubscribe}
                    className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1 rounded-full shadow-inner w-full sm:w-80"
                  >
                    <input
                      className="bg-transparent border-none text-xs text-slate-800 px-3 py-1.5 focus:outline-none focus:ring-0 flex-1 placeholder-slate-400"
                      placeholder="Enter work email"
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <button
                      className="bg-slate-950 hover:bg-slate-800 text-white font-medium text-xs px-4 py-1.5 rounded-full transition-colors whitespace-nowrap cursor-pointer"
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
