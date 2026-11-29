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
    return apiError(403, "NOT_AUTHORIZED_APPROVER", "Your role is not authorized to submit approval decisions.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = DecisionSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Select APPROVED or REJECTED.");
  }

  if (parsed.data.decision === "REJECTED" && (!parsed.data.rationale || parsed.data.rationale.length < 3)) {
    return apiError(422, "RATIONALE_REQUIRED", "A brief reason is required when rejecting an approval.");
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

  const decidedAt = new Date().toISOString();
  const { error: updErr } = await supabase
    .from("approvals")
    .update({
      status: parsed.data.decision,
      decided_by_user_id: user.id,
      decision_rationale: parsed.data.rationale ?? "Approved by authorized reviewer",
      decided_at: decidedAt,
      version: approval.version + 1,
      updated_at: decidedAt,
    })
    .eq("approval_id", approvalId)
    .eq("status", "PENDING");

  if (updErr) return apiError(500, "DECISION_FAILED", "Failed recording decision.");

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

  let finalWorkflowStatus = "ACTIVE";

  if (parsed.data.decision === "APPROVED") {
    await supabase
      .from("tasks")
      .update({
        status: "COMPLETED",
        last_output: {
          approved_by: user.id,
          rationale: parsed.data.rationale ?? "Approved",
          decided_at: decidedAt,
        },
        updated_at: decidedAt,
      })
      .eq("task_id", approval.task_id);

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
        updated_at: decidedAt,
      })
      .eq("task_id", approval.task_id);

    await supabase
      .from("workflows")
      .update({ status: "RECOVERING", updated_at: decidedAt })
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
