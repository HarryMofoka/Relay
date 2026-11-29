import { describe, expect, it } from "vitest";
import { analyzeTaskFailure } from "@/lib/ai/failure-analyst";
import type { OrchestratorExecutorRow } from "@/lib/engine/orchestrator";

describe("AI Failure Analyst — Advisory Diagnostics & INV-009 Safety", () => {
  const workspaceExecutors: OrchestratorExecutorRow[] = [
    {
      executor_id: "agent-a",
      name: "Primary Document Agent",
      executor_type: "AI_AGENT",
      transport_mode: "MANAGED_SANDBOX",
      endpoint_url: null,
      trust_status: "VERIFIED",
      health_status: "HEALTHY",
      bound_capability_slugs: ["docs.extract_entities@1.4.0"],
    },
    {
      executor_id: "agent-b",
      name: "Backup Reasoning Agent",
      executor_type: "AI_AGENT",
      transport_mode: "MANAGED_SANDBOX",
      endpoint_url: null,
      trust_status: "VERIFIED",
      health_status: "HEALTHY",
      bound_capability_slugs: ["docs.extract_entities@1.4.0"],
    },
  ];

  it("recommends backup reassignment when a read-only AI agent fails and a healthy alternate exists", async () => {
    const diag = await analyzeTaskFailure({
      taskTitle: "Extract Invoice Line Items",
      capabilitySlug: "docs.extract_entities@1.4.0",
      executorType: "AI_AGENT",
      sideEffectClass: "NONE",
      errorCode: "LEASE_EXPIRED",
      errorMessage: "Primary agent became unavailable mid-run.",
      attemptCount: 1,
      maxAttempts: 3,
      failedExecutorId: "agent-a",
      workspaceExecutors,
      preservedCompletedCount: 3,
    });

    expect(diag.advisoryOnly).toBe(true);
    expect(diag.safeToAutoRetry).toBe(true);
    expect(diag.recommendedStrategy).toBe("REASSIGN_EXECUTOR");
    expect(diag.recommendedBackupExecutor?.executorId).toBe("agent-b");
    expect(diag.preservedCompletedCount).toBe(3);
  });

  it("strictly forbids auto-retry on NON_IDEMPOTENT_EXTERNAL ambiguous timeouts including LEASE_EXPIRED/HTTP_504 (INV-009)", async () => {
    for (const errorCode of ["AMBIGUOUS_SIDE_EFFECT", "LEASE_EXPIRED", "HTTP_504"]) {
      const diag = await analyzeTaskFailure({
        taskTitle: "Trigger External Payout API",
        capabilitySlug: "billing.provision@2.1.0",
        executorType: "APP_SERVICE",
        sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
        errorCode,
        errorMessage: "External call status is unknown.",
        attemptCount: 1,
        maxAttempts: 1,
        failedExecutorId: "svc-1",
        workspaceExecutors: [],
        preservedCompletedCount: 3,
      });

      expect(diag.advisoryOnly).toBe(true);
      expect(diag.safeToAutoRetry).toBe(false);
      expect(diag.requiresExternalReconciliation).toBe(true);
      expect(diag.recommendedStrategy).toBe("MANUAL_OVERRIDE");
    }
  });

  it("forbids auto-retry on deterministic security/SSRF/auth policy violations", async () => {
    const diag = await analyzeTaskFailure({
      taskTitle: "Call Partner Webhook",
      capabilitySlug: "docs.extract_entities@1.4.0",
      executorType: "AI_AGENT",
      sideEffectClass: "NONE",
      errorCode: "SSRF_BLOCKED_ENDPOINT",
      errorMessage: "Blocked internal address.",
      attemptCount: 1,
      maxAttempts: 3,
      failedExecutorId: "agent-a",
      workspaceExecutors,
      preservedCompletedCount: 2,
    });

    expect(diag.safeToAutoRetry).toBe(false);
    expect(diag.recommendedStrategy).toBe("MANUAL_OVERRIDE");
  });
});
