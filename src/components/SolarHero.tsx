"use client";

import { useEffect, useRef, useState } from "react";

const GLOW_PLATE_URL =
  "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/7e2a7695-c32b-4179-9c90-cae865819272.jpg";
const GLOW_VIDEO_URL =
  "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/6ad9485f-ab40-444b-bd3c-40dcb9bd0e2f.mp4";

type ModalKind = "demo" | "start" | "login" | null;

const MODAL_CONTENT: Record<
  Exclude<ModalKind, null>,
  { title: string; copy: string; steps: { label: string; text: string }[]; cta: string; href?: string }
> = {
  demo: {
    title: "RELAY Recovery Walkthrough",
    copy: "See how RELAY keeps complex digital workflows moving when an AI agent or API fails mid-run.",
    steps: [
      {
        label: "01. Plan & Approve:",
        text: "Turn plain-language goals into a clear step-by-step workflow with explicit human approval before anything runs.",
      },
      {
        label: "02. Check Every Output:",
        text: "Validate each step against strict data formats, business rules, and human review desks before moving forward.",
      },
      {
        label: "03. Recover Without Restart:",
        text: "Completed steps stay safely saved while crashed or timed-out tasks reassign and continue downstream.",
      },
    ],
    cta: "Jump to Live Recovery Simulator",
    href: "#recovery",
  },
  start: {
    title: "Start Free with RELAY",
    copy: "Spin up a workspace to coordinate people, business APIs, and guarded AI agents without fragile glue scripts.",
    steps: [
      {
        label: "No Duplicate Runs:",
        text: "One-time API actions (like billing or publishing) pause safely on timeouts instead of double-charging or double-sending.",
      },
      {
        label: "Encrypted Credential Manager:",
        text: "Your API keys and account credentials stay encrypted on the server—never exposed to AI prompts or browser storage.",
      },
    ],
    cta: "Request Early Access",
    href: "#signup",
  },
  login: {
    title: "Sign in to RELAY",
    copy: "Protected team sessions secure your workspaces, human approval queues, and connected app credentials.",
    steps: [
      {
        label: "Workspace Isolation:",
        text: "Role-based permissions keep every team, approval step, and activity log cleanly separated.",
      },
    ],
    cta: "Request Sandbox Invite",
    href: "#signup",
  },
};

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

