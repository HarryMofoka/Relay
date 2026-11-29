import type {
  AuthoringMode,
  FailureCategory,
  RetryPolicy,
  SideEffectClass,
  TaskStatus,
  WorkflowStatus,
} from "./types";

const WORKFLOW_TRANSITIONS: Record<WorkflowStatus, readonly WorkflowStatus[]> = {
  DRAFT: ["VALIDATING", "CANCELLED"],
  VALIDATING: ["READY", "DRAFT"],
  READY: ["ACTIVE", "DRAFT", "CANCELLED"],
  ACTIVE: ["PAUSED", "RECOVERING", "COMPLETED", "FAILED", "CANCELLING"],
  PAUSED: ["ACTIVE", "CANCELLING"],
  RECOVERING: ["ACTIVE", "PAUSED", "FAILED", "CANCELLING"],
  CANCELLING: ["CANCELLED"],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
};

const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  PENDING: ["READY", "CANCELLED"],
  READY: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["ACCEPTED", "EXPIRED", "CANCELLED"],
  ACCEPTED: ["RUNNING", "EXPIRED", "CANCELLED"],
  RUNNING: ["SUBMITTED", "RETRYABLE_FAILURE", "PERMANENT_FAILURE", "EXPIRED", "CANCELLED"],
  SUBMITTED: ["VERIFYING"],
  VERIFYING: ["VERIFIED", "RETRYABLE_FAILURE", "PERMANENT_FAILURE", "DISPUTED"],
  VERIFIED: ["COMPLETED"],
  RETRYABLE_FAILURE: ["READY", "PERMANENT_FAILURE", "CANCELLED"],
  EXPIRED: ["READY", "PERMANENT_FAILURE", "CANCELLED"],
  DISPUTED: ["VERIFIED", "READY", "PERMANENT_FAILURE", "CANCELLED"],
  PERMANENT_FAILURE: ["READY"], // Audited manual operator override only
  COMPLETED: [], // Strictly terminal (INV-005)
  CANCELLED: [], // Strictly terminal
};

export type PrincipalKind = "HUMAN_USER" | "AUTHORIZED_API_KEY" | "AI_PLANNER" | "SYSTEM_ENGINE";

export class EngineInvariantError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus = 409
  ) {
    super(message);
    this.name = "EngineInvariantError";
  }
}

/**
 * Authoritative Workflow transition guard (WORKFLOW_ENGINE.md Section 5 + DEC-002).
 * Strictly blocks arbitrary jumps and forbids AI_PLANNER from activating workflows.
 */
export function assertWorkflowTransition(params: {
  from: WorkflowStatus;
  to: WorkflowStatus;
  principal: PrincipalKind;
  authoringMode: AuthoringMode;
  planApprovedByUserId?: string | null;
}): void {
  const allowed = WORKFLOW_TRANSITIONS[params.from];
  if (!allowed.includes(params.to)) {
    throw new EngineInvariantError(
      "INVALID_WORKFLOW_TRANSITION",
      `Workflow cannot transition from ${params.from} to ${params.to}.`,
      409
    );
  }

  // DEC-002: AI Planner can NEVER activate workflows
  if (params.to === "ACTIVE" && params.principal === "AI_PLANNER") {
    throw new EngineInvariantError(
      "AI_ACTIVATION_FORBIDDEN",
      "AI planning agents hold draft-only authority and cannot activate workflows.",
      403
    );
  }

  // DEC-002: AI-assisted workflows require explicit authenticated human approval before ACTIVE
  if (
    params.to === "ACTIVE" &&
    params.authoringMode === "AI_ASSISTED" &&
    !params.planApprovedByUserId
  ) {
    throw new EngineInvariantError(
      "HUMAN_PLAN_APPROVAL_REQUIRED",
      "AI-assisted workflows require explicit human plan approval before activation.",
      422
    );
  }
}

