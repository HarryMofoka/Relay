"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { gsap } from "@/lib/gsap";
import { AuthBackdrop } from "@/components/AuthBackdrop";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Webhook,
} from "lucide-react";

type OnboardingStep = 1 | 2 | 3 | 4;

interface StarterFlow {
  id: string;
  title: string;
  subtitle: string;
  steps: [string, string, string];
}

const STARTER_FLOWS: StarterFlow[] = [
  {
    id: "onboarding",
    title: "Client Onboarding",
    subtitle: "Parse documents, get legal approval, then provision CRM",
    steps: ["AI Extract", "Legal Sign-Off", "CRM Setup"],
  },
  {
    id: "invoices",
    title: "Invoice & Expense Approval",
    subtitle: "Read receipts, route finance check, then trigger payout",
    steps: ["Read Receipt", "Finance Check", "Pay API"],
  },
  {
    id: "brief",
    title: "Weekly Executive Brief",
    subtitle: "Gather metrics, draft brief with AI, send after review",
    steps: ["Gather Data", "AI Draft", "Team Review"],
  },
];

const TEAM_SIZES = ["Just me", "2–15 people", "15+ team"] as const;

function suggestWorkspaceName(email: string): string {
  const domain = email.split("@")[1]?.split(".")[0]?.trim();
  if (!domain || ["gmail", "outlook", "icloud", "yahoo", "proton", "hotmail"].includes(domain.toLowerCase())) {
    return "My Workspace";
  }
  return `${domain.charAt(0).toUpperCase()}${domain.slice(1)} Ops`;
}

