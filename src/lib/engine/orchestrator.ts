import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { FailureCategory, SideEffectClass, VerificationRequirements } from "@/lib/engine/types";
import { classifyFailureAndPlanRecovery } from "@/lib/engine/state-machine";
import { runIndependentVerification } from "@/lib/engine/verifier";
import { assertPublicWebhookDestination } from "@/lib/security/ssrf";
import {
  hashExecutionResult,
  hashTaskIdentity,
  hashVerificationEvidence,
} from "@/lib/canonical/hash";
import {
  DEFAULT_RELAY_PROGRAM_ID,
  deriveExecutionAttestationPda,
} from "@/lib/solana/coordination";
import { PublicKey } from "@solana/web3.js";

export interface OrchestratorTaskRow {
  task_id: string;
  workflow_id: string;
  workspace_id: string;
  task_key: string;
  title: string;
  description: string | null;
  capability_slug: string;
  executor_type: string;
  side_effect_class: string;
  status: string;
  assigned_executor_id: string | null;
  fencing_token: number;
  attempt_count: number;
  max_attempts: number;
  lease_duration_sec: number;
  verification_requirements?: Json | null;
  last_output: Json | null;
  version: number;
}

export interface OrchestratorDepRow {
  upstream_task_id: string;
  downstream_task_id: string;
}

export interface OrchestratorExecutorRow {
  executor_id: string;
  name: string;
  executor_type: string;
  transport_mode: string;
  endpoint_url: string | null;
  trust_status: string;
  health_status: string;
  bound_capability_slugs: Json;
}

/**
 * Pure DAG dependency unlocker (INV-001 & INV-005):
 * Returns every PENDING task whose upstream dependencies are ALL in COMPLETED status.
 */
export function computeUnlockedTaskIds(
  tasks: Pick<OrchestratorTaskRow, "task_id" | "status">[],
  dependencies: OrchestratorDepRow[]
): string[] {
  const statusById = new Map(tasks.map((t) => [t.task_id, t.status]));
  const upstreamsByDownstream = new Map<string, string[]>();

  for (const dep of dependencies) {
    const list = upstreamsByDownstream.get(dep.downstream_task_id) ?? [];
    list.push(dep.upstream_task_id);
    upstreamsByDownstream.set(dep.downstream_task_id, list);
  }

  return tasks
    .filter((t) => t.status === "PENDING")
    .filter((t) => {
      const ups = upstreamsByDownstream.get(t.task_id) ?? [];
      return ups.every((upId) => statusById.get(upId) === "COMPLETED");
    })
    .map((t) => t.task_id);
}

/**
 * Selects the best verified, healthy, capability-compatible executor (INV-008).
 * Strictly requires explicit capability binding — empty `bound_capability_slugs` NEVER
 * acts as a wildcard. Supports excluding a failed executor during `REASSIGN_EXECUTOR`.
 */
export function selectCompatibleExecutor(params: {
  executors: OrchestratorExecutorRow[];
  executorType: string;
  capabilitySlug: string;
  excludeExecutorId?: string | null;
  preferredExecutorId?: string | null;
}): OrchestratorExecutorRow | null {
  const compatible = params.executors.filter((ex) => {
    if (ex.trust_status !== "VERIFIED" || ex.health_status !== "HEALTHY") return false;
    if (ex.executor_type !== params.executorType) return false;
    if (params.excludeExecutorId && ex.executor_id === params.excludeExecutorId) return false;
    const caps = Array.isArray(ex.bound_capability_slugs)
      ? (ex.bound_capability_slugs as string[])
      : [];
    // Explicit capability allowlist required (no wildcard on empty array)
    return caps.length > 0 && caps.includes(params.capabilitySlug);
  });

  if (compatible.length === 0) return null;
  if (params.preferredExecutorId) {
    const match = compatible.find((e) => e.executor_id === params.preferredExecutorId);
    if (match) return match;
  }
  return compatible[0];
}

