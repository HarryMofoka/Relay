import { z } from "zod";
import type { DependencyDraft, TaskDraft, ValidationReport } from "@/lib/engine/types";
import { validateWorkflowDefinition } from "@/lib/engine/validator";

const LlmPlanSchema = z.object({
  name: z.string().trim().min(2).max(160),
  tasks: z
    .array(
      z.object({
        taskKey: z.string().trim().min(1).max(80),
        title: z.string().trim().min(2).max(160),
        description: z.string().max(1000).optional(),
        capabilitySlug: z.string().trim().min(2).max(120),
        executorType: z.enum(["HUMAN", "AI_AGENT", "APP_SERVICE"]),
        sideEffectClass: z.enum(["NONE", "IDEMPOTENT_EXTERNAL", "NON_IDEMPOTENT_EXTERNAL"]),
        maxAttempts: z.number().int().min(1).max(10).optional(),
        leaseDurationSec: z.number().int().min(5).max(86400).optional(),
      })
    )
    .min(1)
    .max(25),
  dependencies: z
    .array(
      z.object({
        upstreamTaskKey: z.string().trim().min(1).max(80),
        downstreamTaskKey: z.string().trim().min(1).max(80),
      })
    )
    .default([]),
});

export interface PlannedWorkflowProposal {
  providerUsed: "gemini" | "openai" | "anthropic" | "local_deterministic";
  planStatus: "PROPOSAL_READY" | "NEEDS_CLARIFICATION";
  suggestedName: string;
  clarifyingQuestions: { id: string; question: string; suggestedDefault: string }[];
  tasks: TaskDraft[];
  dependencies: DependencyDraft[];
  validation: ValidationReport;
  /** Enforces DEC-002 explicitly in every planner payload */
  canAutoActivate: false;
}

/**
 * Deterministic fallback workflow planner when no external LLM API key is configured.
 * Produces structured, realistic multi-actor DRAFT workflow plans from natural-language objectives
 * while strictly adhering to DEC-002 (canAutoActivate: false).
 */
