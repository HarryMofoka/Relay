"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { RelayLogoMark } from "@/components/SolarHero";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Cpu,
  LayoutGrid,
  ListChecks,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

type SidebarTab = "workflows" | "tasks" | "fleet" | "approvals";
type PipelineStage = "awaiting_approval" | "dispatching" | "completed";

export function WorkspacePreviewSection() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const step2Ref = useRef<HTMLDivElement>(null);
  const step3Ref = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<SidebarTab>("workflows");
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("awaiting_approval");
  const [inspectOpen, setInspectOpen] = useState(false);
  const [revisionTag, setRevisionTag] = useState("rev_8841.2");

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".preview-reveal", {
          y: 36,
          opacity: 0,
          duration: 0.8,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 82%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef }
  );

  const handleApproveStep2 = () => {
    if (pipelineStage !== "awaiting_approval") return;
    setInspectOpen(false);
    setPipelineStage("dispatching");
    setRevisionTag("rev_8841.3");

    if (step2Ref.current) {
      gsap.fromTo(
        step2Ref.current,
        { scale: 0.985 },
        { scale: 1, duration: 0.35, ease: "back.out(2)" }
      );
    }

    setTimeout(() => {
      setPipelineStage("completed");
      setRevisionTag("rev_8841.4");
      if (step3Ref.current) {
        gsap.fromTo(
          step3Ref.current,
          { y: 6, opacity: 0.7 },
          { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" }
        );
      }
    }, 1050);
  };

  const handleResetDemo = () => {
    setPipelineStage("awaiting_approval");
    setInspectOpen(false);
    setRevisionTag("rev_8841.2");
  };

  return (
    <section
      ref={sectionRef}
      id="preview"
      className="relative py-20 md:py-28 px-6 sm:px-8 max-w-7xl mx-auto"
    >
      {/* Subtle section header */}
      <div className="preview-reveal text-center max-w-2xl mx-auto mb-12">
        <span className="inline-flex items-center gap-2 text-[11px] font-display uppercase tracking-widest text-orange-300 bg-orange-500/10 border border-orange-400/25 px-3.5 py-1 rounded-full">
          Live Control Plane
        </span>
        <h2 className="font-display text-3xl sm:text-5xl tracking-tight text-white mt-4 leading-tight">
          Visibility and human control at every step
        </h2>
        <p className="text-zinc-400 text-sm sm:text-base mt-3 leading-relaxed">
          Inspect AI outputs, require human sign-off before sensitive actions, and dispatch APIs
          safely from a single workspace. Try clicking{" "}
          <span className="text-white font-semibold">Approve</span> below.
        </p>
      </div>

      {/* Obsidian Interactive Control Plane Frame */}
      <div ref={frameRef} className="preview-reveal max-w-5xl mx-auto relative">
        <div className="absolute -inset-px rounded-[28px] bg-gradient-to-b from-orange-400/25 via-orange-500/5 to-transparent pointer-events-none" />
        <div className="relative rounded-[26px] bg-[#0B0908] border border-white/10 shadow-[0_30px_90px_rgba(0,0,0,0.85)] overflow-hidden text-left">
          {/* Top Bar */}
          <div className="border-b border-white/10 px-5 sm:px-6 py-3.5 flex items-center justify-between bg-[#110D0A]/90">
            <div className="flex items-center gap-5">
              <div className="flex items-center gap-2.5 pr-4 border-r border-white/10">
                <RelayLogoMark className="w-5 h-5" />
                <span className="font-display text-sm tracking-tight text-white">RELAY</span>
              </div>

              <div className="relative hidden sm:flex items-center">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3" />
                <input
                  readOnly
                  type="text"
                  value="Search workflows, agents, approvals..."
                  aria-label="Workspace search preview"
                  className="pl-9 pr-14 py-1.5 text-xs bg-black/50 border border-white/10 rounded-lg text-zinc-400 w-72 focus:outline-none cursor-default"
                />
                <span className="absolute right-2.5 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400 bg-white/5 rounded border border-white/10">
                  ⌘K
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-200 bg-orange-500/15 border border-orange-400/25 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FAD53E] animate-pulse" />
                Interactive Sandbox
              </span>
              <button
                type="button"
                aria-label="Notifications"
                className="p-1.5 text-zinc-400 hover:text-white transition-colors"
              >
                <Bell className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2.5 pl-3 border-l border-white/10">
                <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-orange-500 to-amber-300 flex items-center justify-center text-[#030103] text-xs font-bold">
                  SC
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-semibold text-white leading-tight">Sarah Chen</div>
                  <div className="text-[10px] text-zinc-400 leading-tight">Operations Lead</div>
                </div>
              </div>
            </div>
          </div>

          {/* Main Split */}
          <div className="grid grid-cols-12 min-h-[410px]">
            {/* Sidebar */}
            <aside className="col-span-12 md:col-span-3 border-b md:border-b-0 md:border-r border-white/10 p-4 bg-black/40">
              <div className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-widest px-2 mb-2.5">
                Workspace
              </div>
              <ul className="space-y-1 text-xs">
                {[
                  {
                    id: "workflows" as const,
                    label: "Active Workflows",
                    icon: LayoutGrid,
                    badge: <span className="w-2 h-2 rounded-full bg-orange-400" />,
                  },
                  {
                    id: "tasks" as const,
                    label: "Pending Tasks",
                    icon: ListChecks,
                    badge: (
                      <span className="bg-white/10 text-zinc-200 text-[10px] px-1.5 py-0.5 rounded-full font-mono">
                        {pipelineStage === "completed" ? 13 : 14}
                      </span>
                    ),
                  },
                  {
                    id: "fleet" as const,
                    label: "Team & Agents",
                    icon: Users,
                    badge: (
                      <span className="text-[10px] text-emerald-300 font-medium bg-emerald-500/15 px-1.5 py-0.5 rounded">
                        9 Ready
                      </span>
                    ),
                  },
                  {
                    id: "approvals" as const,
                    label: "Human Approvals",
                    icon: Clock,
                    badge: (
                      <span className="bg-orange-500/20 text-amber-200 text-[10px] px-1.5 py-0.5 rounded-full font-mono">
                        {pipelineStage === "awaiting_approval" ? 3 : 2}
                      </span>
                    ),
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-all cursor-pointer ${
                          active
                            ? "bg-orange-500/15 text-white font-semibold border border-orange-400/25"
                            : "text-zinc-400 hover:text-white hover:bg-white/5 font-medium border border-transparent"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon
                            className={`w-4 h-4 ${active ? "text-orange-400" : "text-zinc-500"}`}
                          />
                          {item.label}
                        </span>
                        {item.badge}
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-widest px-2 mt-6 mb-2">
                System
              </div>
              <ul className="space-y-1 text-xs text-zinc-500">
                <li className="px-3 py-1.5 hover:text-zinc-200 cursor-pointer transition-colors">
                  Connected APIs
                </li>
                <li className="px-3 py-1.5 hover:text-zinc-200 cursor-pointer transition-colors">
                  Audit History
                </li>
                <li className="px-3 py-1.5 hover:text-zinc-200 cursor-pointer transition-colors">
                  Access Policies
                </li>
              </ul>
            </aside>

            {/* Main Stage */}
            <div className="col-span-12 md:col-span-9 p-5 md:p-6 bg-[#0B0908] flex flex-col justify-between">
              {activeTab === "workflows" && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                        <h3 className="font-display text-base text-white">
                          Enterprise Onboarding &amp; Legal Sign-Off
                        </h3>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Objective: Verify client documents, require legal review, then provision
                        CRM &amp; billing
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] bg-white/5 text-zinc-300 px-3 py-1 rounded-full font-mono border border-white/10">
                        WF #8841-B
                      </span>
                      <span className="text-[11px] bg-emerald-500/15 text-emerald-300 px-3 py-1 rounded-full font-medium border border-emerald-400/25">
                        Recovery Ready
                      </span>
                      {pipelineStage === "completed" && (
                        <button
                          type="button"
                          onClick={handleResetDemo}
                          className="inline-flex items-center gap-1 text-xs bg-white text-[#030103] px-3 py-1 rounded-full font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Replay
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Pipeline Steps */}
                  <div className="mt-5 space-y-3">
                    {/* Step 1 */}
                    <div className="p-3.5 rounded-xl border border-white/10 bg-white/[0.03] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                          ✓
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-white">
                            Extract Client Dossier (AI Document Agent)
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            48 pages parsed • 14 entities structured • JSON Schema Gate Passed
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] text-emerald-300 font-medium bg-emerald-500/15 border border-emerald-400/20 px-2.5 py-0.5 rounded-md">
                        Verified
                      </span>
                    </div>

                    {/* Step 2 */}
                    <div
                      ref={step2Ref}
                      className={`p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 relative overflow-hidden transition-all duration-300 ${
                        pipelineStage === "awaiting_approval"
                          ? "border border-orange-400/45 bg-orange-500/10"
                          : "border border-emerald-400/30 bg-emerald-500/10"
                      }`}
                    >
                      <div
                        className={`absolute left-0 top-0 bottom-0 w-1 ${
                          pipelineStage === "awaiting_approval" ? "bg-orange-400" : "bg-emerald-400"
                        }`}
                      />
                      <div className="flex items-center gap-3 pl-1">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            pipelineStage === "awaiting_approval"
                              ? "bg-orange-500/25 text-amber-200 animate-pulse"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {pipelineStage === "awaiting_approval" ? "●" : "✓"}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
                            {pipelineStage === "awaiting_approval"
                              ? "Human Review Required: Legal Compliance Sign-Off"
                              : "Human Approved: Legal Compliance Sign-Off"}
                            {pipelineStage === "awaiting_approval" ? (
                              <span className="text-[10px] bg-amber-400/20 text-[#FAD53E] px-2 py-0.5 rounded font-semibold">
                                Waiting on You
                              </span>
                            ) : (
                              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-semibold">
                                Approved by Sarah Chen
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            {pipelineStage === "awaiting_approval"
                              ? "Assigned to: Sarah Chen • SLA remaining: 42m • Escalates on timeout"
                              : "Approval recorded in audit log #40912 • Downstream task unlocked"}
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        {pipelineStage === "awaiting_approval" ? (
                          <>
                            <button
                              type="button"
                              onClick={handleApproveStep2}
                              className="text-xs px-3.5 py-1.5 bg-white hover:shadow-[0_0_20px_rgba(255,140,40,0.65)] text-[#030103] rounded-full font-display transition-all cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectOpen((v) => !v)}
                              className="text-xs px-3 py-1.5 bg-orange-500/15 border border-orange-400/30 text-white hover:bg-orange-500/25 rounded-full font-medium transition-colors cursor-pointer"
                            >
                              {inspectOpen ? "Hide Check" : "Inspect"}
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-emerald-300 font-mono bg-emerald-500/15 px-2.5 py-1 rounded-md">
                            SIGNED
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Expandable Inspection Panel */}
                    {inspectOpen && pipelineStage === "awaiting_approval" && (
                      <div className="p-3.5 rounded-xl bg-black border border-orange-400/25 text-[11px] font-mono space-y-1.5 text-zinc-300">
                        <div className="flex flex-wrap items-center justify-between text-amber-300">
                          <span className="flex items-center gap-1.5 font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5" /> Verification Gate Summary
                          </span>
                          <span className="text-zinc-500">side_effect: NON_IDEMPOTENT_API</span>
                        </div>
                        <div>
                          • Gate 1 (JSON Schema): <span className="text-emerald-400">PASSED</span>{" "}
                          (14/14 required fields validated)
                        </div>
                        <div>
                          • Gate 2 (Policy Rule):{" "}
                          <span className="text-amber-300">HUMAN CHECK REQUIRED</span> — External
                          billing provisioning pauses until approved
                        </div>
                      </div>
                    )}

                    {/* Step 3 */}
                    <div
                      ref={step3Ref}
                      className={`p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 transition-all duration-300 ${
                        pipelineStage === "awaiting_approval"
                          ? "border border-dashed border-white/15 bg-black/30 text-zinc-500"
                          : pipelineStage === "dispatching"
                          ? "border border-orange-400/50 bg-orange-500/10 text-white"
                          : "border border-emerald-400/30 bg-emerald-500/10 text-white"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            pipelineStage === "awaiting_approval"
                              ? "bg-white/5 text-zinc-500"
                              : pipelineStage === "dispatching"
                              ? "bg-orange-500/25 text-orange-300 animate-spin"
                              : "bg-emerald-500/20 text-emerald-300"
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
                                ? "text-zinc-400"
                                : "text-white"
                            }`}
                          >
                            API Dispatch: CRM &amp; Billing Account Provisioning
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {pipelineStage === "awaiting_approval"
                              ? "Blocked until Step 2 human approval completes"
                              : pipelineStage === "dispatching"
                              ? "Calling CRM & Billing connectors via Scoped Secret Proxy..."
                              : "Provisioned cleanly • HTTP 200 • Zero duplicate accounts created"}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] px-2.5 py-0.5 rounded font-mono ${
                          pipelineStage === "awaiting_approval"
                            ? "bg-white/5 text-zinc-500"
                            : pipelineStage === "dispatching"
                            ? "bg-orange-500/20 text-amber-200 font-semibold"
                            : "bg-emerald-500/20 text-emerald-300 font-semibold"
                        }`}
                      >
                        {pipelineStage === "awaiting_approval"
                          ? "Blocked by #2"
                          : pipelineStage === "dispatching"
                          ? "Running • Lease #1"
                          : "Completed"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "tasks" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div>
                      <h3 className="font-display text-base text-white">Ready &amp; Queued Tasks</h3>
                      <p className="text-xs text-zinc-400">
                        Atomic lease claiming guarantees no task ever runs twice simultaneously
                      </p>
                    </div>
                    <span className="text-[11px] font-mono bg-white/5 text-zinc-300 px-2.5 py-1 rounded-full border border-white/10">
                      ATOMIC LEASES
                    </span>
                  </div>
                  {[
                    {
                      key: "onboarding.extract_dossier",
                      exec: "Document AI Agent",
                      state: "COMPLETED",
                      tone: "emerald",
                    },
                    {
                      key: "compliance.legal_signoff",
                      exec: "Sarah Chen (Legal)",
                      state: pipelineStage === "awaiting_approval" ? "VERIFYING" : "COMPLETED",
                      tone: pipelineStage === "awaiting_approval" ? "amber" : "emerald",
                    },
                    {
                      key: "billing.provision_workspace",
                      exec: "Billing Connector v2",
                      state: pipelineStage === "completed" ? "COMPLETED" : "PENDING",
                      tone: pipelineStage === "completed" ? "emerald" : "zinc",
                    },
                  ].map((row) => (
                    <div
                      key={row.key}
                      className="p-3 rounded-xl border border-white/10 bg-white/[0.02] flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-mono font-semibold text-white">{row.key}</div>
                        <div className="text-[11px] text-zinc-400">{row.exec}</div>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${
                          row.tone === "emerald"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : row.tone === "amber"
                            ? "bg-orange-500/20 text-amber-200"
                            : "bg-white/5 text-zinc-400"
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
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div>
                      <h3 className="font-display text-base text-white">Verified Executor Pool</h3>
                      <p className="text-xs text-zinc-400">
                        Humans, AI agents, and internal API connectors under strict permissions
                      </p>
                    </div>
                    <span className="text-[11px] bg-emerald-500/15 text-emerald-300 px-2.5 py-1 rounded-full font-medium">
                      9 Healthy • 0 Revoked
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        name: "Document Extraction Agent",
                        cap: "docs.extract@1.4.0",
                        budget: "$0.18 / $2.00 cap",
                        icon: Sparkles,
                      },
                      {
                        name: "Warm Fallback Model",
                        cap: "docs.extract@1.4.0",
                        budget: "Auto-Failover Ready",
                        icon: Cpu,
                      },
                      {
                        name: "Legal Compliance Desk",
                        cap: "approval.legal@1.0",
                        budget: "3 Authorized Reviewers",
                        icon: ShieldCheck,
                      },
                      {
                        name: "CRM & Billing Connector",
                        cap: "billing.provision@2.1",
                        budget: "SSRF Filtered • Vault Proxy",
                        icon: CheckCircle2,
                      },
                    ].map((agent) => {
                      const Icon = agent.icon;
                      return (
                        <div
                          key={agent.name}
                          className="p-3 rounded-xl border border-white/10 bg-white/[0.03] flex items-start gap-3"
                        >
                          <div className="w-8 h-8 rounded-lg bg-orange-500/15 border border-orange-400/25 text-orange-300 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {agent.name}
                            </div>
                            <div className="text-[10px] font-mono text-amber-300">{agent.cap}</div>
                            <div className="text-[10px] text-zinc-400 mt-1">{agent.budget}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === "approvals" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div>
                      <h3 className="font-display text-base text-white">Human Approval Queue</h3>
                      <p className="text-xs text-zinc-400">
                        Sensitive operations pause cleanly for human judgment—never silently
                        auto-approving
                      </p>
                    </div>
                    <span className="text-[11px] bg-orange-500/20 text-amber-200 px-2.5 py-1 rounded-full font-medium">
                      SLA Escalation Active
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl border border-orange-400/35 bg-orange-500/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Clock className="w-4 h-4 text-orange-300 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-white">
                          Legal Compliance Sign-Off (WF #8841-B)
                        </div>
                        <div className="text-[11px] text-zinc-300">
                          {pipelineStage === "awaiting_approval"
                            ? "42m SLA remaining • Escalates to General Counsel on expiry"
                            : "Approved and recorded in audit trail"}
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
                        className="text-xs px-3.5 py-1.5 bg-white text-[#030103] rounded-full font-display hover:shadow-[0_0_20px_rgba(255,140,40,0.65)] cursor-pointer"
                      >
                        Approve Now
                      </button>
                    ) : (
                      <span className="text-[11px] text-emerald-300 font-semibold">Done ✓</span>
                    )}
                  </div>
                  <div className="p-3 rounded-xl border border-white/10 bg-white/[0.02] flex items-center justify-between text-xs text-zinc-300">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                      Q4 Vendor Invoice Batch Release ($14,500 USD)
                    </span>
                    <span className="text-[10px] font-mono bg-white/5 px-2 py-0.5 rounded text-zinc-400">
                      Finance Lead
                    </span>
                  </div>
                </div>
              )}

              {/* Footer bar */}
              <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between text-xs text-zinc-400 gap-2">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
                    Execution engine: <strong className="text-white">Idempotent Safe</strong>
                  </span>
                  <span>
                    Retries: <strong className="text-white">0 required</strong>
                  </span>
                </div>
                <span className="text-[11px] font-mono text-zinc-500">
                  Audit checkpoint: {revisionTag}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
