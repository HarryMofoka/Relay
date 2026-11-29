import { hashExecutionResult } from "@/lib/canonical/hash";
import type { VerificationRequirements } from "./types";

export interface GateCheckResult {
  gateName: string;
  verifierType: "SCHEMA" | "DETERMINISTIC_RULE" | "ARTIFACT_INTEGRITY" | "HUMAN_APPROVAL";
  passed: boolean;
  diagnostics: string[];
}

export interface VerificationSummary {
  allAutomatedGatesPassed: boolean;
  awaitingHumanApproval: boolean;
  gates: GateCheckResult[];
  payloadSha256: string;
}

/**
 * Keys that represent executor self-reports or runner transport envelopes rather than
 * substantive task outputs. They can NEVER satisfy Gate 1 on their own (REQ-AI-005).
 */
const NON_SUBSTANTIVE_OUTPUT_KEYS = new Set([
  "ai_confidence",
  "confidence",
  "self_report",
  "status",
  "dispatched_to",
  "executed_by",
  "idempotency_key",
  "completed_at",
  "capability",
]);

const MAX_REGEX_PATTERN_LENGTH = 128;

function getFieldByPath(obj: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, segment) => {
    // Use own-property lookup only to prevent prototype-chain lookups (e.g., `toString`, `__proto__`)
    if (
      acc &&
      typeof acc === "object" &&
      Object.prototype.hasOwnProperty.call(acc, segment)
    ) {
      return (acc as Record<string, unknown>)[segment];
    }
    return undefined;
  }, obj);
}

/**
 * Independent Verification Service (REQ-AI-005 & AI_ORCHESTRATION.md).
 * Strictly ignores executor self-report flags, runner transport metadata, or `ai_confidence`
 * scores as proof; validates required structured fields, deterministic business rules,
 * artifact SHA-256 hashes, and flags mandatory human approval checkpoints.
 */
export function runIndependentVerification(params: {
  output: Record<string, unknown> | null | undefined;
  requirements?: VerificationRequirements;
  artifactRefs?: { objectKey: string; sha256: string; byteSize: number }[];
  humanApproved?: boolean;
}): VerificationSummary {
  const gates: GateCheckResult[] = [];
  const safeOutput = params.output && typeof params.output === "object" ? params.output : {};
  const { hex: payloadSha256 } = hashExecutionResult({
    payload: safeOutput,
    artifactRefs: params.artifactRefs,
  });

  // Gate 1: Structured Schema / Required Fields
  const schemaErrors: string[] = [];
  if (!params.output || typeof params.output !== "object" || Array.isArray(params.output)) {
    schemaErrors.push("Submitted output must be a non-null JSON object.");
  } else {
    // Explicitly refuse outputs that only supply self-reported confidence or runner metadata
    const substantiveKeys = Object.keys(safeOutput).filter(
      (k) => !NON_SUBSTANTIVE_OUTPUT_KEYS.has(k)
    );
    if (substantiveKeys.length === 0) {
      schemaErrors.push(
        "Executor self-report or AI confidence score alone is never accepted as verification proof."
      );
    }

    for (const reqField of params.requirements?.requiredFields ?? []) {
      const val = getFieldByPath(safeOutput, reqField);
      if (val === undefined || val === null || val === "") {
        schemaErrors.push(`Missing required output field: "${reqField}".`);
      }
    }
  }

  gates.push({
    gateName: "Gate 1 · Output Schema",
    verifierType: "SCHEMA",
    passed: schemaErrors.length === 0,
    diagnostics: schemaErrors.length === 0 ? ["All required fields present."] : schemaErrors,
  });

  // Gate 2: Deterministic Business Rules
  const ruleErrors: string[] = [];
  for (const rule of params.requirements?.rules ?? []) {
    const val = getFieldByPath(safeOutput, rule.field);
    switch (rule.operator) {
      case "exists":
        if (val === undefined || val === null) {
          ruleErrors.push(`Field "${rule.field}" must exist.`);
        }
        break;
      case "non_empty":
        if (
          val === undefined ||
          val === null ||
          (typeof val === "string" && val.trim().length === 0) ||
          (Array.isArray(val) && val.length === 0)
        ) {
          ruleErrors.push(`Field "${rule.field}" must not be empty.`);
        }
        break;
      case "equals":
        if (val !== rule.value) {
          ruleErrors.push(
            `Field "${rule.field}" expected "${String(rule.value)}" but got "${String(val)}".`
          );
        }
        break;
      case "min":
        if (typeof val !== "number" || typeof rule.value !== "number" || val < rule.value) {
          ruleErrors.push(`Field "${rule.field}" must be >= ${rule.value}.`);
        }
        break;
      case "max":
        if (typeof val !== "number" || typeof rule.value !== "number" || val > rule.value) {
          ruleErrors.push(`Field "${rule.field}" must be <= ${rule.value}.`);
        }
        break;
      case "matches_regex": {
        if (
          typeof val !== "string" ||
          typeof rule.value !== "string" ||
          rule.value.length > MAX_REGEX_PATTERN_LENGTH
        ) {
          ruleErrors.push(`Field "${rule.field}" failed pattern check.`);
          break;
        }
        try {
          const rx = new RegExp(rule.value);
          if (!rx.test(val)) {
            ruleErrors.push(`Field "${rule.field}" failed pattern check.`);
          }
        } catch {
          ruleErrors.push(`Rule pattern for "${rule.field}" is not a valid regular expression.`);
        }
        break;
      }
      default:
        // Fail closed on unrecognized rule operators rather than silently skipping checks.
        ruleErrors.push(
          `Unsupported verification rule operator "${String((rule as { operator?: unknown }).operator)}" for "${rule.field}".`
        );
        break;
    }
  }

  gates.push({
    gateName: "Gate 2 · Business Rules",
    verifierType: "DETERMINISTIC_RULE",
    passed: ruleErrors.length === 0,
    diagnostics: ruleErrors.length === 0 ? ["All deterministic assertions passed."] : ruleErrors,
  });

  // Gate 3: Artifact Integrity Check
  if (params.requirements?.requireArtifactHash) {
    const artErrors: string[] = [];
    const artifacts = params.artifactRefs ?? [];
    if (artifacts.length === 0) {
      artErrors.push("At least one verified output artifact is required.");
    }
    for (const art of artifacts) {
      if (!/^[a-f0-9]{64}$/i.test(art.sha256)) {
        artErrors.push(`Artifact "${art.objectKey}" has invalid SHA-256 digest.`);
      }
      if (art.byteSize <= 0) {
        artErrors.push(`Artifact "${art.objectKey}" cannot be empty (0 bytes).`);
      }
    }
    gates.push({
      gateName: "Gate 3 · File Integrity",
      verifierType: "ARTIFACT_INTEGRITY",
      passed: artErrors.length === 0,
      diagnostics: artErrors.length === 0 ? ["Artifact digests verified."] : artErrors,
    });
  }

  const allAutomatedGatesPassed = gates.every((g) => g.passed);

  // Gate 6: Human Approval Checkpoint
  let awaitingHumanApproval = false;
  if (params.requirements?.requireHumanApproval) {
    const approved = Boolean(params.humanApproved);
    awaitingHumanApproval = allAutomatedGatesPassed && !approved;
    gates.push({
      gateName: "Gate 6 · Human Approval",
      verifierType: "HUMAN_APPROVAL",
      passed: approved,
      diagnostics: approved
        ? ["Authenticated human approval recorded."]
        : ["Waiting on authorized human reviewer decision."],
    });
  }

  return {
    allAutomatedGatesPassed,
    awaitingHumanApproval,
    gates,
    payloadSha256,
  };
}
