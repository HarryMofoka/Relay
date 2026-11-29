import { describe, expect, it } from "vitest";
import {
  HASH_DOMAINS,
  bytes16ToUuid,
  canonicalizeJson,
  domainSha256Hex,
  hashExecutionResult,
  hashTaskIdentity,
  hashVerificationEvidence,
  hashWorkflowDefinition,
  uuidToBytes16,
} from "@/lib/canonical/hash";

describe("Canonical Serialization & Domain-Separated Commitments", () => {
  it("serializes objects deterministically regardless of property insertion order", () => {
    const a = { z: 1, a: { c: true, b: [3, 2, 1], undef: undefined }, negZero: -0 };
    const b = { negZero: 0, a: { b: [3, 2, 1], c: true }, z: 1 };

    expect(canonicalizeJson(a)).toBe('{"a":{"b":[3,2,1],"c":true},"negZero":0,"z":1}');
    expect(canonicalizeJson(a)).toBe(canonicalizeJson(b));
  });

  it("rejects non-finite numbers in canonical JSON", () => {
    expect(() => canonicalizeJson({ amount: Number.NaN })).toThrow(/NaN|Infinity/i);
    expect(() => canonicalizeJson({ amount: Number.POSITIVE_INFINITY })).toThrow(/NaN|Infinity/i);
  });

  it("enforces strict domain separation across all 4 RELAY commitment prefixes", () => {
    const sample = { id: "same-payload", value: 42 };
    const hWf = domainSha256Hex(HASH_DOMAINS.WORKFLOW, sample);
    const hTask = domainSha256Hex(HASH_DOMAINS.TASK, sample);
    const hRes = domainSha256Hex(HASH_DOMAINS.RESULT, sample);
    const hEv = domainSha256Hex(HASH_DOMAINS.EVIDENCE, sample);

    const unique = new Set([hWf, hTask, hRes, hEv]);
    expect(unique.size).toBe(4);
    expect(hWf).toHaveLength(64);
  });

  it("round-trips UUID strings losslessly into Solana 16-byte workflow_id seeds", () => {
    const uuid = "550e8400-e29b-41d4-a716-446655440000";
    const bytes = uuidToBytes16(uuid);
    expect(bytes).toHaveLength(16);
    expect(bytes16ToUuid(bytes)).toBe(uuid);
    expect(() => uuidToBytes16("not-a-uuid")).toThrow(/Invalid UUID/i);
  });

  it("produces order-invariant workflow, task, result, and evidence hashes", () => {
    const wfA = hashWorkflowDefinition({
      name: "Invoice Flow",
      objective: "Verify and pay vendor",
      tasks: [
        {
          taskKey: "b_pay",
          title: "Pay",
          capabilitySlug: "billing.provision@2.1.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
        },
        {
          taskKey: "a_extract",
          title: "Extract",
          capabilitySlug: "docs.extract_entities@1.4.0",
          executorType: "AI_AGENT",
          sideEffectClass: "NONE",
        },
      ],
      dependencies: [{ upstreamTaskKey: "a_extract", downstreamTaskKey: "b_pay" }],
    });

    const wfB = hashWorkflowDefinition({
      name: "  Invoice Flow  ",
      objective: "Verify and pay vendor",
      tasks: [
        {
          taskKey: "a_extract",
          title: "Extract",
          capabilitySlug: "docs.extract_entities@1.4.0",
          executorType: "AI_AGENT",
          sideEffectClass: "NONE",
        },
        {
          taskKey: "b_pay",
          title: "Pay",
          capabilitySlug: "billing.provision@2.1.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
        },
      ],
      dependencies: [{ upstreamTaskKey: "a_extract", downstreamTaskKey: "b_pay" }],
    });

    expect(wfA.hex).toBe(wfB.hex);
    expect(wfA.bytes).toHaveLength(32);
    // Cross-language golden vector verified identically in `backend/src/engine/mod.rs`.
    expect(wfA.hex).toBe("3245d0a42f5c88780d1c839930b53e947b5cb5f395b87608707e04374d84a52e");

    // Duplicate dependency edges must be deduplicated without altering manifest_sha256.
    const wfWithDupEdge = hashWorkflowDefinition({
      name: "Invoice Flow",
      objective: "Verify and pay vendor",
      tasks: [
        {
          taskKey: "a_extract",
          title: "Extract",
          capabilitySlug: "docs.extract_entities@1.4.0",
          executorType: "AI_AGENT",
          sideEffectClass: "NONE",
        },
        {
          taskKey: "b_pay",
          title: "Pay",
          capabilitySlug: "billing.provision@2.1.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
        },
      ],
      dependencies: [
        { upstreamTaskKey: "a_extract", downstreamTaskKey: "b_pay" },
        { upstreamTaskKey: "a_extract", downstreamTaskKey: "b_pay" },
      ],
    });
    expect(wfWithDupEdge.hex).toBe(wfA.hex);

    // Code-unit sorting (RFC 8785 §3.2.3): uppercase 'B' (0x42) sorts before lowercase 'a' (0x61).
    const wfCaseOrder = hashWorkflowDefinition({
      name: "Case Test",
      objective: "Code-unit ordering",
      tasks: [
        {
          taskKey: "a_step",
          title: "Lower",
          capabilitySlug: "rules.evaluate@1.0.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NONE",
        },
        {
          taskKey: "B_step",
          title: "Upper",
          capabilitySlug: "rules.evaluate@1.0.0",
          executorType: "APP_SERVICE",
          sideEffectClass: "NONE",
        },
      ],
      dependencies: [],
    });
    expect(wfCaseOrder.canonical.indexOf('"task_key":"B_step"')).toBeLessThan(
      wfCaseOrder.canonical.indexOf('"task_key":"a_step"')
    );
    expect(canonicalizeJson({ at: new Date("2026-11-29T00:00:00.000Z") })).toBe(
      '{"at":"2026-11-29T00:00:00.000Z"}'
    );

    const taskHash = hashTaskIdentity({
      workflowId: "550E8400-E29B-41D4-A716-446655440000",
      taskId: "660e8400-e29b-41d4-a716-446655440001",
    });
    const taskHashLower = hashTaskIdentity({
      workflowId: "550e8400-e29b-41d4-a716-446655440000",
      taskId: "660e8400-e29b-41d4-a716-446655440001",
    });
    expect(taskHash.hex).toBe(taskHashLower.hex);

    const resA = hashExecutionResult({ payload: { b: 2, a: 1 } });
    const resB = hashExecutionResult({ payload: { a: 1, b: 2 } });
    expect(resA.hex).toBe(resB.hex);

    const evA = hashVerificationEvidence({
      taskId: "660e8400-e29b-41d4-a716-446655440001",
      verifiedOutcome: "SUCCESS",
      gates: [
        { gateName: "Gate 2", verifierType: "DETERMINISTIC_RULE", outcome: "PASSED" },
        { gateName: "Gate 1", verifierType: "SCHEMA", outcome: "PASSED" },
      ],
    });
    const evB = hashVerificationEvidence({
      taskId: "660e8400-e29b-41d4-a716-446655440001",
      verifiedOutcome: "SUCCESS",
      gates: [
        { gateName: "Gate 1", verifierType: "SCHEMA", outcome: "PASSED" },
        { gateName: "Gate 2", verifierType: "DETERMINISTIC_RULE", outcome: "PASSED" },
      ],
    });
    expect(evA.hex).toBe(evB.hex);
  });
});
