"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { gsap } from "@/lib/gsap";
import { AuthBackdrop } from "@/components/AuthBackdrop";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";

type SignInMode = "password" | "magic_link";

export function LoginFlow() {
  const router = useRouter();
  const formRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<SignInMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState(() => {
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.search);
    return params.get("error") === "auth_callback_failed"
      ? "Your sign-in link expired or could not be verified. Please sign in again."
      : "";
  });
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [nextPath] = useState(() => {
    if (typeof window === "undefined") return "/dashboard";
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !formRef.current) return;
    gsap.fromTo(
      formRef.current,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }
    );
  }, [mode, magicLinkSent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!email.trim()) return;

    setBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();

      if (mode === "magic_link") {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (error) {
          setErrorMsg("Could not send sign-in link right now. Please try again.");
          return;
        }
        setMagicLinkSent(true);
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        // Generic error to prevent account email enumeration (UX_REQUIREMENTS.md Sec 1.2)
        setErrorMsg("Invalid email or password. Please check your credentials and try again.");
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMsg("Could not connect to authentication service. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async () => {
    setErrorMsg("");
    setBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (error) {
        setErrorMsg("Google sign-in is not configured yet — sign in with email below.");
      }
    } catch {
      setErrorMsg("Could not launch OAuth sign-in. Continue with email below.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="relative min-h-screen lg:h-screen lg:overflow-hidden bg-black text-white"
      style={{ fontFamily: "'Barlow', sans-serif" }}
    >
      <AuthBackdrop />

      {/* REVERSED Full-Screen Split: LEFT Open Video Background | RIGHT Frosted Glass */}
      <div className="relative z-10 min-h-screen lg:h-full grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT SIDE: Open Cinematic Video Background */}
        <aside
          aria-label="RELAY workspace continuity preview"
          className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-12 xl:p-16"
        >
          <div>
            <Link
              href="/"
              className="text-[17px] font-semibold tracking-tight text-white hover:opacity-80 transition-opacity inline-block"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-80">TM</sup>
            </Link>
          </div>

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

          <div ref={formRef} className="my-auto py-8 max-w-md w-full mx-auto">
            {magicLinkSent ? (
              <div>
                <div className="w-11 h-11 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center mb-5">
                  <CheckCircle2 size={20} strokeWidth={1.7} />
                </div>
                <h1
                  className="text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-white leading-[1.12]"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Check your{" "}
                  <span className="font-serif italic text-white/70 font-normal">inbox.</span>
                </h1>
                <p className="text-sm text-white/55 mt-2.5 leading-relaxed">
                  We sent a one-time sign-in link to <span className="text-white">{email}</span>.
                  Open it on this device to enter your workspace.
                </p>

                <button
                  type="button"
                  onClick={() => setMagicLinkSent(false)}
                  className="mt-6 liquid-glass rounded-full py-2.5 px-5 text-xs font-medium tracking-[0.1em] uppercase text-white/85 hover:text-white cursor-pointer"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Use another method
                </button>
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

                <div className="grid grid-cols-2 gap-2.5 mt-6">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOAuth}
                    className="liquid-glass rounded-full py-2.5 px-4 text-xs font-medium text-white/90 hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Google
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setMode("magic_link")}
                    className="liquid-glass rounded-full py-2.5 px-4 text-xs font-medium text-white/90 hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    <KeyRound size={13} />
                    Magic Link
                  </button>
                </div>

                <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-white/35">
                  <span className="h-px flex-1 bg-white/10" />
                  <span>or email</span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-white/[0.04] border border-white/[0.09] mb-5">
                  <button
                    type="button"
                    onClick={() => setMode("password")}
                    className={`rounded-full py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                      mode === "password" ? "bg-white text-black" : "text-white/60 hover:text-white"
                    }`}
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("magic_link")}
                    className={`rounded-full py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                      mode === "magic_link" ? "bg-white text-black" : "text-white/60 hover:text-white"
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
                      className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.14] focus:border-white/45 px-4 py-3 text-base sm:text-sm text-white placeholder-white/35 focus:outline-none transition-colors"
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
                          className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.14] focus:border-white/45 pl-4 pr-11 py-3 text-base sm:text-sm text-white placeholder-white/35 focus:outline-none transition-colors"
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

                  {errorMsg && (
                    <p className="text-xs text-rose-300" role="alert">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full mt-2 bg-white text-black text-sm font-medium rounded-full py-3.5 px-6 inline-flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.015] hover:shadow-[0_0_30px_4px_rgba(255,255,255,0.2)] active:scale-[0.985] cursor-pointer disabled:opacity-50"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {busy ? <Loader2 size={15} className="animate-spin" /> : null}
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
