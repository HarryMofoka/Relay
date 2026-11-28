"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import {
  CheckCircle2,
  Menu,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
  Clock,
  Cpu,
  AlertTriangle,
} from "lucide-react";

type SidebarTab = "workflows" | "tasks" | "fleet" | "approvals";
type PipelineStage = "awaiting_approval" | "dispatching" | "completed";

export function HeroSection() {
  ensureGsapPlugins();

  const heroRef = useRef<HTMLDivElement>(null);
  const mockupRef = useRef<HTMLDivElement>(null);
  const step2Ref = useRef<HTMLDivElement>(null);
  const step3Ref = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SidebarTab>("workflows");
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("awaiting_approval");
  const [inspectOpen, setInspectOpen] = useState(false);
  const [commitHash, setCommitHash] = useState("9a2f...39dc");

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

        tl.from(".hero-nav-item", {
          y: -16,
          opacity: 0,
          duration: 0.55,
          stagger: 0.06,
        })
          .from(
            ".hero-pill",
            {
              y: 18,
              opacity: 0,
              scale: 0.96,
              duration: 0.55,
            },
            "-=0.25"
          )
          .from(
            ".hero-title-line",
            {
              y: 36,
              opacity: 0,
              duration: 0.75,
              stagger: 0.12,
            },
            "-=0.3"
          )
          .from(
            ".hero-subtitle",
            {
              y: 22,
              opacity: 0,
              duration: 0.65,
            },
            "-=0.4"
          )
          .from(
            ".hero-cta",
            {
              y: 18,
              opacity: 0,
              duration: 0.55,
              stagger: 0.1,
            },
            "-=0.35"
          )
          .from(
            mockupRef.current,
            {
              y: 54,
              opacity: 0,
              scale: 0.97,
              duration: 0.95,
              ease: "power4.out",
            },
            "-=0.3"
          );

        if (mockupRef.current && heroRef.current) {
          gsap.to(mockupRef.current, {
            y: -18,
            ease: "none",
            scrollTrigger: {
              trigger: heroRef.current,
              start: "top top",
              end: "bottom top",
              scrub: 1.1,
            },
          });
        }
      });

      return () => {
        ScrollTrigger.refresh();
      };
    },
    { scope: heroRef }
  );

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!glowRef.current || !heroRef.current) return;
    const rect = heroRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width - 0.5) * 90;
    const relY = ((e.clientY - rect.top) / rect.height - 0.5) * 40;
    gsap.to(glowRef.current, {
      x: relX,
      y: relY,
      duration: 1.2,
      ease: "power2.out",
    });
  };

  const handleApproveStep2 = () => {
    if (pipelineStage !== "awaiting_approval") return;
    setInspectOpen(false);
    setPipelineStage("dispatching");
    setCommitHash("c4e1...8b20");

    if (step2Ref.current) {
      gsap.fromTo(
        step2Ref.current,
        { scale: 0.99 },
        { scale: 1, duration: 0.35, ease: "back.out(2)" }
      );
    }

    setTimeout(() => {
      setPipelineStage("completed");
      setCommitHash("f71d...a09e");
      if (step3Ref.current) {
        gsap.fromTo(
          step3Ref.current,
          { y: 6, opacity: 0.7 },
          { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" }
        );
      }
    }, 1100);
  };

  const handleResetDemo = () => {
    setPipelineStage("awaiting_approval");
    setInspectOpen(false);
    setCommitHash("9a2f...39dc");
  };

  return (
    <div
      ref={heroRef}
      onMouseMove={handleHeroMouseMove}
      className="relative w-full hero-glow-bg overflow-hidden text-white border-b border-slate-800/60 pb-24 md:pb-36"
    >
      {/* Ethereal light beam accents */}
      <div className="absolute inset-0 beam-overlay pointer-events-none" />
      <div
        ref={glowRef}
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-cyan-500/15 blur-[120px] rounded-full animate-glow pointer-events-none"
      />

      <div className="max-w-7xl mx-auto px-6 sm:px-8 relative z-10">
        {/* BEGIN: MainHeader */}
        <header
          className="pt-8 pb-14 flex items-center justify-between"
          data-purpose="main-navigation"
        >
          {/* Logo */}
          <a
            className="hero-nav-item flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
            href="#"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-white via-cyan-100 to-cyan-400 p-0.5 shadow-md flex items-center justify-center">
              <svg
                className="w-5 h-5 text-slate-950 transform group-hover:rotate-12 transition-transform duration-300"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
                viewBox="0 0 24 24"
              >
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
            </div>
            <span className="text-2xl font-bold tracking-tight text-white flex items-center">
              RELAY<span className="w-1.5 h-1.5 rounded-full bg-cyan-400 ml-1" />
            </span>
          </a>

          {/* Center Nav Items */}
          <nav className="hidden md:flex items-center gap-8 text-[15px] font-medium text-slate-300">
            <a
              className="hero-nav-item hover:text-white transition-colors duration-150"
              href="#platform"
            >
              Platform
            </a>
            <a
              className="hero-nav-item hover:text-white transition-colors duration-150"
              href="#solutions"
            >
              Solutions
            </a>
            <a
              className="hero-nav-item hover:text-white transition-colors duration-150"
              href="#executors"
            >
              Executors
            </a>
            <a
              className="hero-nav-item hover:text-white transition-colors duration-150"
              href="#architecture"
            >
              Architecture
            </a>
            <a
              className="hero-nav-item hover:text-white transition-colors duration-150"
              href="#docs"
            >
              Docs
            </a>
          </nav>

          {/* Right Action Button + Mobile Menu Toggle */}
          <div className="hero-nav-item flex items-center gap-3">
            <a
              className="hidden sm:inline-flex bg-white hover:bg-slate-100 text-slate-950 font-semibold px-6 py-2.5 rounded-full text-sm transition-all duration-200 shadow-md hover:shadow-lg hover:scale-105 active:scale-95"
              href="#signup"
            >
              Start Building
            </a>
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2.5 rounded-xl bg-white/10 border border-white/15 text-white hover:bg-white/15 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden mb-8 p-4 rounded-2xl bg-slate-900/95 border border-slate-700/80 backdrop-blur-xl space-y-2 text-sm">
            {[
              { label: "Platform", href: "#platform" },
              { label: "Solutions (Live Simulator)", href: "#solutions" },
              { label: "Architecture", href: "#architecture" },
              { label: "Executors", href: "#executors" },
              { label: "Docs & SDK", href: "#docs" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-4 py-2.5 rounded-xl text-slate-200 hover:bg-white/10 hover:text-white font-medium transition-colors"
              >
                {item.label}
              </a>
            ))}
            <a
              href="#signup"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-center mt-3 bg-white text-slate-950 font-bold px-4 py-2.5 rounded-full"
            >
              Start Building
            </a>
          </div>
        )}
        {/* END: MainHeader */}

        {/* BEGIN: HeroBody */}
        <div className="max-w-4xl mx-auto text-center flex flex-col items-center pt-4 pb-14">
          {/* Announcement Pill */}
          <a
            className="hero-pill inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-slate-900/80 border border-slate-700/80 hover:border-cyan-400/60 text-xs sm:text-sm text-slate-300 backdrop-blur-md transition-all shadow-inner hover:text-white mb-8"
            href="#solutions"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-white font-medium bg-slate-800/80 px-2 py-0.5 rounded-md text-[11px] uppercase tracking-wider">
              What&apos;s New?
            </span>
            <span>Autonomous multi-agent coordination</span>
            <span className="text-slate-400">→</span>
          </a>

          {/* Hero Heading */}
          <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white leading-[1.08] mb-6">
            <span className="hero-title-line block">Coordinate AI, people &amp; APIs.</span>
            <span className="hero-title-line block text-transparent bg-clip-text bg-gradient-to-r from-white via-slate-100 to-slate-400">
              Execute complex workflows with RELAY.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="hero-subtitle text-base sm:text-lg text-slate-300/90 max-w-2xl font-normal leading-relaxed mb-10">
            Turn natural language objectives into verified execution. RELAY breaks outcomes into
            resilient dependencies, coordinates human and AI executors, recovers from failures, and
            guarantees results.
          </p>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <a
              className="hero-cta w-full sm:w-auto text-center px-8 py-3.5 rounded-full bg-white text-slate-950 font-bold text-sm tracking-wide shadow-xl hover:bg-slate-100 hover:scale-105 active:scale-95 transition-all"
              href="#signup"
            >
              Start Free Trial
            </a>
            <a
              className="hero-cta w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full text-slate-200 hover:text-white font-semibold text-sm hover:bg-slate-800/40 transition-colors"
              href="#platform"
            >
              Explore Platform
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </a>
          </div>
        </div>
        {/* END: HeroBody */}

        {/* BEGIN: HeroEmbeddedDashboardMockup */}
        <div
          ref={mockupRef}
          className="mt-8 max-w-5xl mx-auto relative"
          data-purpose="hero-dashboard-mockup"
        >
          {/* Glow backing */}
          <div className="absolute -inset-1 bg-gradient-to-b from-cyan-500/25 via-indigo-500/10 to-transparent rounded-3xl blur-xl opacity-80 pointer-events-none" />

          <div className="relative bg-white text-slate-800 rounded-2xl md:rounded-3xl shadow-floating-ui border border-white/90 overflow-hidden text-left">
            {/* Top Application Bar */}
            <div className="border-b border-slate-100 px-6 py-3.5 flex items-center justify-between bg-white">
              <div className="flex items-center gap-6">
                {/* Mini app logo */}
                <div className="flex items-center gap-2 pr-4 border-r border-slate-200">
                  <div className="w-5 h-5 rounded bg-slate-900 flex items-center justify-center text-white">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                  </div>
                  <span className="font-bold text-sm tracking-tight text-slate-900">RELAY</span>
                </div>
                {/* Quick Command Search */}
                <div className="relative hidden sm:flex items-center">
                  <svg
                    className="w-4 h-4 text-slate-400 absolute left-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                  <input
                    className="pl-9 pr-14 py-1.5 text-xs bg-slate-50 border border-slate-200/80 rounded-lg text-slate-600 w-72 focus:outline-none cursor-default font-normal"
                    readOnly
                    type="text"
                    value="Search workflows, agents, tasks..."
                  />
                  <span className="absolute right-2.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-white rounded border border-slate-200">
                    ⌘K
                  </span>
                </div>
              </div>

              {/* Top Right Profile Controls */}
              <div className="flex items-center gap-3.5">
                <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Interactive Preview
                </span>
                <button
                  type="button"
                  aria-label="Notifications"
                  className="p-1.5 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </button>
                <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-400 to-indigo-500 flex items-center justify-center text-white text-xs font-semibold">
                    SC
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-semibold text-slate-800 leading-tight">
                      Sarah Chen
                    </div>
                    <div className="text-[10px] text-slate-400 leading-tight">Lead Ops Matrix</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dashboard Main Body Split */}
            <div className="grid grid-cols-12 min-h-[400px]">
              {/* Dashboard Sidebar */}
              <aside className="col-span-12 md:col-span-3 border-b md:border-b-0 md:border-r border-slate-100 p-4 bg-slate-50/60">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mb-2">
                  Orchestration
                </div>
                <ul className="space-y-1 text-xs">
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveTab("workflows")}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all ${
                        activeTab === "workflows"
                          ? "bg-white shadow-sm font-semibold text-slate-900 border border-slate-200/60"
                          : "hover:bg-white/70 text-slate-600 font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <svg
                          className={`w-4 h-4 ${
                            activeTab === "workflows" ? "text-cyan-600" : "text-slate-400"
                          }`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <rect height="7" width="7" x="3" y="3" />
                          <rect height="7" width="7" x="14" y="3" />
                          <rect height="7" width="7" x="14" y="14" />
                          <rect height="7" width="7" x="3" y="14" />
                        </svg>
                        Active Workflows
                      </span>
                      <span className="w-2 h-2 rounded-full bg-cyan-500" />
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveTab("tasks")}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all ${
                        activeTab === "tasks"
                          ? "bg-white shadow-sm font-semibold text-slate-900 border border-slate-200/60"
                          : "hover:bg-white/70 text-slate-600 font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <svg
                          className={`w-4 h-4 ${
                            activeTab === "tasks" ? "text-cyan-600" : "text-slate-400"
                          }`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <polyline points="9 11 12 14 22 4" />
                          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                        </svg>
                        Pending Tasks
                      </span>
                      <span className="bg-slate-200 text-slate-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                        {pipelineStage === "completed" ? 13 : 14}
                      </span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveTab("fleet")}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all ${
                        activeTab === "fleet"
                          ? "bg-white shadow-sm font-semibold text-slate-900 border border-slate-200/60"
                          : "hover:bg-white/70 text-slate-600 font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <svg
                          className={`w-4 h-4 ${
                            activeTab === "fleet" ? "text-cyan-600" : "text-slate-400"
                          }`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                        Agent Fleet
                      </span>
                      <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                        9 Ready
                      </span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveTab("approvals")}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all ${
                        activeTab === "approvals"
                          ? "bg-white shadow-sm font-semibold text-slate-900 border border-slate-200/60"
                          : "hover:bg-white/70 text-slate-600 font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <svg
                          className={`w-4 h-4 ${
                            activeTab === "approvals" ? "text-cyan-600" : "text-slate-400"
                          }`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        Human Approvals
                      </span>
                      <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                        {pipelineStage === "awaiting_approval" ? 3 : 2}
                      </span>
                    </button>
                  </li>
                </ul>

                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mt-6 mb-2">
                  System
                </div>
                <ul className="space-y-1 text-xs text-slate-600">
                  <li className="px-3 py-1.5 hover:text-slate-900 cursor-pointer transition-colors">
                    Integrations (API)
                  </li>
                  <li className="px-3 py-1.5 hover:text-slate-900 cursor-pointer transition-colors">
                    Tamper Logs &amp; Proofs
                  </li>
                  <li className="px-3 py-1.5 hover:text-slate-900 cursor-pointer transition-colors">
                    Settings
                  </li>
                </ul>
              </aside>

              {/* Dashboard Main Stage */}
              <main className="col-span-12 md:col-span-9 p-5 md:p-6 bg-white flex flex-col justify-between">
                {activeTab === "workflows" && (
                  <div>
                    {/* Pipeline Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                          <h2 className="text-base font-bold text-slate-900">
                            Pipeline: Enterprise KYC &amp; Account Provisioning
                          </h2>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Objective: Autonomous verification with human legal escalation checkpoint
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs bg-slate-100 text-slate-700 px-3 py-1 rounded-full font-medium border border-slate-200 font-mono">
                          DAG #8841-B
                        </span>
                        <span className="text-xs bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full font-semibold border border-emerald-200/80">
                          99.8% Recovery Health
                        </span>
                        {pipelineStage === "completed" && (
                          <button
                            type="button"
                            onClick={handleResetDemo}
                            className="inline-flex items-center gap-1 text-xs bg-slate-900 text-white px-2.5 py-1 rounded-full font-medium hover:bg-slate-700 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" /> Replay
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Active Flow Representation */}
                    <div className="mt-5 space-y-3">
                      {/* Step 1: Completed Task */}
                      <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold text-xs shrink-0">
                            ✓
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              Extract Entity Dossier (AI Agent: Claude 3.5 Sonnet)
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Processed 48 pages • 14 extracted stakeholders • Schema Gate Passed
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] text-emerald-700 font-medium bg-emerald-100/70 px-2 py-0.5 rounded">
                          Deterministic Success
                        </span>
                      </div>

                      {/* Step 2: Human In Loop Checkpoint */}
                      <div
                        ref={step2Ref}
                        className={`p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 relative overflow-hidden transition-all duration-300 ${
                          pipelineStage === "awaiting_approval"
                            ? "border-2 border-indigo-500/30 bg-indigo-50/20 shadow-sm"
                            : "border border-emerald-200 bg-emerald-50/40"
                        }`}
                      >
                        <div
                          className={`absolute left-0 top-0 bottom-0 w-1 transition-colors ${
                            pipelineStage === "awaiting_approval"
                              ? "bg-indigo-600"
                              : "bg-emerald-500"
                          }`}
                        />
                        <div className="flex items-center gap-3 pl-1">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              pipelineStage === "awaiting_approval"
                                ? "bg-indigo-100 text-indigo-700 animate-pulse"
                                : "bg-emerald-500/15 text-emerald-700"
                            }`}
                          >
                            {pipelineStage === "awaiting_approval" ? "●" : "✓"}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 flex flex-wrap items-center gap-2">
                              {pipelineStage === "awaiting_approval"
                                ? "Human Review Required: Cross-Border Sanction Signoff"
                                : "Human Approved: Cross-Border Sanction Signoff"}
                              {pipelineStage === "awaiting_approval" ? (
                                <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-semibold">
                                  Priority
                                </span>
                              ) : (
                                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-semibold">
                                  Signed by Sarah Chen
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {pipelineStage === "awaiting_approval"
                                ? "Assigned to: Legal Compliance Lead (Sarah Chen) • SLA remaining: 42m"
                                : "Cryptographic approval token issued • Immutable audit #40912 committed"}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {pipelineStage === "awaiting_approval" ? (
                            <>
                              <button
                                type="button"
                                onClick={handleApproveStep2}
                                className="text-xs px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md font-semibold transition-all hover:scale-105 active:scale-95 cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspectOpen((v) => !v)}
                                className="text-xs px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md font-medium transition-colors cursor-pointer"
                              >
                                {inspectOpen ? "Hide Proof" : "Inspect"}
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-mono bg-emerald-100/70 px-2.5 py-1 rounded">
                              VERIFIED
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Expandable Inspection Drawer */}
                      {inspectOpen && pipelineStage === "awaiting_approval" && (
                        <div className="p-3.5 rounded-xl bg-slate-950 text-slate-200 border border-slate-800 text-[11px] font-mono space-y-1.5">
                          <div className="flex items-center justify-between text-cyan-400">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <ShieldCheck className="w-3.5 h-3.5" /> Verification Gate Evidence
                            </span>
                            <span className="text-slate-400">side_effect: NON_IDEMPOTENT_EXTERNAL</span>
                          </div>
                          <div className="text-slate-300">
                            • Gate 1 (JSON Schema): <span className="text-emerald-400">PASS</span> (14/14 UBO entities matched)
                          </div>
                          <div className="text-slate-300">
                            • Gate 2 (Sanctions Determinism): <span className="text-amber-300">REVIEW</span> — 1 jurisdictional match requires human signoff before Step 3 bank write
                          </div>
                          <div className="text-slate-400">
                            • Click <strong className="text-white">Approve</strong> above to watch Step 3 unlock deterministically.
                          </div>
                        </div>
                      )}

                      {/* Step 3: Dependent Action */}
                      <div
                        ref={step3Ref}
                        className={`p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 transition-all duration-300 ${
                          pipelineStage === "awaiting_approval"
                            ? "border border-dashed border-slate-200 bg-white text-slate-400"
                            : pipelineStage === "dispatching"
                            ? "border-2 border-cyan-500/40 bg-cyan-50/40 text-slate-800 shadow-sm"
                            : "border border-emerald-200 bg-emerald-50/30 text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              pipelineStage === "awaiting_approval"
                                ? "bg-slate-100 text-slate-400"
                                : pipelineStage === "dispatching"
                                ? "bg-cyan-100 text-cyan-700 animate-spin"
                                : "bg-emerald-500/15 text-emerald-700"
                            }`}
                          >
                            {pipelineStage === "awaiting_approval"
                              ? "3"
                              : pipelineStage === "dispatching"
                              ? "◌"
                              : "✓"}
                          </div>
                          <div>
                            <div
                              className={`text-xs font-semibold ${
                                pipelineStage === "awaiting_approval"
                                  ? "text-slate-600"
                                  : "text-slate-900"
                              }`}
                            >
                              API Dispatch: Multi-Bank Account Provisioning &amp; Webhooks
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {pipelineStage === "awaiting_approval"
                                ? "Awaiting cryptographically signed token from step 2"
                                : pipelineStage === "dispatching"
                                ? "Dispatching via Scoped Credential Proxy with Idempotency-Key #8841-3..."
                                : "Provisioned cleanly • Webhook ACK 200 • Zero duplicate writes"}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] px-2.5 py-0.5 rounded font-mono ${
                            pipelineStage === "awaiting_approval"
                              ? "bg-slate-100 text-slate-500"
                              : pipelineStage === "dispatching"
                              ? "bg-cyan-100 text-cyan-800 font-semibold"
                              : "bg-emerald-100 text-emerald-800 font-semibold"
                          }`}
                        >
                          {pipelineStage === "awaiting_approval"
                            ? "Blocked by #2"
                            : pipelineStage === "dispatching"
                            ? "Running • Token #1"
                            : "Completed"}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "tasks" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">Ready &amp; Queued Tasks</h2>
                        <p className="text-xs text-slate-500">
                          Lease-protected queue claimed via atomic fencing tokens
                        </p>
                      </div>
                      <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                        SKIP LOCKED
                      </span>
                    </div>
                    {[
                      {
                        key: "kyc.extract_ubo",
                        exec: "Claude 3.5 Agent",
                        state: "COMPLETED",
                        tone: "emerald",
                      },
                      {
                        key: "sanctions.human_signoff",
                        exec: "Sarah Chen (Legal)",
                        state: pipelineStage === "awaiting_approval" ? "VERIFYING" : "COMPLETED",
                        tone: pipelineStage === "awaiting_approval" ? "amber" : "emerald",
                      },
                      {
                        key: "treasury.provision_iban",
                        exec: "Banking Connector v2",
                        state: pipelineStage === "completed" ? "COMPLETED" : "PENDING",
                        tone: pipelineStage === "completed" ? "emerald" : "slate",
                      },
                    ].map((row) => (
                      <div
                        key={row.key}
                        className="p-3 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-slate-900">{row.key}</div>
                          <div className="text-[11px] text-slate-500">{row.exec}</div>
                        </div>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${
                            row.tone === "emerald"
                              ? "bg-emerald-100 text-emerald-700"
                              : row.tone === "amber"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {row.state}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === "fleet" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">Verified Executor Fleet</h2>
                        <p className="text-xs text-slate-500">
                          Scoped least-privilege humans, AI agents, and HTTPS connectors
                        </p>
                      </div>
                      <span className="text-xs bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full font-semibold">
                        9 Healthy • 0 Revoked
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        {
                          name: "Claude 3.5 Dossier Agent",
                          cap: "kyc.extract@1.4.0",
                          budget: "$0.18 / $2.00 cap",
                          icon: Sparkles,
                        },
                        {
                          name: "Fallback GPT-4o Verifier",
                          cap: "kyc.extract@1.4.0",
                          budget: "Warm Standby",
                          icon: Cpu,
                        },
                        {
                          name: "Legal Compliance Desk",
                          cap: "approval.sanctions@1.0",
                          budget: "3 Active Reviewers",
                          icon: ShieldCheck,
                        },
                        {
                          name: "Multi-Bank Webhook Proxy",
                          cap: "bank.provision@2.1",
                          budget: "SSRF Filtered • KMS",
                          icon: CheckCircle2,
                        },
                      ].map((agent) => {
                        const Icon = agent.icon;
                        return (
                          <div
                            key={agent.name}
                            className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-start gap-3"
                          >
                            <div className="w-8 h-8 rounded-lg bg-slate-900 text-cyan-300 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {agent.name}
                              </div>
                              <div className="text-[10px] font-mono text-cyan-700">{agent.cap}</div>
                              <div className="text-[10px] text-slate-500 mt-1">{agent.budget}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === "approvals" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">Human Approval Queue</h2>
                        <p className="text-xs text-slate-500">
                          Mandatory sign-off before irreversible external side effects
                        </p>
                      </div>
                      <span className="text-xs bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full font-semibold">
                        Never Auto-Approves
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/30 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            Cross-Border Sanction Signoff (DAG #8841-B)
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {pipelineStage === "awaiting_approval"
                              ? "SLA: 42m remaining • Escalates to General Counsel on timeout"
                              : "Approved & cryptographically stamped"}
                          </div>
                        </div>
                      </div>
                      {pipelineStage === "awaiting_approval" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("workflows");
                            handleApproveStep2();
                          }}
                          className="text-xs px-3 py-1.5 bg-slate-900 text-white rounded-md font-semibold hover:bg-slate-800 cursor-pointer"
                        >
                          Approve Now
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-semibold">Done ✓</span>
                      )}
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs text-slate-600">
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                        Q4 Vendor Payout Release ($14,500 USDC)
                      </span>
                      <span className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded">
                        Finance Lead
                      </span>
                    </div>
                  </div>
                )}

                {/* Dashboard Footer Stats */}
                <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500" />
                      Execution engine: <strong>Idempotent Safe</strong>
                    </span>
                    <span>
                      Retries: <strong>0 required</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-400">
                      State commit hash: {commitHash}
                    </span>
                  </div>
                </div>
              </main>
            </div>
          </div>
        </div>
        {/* END: HeroEmbeddedDashboardMockup */}
      </div>
    </div>
  );
}
