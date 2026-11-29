import type { SideEffectClass } from "@/lib/engine/types";
import { selectCompatibleExecutor, type OrchestratorExecutorRow } from "@/lib/engine/orchestrator";

export interface FailureDiagnosis {
  providerUsed: "gemini" | "deterministic_analyst";
  /** Strictly advisory: AI can NEVER execute recovery or bypass INV-009 or human approvals. */
  advisoryOnly: true;
  rootCauseSummary: string;
  safeToAutoRetry: boolean;
  requiresExternalReconciliation: boolean;
  recommendedStrategy: "RETRY_SAME" | "REASSIGN_EXECUTOR" | "MANUAL_OVERRIDE" | "OPERATOR_ABORT";
  recommendedBackupExecutor: { executorId: string; name: string } | null;
  preservedCompletedCount: number;
  requiredHumanChecks: string[];
}

export async function analyzeTaskFailure(params: {
  taskTitle: string;
  capabilitySlug: string;
  executorType: string;
  sideEffectClass: SideEffectClass;
  errorCode: string | null;
  errorMessage: string | null;
  attemptCount: number;
  maxAttempts: number;
  failedExecutorId?: string | null;
  workspaceExecutors: OrchestratorExecutorRow[];
  preservedCompletedCount: number;
}): Promise<FailureDiagnosis> {
  const backup = selectCompatibleExecutor({
    executors: params.workspaceExecutors,
    executorType: params.executorType,
    capabilitySlug: params.capabilitySlug,
    excludeExecutorId: params.failedExecutorId,
  });

  const isOneTime = params.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL";
  const isAmbiguous =
    params.errorCode === "AMBIGUOUS_SIDE_EFFECT" ||
    params.errorCode === "WEBHOOK_TIMEOUT" ||
    (params.errorMessage ?? "").toLowerCase().includes("timed out");

  // Hard protocol invariant (INV-009): AI can NEVER declare an ambiguous one-time action safe to auto-retry
  const requiresExternalReconciliation = isOneTime && isAmbiguous;
  const safeToAutoRetry = !isOneTime && !requiresExternalReconciliation && params.attemptCount < params.maxAttempts;

  const defaultStrategy: FailureDiagnosis["recommendedStrategy"] = requiresExternalReconciliation
    ? "MANUAL_OVERRIDE"
    : backup
    ? "REASSIGN_EXECUTOR"
    : params.attemptCount < params.maxAttempts
    ? "RETRY_SAME"
    : "MANUAL_OVERRIDE";

  const requiredHumanChecks: string[] = [];
  if (requiresExternalReconciliation) {
    requiredHumanChecks.push(
      "Check the external provider dashboard to confirm this one-time action was not already processed."
    );
    requiredHumanChecks.push(
      "Acknowledge the One-Time Action Safety Confirmation before retrying or choose Manual Override if it already succeeded."
    );
  }
  if (backup) {
    requiredHumanChecks.push(
      `Healthy backup worker "${backup.name}" matches capability ${params.capabilitySlug} and is ready to take over.`
    );
  }
  requiredHumanChecks.push(
    `${params.preservedCompletedCount} previously completed upstream step(s) remain safely preserved and will not re-run.`
  );

  let rootCauseSummary = requiresExternalReconciliation
    ? `Step "${params.taskTitle}" timed out during a one-time external action (${params.errorCode ?? "AMBIGUOUS_SIDE_EFFECT"}). RELAY blocked blind auto-retry to prevent duplicate charges or external dispatches.`
    : backup
    ? `Step "${params.taskTitle}" halted (${params.errorCode ?? "STEP_FAILED"}). Reassigning to verified backup worker "${backup.name}" can resume the workflow cleanly without re-running completed upstream work.`
    : `Step "${params.taskTitle}" failed (${params.errorCode ?? "STEP_FAILED"}) after attempt #${params.attemptCount}. Review diagnostics and retry or resolve via manual override.`;

  let providerUsed: FailureDiagnosis["providerUsed"] = "deterministic_analyst";

  if (process.env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          process.env.GEMINI_API_KEY
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Return ONLY valid JSON {"rootCauseSummary": string} (2 concise plain-English sentences, zero blockchain jargon). Task "${params.taskTitle}", safety "${params.sideEffectClass}", error "${params.errorCode}: ${params.errorMessage}", backupAvailable: ${Boolean(backup)}, preservedCompletedSteps: ${params.preservedCompletedCount}.`,
                  },
                ],
              },
            ],
            generationConfig: { responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(6000),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = JSON.parse(rawText) as { rootCauseSummary?: string };
          if (parsed.rootCauseSummary && parsed.rootCauseSummary.length > 12) {
            rootCauseSummary = parsed.rootCauseSummary;
            providerUsed = "gemini";
          }
        }
      }
    } catch {
      // Deterministic diagnosis remains authoritative fallback
    }
  }

  return {
    providerUsed,
    advisoryOnly: true,
    rootCauseSummary,
    safeToAutoRetry,
    requiresExternalReconciliation,
    recommendedStrategy: defaultStrategy,
    recommendedBackupExecutor: backup
      ? { executorId: backup.executor_id, name: backup.name }
      : null,
    preservedCompletedCount: params.preservedCompletedCount,
    requiredHumanChecks,
  };
}
