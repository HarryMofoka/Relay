"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Bot,
  CheckCircle2,
  CheckSquare,
  Clock,
  Cpu,
  FileClock,
  GitBranch,
  KeyRound,
  LayoutGrid,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { RangeSlider } from "@/components/ui/RangeSlider";

type DemoTab = "console" | "studio" | "approvals" | "executors" | "audit";

interface DemoStep {
  id: string;
  stage: number;
  title: string;
  actor: "AI Agent" | "Human Reviewer" | "Connected App";
  safety: "Read-Only" | "Safe Retry" | "One-Time Action";
  status: "COMPLETED" | "PERMANENT_FAILURE" | "VERIFYING" | "PENDING";
  attempt: number;
  worker: string;
  attestationPda: string;
}

const INITIAL_STEPS: DemoStep[] = [
  {
    id: "t1",
    stage: 1,
    title: "Extract Invoice Line Items",
    actor: "AI Agent",
    safety: "Read-Only",
    status: "COMPLETED",
    attempt: 1,
    worker: "Document & Summary AI Agent",
    attestationPda: "7xKp...9fQr (v2 · #1)",
  },
  {
    id: "t2",
    stage: 2,
    title: "Validate Purchase Order Budget",
    actor: "Connected App",
    safety: "Read-Only",
    status: "COMPLETED",
    attempt: 1,
    worker: "Deterministic Rules Runner",
    attestationPda: "4mZv...3cLp (v2 · #1)",
  },
  {
    id: "t3",
    stage: 3,
    title: "Finance Lead Sign-Off",
    actor: "Human Reviewer",
    safety: "Read-Only",
    status: "COMPLETED",
    attempt: 1,
    worker: "Elena Vance (Finance Lead)",
    attestationPda: "9tRw...8kYn (v2 · #1)",
  },
  {
    id: "t4",
    stage: 4,
    title: "Synthesize Compliance Packet",
    actor: "AI Agent",
    safety: "Safe Retry",
    status: "PERMANENT_FAILURE",
    attempt: 1,
    worker: "Primary AI Agent (Stalled)",
    attestationPda: "2bHn...1dEx (Failure · #1)",
  },
  {
    id: "t5",
    stage: 5,
    title: "Trigger External Vendor Payout",
    actor: "Connected App",
    safety: "One-Time Action",
    status: "PENDING",
    attempt: 0,
    worker: "Stripe Payout Bridge",
    attestationPda: "Awaiting upstream",
  },
];

