import { describe, expect, it } from "vitest";
import { validateWorkflowDefinition } from "@/lib/engine/validator";
import {
  assertTaskTransition,
  assertValidFencingToken,
  assertWorkflowTransition,
  classifyFailureAndPlanRecovery,
  computeDownstreamImpact,
  computeFullJitterBackoffMs,
} from "@/lib/engine/state-machine";
import { runIndependentVerification } from "@/lib/engine/verifier";
import { validateOutboundWebhookUrl } from "@/lib/security/ssrf";
import { generateWorkflowPlan } from "@/lib/ai/planner";

describe("Deterministic Validator (INV-001, TC-WFC-003)", () => {
  it("accepts valid fan-out/fan-in DAG and computes topological stages", () => {
    const report = validateWorkflowDefinition({
      name: "Onboarding",
      objective: "Extract, branch checks, approve, and provision",
      tasks: [
        {
          taskKey: "t1",
          title: "Extract",
          capabilitySlug: "docs.extract@1.0.0",
          executorType: "AI_AGENT",
          sideEffectClass: "NONE",
        },
        {
          taskKey: "t2a",
          title: "Check A",
          capabilitySlug: "rules.check@1.0.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NONE",
        },
        {
          taskKey: "t2b",
          title: "Check B",
          capabilitySlug: "rules.check@1.0.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NONE",
        },
        {
          taskKey: "t3",
          title: "Provision",
          capabilitySlug: "billing.provision@2.0.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
        },
      ],
      dependencies: [
        { upstreamTaskKey: "t1", downstreamTaskKey: "t2a" },
        { upstreamTaskKey: "t1", downstreamTaskKey: "t2b" },
        { upstreamTaskKey: "t2a", downstreamTaskKey: "t3" },
        { upstreamTaskKey: "t2b", downstreamTaskKey: "t3" },
      ],
    });

    expect(report.valid).toBe(true);
    expect(report.stages).toEqual([["t1"], ["t2a", "t2b"], ["t3"]]);
    expect(report.riskSummary.nonIdempotentTasks).toEqual(["t3"]);
    expect(report.manifestSha256).toHaveLength(64);
  });

  it("rejects cyclic workflows and reports the exact cyclic tasks (INV-001)", () => {
    const report = validateWorkflowDefinition({
      name: "Cyclic Bad Flow",
      objective: "Should fail cycle detection",
      tasks: [
        {
          taskKey: "a",
          title: "A",
          capabilitySlug: "docs.extract@1.0.0",
          executorType: "AI_AGENT",
          sideEffectClass: "NONE",
        },
        {
          taskKey: "b",
          title: "B",
          capabilitySlug: "docs.extract@1.0.0",
          executorType: "AI_AGENT",
          sideEffectClass: "NONE",
        },
      ],
      dependencies: [
        { upstreamTaskKey: "a", downstreamTaskKey: "b" },
        { upstreamTaskKey: "b", downstreamTaskKey: "a" },
      ],
    });

    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.code === "WORKFLOW_CYCLE_DETECTED")).toBe(true);
    expect(report.issues.find((i) => i.code === "WORKFLOW_CYCLE_DETECTED")?.taskKeys).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("State Machines & Reliability Invariants (DEC-002, INV-003, INV-005, INV-009)", () => {
  it("forbids AI_PLANNER from activating workflows and requires human approval (DEC-002)", () => {
    expect(() =>
      assertWorkflowTransition({
        from: "READY",
        to: "ACTIVE",
        principal: "AI_PLANNER",
        authoringMode: "AI_ASSISTED",
        planApprovedByUserId: "user_1",
      })
    ).toThrow(/cannot activate/i);

    expect(() =>
      assertWorkflowTransition({
        from: "READY",
        to: "ACTIVE",
        principal: "HUMAN_USER",
        authoringMode: "AI_ASSISTED",
        planApprovedByUserId: null,
      })
    ).toThrow(/human plan approval/i);

    expect(() =>
      assertWorkflowTransition({
        from: "READY",
        to: "ACTIVE",
        principal: "HUMAN_USER",
        authoringMode: "AI_ASSISTED",
        planApprovedByUserId: "user_1",
      })
    ).not.toThrow();
  });

  it("rejects stale fencing tokens from zombie attempts (INV-003)", () => {
    expect(() =>
      assertValidFencingToken({
        expectedFencingToken: 2,
        receivedFencingToken: 1,
        taskStatus: "RUNNING",
      })
    ).toThrow(/stale attempt token/i);

    expect(() =>
      assertValidFencingToken({
        expectedFencingToken: 2,
        receivedFencingToken: 2,
        taskStatus: "RUNNING",
      })
    ).not.toThrow();
  });

  it("preserves COMPLETED tasks as strictly immutable (INV-005)", () => {
    expect(() =>
      assertTaskTransition({
        from: "COMPLETED",
        to: "READY",
        manualOperatorOverride: true,
      })
    ).toThrow(/preserved/i);

    const impact = computeDownstreamImpact({
      failedTaskKey: "t3",
      tasks: [
        { taskKey: "t1", status: "COMPLETED" },
        { taskKey: "t2", status: "COMPLETED" },
        { taskKey: "t3", status: "PERMANENT_FAILURE" },
        { taskKey: "t4", status: "PENDING" },
        { taskKey: "t5", status: "PENDING" },
      ],
      dependencies: [
        { upstreamTaskKey: "t1", downstreamTaskKey: "t2" },
        { upstreamTaskKey: "t2", downstreamTaskKey: "t3" },
        { upstreamTaskKey: "t3", downstreamTaskKey: "t4" },
        { upstreamTaskKey: "t4", downstreamTaskKey: "t5" },
      ],
    });

    expect(impact.preservedCompletedKeys).toEqual(["t1", "t2"]);
    expect(impact.blockedDownstreamKeys).toEqual(["t4", "t5"]);
  });

  it("blocks blind auto-retry on NON_IDEMPOTENT_EXTERNAL ambiguous timeouts (INV-009)", () => {
    const disposition = classifyFailureAndPlanRecovery({
      category: "AMBIGUOUS_TIMEOUT",
      sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
      attemptNumber: 1,
    });

    expect(disposition.autoRetry).toBe(false);
    expect(disposition.nextTaskStatus).toBe("PERMANENT_FAILURE");
    expect(disposition.reasonCode).toBe("AMBIGUOUS_SIDE_EFFECT");
    expect(disposition.requiresOperatorConfirmation).toBe(true);

    // Strict INV-009: even transient/rate-limit failures on NON_IDEMPOTENT_EXTERNAL never auto-retry
    const nonIdempotentTransient = classifyFailureAndPlanRecovery({
      category: "TRANSIENT_INFRA",
      sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
      attemptNumber: 1,
    });
    expect(nonIdempotentTransient.autoRetry).toBe(false);
    expect(nonIdempotentTransient.requiresOperatorConfirmation).toBe(true);

    // Safe retry for NONE side-effect transient failure
    const safeRetry = classifyFailureAndPlanRecovery({
      category: "TRANSIENT_INFRA",
      sideEffectClass: "NONE",
      attemptNumber: 1,
      randomFactor: 0.5,
    });
    expect(safeRetry.autoRetry).toBe(true);
    expect(safeRetry.nextTaskStatus).toBe("RETRYABLE_FAILURE");
    expect(safeRetry.backoffMs).toBe(computeFullJitterBackoffMs(1, {}, 0.5));
  });
});

describe("Independent Verification (REQ-AI-005)", () => {
  it("rejects AI confidence-only self-reports and validates substantive schema + rules", () => {
    const rejected = runIndependentVerification({
      output: { ai_confidence: 0.99, status: "done" },
      requirements: { requiredFields: ["vendor_name"] },
    });
    expect(rejected.allAutomatedGatesPassed).toBe(false);

    // Reject runner-metadata-only payloads and prototype-chain property spoofing (e.g., toString)
    const runnerMetaOnly = runIndependentVerification({
      output: {
        dispatched_to: "https://hooks.example.com",
        executed_by: "worker-1",
        idempotency_key: "wf:t:1",
        completed_at: "2026-11-29T00:00:00Z",
      },
      requirements: { requiredFields: ["toString"] },
    });
    expect(runnerMetaOnly.allAutomatedGatesPassed).toBe(false);

    // Invalid regex rules fail closed cleanly without throwing uncaught exceptions
    const badRegex = runIndependentVerification({
      output: { invoice_code: "INV-100" },
      requirements: {
        rules: [{ field: "invoice_code", operator: "matches_regex", value: "[unterminated(" }],
      },
    });
    expect(badRegex.allAutomatedGatesPassed).toBe(false);

    // Unrecognized rule operators also fail closed instead of being silently skipped
    const badOperator = runIndependentVerification({
      output: { invoice_code: "INV-100" },
      requirements: {
        rules: [
          {
            field: "invoice_code",
            operator: "unknown_op" as "exists",
            value: "INV-100",
          },
        ],
      },
    });
    expect(badOperator.allAutomatedGatesPassed).toBe(false);

    const passed = runIndependentVerification({
      output: { vendor_name: "Northstar Ltd", total_amount: 1450 },
      requirements: {
        requiredFields: ["vendor_name", "total_amount"],
        rules: [{ field: "total_amount", operator: "min", value: 1 }],
        requireHumanApproval: true,
      },
      humanApproved: false,
    });
    expect(passed.allAutomatedGatesPassed).toBe(true);
    expect(passed.awaitingHumanApproval).toBe(true);
  });
});

describe("SSRF Webhook Guard & Draft-Only AI Planner (THR-EX-001, DEC-002)", () => {
  it("blocks localhost, cloud metadata IPs, private RFC1918 ranges, and plain HTTP", () => {
    expect(validateOutboundWebhookUrl("http://api.example.com/hook").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://169.254.169.254/latest/meta-data").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://127.0.0.1/admin").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://10.0.0.5/internal").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://hooks.stripe.com/v1/relay").allowed).toBe(true);
  });

  it("generates validated DRAFT-only workflow proposals that can never auto-activate", async () => {
    const proposal = await generateWorkflowPlan({
      objective: "Verify incoming client invoice, get finance review, then trigger payout",
      requireHumanApproval: true,
    });

    expect(proposal.canAutoActivate).toBe(false);
    expect(proposal.validation.valid).toBe(true);
    expect(proposal.tasks.some((t) => t.executorType === "HUMAN")).toBe(true);
  });
});