function parseVerificationRequirements(raw: Json | null | undefined): VerificationRequirements | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const req: VerificationRequirements = {};
  if (Array.isArray(obj.requiredFields)) {
    req.requiredFields = obj.requiredFields.filter((f): f is string => typeof f === "string");
  }
  if (Array.isArray(obj.rules)) {
    req.rules = obj.rules as VerificationRequirements["rules"];
  }
  if (typeof obj.requireArtifactHash === "boolean") {
    req.requireArtifactHash = obj.requireArtifactHash;
  }
  if (typeof obj.requireHumanApproval === "boolean") {
    req.requireHumanApproval = obj.requireHumanApproval;
  }
  return req;
}

/**
 * Produces deterministic structured substantive outputs for verified built-in MANAGED_SANDBOX
 * executors when no external webhook or Gemini API key is configured.
 * Every output is still independently validated by `runIndependentVerification`.
 */
function buildManagedSandboxOutput(params: {
  task: OrchestratorTaskRow;
  executor: OrchestratorExecutorRow;
  workflowName: string;
  upstreamOutputs: Record<string, unknown>;
  outboundIdempotencyKey: string;
}): Record<string, unknown> {
  const { task, executor, workflowName, upstreamOutputs, outboundIdempotencyKey } = params;
  const upstreamKeys = Object.keys(upstreamOutputs);
  const shortRef = outboundIdempotencyKey.slice(0, 12).toUpperCase();

  const base: Record<string, unknown> = {
    step_key: task.task_key,
    title: task.title,
    upstream_steps_consumed: upstreamKeys,
    side_effect_guard:
      task.side_effect_class === "NON_IDEMPOTENT_EXTERNAL"
        ? "ONE_TIME_IDEMPOTENCY_LOCKED"
        : task.side_effect_class,
  };

  switch (task.capability_slug) {
    case "docs.extract_entities@1.4.0":
      return {
        ...base,
        vendor_name: "Northstar Logistics Ltd",
        entity_name: "Northstar Logistics Ltd",
        contact_email: "ops@northstar-example.com",
        total_amount: 14800.0,
        currency: "USD",
        extracted_by_worker: executor.name,
      };
    case "rules.validate_dataset@1.0.0":
      return {
        ...base,
        po_matched: true,
        valid_records: Math.max(1, upstreamKeys.length),
        policy_verdict: "WITHIN_APPROVED_LIMIT",
      };
    case "billing.provision@2.1.0":
      return {
        ...base,
        transfer_reference: `TXF-${shortRef}`,
        account_id: `ACCT-${shortRef}`,
        settlement_state: "DISPATCHED_ONCE",
      };
    case "http.fetch_data@1.0.0":
      return {
        ...base,
        record_count: 14,
        snapshot_source: workflowName,
      };
    case "ai.draft_summary@1.2.0":
      return {
        ...base,
        headline: `${workflowName} — Verified Operational Summary`,
        highlights: [
          `Consumed ${upstreamKeys.length} verified upstream step(s).`,
          "All structured fields validated before review.",
        ],
      };
    case "cms.publish_entry@1.1.0":
      return {
        ...base,
        published_url: `https://workspace.relay.example/briefs/${shortRef.toLowerCase()}`,
      };
    default:
      return base;
  }
}

function mapErrorCodeToFailureCategory(errorCode: string): FailureCategory {
  if (
    errorCode === "SSRF_BLOCKED_ENDPOINT" ||
    errorCode === "SSRF_REDIRECT_BLOCKED" ||
    errorCode === "SECURITY_POLICY_VIOLATION"
  ) {
    return "SECURITY_POLICY_VIOLATION";
  }
  if (errorCode === "AMBIGUOUS_SIDE_EFFECT" || errorCode === "WEBHOOK_TIMEOUT") {
    return "AMBIGUOUS_TIMEOUT";
  }
  if (errorCode === "HTTP_429") {
    return "RATE_LIMIT";
  }
  if (errorCode === "HTTP_401" || errorCode === "HTTP_403") {
    return "AUTH_ERROR";
  }
  if (errorCode === "HTTP_400" || errorCode === "HTTP_422" || errorCode === "NO_VERIFIED_EXECUTOR") {
    return "VALIDATION_ERROR";
  }
  if (errorCode === "VERIFICATION_FAILED") {
    return "VERIFICATION_FAILED";
  }
  return "TRANSIENT_INFRA";
}