export default function InteractiveDemoPage() {
  const [tab, setTab] = useState<DemoTab>("console");
  const [steps, setSteps] = useState<DemoStep[]>(INITIAL_STEPS);
  const [selectedStepId, setSelectedStepId] = useState<string>("t4");
  const [highlightBlocked, setHighlightBlocked] = useState(true);
  const [showDiagnosis, setShowDiagnosis] = useState(true);
  const [recovered, setRecovered] = useState(false);

  // Studio & Executor Custom Slider States (100% custom RangeSlider!)
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [leaseTimeout, setLeaseTimeout] = useState(60);
  const [maxConcurrency, setMaxConcurrency] = useState(8);

  // Approvals demo state
  const [approvalDecision, setApprovalDecision] = useState<"PENDING" | "APPROVED" | "REJECTED">(
    "PENDING"
  );
  const [rationale, setRationale] = useState("Verified PO #4821 matches invoice total ($14,800).");

  const selectedStep = steps.find((s) => s.id === selectedStepId) ?? steps[3];
  const completedCount = steps.filter((s) => s.status === "COMPLETED").length;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  const handleRecoverReassign = () => {
    setSteps((prev) =>
      prev.map((s) => {
        if (s.id === "t4") {
          return {
            ...s,
            status: "COMPLETED",
            attempt: 2,
            worker: "Backup Reasoning Agent (Reassigned)",
            attestationPda: "6qLm...5vWz (Success · #2)",
          };
        }
        if (s.id === "t5") {
          return {
            ...s,
            status: "COMPLETED",
            attempt: 1,
            attestationPda: "8nFj...2aRt (Success · #1)",
          };
        }
        return s;
      })
    );
    setRecovered(true);
    setHighlightBlocked(false);
  };

  const handleResetDemo = () => {
    setSteps(INITIAL_STEPS);
    setSelectedStepId("t4");
    setHighlightBlocked(true);
    setShowDiagnosis(true);
    setRecovered(false);
  };

  return (
    <div
      className="min-h-screen w-full bg-black text-white flex flex-col lg:flex-row relative"
      style={{ fontFamily: "'Barlow', sans-serif" }}
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_-15%,rgba(255,255,255,0.07),transparent_70%)]"
      />

      {/* DESKTOP FROSTED EDGE-TO-EDGE RAIL */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen z-20 border-r border-white/[0.1] bg-[#060608]/92 backdrop-blur-2xl">
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between">
          <Link
            href="/"
            className="text-[17px] font-semibold tracking-tight text-white"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            RELAY<sup className="text-[10px] font-medium ml-0.5 opacity-75">TM</sup>
          </Link>
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] px-2 py-0.5 rounded-full bg-emerald-400/15 text-emerald-200 border border-emerald-400/30">
            Sandbox
          </span>
        </div>

        <div className="px-4 py-3.5 border-b border-white/[0.08]">
          <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 mb-1">
            Workspace
          </div>
          <div className="text-xs font-medium text-white px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1]">
            Northstar Operations (OWNER)
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {(
            [
              { id: "console", label: "Execution & Recovery", icon: GitBranch },
              { id: "studio", label: "Workflow Studio", icon: LayoutGrid },
              { id: "approvals", label: "Approvals", icon: CheckSquare, badge: approvalDecision === "PENDING" ? 1 : 0 },
              { id: "executors", label: "Team & AI Agents", icon: Cpu },
              { id: "audit", label: "Activity & Proofs", icon: FileClock },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors min-h-[42px] cursor-pointer ${
                  active
                    ? "bg-white text-black"
                    : "text-white/65 hover:text-white hover:bg-white/[0.05]"
                }`}
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                <span className="flex items-center gap-3">
                  <Icon size={15} strokeWidth={1.7} />
                  {item.label}
                </span>
                {"badge" in item && item.badge > 0 && (
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                      active ? "bg-black/15 text-black" : "bg-white/15 text-white"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/[0.08] space-y-2.5">
          <Link
            href="/signup"
            className="w-full bg-white text-black rounded-full min-h-[42px] px-4 text-xs font-medium inline-flex items-center justify-center gap-1.5"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Create Real Workspace <ArrowRight size={13} />
          </Link>
        </div>
      </aside>

      {/* FULL-SCREEN MAIN AREA */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Interactive Sandbox Banner */}
        <header className="sticky top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
              <span>Interactive Product Tour</span>
              <span>·</span>
              <span className="text-emerald-200">Live Engine + Verifiable Mode</span>
            </div>
            <h1
              className="text-xl sm:text-2xl font-medium tracking-tight text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {tab === "console"
                ? "Invoice Verification & Vendor Payout"
                : tab === "studio"
                ? "Dual-Mode Workflow Studio"
                : tab === "approvals"
                ? "Human Approvals Workspace"
                : tab === "executors"
                ? "Team & AI Agent Governance"
                : "Read-Only Activity & Verification Log"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mobile quick tab switcher */}
            <div className="lg:hidden flex flex-wrap gap-1.5">
              {(
                [
                  { id: "console", label: "Console" },
                  { id: "studio", label: "Studio" },
                  { id: "approvals", label: "Approvals" },
                  { id: "executors", label: "Workers" },
                  { id: "audit", label: "Activity" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-medium cursor-pointer ${
                    tab === t.id ? "bg-white text-black" : "liquid-glass text-white/75"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === "console" && (
              <>
                <button
                  type="button"
                  onClick={() => setHighlightBlocked((v) => !v)}
                  className={`rounded-full min-h-[38px] px-4 text-xs font-medium border cursor-pointer ${
                    highlightBlocked
                      ? "bg-amber-400/20 border-amber-300/45 text-amber-100"
                      : "liquid-glass text-white/80"
                  }`}
                >
                  {highlightBlocked ? "Impact Highlight On" : "Highlight Blocked"}
                </button>
                {recovered && (
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="liquid-glass rounded-full min-h-[38px] px-4 text-xs text-white cursor-pointer"
                  >
                    Replay Failure Drill
                  </button>
                )}
              </>
            )}

            <Link
              href="/signup"
              className="bg-white text-black rounded-full min-h-[38px] px-4 text-xs font-medium inline-flex items-center gap-1.5"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Start Free <ArrowRight size={13} />
            </Link>
          </div>
        </header>

        {/* TAB 1: EXECUTION & FAILURE RECOVERY CONSOLE */}
        {tab === "console" && (
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12">
            <section className="xl:col-span-8 xl:border-r border-white/[0.08] flex flex-col">
              <div className="px-6 sm:px-10 py-5 border-b border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-white/70">
                    {completedCount} of {steps.length} steps verified ({progressPct}%) · Steps 1–3
                    locked &amp; preserved
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full border border-white/20 bg-white/[0.05] text-white/85">
                    Verifiable Record · Version 2 · Confirmed
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* 5-Stage Horizontal Flow Graph */}
              <div className="px-6 sm:px-10 py-8 border-b border-white/[0.08] overflow-x-auto">
                <div className="flex items-stretch gap-4 min-w-max">
                  {steps.map((s, idx) => {
                    const isDone = s.status === "COMPLETED";
                    const isFailed = s.status === "PERMANENT_FAILURE";
                    const isPreserved = highlightBlocked && isDone;
                    const isBlocked = highlightBlocked && s.status === "PENDING";
                    const active = selectedStep.id === s.id;
                    const ActorIcon =
                      s.actor === "AI Agent"
                        ? Bot
                        : s.actor === "Human Reviewer"
                        ? UserCheck
                        : Cpu;

                    return (
                      <div key={s.id} className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setSelectedStepId(s.id)}
                          className={`w-56 text-left liquid-glass-node rounded-2xl p-4 border transition-all cursor-pointer space-y-3 ${
                            active
                              ? "border-white ring-1 ring-white/40"
                              : isPreserved
                              ? "border-emerald-400/55 bg-emerald-400/[0.07]"
                              : isFailed
                              ? "border-red-400/60 bg-red-500/[0.08]"
                              : isBlocked
                              ? "border-amber-300/45 opacity-80"
                              : "border-white/[0.1]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                                isDone
                                  ? "border-emerald-400/35 bg-emerald-400/12 text-emerald-200"
                                  : isFailed
                                  ? "border-red-400/40 bg-red-500/15 text-red-200"
                                  : "border-white/15 bg-white/[0.05] text-white/60"
                              }`}
                            >
                              {isDone ? (
                                <CheckCircle2 size={11} />
                              ) : isFailed ? (
                                <AlertOctagon size={11} />
                              ) : (
                                <Clock size={11} />
                              )}
                              {isDone ? "Completed" : isFailed ? "Halted" : "Waiting"}
                            </span>
                            <span className="text-[10px] font-mono text-white/45">
                              #{s.attempt}
                            </span>
                          </div>

                          <div>
                            <div className="text-sm font-medium text-white leading-snug">
                              {s.title}
                            </div>
                            <div className="text-[11px] text-white/55 mt-1 inline-flex items-center gap-1.5">
                              <ActorIcon size={12} /> {s.actor}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/[0.07] space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="text-white/50">{s.safety}</span>
                              {isPreserved && (
                                <span className="text-emerald-300">Preserved</span>
                              )}
                              {isBlocked && (
                                <span className="text-amber-200">Blocked</span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-white/35 truncate">
                              Check #{s.attempt} · Verified Log
                            </div>
                          </div>
                        </button>

                        {idx < steps.length - 1 && (
                          <ArrowRight size={14} className="text-white/25 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preserved Work Guarantee Strip */}
              <div className="px-6 sm:px-10 py-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.05] space-y-1.5">
                  <div className="text-xs font-medium text-emerald-200 flex items-center gap-2">
                    <ShieldCheck size={15} /> Completed Work Preserved
                  </div>
                  <p className="text-xs text-white/65 leading-relaxed">
                    Steps 1–3 passed independent verification and stay permanently locked at Attempt
                    #1 — zero wasted AI spend or duplicate work.
                  </p>
                </div>

                <div className="p-4 rounded-2xl border border-amber-300/25 bg-amber-400/[0.05] space-y-1.5">
                  <div className="text-xs font-medium text-amber-200 flex items-center gap-2">
                    <ShieldAlert size={15} /> Duplicate-Safe Payouts
                  </div>
                  <p className="text-xs text-white/65 leading-relaxed">
                    Step 5 is marked One-Time Action: RELAY automatically blocks blind retries on
                    ambiguous external timeouts until confirmed.
                  </p>
                </div>

                <div className="p-4 rounded-2xl border border-white/[0.1] bg-white/[0.02] space-y-1.5">
                  <div className="text-xs font-medium text-white flex items-center gap-2">
                    <Activity size={15} /> Verifiable Execution History
                  </div>
                  <p className="text-xs text-white/65 leading-relaxed">
                    Each attempt records a tamper-evident fingerprint of its output and quality
                    checks without exposing sensitive customer data.
                  </p>
                </div>
              </div>
            </section>

            {/* RIGHT TASK INSPECTOR + AI RECOVERY ADVISOR */}
            <aside className="xl:col-span-4 bg-white/[0.015] px-6 py-6 space-y-5">
              <div className="space-y-1.5 pb-4 border-b border-white/[0.08]">
                <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
                  Selected Step · Stage 0{selectedStep.stage}
                </div>
                <h2
                  className="text-base font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {selectedStep.title}
                </h2>
                <div className="text-xs text-white/55">
                  Assigned: {selectedStep.worker} · Attempt #{selectedStep.attempt}
                </div>
              </div>

              {selectedStep.status === "PERMANENT_FAILURE" ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-red-400/35 bg-red-500/[0.08] space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-red-200">
                      Diagnostic · LEASE_EXPIRED
                    </div>
                    <p className="text-xs text-red-100/90 leading-relaxed">
                      Primary AI Agent stopped responding mid-step. Its time-limited task lock was
                      revoked cleanly so stale late replies are automatically rejected.
                    </p>
                  </div>

                  {showDiagnosis && (
                    <div className="p-4 rounded-xl border border-white/[0.14] bg-white/[0.03] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-white inline-flex items-center gap-1.5">
                          <Sparkles size={13} /> AI Recovery Advisor
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/75">
                          Advisory Only
                        </span>
                      </div>
                      <p className="text-xs text-white/75 leading-relaxed">
                        Safe to recover without repeating completed upstream work. Verified backup
                        worker <strong className="text-white">Backup Reasoning Agent</strong> holds
                        matching capabilities and active workflow permission.
                      </p>
                      <ul className="space-y-1 text-xs text-white/60">
                        <li>• 3 completed upstream steps remain preserved (Attempt #1).</li>
                        <li>• Attempt #2 records a fresh permanent verification entry.</li>
                      </ul>

                      <button
                        type="button"
                        onClick={handleRecoverReassign}
                        className="w-full bg-white text-black rounded-full min-h-[44px] px-5 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/90 cursor-pointer"
                        style={{ fontFamily: "'Inter', sans-serif" }}
                      >
                        <RotateCcw size={14} /> Reassign to Backup Agent B &amp; Resume
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] space-y-2 text-xs text-emerald-100">
                  <div className="font-medium text-white flex items-center gap-2">
                    <ShieldCheck size={15} className="text-emerald-300" /> Verified &amp; Preserved
                  </div>
                  <p className="text-white/75 leading-relaxed">
                    Independent schema, business-rule, and integrity gates passed cleanly. Record:{" "}
                    <span className="font-mono text-white">{selectedStep.attestationPda}</span>
                  </p>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* TAB 2: WORKFLOW STUDIO WITH CUSTOM LIQUID-GLASS SLIDERS */}
        {tab === "studio" && (
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12">
            <section className="xl:col-span-7 xl:border-r border-white/[0.08] px-6 sm:px-10 py-8 space-y-6">
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
                  Reliability Controls · Step Safeguards
                </div>
                <h2
                  className="text-lg font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Configure Step Reliability Bounds
                </h2>
                <p className="text-xs text-white/55">
                  Drag any custom Liquid-Glass slider or use keyboard arrow keys to tune retry caps,
                  stall detection windows, and concurrency limits.
                </p>
              </div>

              <div className="p-6 rounded-2xl border border-white/[0.1] bg-white/[0.02] space-y-7">
                <RangeSlider
                  id="demo-attempts"
                  label="Max Automatic Retry Attempts"
                  value={maxAttempts}
                  min={1}
                  max={8}
                  step={1}
                  unit="tries"
                  helperText="Full-jitter exponential backoff"
                  onChange={setMaxAttempts}
                />

                <RangeSlider
                  id="demo-timeout"
                  label="Step Lease Timeout"
                  value={leaseTimeout}
                  min={15}
                  max={600}
                  step={15}
                  unit="sec"
                  helperText="Stall detection & lease expiry window"
                  onChange={setLeaseTimeout}
                />

                <RangeSlider
                  id="demo-concurrency"
                  label="Worker Parallel Lease Cap"
                  value={maxConcurrency}
                  min={1}
                  max={25}
                  step={1}
                  unit="tasks"
                  helperText="Parallel task capacity ceiling"
                  onChange={setMaxConcurrency}
                />
              </div>
            </section>

            <aside className="xl:col-span-5 bg-white/[0.015] px-6 sm:px-8 py-8 space-y-5">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                Live Pre-Flight Safety Summary
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-4 rounded-xl border border-white/[0.08] bg-black/50">
                  <div className="text-[10px] font-mono text-white/40 uppercase">Retries</div>
                  <div className="text-xl font-medium text-white mt-1">{maxAttempts}x</div>
                </div>
                <div className="p-4 rounded-xl border border-white/[0.08] bg-black/50">
                  <div className="text-[10px] font-mono text-white/40 uppercase">Lease</div>
                  <div className="text-xl font-medium text-white mt-1">{leaseTimeout}s</div>
                </div>
                <div className="p-4 rounded-xl border border-white/[0.08] bg-black/50">
                  <div className="text-[10px] font-mono text-white/40 uppercase">Parallel</div>
                  <div className="text-xl font-medium text-white mt-1">{maxConcurrency}</div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.05] text-xs text-emerald-100 space-y-1.5">
                <div className="font-medium text-white flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-300" /> Acyclic Check Passed
                </div>
                <p className="text-white/65">
                  AI planner proposals remain strictly in Draft until an authenticated human reviews
                  every step and clicks Approve Plan &amp; Launch.
                </p>
              </div>
            </aside>
          </div>
        )}

        {/* TAB 3: HUMAN APPROVALS WORKSPACE */}
        {tab === "approvals" && (
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12">
            <aside className="xl:col-span-4 xl:border-r border-white/[0.08] divide-y divide-white/[0.08]">
              <div className="px-6 py-5 bg-white/[0.07] space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="px-2 py-0.5 rounded-full border border-amber-300/40 bg-amber-400/15 text-amber-200">
                    {approvalDecision === "PENDING" ? "Awaiting Decision" : approvalDecision}
                  </span>
                  <span className="text-white/40">Due in 4h 20m</span>
                </div>
                <div className="text-sm font-medium text-white">Finance Lead Sign-Off</div>
                <div className="text-xs text-white/50">Invoice Verification &amp; Vendor Payout</div>
              </div>
            </aside>

            <section className="xl:col-span-8 bg-white/[0.015] px-6 sm:px-10 py-8 space-y-6">
              <div className="space-y-1">
                <div className="text-xs text-white/50">
                  Workflow: <span className="text-white">Invoice Verification &amp; Vendor Payout</span>
                </div>
                <h2 className="text-2xl font-medium text-white">Finance Lead Sign-Off</h2>
                <p className="text-sm text-white/65 max-w-2xl">
                  Confirm extracted vendor invoice totals ($14,800.00 against PO #4821) before
                  unlocking the external one-time payout bridge.
                </p>
              </div>

              <pre className="p-4 rounded-2xl border border-white/[0.1] bg-black/75 text-xs font-mono text-white/85 overflow-x-auto">
{`{
  "vendor": "Northstar Logistics Ltd",
  "po_number": "PO-4821",
  "invoice_total_usd": 14800.00,
  "budget_check": "WITHIN_APPROVED_LIMIT",
  "independent_gates_passed": ["Gate 1 · Output Schema", "Gate 2 · Business Rules"]
}`}
              </pre>

              <div className="space-y-3">
                <label className="block text-[11px] font-mono uppercase tracking-[0.15em] text-white/45">
                  Decision Note (Recorded in Permanent Activity Log)
                </label>
                <textarea
                  rows={2}
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  className="w-full bg-white/[0.03] border border-white/[0.14] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-white/45"
                />
                <div className="flex flex-col sm:flex-row gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => setApprovalDecision("APPROVED")}
                    className="flex-1 bg-white text-black rounded-full min-h-[48px] px-6 text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 size={15} /> Approve &amp; Continue
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalDecision("REJECTED")}
                    className="flex-1 rounded-full min-h-[48px] px-6 text-xs font-semibold uppercase tracking-[0.12em] border border-red-400/45 bg-red-500/12 text-red-100 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <XCircle size={15} /> Reject &amp; Halt
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: EXECUTORS & CUSTOM SLIDER */}
        {tab === "executors" && (
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12">
            <section className="xl:col-span-7 xl:border-r border-white/[0.08] divide-y divide-white/[0.08]">
              {[
                {
                  name: "Document & Summary AI Agent",
                  type: "AI Agent · Isolated AI Runner",
                  status: "Approved",
                  caps: ["docs.extract_entities@1.4.0", "ai.draft_summary@1.2.0"],
                },
                {
                  name: "Backup Reasoning Agent",
                  type: "AI Agent · Isolated AI Runner",
                  status: "Approved",
                  caps: ["docs.extract_entities@1.4.0", "ai.draft_summary@1.2.0"],
                },
                {
                  name: "Deterministic Rules & Payout Runner",
                  type: "Connected Service · HTTPS Webhook (SSRF Filtered)",
                  status: "Approved",
                  caps: ["rules.validate_dataset@1.0.0", "billing.provision@2.1.0"],
                },
                {
                  name: "Elena Vance (Finance Approval Desk)",
                  type: "Human Reviewer · Web Workspace",
                  status: "Approved",
                  caps: ["human.approval@1.0.0"],
                },
              ].map((w) => (
                <div key={w.name} className="px-6 sm:px-8 py-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">{w.name}</div>
                      <div className="text-xs text-white/50">{w.type}</div>
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border border-emerald-400/35 bg-emerald-400/12 text-emerald-200">
                      {w.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {w.caps.map((c) => (
                      <span
                        key={c}
                        className="text-[10px] font-mono px-2.5 py-0.5 rounded-full border border-white/[0.1] bg-white/[0.03] text-white/65"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </section>

            <aside className="xl:col-span-5 bg-white/[0.015] px-6 sm:px-8 py-7 space-y-5">
              <div className="text-sm font-medium text-white">Worker Capacity &amp; Trust</div>
              <RangeSlider
                id="demo-exec-conc"
                label="Max Concurrent Steps"
                value={maxConcurrency}
                min={1}
                max={25}
                step={1}
                unit="tasks"
                helperText="Parallel lease cap"
                onChange={setMaxConcurrency}
              />
              <div className="p-4 rounded-xl border border-white/[0.1] bg-white/[0.02] text-xs text-white/65 space-y-2">
                <div className="font-medium text-white flex items-center gap-2">
                  <KeyRound size={14} /> Per-Workflow Permission Model
                </div>
                <p>
                  Revoked workers are blocked immediately from claiming leases or submitting
                  verifiable execution records, and can be reactivated cleanly by the workspace
                  owner.
                </p>
              </div>
            </aside>
          </div>
        )}

        {/* TAB 5: AUDIT LOG & VERIFIABLE PROOFS */}
        {tab === "audit" && (
          <div className="flex-1 divide-y divide-white/[0.08]">
            {[
              {
                action: "workflow.activated",
                detail: "Human plan approval verified · Workflow version 2 launched",
                time: "Just now",
              },
              {
                action: "task.completed",
                detail: "Steps 1–3 passed independent schema & business rule checks",
                time: "1m ago",
              },
              {
                action: "task.failed",
                detail: "Step 4 Primary AI Agent stalled · Task lock expired cleanly",
                time: "42s ago",
              },
              {
                action: "task.recovered",
                detail: "Reassigned to Backup Reasoning Agent · Attempt #2 verified · Steps 1–3 untouched",
                time: "15s ago",
              },
            ].map((row) => (
              <div
                key={row.action}
                className="px-6 sm:px-10 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="text-sm font-medium text-white">{row.detail}</div>
                  <div className="text-xs font-mono text-white/45">{row.action}</div>
                </div>
                <div className="text-xs font-mono text-white/50">{row.time}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
