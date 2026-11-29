export type WorkflowStatus =
  | "DRAFT"
  | "VALIDATING"
  | "READY"
  | "ACTIVE"
  | "PAUSED"
  | "RECOVERING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLING"
  | "CANCELLED";

export type TaskStatus =
  | "PENDING"
  | "READY"
  | "ASSIGNED"
  | "ACCEPTED"
  | "RUNNING"
  | "SUBMITTED"
  | "VERIFYING"
  | "VERIFIED"
  | "COMPLETED"
  | "RETRYABLE_FAILURE"
  | "PERMANENT_FAILURE"
  | "EXPIRED"
  | "DISPUTED"
  | "CANCELLED";

export type SideEffectClass = "NONE" | "IDEMPOTENT_EXTERNAL" | "NON_IDEMPOTENT_EXTERNAL";

export type AuthoringMode = "MANUAL" | "AI_ASSISTED";

export type ExecutorType = "HUMAN" | "APP_SERVICE" | "AI_AGENT";

export type TrustStatus = "PENDING_APPROVAL" | "VERIFIED" | "SUSPENDED" | "REVOKED";

export type WorkspaceRole =
  | "OWNER"
  | "ADMIN"
  | "OPERATOR"
  | "MEMBER"
  | "APPROVER"
  | "AUDITOR"
  | "VIEWER";

export type FailureCategory =
  | "TRANSIENT_INFRA"
  | "RATE_LIMIT"
  | "AMBIGUOUS_TIMEOUT"
  | "VALIDATION_ERROR"
  | "AUTH_ERROR"
  | "VERIFICATION_FAILED"
  | "SECURITY_POLICY_VIOLATION";

export type RecoveryStrategy =
  | "RETRY_SAME"
  | "REASSIGN_EXECUTOR"
  | "FALLBACK_BRANCH"
  | "COMPENSATE"
  | "MANUAL_OVERRIDE"
  | "OPERATOR_ABORT";

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  multiplier: number;
  maxBackoffMs: number;
  autoReassignOnFailure?: boolean;
}

export interface DeterministicRule {
  field: string;
  operator: "exists" | "non_empty" | "equals" | "min" | "max" | "matches_regex";
  value?: string | number | boolean;
}

export interface VerificationRequirements {
  requiredFields?: string[];
  rules?: DeterministicRule[];
  requireArtifactHash?: boolean;
  requireHumanApproval?: boolean;
}

export interface TaskDraft {
  taskKey: string;
  title: string;
  description?: string;
  capabilitySlug: string;
  executorType: ExecutorType;
  sideEffectClass: SideEffectClass;
  maxAttempts?: number;
  leaseDurationSec?: number;
  verificationRequirements?: VerificationRequirements;
  retryPolicy?: Partial<RetryPolicy>;
}

export interface DependencyDraft {
  upstreamTaskKey: string;
  downstreamTaskKey: string;
  dependencyType?: "COMPLETION" | "CONDITIONAL";
}

export interface ValidationIssue {
  code:
    | "EMPTY_WORKFLOW"
    | "MAX_TASKS_EXCEEDED"
    | "DUPLICATE_TASK_KEY"
    | "SELF_DEPENDENCY"
    | "MISSING_DEPENDENCY_ENDPOINT"
    | "WORKFLOW_CYCLE_DETECTED"
    | "UNRESOLVED_CAPABILITY"
    | "INVALID_LEASE_DURATION";
  message: string;
  taskKeys?: string[];
}

export interface ValidationReport {
  valid: boolean;
  issues: ValidationIssue[];
  topologicalOrder: string[];
  stages: string[][];
  manifestSha256: string;
  riskSummary: {
    nonIdempotentTasks: string[];
    humanApprovalTasks: string[];
    aiAgentTasks: string[];
  };
}
