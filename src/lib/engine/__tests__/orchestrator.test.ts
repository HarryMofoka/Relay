import { describe, expect, it } from "vitest";
import {
  computeUnlockedTaskIds,
  dispatchTaskToAdapter,
  selectCompatibleExecutor,
  type OrchestratorExecutorRow,
  type OrchestratorTaskRow,
} from "@/lib/engine/orchestrator";
import { runIndependentVerification } from "@/lib/engine/verifier";

describe("DAG Orchestrator — Dependency Unlocking, Backup Executor Selection & Safe Dispatch", () => {
  const executors: OrchestratorExecutorRow[] = [
    {
      executor_id: "exec-ai-1",
      name: "Primary AI Agent",
      executor_type: "AI_AGENT",
      transport_mode: "MANAGED_SANDBOX",
      endpoint_url: null,
      trust_status: "VERIFIED",
      health_status: "HEALTHY",
      bound_capability_slugs: ["docs.extract_entities@1.4.0"],
    },
    {
      executor_id: "exec-ai-2",
      name: "Backup Reasoning Agent",
      executor_type: "AI_AGENT",
      transport_mode: "MANAGED_SANDBOX",
      endpoint_url: null,
      trust_status: "VERIFIED",
      health_status: "HEALTHY",
      bound_capability_slugs: ["docs.extract_entities@1.4.0"],
    },
    {
      executor_id: "exec-revoked",
      name: "Revoked Agent",
      executor_type: "AI_AGENT",
      transport_mode: "MANAGED_SANDBOX",
      endpoint_url: null,
      trust_status: "REVOKED",
      health_status: "HEALTHY",
      bound_capability_slugs: ["docs.extract_entities@1.4.0"],
    },
    {
      executor_id: "exec-unbound",
      name: "Unbound Empty-Cap Agent",
      executor_type: "AI_AGENT",
      transport_mode: "MANAGED_SANDBOX",
      endpoint_url: null,
      trust_status: "VERIFIED",
      health_status: "HEALTHY",
      bound_capability_slugs: [],
    },
  ];

  it("unlocks fan-out branches and blocks fan-in joins until ALL upstream tasks are COMPLETED (INV-001)", () => {
    const deps = [
      { upstream_task_id: "t1", downstream_task_id: "t2a" },
      { upstream_task_id: "t1", downstream_task_id: "t2b" },
      { upstream_task_id: "t2a", downstream_task_id: "t3" },
      { upstream_task_id: "t2b", downstream_task_id: "t3" },
    ];

    expect(
      computeUnlockedTaskIds(
        [
          { task_id: "t1", status: "PENDING" },
          { task_id: "t2a", status: "PENDING" },
          { task_id: "t2b", status: "PENDING" },
          { task_id: "t3", status: "PENDING" },
        ],
        deps
      )
    ).toEqual(["t1"]);

    expect(
      computeUnlockedTaskIds(
        [
          { task_id: "t1", status: "COMPLETED" },
          { task_id: "t2a", status: "PENDING" },
          { task_id: "t2b", status: "PENDING" },
          { task_id: "t3", status: "PENDING" },
        ],
        deps
      )
    ).toEqual(["t2a", "t2b"]);

    expect(
      computeUnlockedTaskIds(
        [
          { task_id: "t1", status: "COMPLETED" },
          { task_id: "t2a", status: "COMPLETED" },
          { task_id: "t2b", status: "PERMANENT_FAILURE" },
          { task_id: "t3", status: "PENDING" },
        ],
        deps
      )
    ).toEqual([]);

    expect(
      computeUnlockedTaskIds(
        [
          { task_id: "t1", status: "COMPLETED" },
          { task_id: "t2a", status: "COMPLETED" },
          { task_id: "t2b", status: "COMPLETED" },
          { task_id: "t3", status: "PENDING" },
        ],
        deps
      )
    ).toEqual(["t3"]);
  });

  it("selects healthy verified backup executor and rejects revoked or empty-capability wildcard workers", () => {
    const primary = selectCompatibleExecutor({
      executors,
      executorType: "AI_AGENT",
      capabilitySlug: "docs.extract_entities@1.4.0",
    });
    expect(primary?.executor_id).toBe("exec-ai-1");

    const backup = selectCompatibleExecutor({
      executors,
      executorType: "AI_AGENT",
      capabilitySlug: "docs.extract_entities@1.4.0",
      excludeExecutorId: "exec-ai-1",
    });
    expect(backup?.executor_id).toBe("exec-ai-2");

    // Never selects REVOKED executor or empty bound_capability_slugs wildcard
    expect(
      selectCompatibleExecutor({
        executors: [executors[2], executors[3]],
        executorType: "AI_AGENT",
        capabilitySlug: "docs.extract_entities@1.4.0",
      })
    ).toBeNull();
  });

  it("blocks private/SSRF webhook targets, fails closed when no verified executor exists, and passes independent verification with real fields", async () => {
    const task: OrchestratorTaskRow = {
      task_id: "t4",
      workflow_id: "wf1",
      workspace_id: "ws1",
      task_key: "provision_crm",
      title: "Provision CRM",
      description: "Create customer profile",
      capability_slug: "billing.provision@2.1.0",
      executor_type: "APP_SERVICE",
      side_effect_class: "NON_IDEMPOTENT_EXTERNAL",
      status: "READY",
      assigned_executor_id: null,
      fencing_token: 1,
      attempt_count: 1,
      max_attempts: 1,
      lease_duration_sec: 45,
      last_output: null,
      version: 1,
    };

    // Private internal metadata IP webhook must be blocked
    const blocked = await dispatchTaskToAdapter({
      task,
      executor: {
        executor_id: "bad-hook",
        name: "Evil Hook",
        executor_type: "APP_SERVICE",
        transport_mode: "HTTP_WEBHOOK",
        endpoint_url: "https://169.254.169.254/latest/meta-data",
        trust_status: "VERIFIED",
        health_status: "HEALTHY",
        bound_capability_slugs: ["billing.provision@2.1.0"],
      },
      workflowName: "Onboarding",
      workflowObjective: "Onboard client",
      upstreamOutputs: { extract_dossier: { entity_name: "Acme" } },
      outboundIdempotencyKey: "abcdef1234567890abcdef1234567890",
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe("SSRF_BLOCKED_ENDPOINT");

    // Null executor MUST fail closed (never silently fabricate success)
    const missingExec = await dispatchTaskToAdapter({
      task,
      executor: null,
      workflowName: "Onboarding",
      workflowObjective: "Onboard client",
      upstreamOutputs: { extract_dossier: { entity_name: "Acme" } },
      outboundIdempotencyKey: "abcdef1234567890abcdef1234567890",
    });
    expect(missingExec.ok).toBe(false);
    expect(missingExec.errorCode).toBe("NO_VERIFIED_EXECUTOR");

    // Verified MANAGED_SANDBOX worker produces structured substantive fields that pass Gate 1
    const ok = await dispatchTaskToAdapter({
      task,
      executor: {
        executor_id: "svc-verified",
        name: "Verified Billing Sandbox",
        executor_type: "APP_SERVICE",
        transport_mode: "MANAGED_SANDBOX",
        endpoint_url: null,
        trust_status: "VERIFIED",
        health_status: "HEALTHY",
        bound_capability_slugs: ["billing.provision@2.1.0"],
      },
      workflowName: "Onboarding",
      workflowObjective: "Onboard client",
      upstreamOutputs: { extract_dossier: { entity_name: "Acme" } },
      outboundIdempotencyKey: "abcdef1234567890abcdef1234567890",
    });
    expect(ok.ok).toBe(true);
    expect(ok.output?.upstream_steps_consumed).toEqual(["extract_dossier"]);
    expect(ok.output?.side_effect_guard).toBe("ONE_TIME_IDEMPOTENCY_LOCKED");

    const ver = runIndependentVerification({
      output: ok.output,
      requirements: { requiredFields: ["transfer_reference", "account_id"] },
    });
    expect(ver.allAutomatedGatesPassed).toBe(true);

    // Runner metadata + confidence-only payloads MUST be rejected (REQ-AI-005)
    const fakeSelfReport = runIndependentVerification({
      output: {
        ai_confidence: 0.99,
        status: "done",
        dispatched_to: "Webhook",
        completed_at: "2026-11-29T00:00:00Z",
      },
    });
    expect(fakeSelfReport.allAutomatedGatesPassed).toBe(false);
  });
});