/**
 * Authoritative Task transition guard (WORKFLOW_ENGINE.md Section 6 + INV-005).
 */
export function assertTaskTransition(params: {
  from: TaskStatus;
  to: TaskStatus;
  manualOperatorOverride?: boolean;
}): void {
  if (params.from === "COMPLETED") {
    throw new EngineInvariantError(
      "COMPLETED_TASK_IMMUTABLE",
      "Completed verified tasks are strictly preserved and cannot be re-run or reverted (INV-005).",
      409
    );
  }

  const allowed = TASK_TRANSITIONS[params.from];
  if (!allowed.includes(params.to)) {
    throw new EngineInvariantError(
      "INVALID_TASK_TRANSITION",
      `Task cannot transition from ${params.from} to ${params.to}.`,
      409
    );
  }

  if (params.from === "PERMANENT_FAILURE" && params.to === "READY" && !params.manualOperatorOverride) {
    throw new EngineInvariantError(
      "OPERATOR_OVERRIDE_REQUIRED",
      "Re-queuing a permanently failed task requires explicit operator recovery approval.",
      403
    );
  }
}

/**
 * Monotonic fencing token guard (INV-003).
 * Rejects stale/zombie callbacks from earlier execution attempts.
 */
export function assertValidFencingToken(params: {
  expectedFencingToken: number;
  receivedFencingToken: number;
  taskStatus: TaskStatus;
}): void {
  if (params.taskStatus === "COMPLETED" || params.taskStatus === "CANCELLED") {
    throw new EngineInvariantError(
      "TASK_ALREADY_TERMINAL",
      `Task is already in terminal state ${params.taskStatus}.`,
      409
    );
  }

  if (params.receivedFencingToken !== params.expectedFencingToken) {
    throw new EngineInvariantError(
      "STALE_FENCING_TOKEN",
      `Rejected stale attempt token #${params.receivedFencingToken} (current active token is #${params.expectedFencingToken}).`,
      409
    );
  }
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  baseDelayMs: 2_000,
  multiplier: 2,
  maxBackoffMs: 60_000,
  autoReassignOnFailure: true,
};

/**
 * Full-jitter exponential backoff formula (WORKFLOW_ENGINE.md Section 8.2).
 */
export function computeFullJitterBackoffMs(
  attemptNumber: number,
  policy: Partial<RetryPolicy> = {},
  randomFactor = Math.random()
): number {
  const merged = { ...DEFAULT_RETRY_POLICY, ...policy };
  const exp = Math.max(0, attemptNumber - 1);
  const ceiling = Math.min(merged.maxBackoffMs, merged.baseDelayMs * Math.pow(merged.multiplier, exp));
  const clampedRand = Math.min(1, Math.max(0, randomFactor));
  return Math.round(ceiling * clampedRand);
}

export interface FailureDisposition {
  nextTaskStatus: "RETRYABLE_FAILURE" | "PERMANENT_FAILURE";
  autoRetry: boolean;
  reasonCode: string;
  backoffMs: number | null;
  requiresOperatorConfirmation: boolean;
}

/**
 * Error classification and side-effect safety policy (INV-009).
 * NEVER auto-retries NON_IDEMPOTENT_EXTERNAL tasks after ambiguous timeouts.
 */
