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

const AMBIGUOUS_ERROR_CODES = new Set([
  "AMBIGUOUS_SIDE_EFFECT",
  "WEBHOOK_TIMEOUT",
  "LEASE_EXPIRED",
  "HTTP_502",
  "HTTP_503",
  "HTTP_504",
]);

const NON_RETRYABLE_POLICY_CODES = new Set([
  "SECURITY_POLICY_VIOLATION",
  "SSRF_BLOCKED_ENDPOINT",
  "SSRF_REDIRECT_BLOCKED",
  "AUTH_ERROR",
  "HTTP_401",
  "HTTP_403",
  "VALIDATION_ERROR",
  "HTTP_400",
  "HTTP_422",
  "APPROVAL_REJECTED",
  "NO_VERIFIED_EXECUTOR",
]);

function sanitizeForPrompt(text: string | null | undefined, maxLen = 220): string {
  return (text ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .slice(0, maxLen)
    .trim();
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

  const code = (params.errorCode ?? "").toUpperCase();
  const isOneTime = params.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL";
  const isAmbiguous =
    AMBIGUOUS_ERROR_CODES.has(code) ||
    (params.errorMessage ?? "").toLowerCase().includes("timed out") ||
    (params.errorMessage ?? "").toLowerCase().includes("timeout");
  const isPolicyOrDeterministic = NON_RETRYABLE_POLICY_CODES.has(code);

  // Hard protocol invariant (INV-009): AI can NEVER declare an ambiguous one-time action
  // or a deterministic policy/auth/SSRF failure safe to auto-retry.
  const requiresExternalReconciliation = isOneTime && isAmbiguous;
  const safeToAutoRetry =
    !isOneTime &&
    !isPolicyOrDeterministic &&
    !requiresExternalReconciliation &&
    params.attemptCount < params.maxAttempts;

  const defaultStrategy: FailureDiagnosis["recommendedStrategy"] =
    requiresExternalReconciliation || isPolicyOrDeterministic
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
  } else if (isPolicyOrDeterministic) {
    requiredHumanChecks.push(
      `Resolve the underlying configuration or policy error (${code || "POLICY_ERROR"}) before retrying.`
    );
  }
  if (backup && !requiresExternalReconciliation && !isPolicyOrDeterministic) {
    requiredHumanChecks.push(
      `Healthy backup worker "${backup.name}" matches capability ${params.capabilitySlug} and is ready to take over.`
    );
  }
  requiredHumanChecks.push(
    `${params.preservedCompletedCount} previously completed upstream step(s) remain safely preserved and will not re-run.`
  );

  let rootCauseSummary = requiresExternalReconciliation
    ? `Step "${params.taskTitle}" timed out or lost its lease during a one-time external action (${code || "AMBIGUOUS_SIDE_EFFECT"}). RELAY blocked blind auto-retry to prevent duplicate charges or external dispatches.`
    : isPolicyOrDeterministic
    ? `Step "${params.taskTitle}" was blocked by a policy, security, or configuration rule (${code}). Fix the step or worker settings before attempting recovery.`
    : backup
    ? `Step "${params.taskTitle}" halted (${code || "STEP_FAILED"}). Reassigning to verified backup worker "${backup.name}" can resume the workflow cleanly without re-running completed upstream work.`
    : `Step "${params.taskTitle}" failed (${code || "STEP_FAILED"}) after attempt #${params.attemptCount}. Review diagnostics and retry or resolve via manual override.`;

  let providerUsed: FailureDiagnosis["providerUsed"] = "deterministic_analyst";

  if (process.env.GEMINI_API_KEY) {
    try {
      const safeTitle = sanitizeForPrompt(params.taskTitle, 100);
      const safeError = sanitizeForPrompt(params.errorMessage, 220);
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Return ONLY valid JSON {"rootCauseSummary": string} (2 concise plain-English sentences, zero blockchain jargon). Task "${safeTitle}", safety "${params.sideEffectClass}", error "${code}: ${safeError}", backupAvailable: ${Boolean(backup)}, preservedCompletedSteps: ${params.preservedCompletedCount}.`,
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
          const parsed = JSON.parse(rawText) as { rootCauseSummary?: unknown };
          if (typeof parsed.rootCauseSummary === "string" && parsed.rootCauseSummary.trim().length > 12) {
            rootCauseSummary = parsed.rootCauseSummary.trim();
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
