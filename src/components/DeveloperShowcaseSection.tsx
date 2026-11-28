"use client";

import { useRef, useState } from "react";
import { ensureGsapPlugins, gsap, useGSAP } from "@/lib/gsap";
import { Check, Code2, Copy, KeyRound, Lock, ShieldCheck, Smartphone } from "lucide-react";

type CodeTab = "manifest" | "sdk" | "guardrails";

const CODE_SNIPPETS: Record<CodeTab, { label: string; file: string; code: string }> = {
  manifest: {
    label: "Workflow Blueprint",
    file: "client-onboarding.workflow.json",
    code: `{
  "workflow": "enterprise_client_onboarding",
  "created_with": "AI_ASSISTED",
  "require_human_approval_to_start": true,
  "steps": [
    {
      "id": "extract_dossier",
      "action": "docs.extract_entities@1.4.0",
      "action_safety": "READ_ONLY",
      "checks": ["json_format", "business_rules"],
      "retries": { "max_attempts": 3, "backoff": "smart_delay" }
    },
    {
      "id": "legal_signoff",
      "after": ["extract_dossier"],
      "action": "human.approval@1.0.0",
      "on_timeout": "ESCALATE_TO_BACKUP"
    },
    {
      "id": "provision_crm_billing",
      "after": ["legal_signoff"],
      "action": "billing.provision@2.1.0",
      "action_safety": "ONE_TIME_ACTION",
      "auto_retry_on_timeout": false
    }
  ]
}`,
  },
  sdk: {
    label: "TypeScript SDK",
    file: "launch-workflow.ts",
    code: `import { RelayClient } from "@relay/sdk"; // RELAY TypeScript SDK

const relay = new RelayClient({ workspaceId: "ws_ops_prod" });

// 1. Draft from plain-language goal (never runs automatically)
const draft = await relay.workflows.plan({
  objective: "Verify enterprise dossier, get legal sign-off, set up CRM",
  requestId: "req_onboarding_8841",
});

// 2. Automatic pre-flight check (step order + data formats)
const checked = await relay.workflows.validate(draft.workflowId, {
  version: draft.version,
});

// 3. Explicit human approval launches the workflow
const active = await relay.workflows.start(checked.workflowId, {
  version: checked.version,
  approvedByHuman: true,
});`,
  },
  guardrails: {
    label: "Agent Guardrails",
    file: "agent-policy.json",
    code: `{
  "worker_type": "AI_AGENT",
  "status": "APPROVED",
  "credential_access": "ENCRYPTED_BRIDGE_ONLY",
  "allowed_tools": [
    "docs.read_uploaded_pdf",
    "crm.lookup_account"
  ],
  "limits": {
    "max_loops": 8,
    "max_cost_usd_per_step": 0.45,
    "step_timeout_seconds": 60
  },
  "on_policy_violation": "PAUSE_AND_ALERT_TEAM",
  "require_independent_checks": true
}`,
  },
};

const SAFETY_PILLS = [
  {
    icon: KeyRound,
    title: "Stale-Result Protection",
    body: "Late replies from a crashed Attempt #1 are cleanly ignored so they can never overwrite Attempt #2.",
  },
  {
    icon: Lock,
    title: "Protected AI Credentials",
    body: "API keys and account credentials stay encrypted on the server. Agents call approved tools—never raw keys.",
  },
  {
    icon: ShieldCheck,
    title: "No Blind Action Retries",
    body: "If a one-time API call (like billing or email) times out, RELAY pauses safely instead of running it twice.",
  },
  {
    icon: Smartphone,
    title: "Honest Offline Mode",
    body: "Draft workflows and view saved summaries offline—while waiting for a live connection before approving actions.",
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
          <Code2 className="w-3.5 h-3.5" /> Developer-First API &amp; SDK
        </span>
        <h2 className="font-display text-3xl sm:text-5xl tracking-tight text-white mt-4 leading-tight">
          Clear blueprints, strict guardrails,{" "}
          <span className="text-zinc-400">zero black boxes.</span>
        </h2>
        <p className="text-zinc-400 text-base mt-4 leading-relaxed">
          See how RELAY separates planning, pre-flight checks, and guarded AI actions using clean
          JSON blueprints and a straightforward TypeScript SDK.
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
            <span>API Spec: /api/v1 (Preview)</span>
            <span className="text-emerald-400">Blueprint Valid ✓</span>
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
