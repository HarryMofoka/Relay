import { z } from "zod";
import { Connection, PublicKey, Transaction, type Blockhash } from "@solana/web3.js";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import {
  DEFAULT_RELAY_PROGRAM_ID,
  OnchainWorkflowStatus,
  buildAuthorizeExecutorIx,
  buildCreateWorkflowIx,
  buildSetExecutorActiveIx,
  buildSetWorkflowStatusIx,
  buildUpdateWorkflowDefinitionIx,
  deriveExecutorPermissionPda,
  deriveWorkflowPda,
  hexToFixedBytes,
  onchainStatusLabel,
  projectOffchainToOnchainStatus,
} from "@/lib/solana/coordination";
import { uuidToBytes16 } from "@/lib/canonical/hash";
import type { WorkflowStatus } from "@/lib/engine/types";

const PrepareTxSchema = z.object({
  action: z.literal("prepare"),
  instruction: z.enum([
    "create_workflow",
    "update_workflow_definition",
    "authorize_executor",
    "set_executor_active",
    "set_workflow_status",
  ]),
  ownerPubkey: z.string().trim().min(32).max(48),
  executorId: z.string().uuid().optional(),
  executorPubkey: z.string().trim().min(32).max(48).optional(),
  isActive: z.boolean().optional(),
  targetStatus: z.enum(["Active", "Paused", "Completed", "Cancelled"]).optional(),
  cluster: z.enum(["devnet", "mainnet-beta", "localnet"]).default("devnet"),
});

const ConfirmTxSchema = z.object({
  action: z.literal("confirm"),
  txId: z.string().uuid(),
  txSignature: z.string().trim().min(32).max(128),
  commitmentStatus: z.enum(["SUBMITTED", "CONFIRMED", "FINALIZED", "FAILED"]).default("SUBMITTED"),
});

const ChainActionSchema = z.discriminatedUnion("action", [PrepareTxSchema, ConfirmTxSchema]);

function resolveRpcUrl(cluster: "devnet" | "mainnet-beta" | "localnet"): string {
  if (cluster === "localnet") return "http://127.0.0.1:8899";
  if (cluster === "mainnet-beta") {
    return process.env.SOLANA_RPC_PRIMARY_URL ?? "https://api.mainnet-beta.solana.com";
  }
  return process.env.SOLANA_RPC_PRIMARY_URL ?? "https://api.devnet.solana.com";
}

function statusStringToEnum(s: "Active" | "Paused" | "Completed" | "Cancelled"): OnchainWorkflowStatus {
  if (s === "Active") return OnchainWorkflowStatus.Active;
  if (s === "Paused") return OnchainWorkflowStatus.Paused;
  if (s === "Completed") return OnchainWorkflowStatus.Completed;
  return OnchainWorkflowStatus.Cancelled;
}

