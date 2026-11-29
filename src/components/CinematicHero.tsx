"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { gsap } from "@/lib/gsap";
import { Lock, Menu, X } from "lucide-react";

const HERO_VIDEO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260510_060007_60275ce7-030c-4668-a160-8f364ec537d3.mp4";

const NAV_LINKS = [
  { label: "FLOWS", href: "#flows" },
  { label: "RECOVERY", href: "#recovery" },
  { label: "SAFETY", href: "#safety" },
  { label: "FAQ", href: "#faq" },
];

export function RelayLogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <mask id="relay-sparkle-cutout">
          <rect width="32" height="32" fill="#ffffff" />
          <path
            d="M16 4.5 C16.7 11.4 20.6 15.3 27.5 16 C20.6 16.7 16.7 20.6 16 27.5 C15.3 20.6 11.4 16.7 4.5 16 C11.4 15.3 15.3 11.4 16 4.5 Z"
            fill="#000000"
          />
        </mask>
      </defs>
      <circle cx="16" cy="16" r="15" fill="#ffffff" mask="url(#relay-sparkle-cutout)" />
    </svg>
  );
}

export function CinematicHero() {
  const videoWrapperRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  /* Mount fade-in choreography */
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  /* GSAP-driven smooth mouse parallax on fixed background video */
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const videoBg = videoWrapperRef.current;
    if (reduced || !videoBg) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const cx = window.innerWidth / 2 || 1;
      const cy = window.innerHeight / 2 || 1;
      targetX = ((e.clientX - cx) / cx) * 20;
      targetY = ((e.clientY - cy) / cy) * 20;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;
      gsap.set(videoBg, { x: currentX, y: currentY });
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <>
      {/* Fixed Full-Viewport Cinematic Video Background (z-0) */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-black">
        <div ref={videoWrapperRef} className="w-full h-full scale-[1.08] origin-center will-change-transform">
          <video
            src={HERO_VIDEO_URL}
            autoPlay
            muted
            loop
            playsInline
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = 1.25;
            }}
            className="w-full h-full object-cover"
          />
        </div>
        {/* Subtle cinematic vignette for crisp monochrome typography */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/75"
        />
      </div>

      {/* Fixed Top Liquid-Glass Header (z-50) */}
      <header className="fixed top-0 left-0 right-0 z-50 px-6 sm:px-10 py-6 sm:py-8 flex justify-between items-center">
        <a
          href="#top"
          className="text-[17px] font-semibold tracking-tight text-white hover:opacity-85 transition-opacity"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-80">TM</sup>
        </a>

        <nav
          aria-label="Primary navigation"
          className="liquid-glass rounded-full px-2 py-2 hidden md:flex items-center gap-1"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-[11px] font-medium tracking-[0.12em] text-white/90 hover:text-white px-4 py-1.5 rounded-full transition-colors duration-200 hover:bg-white/[0.06]"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/demo"
            className="hidden sm:inline-block text-[11px] font-medium tracking-[0.12em] text-white/75 hover:text-white px-2.5 py-2 transition-colors duration-200"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            LIVE DEMO
          </Link>

          <Link
            href="/login"
            className="hidden sm:inline-block text-[11px] font-medium tracking-[0.12em] text-white/75 hover:text-white px-2.5 py-2 transition-colors duration-200"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            LOG IN
          </Link>

          <Link
            href="/signup"
            className="liquid-glass rounded-full px-5 py-2.5 text-[11px] font-medium tracking-[0.12em] text-white/90 hover:text-white transition-colors duration-200 hover:bg-white/[0.06]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            START FREE
          </Link>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden liquid-glass w-10 h-10 rounded-full flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X size={16} strokeWidth={1.6} /> : <Menu size={16} strokeWidth={1.6} />}
          </button>
        </div>
      </header>

      {/* Mobile Liquid-Glass Dropdown */}
      {mobileMenuOpen && (
        <div className="fixed top-20 left-6 right-6 z-50 md:hidden liquid-glass-panel rounded-3xl p-4 flex flex-col gap-1">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-3 rounded-2xl text-[12px] font-medium tracking-[0.14em] text-white/90 hover:text-white hover:bg-white/[0.06] transition-colors"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {item.label}
            </a>
          ))}
          <div className="h-px bg-white/10 my-1.5 mx-2" />
          <Link
            href="/login"
            onClick={() => setMobileMenuOpen(false)}
            className="px-4 py-3 rounded-2xl text-[12px] font-medium tracking-[0.14em] text-white/85 hover:text-white hover:bg-white/[0.06] transition-colors"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            LOG IN
          </Link>
        </div>
      )}

      {/* Full-Viewport Cinematic Hero Stage */}
      <section
        id="top"
        aria-label="RELAY Hero"
        className="relative z-20 h-screen min-h-[680px] w-full flex flex-col items-center justify-between"
      >
        {/* Top Centered Headline (top: 120px) */}
        <div
          className={`absolute top-[120px] inset-x-0 px-6 flex justify-center transition-all duration-1000 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
          }`}
        >
          <h1
            className="text-center font-normal"
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: "clamp(40px, 5.4vw, 72px)",
              lineHeight: 1.1,
              letterSpacing: "-0.02em",
            }}
          >
            <span className="block text-white">Work that keeps moving.</span>
            <span className="block text-white/55">Even when a step fails.</span>
          </h1>
        </div>

        {/* Bottom Block (bottom: 56px, delay-300) */}
        <div
          className={`absolute bottom-14 inset-x-0 px-6 flex flex-col items-center gap-6 transition-all duration-1000 delay-300 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
          }`}
        >
          <p className="max-w-[620px] text-[15px] leading-relaxed text-center">
            <span className="text-white">
              Coordinate AI agents, people, and business APIs inside one calm workflow.
            </span>
            <span className="text-white/55">
              {" "}
              Completed work stays saved, every output is checked, and broken steps recover cleanly.
            </span>
          </p>

          <Link
            href="/signup"
            className="bg-white text-black text-[15px] font-medium rounded-full px-8 py-3.5 transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_0_32px_4px_rgba(255,255,255,0.2)] active:scale-[0.97]"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Start a workflow free
          </Link>

          <div
            className="flex items-center gap-2 text-[11px] font-medium tracking-[0.14em] text-white/70"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <Lock size={13} strokeWidth={1.5} className="shrink-0" />
            <span>ENCRYPTED BY DESIGN. ZERO CREDENTIAL LEAKS.</span>
          </div>
        </div>
      </section>
    </>
  );
}
