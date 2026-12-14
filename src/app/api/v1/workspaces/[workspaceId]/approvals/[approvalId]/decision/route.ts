import { z } from "zod";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import { hashVerificationEvidence } from "@/lib/canonical/hash";
import { advanceWorkflowExecution } from "@/lib/engine/orchestrator";

const DecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  rationale: z.string().trim().max(1000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; approvalId: string }> }
) {
  const { workspaceId, approvalId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN", "OPERATOR", "APPROVER"].includes(membership.role)) {
    return apiError(
      403,
      "NOT_AUTHORIZED_APPROVER",
      "Your role is not authorized to submit approval decisions."
    );
  }

  const raw = await request.json().catch(() => null);
  const parsed = DecisionSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Select APPROVED or REJECTED.");
  }

  if (
    parsed.data.decision === "REJECTED" &&
    (!parsed.data.rationale || parsed.data.rationale.length < 3)
  ) {
    return apiError(
      422,
      "RATIONALE_REQUIRED",
      "A brief reason is required when rejecting an approval."
    );
  }

  const { data: approval } = await supabase
    .from("approvals")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("approval_id", approvalId)
    .single();

  if (!approval) return apiError(404, "APPROVAL_NOT_FOUND", "Approval request not found.");
  if (approval.status !== "PENDING") {
    return apiError(409, "ALREADY_DECIDED", `Approval is already ${approval.status}.`);
  }

  // Enforce approval deadline if configured
  if (approval.expires_at && new Date(approval.expires_at).getTime() <= Date.now()) {
    return apiError(409, "APPROVAL_EXPIRED", "This approval request has already expired.");
  }

  // Enforce per-approval policy if present (e.g., ["OWNER","ADMIN","APPROVER"])
  const allowedPolicyRoles = Array.isArray(approval.required_approver_policy)
    ? (approval.required_approver_policy as string[])
    : ["OWNER", "ADMIN", "APPROVER"];
  if (!allowedPolicyRoles.includes(membership.role)) {
    return apiError(
      403,
      "NOT_AUTHORIZED_APPROVER",
      `This checkpoint requires one of: ${allowedPolicyRoles.join(", ")}.`
    );
  }

  // INV-004 / INV-005: Verify parent workflow and task are non-terminal before deciding
  const [wfRes, taskRes] = await Promise.all([
    supabase
      .from("workflows")
      .select("workflow_id, status, version")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", approval.workflow_id)
      .single(),
    supabase
      .from("tasks")
      .select("task_id, status, version, last_output")
      .eq("workspace_id", workspaceId)
      .eq("task_id", approval.task_id)
      .single(),
  ]);

  if (!wfRes.data || !["ACTIVE", "RECOVERING", "PAUSED"].includes(wfRes.data.status)) {
    return apiError(
      409,
      "WORKFLOW_TERMINAL",
      `Parent workflow is ${wfRes.data?.status ?? "missing"} and can no longer accept approval decisions.`
    );
  }
  if (!taskRes.data || ["COMPLETED", "CANCELLED"].includes(taskRes.data.status)) {
    return apiError(
      409,
      "TASK_ALREADY_TERMINAL",
      `Step is already ${taskRes.data?.status ?? "missing"} and cannot be modified (INV-005).`
    );
  }

  const decidedAt = new Date().toISOString();

  // Atomic conditional update with `.select()` guarantees only ONE concurrent decision wins
  const { data: claimedApproval, error: updErr } = await supabase
    .from("approvals")
    .update({
      status: parsed.data.decision,
      decided_by_user_id: user.id,
      decision_rationale: parsed.data.rationale ?? "Approved by authorized reviewer",
      decided_at: decidedAt,
      version: approval.version + 1,
      updated_at: decidedAt,
    })
    .eq("workspace_id", workspaceId)
    .eq("approval_id", approvalId)
    .eq("status", "PENDING")
    .select("approval_id")
    .maybeSingle();

  if (updErr) return apiError(500, "DECISION_FAILED", "Failed recording decision.");
  if (!claimedApproval) {
    return apiError(409, "ALREADY_DECIDED", "This approval was already decided concurrently.");
  }

  const { hex: evidenceSha } = hashVerificationEvidence({
    taskId: approval.task_id,
    verifiedOutcome: parsed.data.decision === "APPROVED" ? "SUCCESS" : "FAILURE",
    gates: [
      {
        gateName: "Gate 6 · Human Approval",
        verifierType: "HUMAN_APPROVAL",
        outcome: parsed.data.decision === "APPROVED" ? "PASSED" : "FAILED",
      },
    ],
  });

  await supabase.from("verification_records").insert({
    workspace_id: workspaceId,
    task_id: approval.task_id,
    gate_name: "Gate 6 · Human Approval",
    verifier_type: "HUMAN_APPROVAL",
    verifier_actor_id: user.id,
    outcome: parsed.data.decision === "APPROVED" ? "PASSED" : "FAILED",
    diagnostics: [parsed.data.rationale ?? `Marked ${parsed.data.decision}`],
    verification_sha256: evidenceSha,
  });

  let finalWorkflowStatus = wfRes.data.status;

  if (parsed.data.decision === "APPROVED") {
    // Preserve automated step output for downstream upstreamOutputs while attaching Gate 6 approval metadata.
    const existingOutput =
      taskRes.data.last_output && typeof taskRes.data.last_output === "object"
        ? (taskRes.data.last_output as Record<string, unknown>)
        : {};
    const mergedOutput = JSON.parse(
      JSON.stringify({
        ...existingOutput,
        _approval: {
          approved_by: user.id,
          rationale: parsed.data.rationale ?? "Approved",
          decided_at: decidedAt,
        },
      })
    ) as import("@/lib/supabase/database.types").Json;

    const { error: taskUpdErr } = await supabase
      .from("tasks")
      .update({
        status: "COMPLETED",
        last_output: mergedOutput,
        version: taskRes.data.version + 1,
        updated_at: decidedAt,
      })
      .eq("task_id", approval.task_id)
      .neq("status", "COMPLETED");

    if (taskUpdErr) {
      return apiError(500, "TASK_UPDATE_FAILED", "Approval recorded but failed completing step.");
    }

    // Advance downstream dependencies through the real DAG orchestrator
    const advanced = await advanceWorkflowExecution({
      supabase,
      workspaceId,
      workflowId: approval.workflow_id,
      actorUserId: user.id,
    });
    finalWorkflowStatus = advanced.workflowStatus;
  } else {
    finalWorkflowStatus = "RECOVERING";
    await supabase
      .from("tasks")
      .update({
        status: "PERMANENT_FAILURE",
        last_error_code: "APPROVAL_REJECTED",
        last_error_message: parsed.data.rationale ?? "Rejected by reviewer.",
        version: taskRes.data.version + 1,
        updated_at: decidedAt,
      })
      .eq("task_id", approval.task_id)
      .neq("status", "COMPLETED");

    await supabase
      .from("workflows")
      .update({
        status: "RECOVERING",
        version: wfRes.data.version + 1,
        updated_at: decidedAt,
      })
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", approval.workflow_id);
  }

  await supabase.from("workflow_events").insert({
    workspace_id: workspaceId,
    workflow_id: approval.workflow_id,
    task_id: approval.task_id,
    event_type: parsed.data.decision === "APPROVED" ? "approval.approved" : "approval.rejected",
    actor_type: "USER",
    actor_id: user.id,
    payload: { rationale: parsed.data.rationale ?? null },
  });

  await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    actor_type: "USER",
    actor_id: user.id,
    action: parsed.data.decision === "APPROVED" ? "approval.approved" : "approval.rejected",
    resource_type: "approval",
    resource_id: approvalId,
    previous_state: { status: "PENDING" },
    new_state: { status: parsed.data.decision, rationale: parsed.data.rationale ?? null },
  });

  return apiJson({
    approval_id: approvalId,
    status: parsed.data.decision,
    workflow_status: finalWorkflowStatus,
    decided_at: decidedAt,
  });
}