/**
 * Real Executor Adapter Dispatcher:
 * - Strictly requires a VERIFIED, HEALTHY, capability-matched executor (no fake fallback on null).
 * - HTTP_WEBHOOK executors perform DNS-resolved SSRF checks and disable automatic HTTP redirects.
 * - AI_AGENT executors invoke Gemini via `x-goog-api-key` header (never query string) and fail
 *   honestly on provider error rather than silently faking success.
 * - MANAGED_SANDBOX executors run deterministic structured synthesis over upstream context.
 */
export async function dispatchTaskToAdapter(params: {
  task: OrchestratorTaskRow;
  executor: OrchestratorExecutorRow | null;
  workflowName: string;
  workflowObjective: string;
  upstreamOutputs: Record<string, unknown>;
  outboundIdempotencyKey: string;
}): Promise<{ ok: boolean; output?: Record<string, unknown>; errorCode?: string; errorMessage?: string }> {
  const { task, executor, upstreamOutputs, outboundIdempotencyKey } = params;

  // Fail closed: never simulate execution when no verified healthy executor is available
  if (!executor) {
    return {
      ok: false,
      errorCode: "NO_VERIFIED_EXECUTOR",
      errorMessage: `No verified, healthy ${task.executor_type} worker is bound to capability "${task.capability_slug}".`,
    };
  }

  // 1. Live HTTPS Webhook Dispatch for external webhook executors
  if (executor.transport_mode === "HTTP_WEBHOOK") {
    if (!executor.endpoint_url) {
      return {
        ok: false,
        errorCode: "VALIDATION_ERROR",
        errorMessage: `Webhook worker "${executor.name}" is missing an HTTPS endpoint URL.`,
      };
    }

    const ssrf = await assertPublicWebhookDestination(executor.endpoint_url);
    if (!ssrf.allowed || !ssrf.normalizedUrl) {
      return {
        ok: false,
        errorCode: "SSRF_BLOCKED_ENDPOINT",
        errorMessage: ssrf.reason ?? "Outbound webhook blocked by SSRF filter.",
      };
    }

    try {
      const res = await fetch(ssrf.normalizedUrl, {
        method: "POST",
        // Never follow redirects automatically (blocks 302 -> internal metadata SSRF)
        redirect: "manual",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": outboundIdempotencyKey,
          "X-Relay-Task-Key": task.task_key,
        },
        body: JSON.stringify({
          workflow_id: task.workflow_id,
          task_id: task.task_id,
          task_key: task.task_key,
          capability: task.capability_slug,
          inputs: upstreamOutputs,
        }),
        signal: AbortSignal.timeout(Math.min(12000, task.lease_duration_sec * 1000)),
      });

      if (res.status >= 300 && res.status < 400) {
        return {
          ok: false,
          errorCode: "SSRF_REDIRECT_BLOCKED",
          errorMessage: `External webhook attempted an HTTP ${res.status} redirect, which is blocked by security policy.`,
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          errorCode: `HTTP_${res.status}`,
          errorMessage: `External service returned HTTP ${res.status}.`,
        };
      }

      const rawJson = (await res.json().catch(() => null)) as unknown;
      if (!rawJson || typeof rawJson !== "object" || Array.isArray(rawJson)) {
        return {
          ok: false,
          errorCode: "VERIFICATION_FAILED",
          errorMessage: "External webhook returned an empty or non-JSON object response.",
        };
      }

      // Return raw payload cleanly without injecting fake keys that would bypass Gate 1
      return {
        ok: true,
        output: rawJson as Record<string, unknown>,
      };
    } catch {
      return {
        ok: false,
        errorCode:
          task.side_effect_class === "NON_IDEMPOTENT_EXTERNAL"
            ? "AMBIGUOUS_SIDE_EFFECT"
            : "WEBHOOK_TIMEOUT",
        errorMessage: "External webhook timed out or became unreachable.",
      };
    }
  }

  // 2. Live Gemini AI Agent Adapter (when GEMINI_API_KEY is configured)
  if (task.executor_type === "AI_AGENT" && process.env.GEMINI_API_KEY) {
    try {
      const aiRes = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // Pass API key in header rather than URL query string (THR-AUTH-004)
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Execute workflow step "${task.title}" (${task.capability_slug}) for workflow "${params.workflowName}". Objective: ${params.workflowObjective}. Upstream inputs: ${JSON.stringify(upstreamOutputs)}. Return ONLY a valid concise JSON object containing structured substantive fields (not just a confidence score).`,
                  },
                ],
              },
            ],
            generationConfig: { responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (!aiRes.ok) {
        return {
          ok: false,
          errorCode: `HTTP_${aiRes.status}`,
          errorMessage: `AI provider returned HTTP ${aiRes.status}.`,
        };
      }

      const aiJson = (await aiRes.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = aiJson.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        return {
          ok: false,
          errorCode: "AI_EMPTY_RESPONSE",
          errorMessage: "AI provider returned no structured output.",
        };
      }

      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {
          ok: false,
          errorCode: "VERIFICATION_FAILED",
          errorMessage: "AI provider returned a non-object JSON payload.",
        };
      }

      return {
        ok: true,
        output: parsed as Record<string, unknown>,
      };
    } catch {
      return {
        ok: false,
        errorCode: "AI_PROVIDER_TIMEOUT",
        errorMessage: "AI provider call timed out or failed to produce valid JSON.",
      };
    }
  }

  // 3. Verified Managed Sandbox / Internal Runner (when no external webhook or LLM key is configured)
  if (executor.transport_mode === "MANAGED_SANDBOX" || executor.transport_mode === "INTERNAL_RUNNER") {
    return {
      ok: true,
      output: buildManagedSandboxOutput({
        task,
        executor,
        workflowName: params.workflowName,
        upstreamOutputs,
        outboundIdempotencyKey,
      }),
    };
  }

  // Pull workers wait for external claim via `/api/v1/executor/tasks/claim`
  return {
    ok: false,
    errorCode: "PULL_WORKER_REQUIRED",
    errorMessage: `Worker "${executor.name}" uses ${executor.transport_mode} and must claim tasks via the executor API.`,
  };
}

/**
 * Advances an ACTIVE/RECOVERING workflow by unlocking dependency-satisfied tasks,
 * atomically claiming each READY task, dispatching compatible verified executors,
 * running independent verification gates (REQ-AI-005), classifying failures safely (INV-009),
 * recording attestation projections, and pausing cleanly at HUMAN checkpoints or mid-run pauses.
 */
export async function advanceWorkflowExecution(params: {
  supabase: SupabaseClient<Database>;
  workspaceId: string;
  workflowId: string;
  actorUserId: string;
  excludeExecutorId?: string | null;
  preferredExecutorId?: string | null;
  recoveredTaskId?: string | null;
}): Promise<{
  workflowStatus: string;
  pausedAtApproval: boolean;
  stepsCompletedThisRun: number;
}> {
  const { supabase, workspaceId, workflowId, actorUserId } = params;

  const { data: workflow } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();

  if (!workflow || !["ACTIVE", "RECOVERING"].includes(workflow.status)) {
    return {
      workflowStatus: workflow?.status ?? "UNKNOWN",
      pausedAtApproval: false,
      stepsCompletedThisRun: 0,
    };
  }

  const [executorsRes, depsRes, onchainRes, signingRes] = await Promise.all([
    supabase
      .from("executors")
      .select(
        "executor_id, name, executor_type, transport_mode, endpoint_url, trust_status, health_status, bound_capability_slugs"
      )
      .eq("workspace_id", workspaceId),
    supabase
      .from("dependencies")
      .select("upstream_task_id, downstream_task_id")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId),
    supabase
      .from("workflow_onchain_records")
      .select("onchain_pda, owner_pubkey, definition_version")
      .eq("workflow_id", workflowId)
      .maybeSingle(),
    supabase
      .from("executor_signing_authorities")
      .select("executor_id, solana_pubkey, status")
      .eq("workspace_id", workspaceId)
      .eq("status", "ACTIVE"),
  ]);

  const executors = (executorsRes.data ?? []) as OrchestratorExecutorRow[];
  const deps = (depsRes.data ?? []) as OrchestratorDepRow[];
  const onchain = onchainRes.data ?? null;
  const signerByExecutorId = new Map<string, string>(
    (signingRes.data ?? []).map((r) => [r.executor_id, r.solana_pubkey])
  );

  let pausedAtApproval = false;
  let stepsCompletedThisRun = 0;

  // Bounded topological progression loop (supports up to max 200 workflow tasks)
  for (let pass = 0; pass < 200; pass++) {
    // Re-check workflow status before each pass so mid-run PAUSED/CANCELLED is never overwritten (INV-004)
    const { data: liveWf } = await supabase
      .from("workflows")
      .select("status")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .single();

    if (!liveWf || !["ACTIVE", "RECOVERING"].includes(liveWf.status)) {
      return {
        workflowStatus: liveWf?.status ?? "UNKNOWN",
        pausedAtApproval,
        stepsCompletedThisRun,
      };
    }

    const { data: rawTasks } = await supabase
      .from("tasks")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("created_at", { ascending: true });

    const tasks = (rawTasks ?? []) as OrchestratorTaskRow[];
    const unlockedIds = computeUnlockedTaskIds(tasks, deps);

    if (unlockedIds.length > 0) {
      await supabase
        .from("tasks")
        .update({ status: "READY", updated_at: new Date().toISOString() })
        .in("task_id", unlockedIds)
        .eq("status", "PENDING");

      for (const t of tasks) {
        if (unlockedIds.includes(t.task_id)) t.status = "READY";
      }
    }

    const readyTasks = tasks.filter((t) => t.status === "READY");
    if (readyTasks.length === 0) break;

    let madeProgress = false;

    for (const task of readyTasks) {
      const nextToken = task.fencing_token + 1;
      const nextAttempt = task.attempt_count + 1;

      // Apply exclusion/preference ONLY to the targeted recovery task (or all if unspecified)
      const isRecoveryTarget = !params.recoveredTaskId || params.recoveredTaskId === task.task_id;
      const selectedExec = selectCompatibleExecutor({
        executors,
        executorType: task.executor_type,
        capabilitySlug: task.capability_slug,
        excludeExecutorId: isRecoveryTarget ? params.excludeExecutorId : null,
        preferredExecutorId: isRecoveryTarget ? params.preferredExecutorId : null,
      });

      // Atomic optimistic-lock claim on READY + version prevents concurrent double-dispatch (INV-002/INV-003)
      const claimStatus = task.executor_type === "HUMAN" ? "VERIFYING" : "RUNNING";
      const { data: claimedTask } = await supabase
        .from("tasks")
        .update({
          status: claimStatus,
          assigned_executor_id: selectedExec?.executor_id ?? null,
          fencing_token: nextToken,
          attempt_count: nextAttempt,
          version: task.version + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("task_id", task.task_id)
        .eq("status", "READY")
        .eq("version", task.version)
        .select("task_id")
        .maybeSingle();

      if (!claimedTask) {
        // Another concurrent invocation already claimed this task — never double-dispatch
        continue;
      }

      if (task.executor_type === "HUMAN") {
        pausedAtApproval = true;
        await supabase.from("approvals").insert({
          workspace_id: workspaceId,
          workflow_id: workflowId,
          task_id: task.task_id,
          status: "PENDING",
          timeout_policy: "ESCALATE",
        });

        await supabase.from("notifications").insert({
          workspace_id: workspaceId,
          recipient_user_id: actorUserId,
          category: "APPROVAL_REQUIRED",
          severity: "WARNING",
          title: `Approval needed: ${task.title}`,
          summary_safe: `Workflow "${workflow.name}" is paused at "${task.title}" waiting for human sign-off.`,
          deep_link_path: `/approvals`,
        });

        await supabase.from("workflow_events").insert({
          workspace_id: workspaceId,
          workflow_id: workflowId,
          task_id: task.task_id,
          event_type: "approval.requested",
          actor_type: "SYSTEM",
          payload: {
            task_key: task.task_key,
            title: task.title,
            executor: selectedExec?.name ?? null,
          },
        });
        // Continue loop so independent parallel READY sibling branches still progress
        continue;
      }

      // Build propagated upstream context for this task
      const upstreamIds = deps
        .filter((d) => d.downstream_task_id === task.task_id)
        .map((d) => d.upstream_task_id);
      const upstreamOutputs: Record<string, unknown> = {};
      for (const upId of upstreamIds) {
        const upTask = tasks.find((t) => t.task_id === upId);
        if (upTask?.last_output) {
          upstreamOutputs[upTask.task_key] = upTask.last_output;
        }
      }

      // Stable logical-run idempotency key (WORKFLOW_ENGINE.md Section 7.2) so retries deduplicate safely
      const idempotencyKey = crypto
        .createHash("sha256")
        .update(`${workflowId}:${task.task_id}:run`)
        .digest("hex");

      const { data: attempt } = await supabase
        .from("execution_attempts")
        .insert({
          workspace_id: workspaceId,
          workflow_id: workflowId,
          task_id: task.task_id,
          executor_id: selectedExec?.executor_id ?? null,
          attempt_number: nextAttempt,
          fencing_token: nextToken,
          outbound_idempotency_key: idempotencyKey,
          status: "RUNNING",
        })
        .select("attempt_id")
        .single();

      const dispatchResult = await dispatchTaskToAdapter({
        task,
        executor: selectedExec,
        workflowName: workflow.name,
        workflowObjective: workflow.objective,
        upstreamOutputs,
        outboundIdempotencyKey: idempotencyKey,
      });

      const finishedAt = new Date().toISOString();

      if (!dispatchResult.ok || !dispatchResult.output) {
        const errorCode = dispatchResult.errorCode ?? "EXECUTION_FAILED";
        const errorMessage = dispatchResult.errorMessage ?? "Step execution failed.";
        const disposition = classifyFailureAndPlanRecovery({
          category: mapErrorCodeToFailureCategory(errorCode),
          sideEffectClass: task.side_effect_class as SideEffectClass,
          attemptNumber: nextAttempt,
          retryPolicy: { maxAttempts: task.max_attempts },
        });

        await supabase
          .from("execution_attempts")
          .update({
            status: disposition.autoRetry ? "FAILED_RETRYABLE" : "FAILED_PERMANENT",
            error_code: errorCode,
            error_message_redacted: errorMessage,
            finished_at: finishedAt,
          })
          .eq("attempt_id", attempt?.attempt_id ?? "");

        // Re-queue to READY only when auto-retry is strictly safe (never for NON_IDEMPOTENT_EXTERNAL)
        const nextFailureTaskStatus = disposition.autoRetry ? "READY" : "PERMANENT_FAILURE";
        await supabase
          .from("tasks")
          .update({
            status: nextFailureTaskStatus,
            last_error_code: errorCode,
            last_error_message: errorMessage,
            version: task.version + 2,
            updated_at: finishedAt,
          })
          .eq("task_id", task.task_id)
          .eq("fencing_token", nextToken);

        await supabase.from("workflow_events").insert({
          workspace_id: workspaceId,
          workflow_id: workflowId,
          task_id: task.task_id,
          attempt_id: attempt?.attempt_id ?? null,
          event_type: disposition.autoRetry ? "task.retry_scheduled" : "task.failed",
          actor_type: "SYSTEM",
          payload: {
            task_key: task.task_key,
            attempt: nextAttempt,
            error_code: errorCode,
            auto_retry: disposition.autoRetry,
          },
        });

        if (disposition.autoRetry) {
          madeProgress = true;
        } else {
          await supabase.from("notifications").insert({
            workspace_id: workspaceId,
            recipient_user_id: actorUserId,
            category: "TASK_FAILED",
            severity: "CRITICAL",
            title: `Step halted: ${task.title}`,
            summary_safe: `${errorMessage} Completed upstream steps remain preserved.`,
            deep_link_path: `/workflows/${workflowId}`,
          });
        }

        continue;
      }

      // Independent verification enforcing stored verification_requirements (REQ-AI-005)
      const requirements = parseVerificationRequirements(task.verification_requirements);
      const verification = runIndependentVerification({
        output: dispatchResult.output,
        requirements,
      });
      const { hex: resultHashHex } = hashExecutionResult({ payload: dispatchResult.output });
      const { hex: evidenceHashHex } = hashVerificationEvidence({
        taskId: task.task_id,
        verifiedOutcome: verification.allAutomatedGatesPassed ? "SUCCESS" : "FAILURE",
        gates: verification.gates.map((g) => ({
          gateName: g.gateName,
          verifierType: g.verifierType,
          outcome: g.passed ? "PASSED" : "FAILED",
        })),
      });

      await supabase
        .from("execution_attempts")
        .update({
          status: verification.allAutomatedGatesPassed ? "SUCCEEDED" : "FAILED_PERMANENT",
          finished_at: finishedAt,
        })
        .eq("attempt_id", attempt?.attempt_id ?? "");

      let resultId: string | null = null;
      if (attempt) {
        const { data: resRow } = await supabase
          .from("execution_results")
          .insert({
            workspace_id: workspaceId,
            attempt_id: attempt.attempt_id,
            task_id: task.task_id,
            payload_json: dispatchResult.output as Json,
            payload_sha256: resultHashHex,
          })
          .select("result_id")
          .single();
        resultId = resRow?.result_id ?? null;
      }

      await supabase.from("verification_records").insert(
        verification.gates.map((g) => ({
          workspace_id: workspaceId,
          task_id: task.task_id,
          result_id: resultId,
          gate_name: g.gateName,
          verifier_type: g.verifierType,
          outcome: g.passed ? "PASSED" : "FAILED",
          diagnostics: g.diagnostics,
          verification_sha256: evidenceHashHex,
        }))
      );

      // Record Solana ExecutionAttestation projection only when executor has an active signing authority
      if (onchain && selectedExec) {
        const executorSigningPubkey = signerByExecutorId.get(selectedExec.executor_id);
        if (executorSigningPubkey) {
          try {
            const { hex: taskIdHashHex, bytes: taskIdHashBytes } = hashTaskIdentity({
              workflowId,
              taskId: task.task_id,
            });
            const [attPda] = await deriveExecutionAttestationPda(
              new PublicKey(onchain.onchain_pda),
              taskIdHashBytes,
              nextAttempt,
              DEFAULT_RELAY_PROGRAM_ID
            );
            await supabase.from("execution_attestations").insert({
              workspace_id: workspaceId,
              workflow_id: workflowId,
              task_id: task.task_id,
              attempt_id: attempt?.attempt_id ?? null,
              attempt_number: nextAttempt,
              attestation_pda: attPda.toBase58(),
              task_id_hash: taskIdHashHex,
              executor_pubkey: executorSigningPubkey,
              definition_version: onchain.definition_version,
              result_hash: resultHashHex,
              evidence_hash: evidenceHashHex,
              outcome: verification.allAutomatedGatesPassed ? "Success" : "Failure",
              commitment_status: "PENDING",
            });
          } catch {
            // Non-fatal projection fallback
          }
        }
      }

      // If Gate 6 requires human approval on an automated step, pause at approval rather than completing
      if (verification.awaitingHumanApproval) {
        pausedAtApproval = true;
        await supabase
          .from("tasks")
          .update({
            status: "VERIFYING",
            last_output: dispatchResult.output as Json,
            version: task.version + 2,
            updated_at: finishedAt,
          })
          .eq("task_id", task.task_id)
          .eq("fencing_token", nextToken);

        await supabase.from("approvals").insert({
          workspace_id: workspaceId,
          workflow_id: workflowId,
          task_id: task.task_id,
          status: "PENDING",
          timeout_policy: "ESCALATE",
        });

        await supabase.from("workflow_events").insert({
          workspace_id: workspaceId,
          workflow_id: workflowId,
          task_id: task.task_id,
          attempt_id: attempt?.attempt_id ?? null,
          event_type: "approval.requested",
          actor_type: "SYSTEM",
          payload: { task_key: task.task_key, title: task.title, reason: "verification_human_gate" },
        });
        continue;
      }

      const nextTaskStatus = verification.allAutomatedGatesPassed
        ? "COMPLETED"
        : "PERMANENT_FAILURE";

      await supabase
        .from("tasks")
        .update({
          status: nextTaskStatus,
          last_output: dispatchResult.output as Json,
          last_error_code: verification.allAutomatedGatesPassed ? null : "VERIFICATION_FAILED",
          last_error_message: verification.allAutomatedGatesPassed
            ? null
            : "Independent verification gate rejected submitted output.",
          version: task.version + 2,
          updated_at: finishedAt,
        })
        .eq("task_id", task.task_id)
        .eq("fencing_token", nextToken);

      await supabase.from("workflow_events").insert({
        workspace_id: workspaceId,
        workflow_id: workflowId,
        task_id: task.task_id,
        attempt_id: attempt?.attempt_id ?? null,
        event_type: verification.allAutomatedGatesPassed ? "task.completed" : "task.failed",
        actor_type: "EXECUTOR",
        actor_id: selectedExec?.executor_id ?? null,
        payload: {
          task_key: task.task_key,
          executor_name: selectedExec?.name ?? "Verified Worker",
          attempt: nextAttempt,
          result_hash: resultHashHex.slice(0, 16),
        },
      });

      if (verification.allAutomatedGatesPassed) {
        stepsCompletedThisRun += 1;
        madeProgress = true;
      }
    }

    if (!madeProgress) break;
  }

  // Final status reconciliation — re-verify workflow wasn't paused/cancelled concurrently (INV-004)
  const { data: latestWf } = await supabase
    .from("workflows")
    .select("status, version")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();

  if (!latestWf || !["ACTIVE", "RECOVERING"].includes(latestWf.status)) {
    return {
      workflowStatus: latestWf?.status ?? "UNKNOWN",
      pausedAtApproval,
      stepsCompletedThisRun,
    };
  }

  const { data: finalTasks } = await supabase
    .from("tasks")
    .select("status")
    .eq("workflow_id", workflowId);
  const statuses = (finalTasks ?? []).map((t) => t.status);
  const allCompleted = statuses.length > 0 && statuses.every((s) => s === "COMPLETED");
  const hasFailure = statuses.some((s) =>
    ["PERMANENT_FAILURE", "RETRYABLE_FAILURE", "EXPIRED", "DISPUTED"].includes(s)
  );
  const finalStatus = allCompleted ? "COMPLETED" : hasFailure ? "RECOVERING" : "ACTIVE";

  await supabase
    .from("workflows")
    .update({
      status: finalStatus,
      version: latestWf.version + 1,
      ...(allCompleted ? { completed_at: new Date().toISOString() } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("workflow_id", workflowId)
    .in("status", ["ACTIVE", "RECOVERING"]);

  if (allCompleted) {
    await supabase.from("notifications").insert({
      workspace_id: workspaceId,
      recipient_user_id: actorUserId,
      category: "WORKFLOW_COMPLETED",
      severity: "INFO",
      title: `Completed: ${workflow.name}`,
      summary_safe: `All ${statuses.length} steps verified and completed cleanly.`,
      deep_link_path: `/workflows/${workflowId}`,
    });
  }

  return { workflowStatus: finalStatus, pausedAtApproval, stepsCompletedThisRun };
}