export function SolarHero() {
  const heroRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);

  const [videoReady, setVideoReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalKind, setModalKind] = useState<ModalKind>(null);

  /* 1. Load & fade in the 4s motion loop once its first frame is ready (skipped under reduced motion) */
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const video = videoRef.current;
    if (reduced || !video) return;

    let cancelled = false;
    const reveal = () => {
      if (!cancelled) setVideoReady(true);
    };

    video.addEventListener("loadeddata", reveal, { once: true });
    video.addEventListener("playing", reveal, { once: true });

    const rVfc = (
      video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      }
    ).requestVideoFrameCallback;
    if (typeof rVfc === "function") {
      rVfc.call(video, reveal);
    }

    video.src = GLOW_VIDEO_URL;
    video.load();
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        /* Autoplay blocked: static glow plate stays seamlessly visible */
      });
    }

    return () => {
      cancelled = true;
      video.removeEventListener("loadeddata", reveal);
      video.removeEventListener("playing", reveal);
    };
  }, []);

  /* 2. Exact ~1.9s Web Animations API entrance choreography (skipped under reduced motion) */
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = heroRef.current;
    if (reduced || !root || typeof Element.prototype.animate !== "function") return;

    const anims: Animation[] = [];
    const easeOut = "cubic-bezier(0.22, 1, 0.36, 1)";
    const easeSharp = "cubic-bezier(0.16, 1, 0.3, 1)";

    const fadeEls = Array.from(root.querySelectorAll<HTMLElement>('[data-anim="fade"]'));
    const badgeEl = root.querySelector<HTMLElement>('[data-anim="badge"]');
    const clipLines = Array.from(root.querySelectorAll<HTMLElement>('[data-anim="clip-line"]'));
    const riseEls = Array.from(root.querySelectorAll<HTMLElement>('[data-anim="rise"]'));

    fadeEls.forEach((el, i) => {
      anims.push(
        el.animate(
          [
            { opacity: 0, transform: "translateY(-6px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { duration: 460, delay: i * 55, easing: easeOut, fill: "both" }
        )
      );
    });

    if (badgeEl) {
      anims.push(
        badgeEl.animate(
          [
            {
              opacity: 0,
              clipPath: "inset(0 50% 0 50% round 999px)",
              transform: "scale(0.92)",
            },
            {
              opacity: 1,
              clipPath: "inset(0 0% 0 0% round 999px)",
              transform: "scale(1)",
            },
          ],
          { duration: 500, delay: 340, easing: easeOut, fill: "both" }
        )
      );
    }

    clipLines.forEach((line, i) => {
      anims.push(
        line.animate(
          [
            { opacity: 0, transform: "translateY(112%)" },
            { opacity: 1, transform: "translateY(0%)" },
          ],
          { duration: 620, delay: 640 + i * 120, easing: easeSharp, fill: "both" }
        )
      );
    });

    const riseDelays = [1140, 1360, 1480];
    riseEls.forEach((el, i) => {
      anims.push(
        el.animate(
          [
            { opacity: 0, transform: "translateY(16px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          {
            duration: 420,
            delay: riseDelays[i] !== undefined ? riseDelays[i] : 1480,
            easing: easeOut,
            fill: "both",
          }
        )
      );
    });

    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, []);

  /* 3. Outside click + Escape key handling for mobile menu & modal */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setModalKind(null);
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (
        menuOpen &&
        menuRef.current &&
        burgerRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        !burgerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onDocClick);
    };
  }, [menuOpen]);

  const activeModal = modalKind ? MODAL_CONTENT[modalKind] : null;

  return (
    <section ref={heroRef} className="solar-hero" aria-label="RELAY Hero" id="start">
      {/* Floor gradient under the glow */}
      <div className="solar-floor-gradient" aria-hidden="true" />

      {/* Glow media layer: exact static plate + overlaid 4s loop video (nothing drawn in code) */}
      <div className="solar-glow-stage" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="solar-glow-plate"
          src={GLOW_PLATE_URL}
          alt=""
          width={1663}
          height={940}
          decoding="async"
          fetchPriority="high"
        />
        <video
          ref={videoRef}
          className={`solar-glow-video ${videoReady ? "is-ready" : ""}`}
          muted
          loop
          playsInline
          preload="auto"
          tabIndex={-1}
        />
      </div>

      {/* Foreground UI Layer */}
      <div className="solar-ui-layer">
        <header className="solar-nav">
          {/* Logo */}
          <a className="solar-brand" href="#start" data-anim="fade" aria-label="RELAY Home">
            <RelayLogoMark className="solar-brand-mark" />
            <span className="solar-brand-name">RELAY</span>
          </a>

          {/* Centre Navigation Links */}
          <nav aria-label="Primary navigation">
            <ul className="solar-nav-links">
              <li data-anim="fade">
                <a href="#preview">Product</a>
              </li>
              <li data-anim="fade">
                <a href="#platform">Platform</a>
              </li>
              <li data-anim="fade">
                <a href="#recovery">Recovery</a>
              </li>
              <li data-anim="fade">
                <a href="#architecture">Architecture</a>
              </li>
              <li data-anim="fade">
                <a href="#docs">Docs</a>
              </li>
            </ul>
          </nav>

          {/* Right Login + Mobile Ember-Glass Burger */}
          <div className="solar-nav-right">
            <button
              type="button"
              className="solar-login-link"
              data-anim="fade"
              onClick={() => setModalKind("login")}
            >
              <svg
                className="solar-login-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>Log in</span>
            </button>

            <button
              ref={burgerRef}
              type="button"
              className="solar-burger-btn"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="solarMobileMenu"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {menuOpen ? (
                  <>
                    <line x1="6" y1="6" x2="18" y2="18" />
                    <line x1="18" y1="6" x2="6" y2="18" />
                  </>
                ) : (
                  <>
                    <line x1="4" y1="7" x2="20" y2="7" />
                    <line x1="4" y1="12" x2="20" y2="12" />
                    <line x1="4" y1="17" x2="20" y2="17" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </header>

        {/* Mobile Dark Ember-Glass Dropdown */}
        <div
          ref={menuRef}
          id="solarMobileMenu"
          role="menu"
          aria-hidden={!menuOpen}
          className={`fixed top-[72px] left-4 right-4 z-50 rounded-[20px] p-3.5 bg-[#120803]/90 border border-orange-400/30 shadow-[0_24px_60px_rgba(0,0,0,0.8)] backdrop-blur-xl flex flex-col gap-1 transition-all duration-200 font-display ${
            menuOpen
              ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
              : "opacity-0 -translate-y-2.5 scale-[0.98] pointer-events-none"
          }`}
        >
          {[
            { label: "Product", href: "#preview" },
            { label: "Platform", href: "#platform" },
            { label: "Recovery", href: "#recovery" },
            { label: "Architecture", href: "#architecture" },
            { label: "Docs", href: "#docs" },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="px-3.5 py-3 rounded-xl text-[15px] text-white/90 hover:bg-orange-400/15 hover:text-white transition-colors"
            >
              {item.label}
            </a>
          ))}
          <div className="h-px bg-orange-400/20 my-1.5 mx-2" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setModalKind("login");
            }}
            className="px-3.5 py-3 rounded-xl text-[15px] text-white/90 hover:bg-orange-400/15 hover:text-white transition-colors flex items-center gap-2.5 text-left cursor-pointer"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>Log in</span>
          </button>
        </div>

        {/* Centred Hero Content */}
        <div className="solar-content">
          <div className="solar-badge" data-anim="badge">
            <span className="solar-badge-chip">New</span>
            <span>Resilient AI Workflows</span>
            <svg className="solar-badge-sun" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="12" cy="12" r="4.5" />
              <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="2.5" x2="12" y2="5" />
                <line x1="12" y1="19" x2="12" y2="21.5" />
                <line x1="2.5" y1="12" x2="5" y2="12" />
                <line x1="19" y1="12" x2="21.5" y2="12" />
                <line x1="5.3" y1="5.3" x2="7.1" y2="7.1" />
                <line x1="16.9" y1="16.9" x2="18.7" y2="18.7" />
                <line x1="18.7" y1="5.3" x2="16.9" y2="7.1" />
                <line x1="7.1" y1="16.9" x2="5.3" y2="18.7" />
              </g>
            </svg>
          </div>

          <h1 className="solar-headline">
            <span className="solar-headline-clip">
              <span className="solar-headline-line" data-anim="clip-line">
                Coordinate AI, people &amp; APIs
              </span>
            </span>
            <span className="solar-headline-clip">
              <span className="solar-headline-line" data-anim="clip-line">
                with resilient workflows
              </span>
            </span>
          </h1>

          <p className="solar-subline" data-anim="rise">
            Turn natural language objectives into verified execution across humans, APIs and AI agents
            <br />
            that preserves completed work and recovers from failure.
          </p>

          <div className="solar-actions">
            <a href="#signup" className="solar-btn solar-btn-primary" data-anim="rise">
              Start Free
            </a>
            <button
              type="button"
              className="solar-btn solar-btn-demo"
              data-anim="rise"
              onClick={() => setModalKind("demo")}
            >
              <svg className="solar-play-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="7 4.5 20 12 7 19.5 7 4.5" />
              </svg>
              <span>Watch Demo</span>
            </button>
          </div>
        </div>
      </div>

      {/* Lightweight Ember-Glass Modal */}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="solarModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalKind(null);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-5 font-sans"
        >
          <div className="w-full max-w-md rounded-3xl p-7 bg-[#100804]/95 border border-orange-400/30 shadow-[0_30px_90px_rgba(0,0,0,0.88)] text-white">
            <div className="flex items-center justify-between gap-4 mb-3">
              <h2 id="solarModalTitle" className="text-xl font-display tracking-tight">
                {activeModal.title}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setModalKind(null)}
                className="w-8 h-8 rounded-full border border-orange-400/30 bg-orange-500/15 hover:bg-orange-500/25 text-white flex items-center justify-center cursor-pointer"
              >
                ×
              </button>
            </div>
            <p className="text-sm text-white/75 leading-relaxed mb-5">{activeModal.copy}</p>
            <ul className="space-y-2.5 mb-6">
              {activeModal.steps.map((s) => (
                <li
                  key={s.label}
                  className="px-3.5 py-2.5 rounded-xl bg-orange-500/10 border border-orange-400/20 text-xs leading-relaxed text-white/90"
                >
                  <span className="text-[#FAD53E] font-display mr-1.5">{s.label}</span>
                  {s.text}
                </li>
              ))}
            </ul>
            {activeModal.href ? (
              <a
                href={activeModal.href}
                onClick={() => setModalKind(null)}
                className="w-full h-11 rounded-full bg-white text-[#030103] font-display text-sm flex items-center justify-center hover:shadow-[0_0_26px_rgba(255,136,38,0.75)] transition-shadow"
              >
                {activeModal.cta}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setModalKind(null)}
                className="w-full h-11 rounded-full bg-white text-[#030103] font-display text-sm cursor-pointer hover:shadow-[0_0_26px_rgba(255,136,38,0.75)] transition-shadow"
              >
                {activeModal.cta}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
