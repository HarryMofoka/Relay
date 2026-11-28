"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { Check, Code2, Copy, KeyRound, Lock, ShieldCheck, Smartphone } from "lucide-react";

type CodeTab = "manifest" | "sdk" | "guardrails";

const CODE_SNIPPETS: Record<CodeTab, { label: string; file: string; code: string }> = {
  manifest: {
    label: "Workflow Manifest",
    file: "client-onboarding.dag.json",
    code: `{
  "workflow": "enterprise_client_onboarding",
  "authoring_mode": "AI_ASSISTED",
  "requires_human_plan_approval": true,
  "tasks": [
    {
      "key": "extract_dossier",
      "capability": "docs.extract_entities@1.4.0",
      "side_effect_class": "NONE",
      "verification": ["json_schema", "deterministic_rules"],
      "retry_policy": { "max_attempts": 3, "backoff": "exponential_jitter" }
    },
    {
      "key": "legal_signoff",
      "depends_on": ["extract_dossier"],
      "capability": "human.approval@1.0.0",
      "timeout_policy": "ESCALATE"
    },
    {
      "key": "provision_crm_billing",
      "depends_on": ["legal_signoff"],
      "capability": "billing.provision@2.1.0",
      "side_effect_class": "NON_IDEMPOTENT_EXTERNAL",
      "auto_retry_on_ambiguous_timeout": false
    }
  ]
}`,
  },
  sdk: {
    label: "TypeScript SDK",
    file: "activate-workflow.ts",
    code: `import { RelayClient } from "@relay/sdk"; // Proposed SDK contract

const relay = new RelayClient({ workspaceId: "ws_ops_prod" });

// 1. Draft from plain-language intent (never auto-executes)
const draft = await relay.workflows.plan({
  objective: "Verify enterprise dossier, get legal signoff, provision CRM",
  idempotencyKey: crypto.randomUUID(),
});

// 2. Deterministic pre-flight validation (cycle + schema check)
const validated = await relay.workflows.validate(draft.workflowId, {
  expectedVersion: draft.version,
});

// 3. Explicit authenticated human approval starts execution
const active = await relay.workflows.activate(validated.workflowId, {
  expectedVersion: validated.version,
  humanPlanApprovalAcknowledged: true,
});`,
  },
  guardrails: {
    label: "Agent Guardrails",
    file: "agent-policy.json",
    code: `{
  "executor_type": "AI_AGENT",
  "trust_status": "VERIFIED",
  "credential_access": "SERVER_SIDE_PROXY_ONLY",
  "allowed_tools": [
    "docs.read_uploaded_pdf",
    "crm.lookup_account"
  ],
  "limits": {
    "max_iterations": 8,
    "max_tokens_per_attempt": 16000,
    "max_cost_usd_per_attempt": 0.45,
    "lease_duration_sec": 60
  },
  "on_policy_violation": "HALT_IMMEDIATELY_NO_AUTO_RETRY",
  "trust_model_confidence_as_proof": false
}`,
  },
};

const SAFETY_PILLS = [
  {
    icon: KeyRound,
    title: "Monotonic Fencing Tokens",
    body: "Late callbacks from a crashed Attempt #1 are cleanly rejected so they can never overwrite Attempt #2.",
  },
  {
    icon: Lock,
    title: "Zero-Secret AI Proxy",
    body: "OAuth refresh tokens stay encrypted server-side. Agents invoke allowlisted tools—never raw credentials.",
  },
  {
    icon: ShieldCheck,
    title: "No Blind Side-Effect Retries",
    body: "Ambiguous timeouts on non-idempotent APIs pause safely instead of double-charging or double-sending.",
  },
  {
    icon: Smartphone,
    title: "Honest Offline PWA",
    body: "Draft workflows and view synced summaries offline—while blocking unconfirmed offline approvals.",
  },
];

export function DeveloperShowcaseSection() {
  ensureGsapPlugins();

  const sectionRef = useRef<HTMLElement>(null);
  const [activeTab, setActiveTab] = useState<CodeTab>("manifest");
  const [copied, setCopied] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".dev-reveal", {
          y: 32,
          opacity: 0,
          duration: 0.75,
          stagger: 0.1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef }
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(CODE_SNIPPETS[activeTab].code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="docs"
      className="py-24 md:py-32 px-6 sm:px-8 max-w-7xl mx-auto"
    >
      <div className="dev-reveal max-w-3xl mb-14">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-display uppercase tracking-widest text-orange-300 bg-orange-500/10 border border-orange-400/25 px-3.5 py-1 rounded-full">
          <Code2 className="w-3.5 h-3.5" /> Developer-First Contracts
        </span>
        <h2 className="font-display text-3xl sm:text-5xl tracking-tight text-white mt-4 leading-tight">
          Explicit schemas, strict guardrails,{" "}
          <span className="text-zinc-400">zero black boxes.</span>
        </h2>
        <p className="text-zinc-400 text-base mt-4 leading-relaxed">
          Inspect how RELAY separates planning, deterministic validation, and least-privilege agent
          execution using clean JSON and TypeScript contracts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Interactive Code Editor */}
        <div className="dev-reveal lg:col-span-7 bg-[#090706] text-zinc-200 rounded-3xl border border-white/10 shadow-2xl overflow-hidden flex flex-col">
          {/* IDE Top Bar */}
          <div className="px-4 sm:px-6 py-3.5 bg-[#120D0A] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FAD53E]/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
              <span className="ml-3 text-[11px] font-mono text-zinc-400">
                {CODE_SNIPPETS[activeTab].file}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {(Object.keys(CODE_SNIPPETS) as CodeTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    activeTab === tab
                      ? "bg-orange-500/20 text-amber-200 border border-orange-400/35"
                      : "text-zinc-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {CODE_SNIPPETS[tab].label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy code snippet"
                className="ml-1 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Code Body */}
          <div className="p-5 sm:p-6 overflow-x-auto flex-1">
            <pre className="font-mono text-xs leading-6 text-zinc-200">
              <code>{CODE_SNIPPETS[activeTab].code}</code>
            </pre>
          </div>

          {/* IDE Status Footer */}
          <div className="px-6 py-3 bg-black/70 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-zinc-500">
            <span>Contract: /api/v1 (Proposed)</span>
            <span className="text-emerald-400">Schema Validated ✓</span>
          </div>
        </div>

        {/* Right: 4 Safety Cards */}
        <div className="dev-reveal lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {SAFETY_PILLS.map((pill) => {
            const Icon = pill.icon;
            return (
              <div
                key={pill.title}
                className="obsidian-surface rounded-2xl border border-white/10 p-5 hover:border-orange-400/35 transition-all duration-200 flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-400/25 text-orange-300 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm text-white">{pill.title}</h3>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{pill.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