export function SignupFlow() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";

  const stepPanelRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState<OnboardingStep>(1);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [workspaceName, setWorkspaceName] = useState(() =>
    initialEmail ? suggestWorkspaceName(initialEmail) : ""
  );
  const [teamSize, setTeamSize] = useState<(typeof TEAM_SIZES)[number]>("2–15 people");
  const [selectedFlowId, setSelectedFlowId] = useState<string>("onboarding");
  const [requireHumanApproval, setRequireHumanApproval] = useState(true);
  const [authMethod, setAuthMethod] = useState<"email" | "google" | "microsoft">("email");
  const [errorMsg, setErrorMsg] = useState("");

  const activeFlow = STARTER_FLOWS.find((f) => f.id === selectedFlowId) ?? STARTER_FLOWS[0];

  /* Subtle GSAP step entrance transition */
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !stepPanelRef.current) return;
    gsap.fromTo(
      stepPanelRef.current,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.42, ease: "power3.out" }
    );
  }, [step]);

  const passwordStrength =
    password.length === 0 ? 0 : password.length < 8 ? 1 : password.length < 12 ? 2 : 3;

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setErrorMsg("Enter a valid work email to continue.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Use at least 8 characters for your password.");
      return;
    }
    setErrorMsg("");
    setAuthMethod("email");
    if (!workspaceName.trim()) {
      setWorkspaceName(suggestWorkspaceName(email));
    }
    setStep(2);
  };

  const handleQuickSso = (provider: "google" | "microsoft") => {
    setErrorMsg("");
    setAuthMethod(provider);
    if (!email.trim()) {
      setEmail(provider === "google" ? "alex@studio.co" : "alex@enterprise.co");
    }
    if (!workspaceName.trim()) {
      setWorkspaceName(provider === "google" ? "Studio Ops" : "Enterprise Ops");
    }
    setStep(2);
  };

  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceName.trim()) {
      setWorkspaceName("My Workspace");
    }
    setStep(3);
  };

  const handleFinishOnboarding = () => {
    setStep(4);
  };

  return (
    <div
      className="relative min-h-screen lg:h-screen lg:overflow-hidden bg-black text-white"
      style={{ fontFamily: "'Barlow', sans-serif" }}
    >
      {/* Shared Full-Viewport Atmospheric Video Background */}
      <AuthBackdrop />

      {/* Full-Screen Split: LEFT Frosted Glass | RIGHT Open Cinematic Background */}
      <div className="relative z-10 min-h-screen lg:h-full grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT SIDE: Frosted Liquid-Glass Sign Up & Onboarding Panel */}
        <section
          aria-label="Sign up and workspace onboarding"
          className="lg:col-span-6 xl:col-span-5 min-h-screen lg:min-h-0 lg:h-full bg-black/58 backdrop-blur-2xl border-b lg:border-b-0 lg:border-r border-white/[0.12] shadow-[inset_-1px_0_0_rgba(255,255,255,0.08)] flex flex-col justify-between px-6 sm:px-10 lg:px-14 py-7 sm:py-9 overflow-y-auto"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/"
              className="text-[17px] font-semibold tracking-tight text-white hover:opacity-80 transition-opacity"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-80">TM</sup>
            </Link>

            <div className="flex items-center gap-3 text-xs text-white/55">
              <span className="hidden sm:inline">Have an account?</span>
              <Link
                href="/login"
                className="liquid-glass rounded-full px-4 py-1.5 text-[11px] font-medium tracking-[0.1em] uppercase text-white/90 hover:text-white transition-colors"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Sign in
              </Link>
            </div>
          </div>

          {/* Center Flow Container */}
          <div className="my-auto py-8 max-w-md w-full mx-auto">
            {/* Minimal 3-Step Progress Bar (visible on Steps 1–3) */}
            {step < 4 && (
              <div className="mb-7">
                <div className="flex items-center justify-between text-[11px] font-mono text-white/50 mb-2.5">
                  <div className="flex items-center gap-2">
                    {step > 1 && (
                      <button
                        type="button"
                        onClick={() => setStep((s) => (s > 1 ? ((s - 1) as OnboardingStep) : 1))}
                        className="inline-flex items-center gap-1 text-white/65 hover:text-white transition-colors cursor-pointer mr-1"
                      >
                        <ArrowLeft size={12} /> Back
                      </button>
                    )}
                    <span>STEP 0{step} OF 03</span>
                  </div>
                  <span>
                    {step === 1 ? "Account" : step === 2 ? "Workspace" : "First Flow"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`h-[2px] rounded-full transition-all duration-500 ${
                        idx <= step ? "bg-white" : "bg-white/15"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Animated Step Content */}
            <div ref={stepPanelRef}>
              {/* ================= STEP 1: ULTRA-FAST ACCOUNT ================= */}
              {step === 1 && (
                <div>
                  <h1
                    className="text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-white leading-[1.12]"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Create your{" "}
                    <span className="font-serif italic text-white/70 font-normal">account.</span>
                  </h1>
                  <p className="text-sm text-white/55 mt-2 leading-relaxed">
                    Start running resilient AI, human, and API workflows in under a minute.
                  </p>

                  {/* 1-Click Zero-Friction SSO Buttons */}
                  <div className="grid grid-cols-2 gap-2.5 mt-6">
                    <button
                      type="button"
                      onClick={() => handleQuickSso("google")}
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
                      onClick={() => handleQuickSso("microsoft")}
                      className="liquid-glass rounded-full py-2.5 px-4 text-xs font-medium text-white/90 hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 21 21" aria-hidden="true">
                        <rect x="1" y="1" width="9" height="9" fill="currentColor" opacity="0.9" />
                        <rect x="11" y="1" width="9" height="9" fill="currentColor" opacity="0.6" />
                        <rect x="1" y="11" width="9" height="9" fill="currentColor" opacity="0.6" />
                        <rect x="11" y="11" width="9" height="9" fill="currentColor" opacity="0.9" />
                      </svg>
                      Microsoft
                    </button>
                  </div>

                  {/* Divider */}
                  <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-white/35">
                    <span className="h-px flex-1 bg-white/10" />
                    <span>or email</span>
                    <span className="h-px flex-1 bg-white/10" />
                  </div>

                  {/* Minimal 2-Field Form */}
                  <form onSubmit={handleStep1Submit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="signup-email"
                        className="block text-[11px] font-medium uppercase tracking-[0.12em] text-white/60 mb-1.5"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        Work Email
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.14] focus:border-white/45 px-4 py-3 text-sm text-white placeholder-white/35 focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="signup-password"
                        className="block text-[11px] font-medium uppercase tracking-[0.12em] text-white/60 mb-1.5"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="signup-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="At least 8 characters"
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

                      {/* Subtle 3-bar strength indicator */}
                      <div className="mt-2 flex items-center gap-1.5">
                        {[1, 2, 3].map((bar) => (
                          <span
                            key={bar}
                            className={`h-[2px] flex-1 rounded-full transition-colors ${
                              passwordStrength >= bar
                                ? passwordStrength === 3
                                  ? "bg-emerald-400"
                                  : "bg-white/75"
                                : "bg-white/10"
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="text-xs text-rose-300" role="alert">
                        {errorMsg}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full mt-2 bg-white text-black text-sm font-medium rounded-full py-3.5 px-6 inline-flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.015] hover:shadow-[0_0_30px_4px_rgba(255,255,255,0.2)] active:scale-[0.985] cursor-pointer"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      Continue
                      <ArrowRight size={15} />
                    </button>
                  </form>
                </div>
              )}

              {/* ================= STEP 2: WORKSPACE IN 5 SECONDS ================= */}
              {step === 2 && (
                <form onSubmit={handleStep2Submit}>
                  <h1
                    className="text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-white leading-[1.12]"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Name your{" "}
                    <span className="font-serif italic text-white/70 font-normal">workspace.</span>
                  </h1>
                  <p className="text-sm text-white/55 mt-2 leading-relaxed">
                    Every team gets isolated permissions, approvals, and encrypted API keys.
                  </p>

                  <div className="mt-6 space-y-5">
                    <div>
                      <label
                        htmlFor="workspace-name"
                        className="block text-[11px] font-medium uppercase tracking-[0.12em] text-white/60 mb-1.5"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        Workspace Name
                      </label>
                      <input
                        id="workspace-name"
                        type="text"
                        autoFocus
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        placeholder="e.g. Acme Operations"
                        className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.14] focus:border-white/45 px-4 py-3 text-sm text-white placeholder-white/35 focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <span
                        className="block text-[11px] font-medium uppercase tracking-[0.12em] text-white/60 mb-2"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        Team Size
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {TEAM_SIZES.map((size) => {
                          const active = teamSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              onClick={() => setTeamSize(size)}
                              className={`rounded-2xl py-2.5 px-3 text-xs font-medium transition-all cursor-pointer border ${
                                active
                                  ? "bg-white text-black border-white"
                                  : "bg-white/[0.03] text-white/75 border-white/[0.12] hover:border-white/30 hover:text-white"
                              }`}
                              style={{ fontFamily: "'Inter', sans-serif" }}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 space-y-2.5">
                      <button
                        type="submit"
                        className="w-full bg-white text-black text-sm font-medium rounded-full py-3.5 px-6 inline-flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.015] hover:shadow-[0_0_30px_4px_rgba(255,255,255,0.2)] active:scale-[0.985] cursor-pointer"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        Continue
                        <ArrowRight size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="w-full text-xs text-white/45 hover:text-white/80 py-1.5 transition-colors cursor-pointer"
                      >
                        Skip for now
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* ================= STEP 3: PICK FIRST FLOW ================= */}
              {step === 3 && (
                <div>
                  <h1
                    className="text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-white leading-[1.12]"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Pick your{" "}
                    <span className="font-serif italic text-white/70 font-normal">first flow.</span>
                  </h1>
                  <p className="text-sm text-white/55 mt-2 leading-relaxed">
                    Start with a ready-made template so you never stare at a blank screen.
                  </p>

                  {/* 1-Tap Starter Flow Cards */}
                  <div className="mt-5 space-y-2.5">
                    {STARTER_FLOWS.map((flow) => {
                      const selected = selectedFlowId === flow.id;
                      return (
                        <button
                          key={flow.id}
                          type="button"
                          onClick={() => setSelectedFlowId(flow.id)}
                          className={`w-full text-left rounded-2xl p-4 transition-all cursor-pointer border ${
                            selected
                              ? "bg-white/[0.09] border-white/45 shadow-[0_0_28px_-10px_rgba(255,255,255,0.25)]"
                              : "bg-white/[0.02] border-white/[0.1] hover:border-white/25"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span
                              className="text-sm font-medium text-white"
                              style={{ fontFamily: "'Inter', sans-serif" }}
                            >
                              {flow.title}
                            </span>
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                                selected
                                  ? "bg-white border-white text-black"
                                  : "border-white/25 text-transparent"
                              }`}
                            >
                              <Check size={11} strokeWidth={2.5} />
                            </span>
                          </div>
                          <p className="text-xs text-white/50 mt-1">{flow.subtitle}</p>
                          <div className="mt-2.5 flex items-center gap-1.5 text-[10px] font-mono text-white/65">
                            <span>{flow.steps[0]}</span>
                            <span className="text-white/30">→</span>
                            <span>{flow.steps[1]}</span>
                            <span className="text-white/30">→</span>
                            <span>{flow.steps[2]}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Single Pre-Enabled Human Approval Safety Toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={requireHumanApproval}
                    onClick={() => setRequireHumanApproval((v) => !v)}
                    className="w-full mt-4 rounded-2xl bg-white/[0.03] border border-white/[0.1] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:border-white/20 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck size={15} className="text-emerald-300 shrink-0" />
                      <span className="text-xs text-white/80">
                        Require human approval before AI workflows run
                      </span>
                    </div>
                    <span
                      className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        requireHumanApproval ? "bg-white justify-end" : "bg-white/20 justify-start"
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full ${
                          requireHumanApproval ? "bg-black" : "bg-white/80"
                        }`}
                      />
                    </span>
                  </button>

                  <div className="mt-5 space-y-2.5">
                    <button
                      type="button"
                      onClick={handleFinishOnboarding}
                      className="w-full bg-white text-black text-sm font-medium rounded-full py-3.5 px-6 inline-flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.015] hover:shadow-[0_0_30px_4px_rgba(255,255,255,0.2)] active:scale-[0.985] cursor-pointer"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      Launch workspace
                      <Sparkles size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={handleFinishOnboarding}
                      className="w-full text-xs text-white/45 hover:text-white/80 py-1.5 transition-colors cursor-pointer"
                    >
                      Start with a blank canvas instead
                    </button>
                  </div>
                </div>
              )}

              {/* ================= STEP 4: WORKSPACE READY ================= */}
              {step === 4 && (
                <div>
                  <div className="w-11 h-11 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center mb-5">
                    <CheckCircle2 size={20} strokeWidth={1.7} />
                  </div>
                  <h1
                    className="text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-white leading-[1.12]"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {workspaceName || "My Workspace"}{" "}
                    <span className="font-serif italic text-white/70 font-normal">is ready.</span>
                  </h1>
                  <p className="text-sm text-white/55 mt-2.5 leading-relaxed">
                    Your starter flow{" "}
                    <span className="text-white">{activeFlow.title}</span> is pre-loaded in draft
                    mode for <span className="text-white">{teamSize}</span>.
                  </p>

                  <div className="mt-6 rounded-2xl bg-white/[0.03] border border-white/[0.1] p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between text-white/60">
                      <span>Account</span>
                      <span className="text-white font-mono text-[11px]">
                        {email || "preview@relay.app"} ({authMethod})
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-white/60">
                      <span>AI launch safeguard</span>
                      <span className="text-emerald-300 font-mono text-[11px]">
                        {requireHumanApproval ? "Human approval required" : "Custom"}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-white/[0.08] text-[11px] text-white/45 leading-relaxed">
                      Interactive onboarding preview — live account storage connects once the
                      backend service launches.
                    </div>
                  </div>

                  <div className="mt-6 flex flex-col sm:flex-row gap-3">
                    <Link
                      href="/#flows"
                      className="flex-1 bg-white text-black text-sm font-medium rounded-full py-3 px-6 inline-flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_28px_4px_rgba(255,255,255,0.2)]"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      Explore live flows
                      <ArrowRight size={15} />
                    </Link>
                    <Link
                      href="/login"
                      className="liquid-glass rounded-full py-3 px-5 text-xs font-medium tracking-[0.1em] uppercase text-white/85 hover:text-white inline-flex items-center justify-center"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      Sign in page
                    </Link>
                  </div>
                </div>
              )}
            </div>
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

        {/* RIGHT SIDE: Open Cinematic Video Background + Minimal Live Flow Preview */}
        <aside
          aria-label="Live onboarding workspace preview"
          className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-12 xl:p-16 pointer-events-none"
        >
          {/* Top-right subtle badge */}
          <div className="flex justify-end">
            <div className="liquid-glass rounded-full px-4 py-2 text-[11px] font-medium tracking-[0.12em] text-white/80 inline-flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-soft-beacon" />
              <span>{workspaceName ? workspaceName.toUpperCase() : "NEW WORKSPACE"}</span>
            </div>
          </div>

          {/* Bottom-right floating liquid-glass flow preview synced live to onboarding choices */}
          <div className="max-w-lg ml-auto w-full">
            <p
              className="text-2xl xl:text-3xl font-normal tracking-[-0.02em] text-white leading-[1.18] mb-5 text-right"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Work that keeps moving.{" "}
              <span className="font-serif italic text-white/65 font-normal block">
                Set up once, recover automatically.
              </span>
            </p>

            <div className="liquid-glass-panel rounded-3xl p-5">
              <div className="flex items-center justify-between text-[11px] font-mono text-white/55 mb-4">
                <span>PREVIEW · {activeFlow.title.toUpperCase()}</span>
                <span className="text-emerald-300/90">
                  {requireHumanApproval ? "APPROVAL ON" : "DRAFT READY"}
                </span>
              </div>

              {/* Inline Edge-Locked Fluid Flow Preview (Zero Misalignment) */}
              <div className="flex items-center">
                {[
                  { label: activeFlow.steps[0], icon: Bot },
                  { label: activeFlow.steps[1], icon: UserCheck },
                  { label: activeFlow.steps[2], icon: Webhook },
                ].map((node, i) => {
                  const Icon = node.icon;
                  return (
                    <div key={node.label} className="contents">
                      <div className="flex-1 min-w-0 liquid-glass-node rounded-2xl border border-white/15 px-3 py-2.5 flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white shrink-0">
                          <Icon size={12} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-white/40">0{i + 1}</div>
                          <div className="text-[11px] font-medium text-white truncate">
                            {node.label}
                          </div>
                        </div>
                      </div>
                      {i < 2 && (
                        <svg
                          aria-hidden="true"
                          width="28"
                          height="16"
                          viewBox="0 0 28 16"
                          className="shrink-0 overflow-visible"
                        >
                          <line
                            x1="0"
                            y1="8"
                            x2="28"
                            y2="8"
                            stroke="rgba(255,255,255,0.35)"
                            strokeWidth="1.5"
                            className="animate-flow-dash"
                          />
                          <circle cx="0" cy="8" r="2.6" fill="#ffffff" />
                          <circle cx="28" cy="8" r="2.6" fill="#6ee7b7" />
                        </svg>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