/**
 * POST /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/chain
 * Prepares unsigned Anchor Solana transactions for client wallet signing AND
 * records/tracks submitted transaction signatures through CONFIRMED -> FINALIZED.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; workflowId: string }> }
) {
  const { workspaceId, workflowId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");
  const membership = workspaces.find((w) => w.workspace_id === workspaceId);
  if (!membership) return apiError(404, "WORKSPACE_NOT_FOUND", "Workspace not found.");
  if (!["OWNER", "ADMIN", "OPERATOR"].includes(membership.role)) {
    return apiError(403, "FORBIDDEN", "Only workspace operators or admins can sign on-chain actions.");
  }

  const raw = await request.json().catch(() => null);
  const parsed = ChainActionSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Invalid on-chain coordination request.");
  }

  const { data: workflow } = await supabase
    .from("workflows")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .single();
  if (!workflow) return apiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");

  if (parsed.data.action === "confirm") {
    const { data: txRow } = await supabase
      .from("chain_transactions")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("tx_id", parsed.data.txId)
      .single();
    if (!txRow) return apiError(404, "TX_NOT_FOUND", "Pending transaction record not found.");

    const now = new Date().toISOString();
    await supabase
      .from("chain_transactions")
      .update({
        tx_signature: parsed.data.txSignature,
        status: parsed.data.commitmentStatus,
        updated_at: now,
      })
      .eq("tx_id", txRow.tx_id);

    await supabase
      .from("workflow_onchain_records")
      .update({
        sync_status: parsed.data.commitmentStatus,
        last_tx_signature: parsed.data.txSignature,
        updated_at: now,
      })
      .eq("workflow_id", workflowId);

    await supabase.from("audit_logs").insert({
      workspace_id: workspaceId,
      actor_type: "USER",
      actor_id: user.id,
      action: `solana.${txRow.instruction_name}`,
      resource_type: "workflow",
      resource_id: workflowId,
      new_state: {
        tx_signature: parsed.data.txSignature,
        target_pda: txRow.target_pda,
        commitment_status: parsed.data.commitmentStatus,
      },
    });

    return apiJson({
      tx_id: txRow.tx_id,
      tx_signature: parsed.data.txSignature,
      status: parsed.data.commitmentStatus,
    });
  }

  // Prepare unsigned Solana transaction
  let ownerKey: PublicKey;
  try {
    ownerKey = new PublicKey(parsed.data.ownerPubkey);
  } catch {
    return apiError(422, "INVALID_PUBKEY", "Invalid owner Solana public key.");
  }

  const wfIdBytes = uuidToBytes16(workflowId);
  const [workflowPda] = await deriveWorkflowPda(ownerKey, wfIdBytes, DEFAULT_RELAY_PROGRAM_ID);
  const defHashHex = workflow.manifest_sha256;
  if (!defHashHex || defHashHex.length !== 64) {
    return apiError(422, "MISSING_MANIFEST_HASH", "Workflow definition hash must be computed first.");
  }
  const defHashBytes = hexToFixedBytes(defHashHex, 32);

  let targetPda = workflowPda.toBase58();
  let instruction;

  if (parsed.data.instruction === "create_workflow") {
    const built = await buildCreateWorkflowIx({
      owner: ownerKey,
      workflowIdBytes16: wfIdBytes,
      definitionHash32: defHashBytes,
    });
    instruction = built.instruction;
    targetPda = built.workflowPda.toBase58();

    await supabase.from("workflow_onchain_records").upsert(
      {
        workflow_id: workflowId,
        workspace_id: workspaceId,
        program_id: DEFAULT_RELAY_PROGRAM_ID.toBase58(),
        cluster: parsed.data.cluster,
        onchain_pda: targetPda,
        owner_pubkey: ownerKey.toBase58(),
        definition_version: workflow.definition_version,
        definition_hash: defHashHex,
        onchain_status: onchainStatusLabel(
          projectOffchainToOnchainStatus(workflow.status as WorkflowStatus)
        ),
        sync_status: "PENDING",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workflow_id" }
    );
  } else if (parsed.data.instruction === "update_workflow_definition") {
    instruction = buildUpdateWorkflowDefinitionIx({
      owner: ownerKey,
      workflowPda,
      newDefinitionHash32: defHashBytes,
    });
  } else if (parsed.data.instruction === "set_workflow_status") {
    const statusEnum = parsed.data.targetStatus
      ? statusStringToEnum(parsed.data.targetStatus)
      : projectOffchainToOnchainStatus(workflow.status as WorkflowStatus);
    instruction = buildSetWorkflowStatusIx({
      owner: ownerKey,
      workflowPda,
      newStatus: statusEnum,
    });
  } else {
    if (!parsed.data.executorPubkey) {
      return apiError(422, "EXECUTOR_PUBKEY_REQUIRED", "Provide executorPubkey for permission actions.");
    }
    let execKey: PublicKey;
    try {
      execKey = new PublicKey(parsed.data.executorPubkey);
    } catch {
      return apiError(422, "INVALID_PUBKEY", "Invalid executor Solana public key.");
    }
    const [permPda] = await deriveExecutorPermissionPda(workflowPda, execKey);
    targetPda = permPda.toBase58();

    if (parsed.data.instruction === "authorize_executor") {
      instruction = (
        await buildAuthorizeExecutorIx({
          owner: ownerKey,
          workflowPda,
          executor: execKey,
        })
      ).instruction;
    } else {
      instruction = await buildSetExecutorActiveIx({
        owner: ownerKey,
        workflowPda,
        executor: execKey,
        isActive: parsed.data.isActive ?? true,
      });
    }

    if (parsed.data.executorId) {
      await supabase.from("workflow_executor_permissions").upsert(
        {
          workspace_id: workspaceId,
          workflow_id: workflowId,
          executor_id: parsed.data.executorId,
          executor_pubkey: execKey.toBase58(),
          permission_pda: targetPda,
          is_active: parsed.data.instruction === "authorize_executor" ? true : (parsed.data.isActive ?? true),
          sync_status: "PENDING",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "workflow_id,executor_id" }
      );
    }
  }

  // Fetch recent blockhash from Devnet/RPC (with graceful deterministic placeholder if RPC unreachable offline)
  let blockhash = "11111111111111111111111111111111" as Blockhash;
  let lastValidBlockHeight = 0;
  let rpcConnected = false;

  try {
    const connection = new Connection(resolveRpcUrl(parsed.data.cluster), "confirmed");
    const latest = await connection.getLatestBlockhash("confirmed");
    blockhash = latest.blockhash as Blockhash;
    lastValidBlockHeight = Number(latest.lastValidBlockHeight);
    rpcConnected = true;
  } catch {
    // RPC unreachable in offline/sandboxed environment; return structured unsigned instruction metadata
  }

  const tx = new Transaction({
    feePayer: ownerKey,
    blockhash,
    lastValidBlockHeight,
  }).add(instruction);

  const unsignedBytes = await tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });

  const { data: txRow } = await supabase
    .from("chain_transactions")
    .insert({
      workspace_id: workspaceId,
      workflow_id: workflowId,
      instruction_name: parsed.data.instruction,
      cluster: parsed.data.cluster,
      target_pda: targetPda,
      recent_blockhash: rpcConnected ? blockhash : null,
      last_valid_block_height: rpcConnected ? lastValidBlockHeight : null,
      status: "PENDING_SIGNATURE",
    })
    .select("tx_id")
    .single();

  return apiJson({
    tx_id: txRow?.tx_id ?? null,
    instruction: parsed.data.instruction,
    program_id: DEFAULT_RELAY_PROGRAM_ID.toBase58(),
    workflow_pda: workflowPda.toBase58(),
    target_pda: targetPda,
    cluster: parsed.data.cluster,
    rpc_connected: rpcConnected,
    unsigned_tx_base64: Buffer.from(unsignedBytes).toString("base64"),
  });
}
