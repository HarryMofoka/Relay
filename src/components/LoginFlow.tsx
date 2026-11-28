"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { gsap } from "@/lib/gsap";
import { AuthBackdrop } from "@/components/AuthBackdrop";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
} from "lucide-react";

type SignInMode = "password" | "magic_link";

export function LoginFlow() {
  const formRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<SignInMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submittedVia, setSubmittedVia] = useState<string | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !formRef.current) return;
    gsap.fromTo(
      formRef.current,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }
    );
  }, [mode, submittedVia]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmittedVia(mode === "magic_link" ? "Magic Link" : "Email & Password");
  };

  const handleSso = (provider: string) => {
    if (!email.trim()) setEmail("alex@studio.co");
    setSubmittedVia(provider);
  };

  return (
    <div
      className="relative min-h-screen lg:h-screen lg:overflow-hidden bg-black text-white"
      style={{ fontFamily: "'Barlow', sans-serif" }}
    >
      {/* Shared Full-Viewport Atmospheric Video Background */}
      <AuthBackdrop />

      {/* Full-Screen Split REVERSED: LEFT Open Cinematic Background | RIGHT Frosted Glass */}
      <div className="relative z-10 min-h-screen lg:h-full grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT SIDE: Open Cinematic Video Background + Minimal Ambient Presence */}
        <aside
          aria-label="RELAY workspace continuity preview"
          className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-12 xl:p-16"
        >
          {/* Top-Left Wordmark over Open Cinematic Background */}
          <div>
            <Link
              href="/"
              className="text-[17px] font-semibold tracking-tight text-white hover:opacity-80 transition-opacity inline-block"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-80">TM</sup>
            </Link>
          </div>

          {/* Bottom-Left Quiet Editorial Statement + Tiny Fluid Pulse */}
          <div className="max-w-md pointer-events-none">
            <div className="liquid-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[10px] font-mono tracking-[0.14em] uppercase text-white/80 mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-soft-beacon" />
              All finished steps stay saved
            </div>

            <h2
              className="text-3xl xl:text-4xl font-normal tracking-[-0.02em] text-white leading-[1.14]"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Pick up right where{" "}
              <span className="font-serif italic text-white/65 font-normal block">
                your team left off.
              </span>
            </h2>

            {/* Minimal Fluid Line Accent */}
            <div className="mt-6 liquid-glass-panel rounded-2xl px-4 py-3.5 max-w-sm">
              <div className="flex items-center justify-between text-[11px] font-mono text-white/65 mb-2">
                <span>ACTIVE FLOWS</span>
                <span className="text-emerald-300">RECOVERING CLEANLY</span>
              </div>
              <svg aria-hidden="true" viewBox="0 0 320 18" className="w-full h-4">
                <path
                  id="login-pulse-line"
                  d="M 8 9 L 312 9"
                  fill="none"
                  stroke="rgba(255,255,255,0.2)"
                  strokeWidth="1.4"
                  className="animate-flow-dash"
                />
                <circle cx="8" cy="9" r="3" fill="#6ee7b7" />
                <circle cx="160" cy="9" r="3" fill="#ffffff" />
                <circle cx="312" cy="9" r="3" fill="rgba(255,255,255,0.45)" />
                <circle r="3" fill="#ffffff">
                  <animateMotion dur="2.4s" repeatCount="indefinite">
                    <mpath href="#login-pulse-line" />
                  </animateMotion>
                </circle>
              </svg>
            </div>
          </div>
        </aside>

        {/* RIGHT SIDE: Frosted Liquid-Glass Sign In Panel */}
        <section
          aria-label="Sign in to RELAY"
          className="lg:col-span-6 xl:col-span-5 min-h-screen lg:min-h-0 lg:h-full bg-black/58 backdrop-blur-2xl border-t lg:border-t-0 lg:border-l border-white/[0.12] shadow-[inset_1px_0_0_rgba(255,255,255,0.08)] flex flex-col justify-between px-6 sm:px-10 lg:px-14 py-7 sm:py-9 overflow-y-auto"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/"
              className="lg:invisible text-[17px] font-semibold tracking-tight text-white hover:opacity-80 transition-opacity"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-80">TM</sup>
            </Link>

            <div className="flex items-center gap-3 text-xs text-white/55">
              <span className="hidden sm:inline">New to RELAY?</span>
              <Link
                href="/signup"
                className="liquid-glass rounded-full px-4 py-1.5 text-[11px] font-medium tracking-[0.1em] uppercase text-white/90 hover:text-white transition-colors"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Create account
              </Link>
            </div>
          </div>

          {/* Center Form */}
          <div ref={formRef} className="my-auto py-8 max-w-md w-full mx-auto">
            {submittedVia ? (
              <div>
                <div className="w-11 h-11 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center mb-5">
                  <CheckCircle2 size={20} strokeWidth={1.7} />
                </div>
                <h1
                  className="text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-white leading-[1.12]"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {mode === "magic_link" && submittedVia === "Magic Link"
                    ? "Check your"
                    : "Sign-in preview"}{" "}
                  <span className="font-serif italic text-white/70 font-normal">
                    {mode === "magic_link" && submittedVia === "Magic Link" ? "inbox." : "ready."}
                  </span>
                </h1>
                <p className="text-sm text-white/55 mt-2.5 leading-relaxed">
                  {submittedVia === "Magic Link"
                    ? `A passwordless link preview was triggered for ${email}.`
                    : `Authenticated UI flow verified via ${submittedVia} for ${email || "your workspace"}.`}
                </p>

                <div className="mt-5 rounded-2xl bg-white/[0.03] border border-white/[0.1] p-4 text-xs text-white/55 leading-relaxed">
                  Interactive UI preview — live workspace authentication connects when the backend
                  session service is deployed.
                </div>

                <div className="mt-6 flex flex-col sm:flex-row gap-3">
                  <Link
                    href="/#flows"
                    className="flex-1 bg-white text-black text-sm font-medium rounded-full py-3 px-6 inline-flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_28px_4px_rgba(255,255,255,0.2)]"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Back to RELAY
                    <ArrowRight size={15} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSubmittedVia(null)}
                    className="liquid-glass rounded-full py-3 px-5 text-xs font-medium tracking-[0.1em] uppercase text-white/85 hover:text-white cursor-pointer"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Try again
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h1
                  className="text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-white leading-[1.12]"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Welcome{" "}
                  <span className="font-serif italic text-white/70 font-normal">back.</span>
                </h1>
                <p className="text-sm text-white/55 mt-2 leading-relaxed">
                  Sign in to view active workflows, pending approvals, and team runs.
                </p>

                {/* 1-Click SSO */}
                <div className="grid grid-cols-2 gap-2.5 mt-6">
                  <button
                    type="button"
                    onClick={() => handleSso("Google")}
                    className="liquid-glass rounded-full py-2.5 px-4 text-xs font-medium text-white/90 hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.94 2.29-2 3v2.49h3.23c1.89-1.74 2.98-4.3 2.98-7.35 0-.71-.07-1.4-.3-2.12Z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.7"
                        d="M12.17 22c2.7 0 4.97-.9 6.63-2.43l-3.23-2.49c-.9.6-2.05.96-3.4.96-2.61 0-4.82-1.76-5.61-4.13H3.23v2.57A10 10 0 0 0 12.17 22Z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.55"
                        d="M6.56 13.91a6 6 0 0 1 0-3.82V7.52H3.23a10 10 0 0 0 0 8.96l3.33-2.57Z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.85"
                        d="M12.17 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87C17.13 2.96 14.87 2 12.17 2a10 10 0 0 0-8.94 5.52l3.33 2.57c.79-2.37 3-4.13 5.61-4.13Z"
                      />
                    </svg>
                    Google
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSso("Passkey")}
                    className="liquid-glass rounded-full py-2.5 px-4 text-xs font-medium text-white/90 hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    <KeyRound size={13} />
                    Passkey
                  </button>
                </div>

                {/* Divider */}
                <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-white/35">
                  <span className="h-px flex-1 bg-white/10" />
                  <span>or email</span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>

                {/* Mode Switcher: Password vs Magic Link */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-white/[0.04] border border-white/[0.09] mb-5">
                  <button
                    type="button"
                    onClick={() => setMode("password")}
                    className={`rounded-full py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                      mode === "password"
                        ? "bg-white text-black"
                        : "text-white/60 hover:text-white"
                    }`}
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("magic_link")}
                    className={`rounded-full py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                      mode === "magic_link"
                        ? "bg-white text-black"
                        : "text-white/60 hover:text-white"
                    }`}
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Magic Link
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-[11px] font-medium uppercase tracking-[0.12em] text-white/60 mb-1.5"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      Work Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.14] focus:border-white/45 px-4 py-3 text-sm text-white placeholder-white/35 focus:outline-none transition-colors"
                    />
                  </div>

                  {mode === "password" && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="login-password"
                          className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/60"
                          style={{ fontFamily: "'Inter', sans-serif" }}
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => setMode("magic_link")}
                          className="text-[11px] text-white/50 hover:text-white transition-colors cursor-pointer"
                        >
                          Use magic link instead
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.14] focus:border-white/45 pl-4 pr-11 py-3 text-sm text-white placeholder-white/35 focus:outline-none transition-colors"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/45 hover:text-white transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full mt-2 bg-white text-black text-sm font-medium rounded-full py-3.5 px-6 inline-flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.015] hover:shadow-[0_0_30px_4px_rgba(255,255,255,0.2)] active:scale-[0.985] cursor-pointer"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {mode === "magic_link" ? (
                      <>
                        <Mail size={15} />
                        Email me a sign-in link
                      </>
                    ) : (
                      <>
                        Sign in
                        <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Bottom Security Row */}
          <div
            className="flex items-center gap-2 text-[10px] font-medium tracking-[0.14em] text-white/50 pt-4"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <Lock size={12} strokeWidth={1.5} className="shrink-0" />
            <span>ENCRYPTED BY DESIGN. ZERO CREDENTIAL LEAKS.</span>
          </div>
        </section>
      </div>
    </div>
  );
}