export function classifyFailureAndPlanRecovery(params: {
  category: FailureCategory;
  sideEffectClass: SideEffectClass;
  attemptNumber: number;
  retryPolicy?: Partial<RetryPolicy>;
  randomFactor?: number;
}): FailureDisposition {
  const policy = { ...DEFAULT_RETRY_POLICY, ...params.retryPolicy };

  // Security / policy violations NEVER auto-retry
  if (params.category === "SECURITY_POLICY_VIOLATION") {
    return {
      nextTaskStatus: "PERMANENT_FAILURE",
      autoRetry: false,
      reasonCode: "SECURITY_POLICY_VIOLATION",
      backoffMs: null,
      requiresOperatorConfirmation: true,
    };
  }

  // INV-009: NEVER auto-retry NON_IDEMPOTENT_EXTERNAL tasks on ambiguous/transient/rate-limit
  // failures (aligns with WORKFLOW_ENGINE.md Section 8.1 and Rust backend engine).
  if (params.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL") {
    return {
      nextTaskStatus: "PERMANENT_FAILURE",
      autoRetry: false,
      reasonCode:
        params.category === "AMBIGUOUS_TIMEOUT"
          ? "AMBIGUOUS_SIDE_EFFECT"
          : `NON_IDEMPOTENT_${params.category}`,
      backoffMs: null,
      requiresOperatorConfirmation: true,
    };
  }

  // Deterministic client/validation/auth failures won't succeed on identical retry
  if (params.category === "VALIDATION_ERROR" || params.category === "AUTH_ERROR") {
    return {
      nextTaskStatus: "PERMANENT_FAILURE",
      autoRetry: false,
      reasonCode: params.category,
      backoffMs: null,
      requiresOperatorConfirmation: true,
    };
  }

  // Verification failures retry only for pure NONE side-effect tasks within budget
  if (params.category === "VERIFICATION_FAILED" && params.sideEffectClass !== "NONE") {
    return {
      nextTaskStatus: "PERMANENT_FAILURE",
      autoRetry: false,
      reasonCode: "VERIFICATION_FAILED_WITH_SIDE_EFFECT",
      backoffMs: null,
      requiresOperatorConfirmation: true,
    };
  }

  // Budget exhausted -> dead-letter PERMANENT_FAILURE
  if (params.attemptNumber >= policy.maxAttempts) {
    return {
      nextTaskStatus: "PERMANENT_FAILURE",
      autoRetry: false,
      reasonCode: "RETRY_BUDGET_EXHAUSTED",
      backoffMs: null,
      requiresOperatorConfirmation: true,
    };
  }

  return {
    nextTaskStatus: "RETRYABLE_FAILURE",
    autoRetry: true,
    reasonCode: params.category,
    backoffMs: computeFullJitterBackoffMs(params.attemptNumber, policy, params.randomFactor),
    requiresOperatorConfirmation: false,
  };
}

/**
 * Computes which tasks remain preserved vs blocked downstream when a task fails (INV-005).
 */
export function computeDownstreamImpact(params: {
  failedTaskKey: string;
  tasks: { taskKey: string; status: TaskStatus }[];
  dependencies: { upstreamTaskKey: string; downstreamTaskKey: string }[];
}): {
  preservedCompletedKeys: string[];
  blockedDownstreamKeys: string[];
  unaffectedKeys: string[];
} {
  const downstreamAdj = new Map<string, string[]>();
  for (const dep of params.dependencies) {
    const list = downstreamAdj.get(dep.upstreamTaskKey) ?? [];
    list.push(dep.downstreamTaskKey);
    downstreamAdj.set(dep.upstreamTaskKey, list);
  }

  const blocked = new Set<string>();
  const queue = [...(downstreamAdj.get(params.failedTaskKey) ?? [])];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (blocked.has(curr)) continue;
    blocked.add(curr);
    for (const next of downstreamAdj.get(curr) ?? []) {
      if (!blocked.has(next)) queue.push(next);
    }
  }

  const preservedCompletedKeys = params.tasks
    .filter((t) => t.status === "COMPLETED")
    .map((t) => t.taskKey);

  const blockedDownstreamKeys = Array.from(blocked);
  const unaffectedKeys = params.tasks
    .filter(
      (t) =>
        t.taskKey !== params.failedTaskKey &&
        t.status !== "COMPLETED" &&
        !blocked.has(t.taskKey)
    )
    .map((t) => t.taskKey);

  return { preservedCompletedKeys, blockedDownstreamKeys, unaffectedKeys };
}