function buildDeterministicPlan(
  objective: string,
  requireHumanApproval: boolean
): { name: string; tasks: TaskDraft[]; dependencies: DependencyDraft[] } {
  const lower = objective.toLowerCase();

  if (lower.includes("invoice") || lower.includes("payment") || lower.includes("billing")) {
    const tasks: TaskDraft[] = [
      {
        taskKey: "extract_invoice",
        title: "Extract Invoice Line Items",
        description: "Parse uploaded invoice PDF into structured vendor, tax, and line-item fields.",
        capabilitySlug: "docs.extract_entities@1.4.0",
        executorType: "AI_AGENT",
        sideEffectClass: "NONE",
        maxAttempts: 3,
        leaseDurationSec: 60,
        verificationRequirements: {
          requiredFields: ["vendor_name", "total_amount", "currency"],
          rules: [{ field: "total_amount", operator: "min", value: 0.01 }],
        },
      },
      {
        taskKey: "validate_policy",
        title: "Validate Budget & PO Match",
        description: "Check vendor status and verify total amount sits within approved PO limits.",
        capabilitySlug: "rules.validate_dataset@1.0.0",
        executorType: "APP_SERVICE",
        sideEffectClass: "NONE",
        maxAttempts: 3,
        leaseDurationSec: 30,
        verificationRequirements: { requiredFields: ["po_matched"] },
      },
      {
        taskKey: "finance_signoff",
        title: "Finance Lead Approval",
        description: "Human review before releasing an external one-time payout.",
        capabilitySlug: "human.approval@1.0.0",
        executorType: "HUMAN",
        sideEffectClass: "NONE",
        maxAttempts: 1,
        leaseDurationSec: 3600,
        verificationRequirements: { requireHumanApproval: true },
      },
      {
        taskKey: "release_payout",
        title: "Trigger External Payout API",
        description: "Dispatch one-time payment transfer with duplicate-retry protection enabled.",
        capabilitySlug: "billing.provision@2.1.0",
        executorType: "APP_SERVICE",
        sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
        maxAttempts: 1,
        leaseDurationSec: 45,
        verificationRequirements: { requiredFields: ["transfer_reference"] },
      },
    ];
    return {
      name: "Invoice Verification & Payout Flow",
      tasks,
      dependencies: [
        { upstreamTaskKey: "extract_invoice", downstreamTaskKey: "validate_policy" },
        { upstreamTaskKey: "validate_policy", downstreamTaskKey: "finance_signoff" },
        { upstreamTaskKey: "finance_signoff", downstreamTaskKey: "release_payout" },
      ],
    };
  }

  if (lower.includes("brief") || lower.includes("report") || lower.includes("summary")) {
    const tasks: TaskDraft[] = [
      {
        taskKey: "gather_metrics",
        title: "Gather Operational Metrics",
        description: "Collect latest KPI snapshots from connected reporting APIs.",
        capabilitySlug: "http.fetch_data@1.0.0",
        executorType: "APP_SERVICE",
        sideEffectClass: "IDEMPOTENT_EXTERNAL",
        maxAttempts: 3,
        leaseDurationSec: 45,
        verificationRequirements: { requiredFields: ["record_count"] },
      },
      {
        taskKey: "draft_brief",
        title: "Draft Executive Brief",
        description: "Synthesize structured executive highlights and anomaly callouts.",
        capabilitySlug: "ai.draft_summary@1.2.0",
        executorType: "AI_AGENT",
        sideEffectClass: "NONE",
        maxAttempts: 3,
        leaseDurationSec: 90,
        verificationRequirements: {
          requiredFields: ["headline", "highlights"],
          rules: [{ field: "headline", operator: "non_empty" }],
        },
      },
      {
        taskKey: "team_review",
        title: "Editorial Sign-Off",
        description: "Confirm accuracy before external or company-wide distribution.",
        capabilitySlug: "human.approval@1.0.0",
        executorType: "HUMAN",
        sideEffectClass: "NONE",
        maxAttempts: 1,
        leaseDurationSec: 3600,
        verificationRequirements: { requireHumanApproval: true },
      },
      {
        taskKey: "publish_brief",
        title: "Publish & Notify Team",
        description: "Publish final brief to workspace channels with duplicate protection.",
        capabilitySlug: "cms.publish_entry@1.1.0",
        executorType: "APP_SERVICE",
        sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
        maxAttempts: 1,
        leaseDurationSec: 45,
        verificationRequirements: { requiredFields: ["published_url"] },
      },
    ];
    return {
      name: "Executive Brief & Publish Flow",
      tasks,
      dependencies: [
        { upstreamTaskKey: "gather_metrics", downstreamTaskKey: "draft_brief" },
        { upstreamTaskKey: "draft_brief", downstreamTaskKey: "team_review" },
        { upstreamTaskKey: "team_review", downstreamTaskKey: "publish_brief" },
      ],
    };
  }

  // Default Enterprise Onboarding / General Coordination Blueprint
  const tasks: TaskDraft[] = [
    {
      taskKey: "extract_dossier",
      title: "Extract & Structure Documents",
      description: "Read incoming client documents and output validated structured records.",
      capabilitySlug: "docs.extract_entities@1.4.0",
      executorType: "AI_AGENT",
      sideEffectClass: "NONE",
      maxAttempts: 3,
      leaseDurationSec: 60,
      verificationRequirements: {
        requiredFields: ["entity_name", "contact_email"],
        rules: [{ field: "entity_name", operator: "non_empty" }],
      },
    },
    {
      taskKey: "normalize_records",
      title: "Validate Required Fields",
      description: "Verify format rules and duplicate checks before review.",
      capabilitySlug: "rules.validate_dataset@1.0.0",
      executorType: "APP_SERVICE",
      sideEffectClass: "NONE",
      maxAttempts: 3,
      leaseDurationSec: 30,
      verificationRequirements: { requiredFields: ["valid_records"] },
    },
    ...(requireHumanApproval
      ? [
          {
            taskKey: "legal_signoff",
            title: "Human Compliance Sign-Off",
            description: "Review structured outputs and approve before provisioning accounts.",
            capabilitySlug: "human.approval@1.0.0",
            executorType: "HUMAN" as const,
            sideEffectClass: "NONE" as const,
            maxAttempts: 1,
            leaseDurationSec: 3600,
            verificationRequirements: { requireHumanApproval: true },
          },
        ]
      : []),
    {
      taskKey: "provision_crm",
      title: "Provision CRM & Billing Account",
      description: "Create customer workspace and billing profile safely (one-time action).",
      capabilitySlug: "billing.provision@2.1.0",
      executorType: "APP_SERVICE",
      sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
      maxAttempts: 1,
      leaseDurationSec: 45,
      verificationRequirements: { requiredFields: ["account_id"] },
    },
  ];

  const dependencies: DependencyDraft[] = requireHumanApproval
    ? [
        { upstreamTaskKey: "extract_dossier", downstreamTaskKey: "normalize_records" },
        { upstreamTaskKey: "normalize_records", downstreamTaskKey: "legal_signoff" },
        { upstreamTaskKey: "legal_signoff", downstreamTaskKey: "provision_crm" },
      ]
    : [
        { upstreamTaskKey: "extract_dossier", downstreamTaskKey: "normalize_records" },
        { upstreamTaskKey: "normalize_records", downstreamTaskKey: "provision_crm" },
      ];

  return {
    name: "Client Onboarding & Provisioning Flow",
    tasks,
    dependencies,
  };
}

/**
 * Provider-agnostic AI Planner (DEC-011).
 * Outputs structured DRAFT workflow proposals only — never activates or executes workflows.
 */
export async function generateWorkflowPlan(params: {
  objective: string;
  requireHumanApproval?: boolean;
}): Promise<PlannedWorkflowProposal> {
  const requireHuman = params.requireHumanApproval ?? true;
  const trimmedObjective = params.objective.trim();

  // Check if objective is too ambiguous and warrants clarifying questions first
  const clarifyingQuestions =
    trimmedObjective.length < 18
      ? [
          {
            id: "q_approval",
            question: "Which team role should approve before external actions run?",
            suggestedDefault: "Operations or Legal Lead",
          },
          {
            id: "q_timeout",
            question: "What should happen if an external API times out?",
            suggestedDefault: "Pause safely and notify an operator (recommended)",
          },
        ]
      : [];

  // Optional live Gemini structured JSON planning when GEMINI_API_KEY is configured
  if (process.env.GEMINI_API_KEY && trimmedObjective.length >= 18) {
    try {
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // Keep provider key in header rather than URL query string (THR-AUTH-004)
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Return ONLY valid JSON with shape {"name": string, "tasks": [{"taskKey": string, "title": string, "description": string, "capabilitySlug": string, "executorType": "AI_AGENT"|"HUMAN"|"APP_SERVICE", "sideEffectClass": "NONE"|"IDEMPOTENT_EXTERNAL"|"NON_IDEMPOTENT_EXTERNAL"}], "dependencies": [{"upstreamTaskKey": string, "downstreamTaskKey": string}]}. Keep 3-5 clean acyclic steps. ${requireHuman ? "Include a HUMAN approval step before any NON_IDEMPOTENT_EXTERNAL task." : ""} Objective: ${trimmedObjective.slice(0, 600)}`,
                  },
                ],
              },
            ],
            generationConfig: { responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsedResult = LlmPlanSchema.safeParse(JSON.parse(rawText));
          if (parsedResult.success) {
            const parsed = parsedResult.data;
            // Enforce human approval step presence if requested and plan has one-time external actions
            const hasOneTime = parsed.tasks.some(
              (t) => t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL"
            );
            const hasHuman = parsed.tasks.some((t) => t.executorType === "HUMAN");
            if (!requireHuman || !hasOneTime || hasHuman) {
              const validation = validateWorkflowDefinition({
                name: parsed.name,
                objective: trimmedObjective,
                tasks: parsed.tasks,
                dependencies: parsed.dependencies,
              });
              if (validation.valid) {
                return {
                  providerUsed: "gemini",
                  planStatus: "PROPOSAL_READY",
                  suggestedName: parsed.name,
                  clarifyingQuestions: [],
                  tasks: parsed.tasks,
                  dependencies: parsed.dependencies,
                  validation,
                  canAutoActivate: false,
                };
              }
            }
          }
        }
      }
    } catch {
      // Fall through cleanly to local deterministic planner
    }
  }

  const fallback = buildDeterministicPlan(trimmedObjective, requireHuman);
  const validation = validateWorkflowDefinition({
    name: fallback.name,
    objective: trimmedObjective || "Structured digital workflow",
    tasks: fallback.tasks,
    dependencies: fallback.dependencies,
  });

  return {
    providerUsed: "local_deterministic",
    planStatus: clarifyingQuestions.length > 0 ? "NEEDS_CLARIFICATION" : "PROPOSAL_READY",
    suggestedName: fallback.name,
    clarifyingQuestions,
    tasks: fallback.tasks,
    dependencies: fallback.dependencies,
    validation,
    canAutoActivate: false,
  };
}
