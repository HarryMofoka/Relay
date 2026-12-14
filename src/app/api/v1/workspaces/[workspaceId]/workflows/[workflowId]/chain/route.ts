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
    "record_execution",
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
  txSignature: z.string().trim().min(64).max(128),
  commitmentStatus: z.enum(["SUBMITTED", "CONFIRMED", "FINALIZED", "FAILED"]).default("SUBMITTED"),
});

const ChainActionSchema = z.discriminatedUnion("action", [PrepareTxSchema, ConfirmTxSchema]);

function resolveRpcUrl(cluster: "devnet" | "mainnet-beta" | "localnet"): string | null {
  if (cluster === "localnet") {
    // Disallow server-side loopback probes in production environments
    if (process.env.NODE_ENV === "production") return null;
    return "http://127.0.0.1:8899";
  }
  if (cluster === "mainnet-beta") {
    return (
      process.env.SOLANA_MAINNET_RPC_URL?.trim() ||
      "https://api.mainnet-beta.solana.com"
    );
  }
  return (
    process.env.SOLANA_DEVNET_RPC_URL?.trim() ||
    process.env.SOLANA_RPC_PRIMARY_URL?.trim() ||
    "https://api.devnet.solana.com"
  );
}

function statusStringToEnum(
  s: "Active" | "Paused" | "Completed" | "Cancelled"
): OnchainWorkflowStatus {
  if (s === "Active") return OnchainWorkflowStatus.Active;
  if (s === "Paused") return OnchainWorkflowStatus.Paused;
  if (s === "Completed") return OnchainWorkflowStatus.Completed;
  return OnchainWorkflowStatus.Cancelled;
}

/**
 * POST /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/chain
 * - `prepare`: verifies caller owns `ownerPubkey` via `user_wallets`, builds unsigned Anchor tx
 *   against live Solana RPC blockhash (never persists fake blockhashes).
 * - `confirm`: verifies `txSignature` directly against Solana RPC before marking CONFIRMED/FINALIZED.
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
    // Strictly scope tx lookup to BOTH workspace_id AND workflow_id (prevents cross-workflow corruption)
    const { data: txRow } = await supabase
      .from("chain_transactions")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .eq("tx_id", parsed.data.txId)
      .single();
    if (!txRow) return apiError(404, "TX_NOT_FOUND", "Pending transaction record not found.");

    const rpcUrl = resolveRpcUrl(txRow.cluster as "devnet" | "mainnet-beta" | "localnet");
    let verifiedStatus: "SUBMITTED" | "CONFIRMED" | "FINALIZED" | "FAILED" = parsed.data.commitmentStatus;

    // Never trust client-claimed CONFIRMED / FINALIZED without verifying against Solana RPC
    if (parsed.data.commitmentStatus !== "FAILED") {
      if (!rpcUrl) {
        return apiError(503, "RPC_UNAVAILABLE", "Configured Solana cluster RPC is not allowed here.");
      }
      try {
        const connection = new Connection(rpcUrl, "confirmed");
        const statusResp = await connection.getSignatureStatuses([parsed.data.txSignature], {
          searchTransactionHistory: true,
        });
        const info = statusResp.value?.[0] ?? null;
        if (!info) {
          return apiError(
            422,
            "TX_NOT_FOUND_ONCHAIN",
            "Transaction signature was not found on Solana RPC. Wait for propagation and retry."
          );
        }
        if (info.err) {
          verifiedStatus = "FAILED";
        } else if (info.confirmationStatus === "finalized") {
          verifiedStatus = "FINALIZED";
        } else if (info.confirmationStatus === "confirmed") {
          verifiedStatus = "CONFIRMED";
        } else {
          verifiedStatus = "SUBMITTED";
        }
      } catch {
        return apiError(
          503,
          "RPC_VERIFICATION_FAILED",
          "Unable to verify transaction finality against Solana RPC."
        );
      }
    }

    const now = new Date().toISOString();
    await supabase
      .from("chain_transactions")
      .update({
        tx_signature: parsed.data.txSignature,
        status: verifiedStatus,
        updated_at: now,
      })
      .eq("tx_id", txRow.tx_id);

    if (txRow.instruction_name === "authorize_executor" || txRow.instruction_name === "set_executor_active") {
      await supabase
        .from("workflow_executor_permissions")
        .update({
          sync_status: verifiedStatus,
          last_tx_signature: parsed.data.txSignature,
          updated_at: now,
        })
        .eq("workspace_id", workspaceId)
        .eq("workflow_id", workflowId)
        .eq("permission_pda", txRow.target_pda);
    } else {
      await supabase
        .from("workflow_onchain_records")
        .update({
          sync_status: verifiedStatus,
          last_tx_signature: parsed.data.txSignature,
          updated_at: now,
        })
        .eq("workspace_id", workspaceId)
        .eq("workflow_id", workflowId);
    }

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
        commitment_status: verifiedStatus,
      },
    });

    return apiJson({
      tx_id: txRow.tx_id,
      tx_signature: parsed.data.txSignature,
      status: verifiedStatus,
    });
  }

  // Prepare unsigned Solana transaction
  let ownerKey: PublicKey;
  try {
    ownerKey = new PublicKey(parsed.data.ownerPubkey);
  } catch {
    return apiError(422, "INVALID_PUBKEY", "Invalid owner Solana public key.");
  }

  // Verify the caller owns `ownerPubkey` via their SIWS-linked `user_wallets`
  const { data: linkedWallet } = await supabase
    .from("user_wallets")
    .select("wallet_id")
    .eq("user_id", user.id)
    .eq("solana_pubkey", ownerKey.toBase58())
    .maybeSingle();

  if (!linkedWallet) {
    return apiError(
      403,
      "WALLET_NOT_VERIFIED",
      "Verify ownership of this signing key in Settings before preparing on-chain transactions."
    );
  }

  const rpcUrl = resolveRpcUrl(parsed.data.cluster);
  if (!rpcUrl) {
    return apiError(422, "UNSUPPORTED_CLUSTER", "Localnet RPC is disabled in production.");
  }

  const wfIdBytes = uuidToBytes16(workflowId);
  const [workflowPda] = await deriveWorkflowPda(ownerKey, wfIdBytes, DEFAULT_RELAY_PROGRAM_ID);
  const defHashHex = workflow.manifest_sha256;
  if (!defHashHex || defHashHex.length !== 64) {
    return apiError(
      422,
      "MISSING_MANIFEST_HASH",
      "Workflow definition hash must be computed first."
    );
  }
  const defHashBytes = hexToFixedBytes(defHashHex, 32);

  let targetPda = workflowPda.toBase58();
  let instruction;

  if (parsed.data.instruction === "create_workflow") {
    // Refuse overwriting an already confirmed/finalized on-chain workflow record
    const { data: existingOnchain } = await supabase
      .from("workflow_onchain_records")
      .select("sync_status, owner_pubkey")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .maybeSingle();

    if (
      existingOnchain &&
      ["CONFIRMED", "FINALIZED"].includes(existingOnchain.sync_status)
    ) {
      return apiError(
        409,
        "WORKFLOW_ALREADY_ONCHAIN",
        "This workflow already has a confirmed on-chain coordination account."
      );
    }

    const built = await buildCreateWorkflowIx({
      owner: ownerKey,
      workflowIdBytes16: wfIdBytes,
      definitionHash32: defHashBytes,
    });
    instruction = built.instruction;
    targetPda = built.workflowPda.toBase58();

    // Match Anchor `create_workflow` exact initial state: definition_version = 1, status = Draft
    await supabase.from("workflow_onchain_records").upsert(
      {
        workflow_id: workflowId,
        workspace_id: workspaceId,
        program_id: DEFAULT_RELAY_PROGRAM_ID.toBase58(),
        cluster: parsed.data.cluster,
        onchain_pda: targetPda,
        owner_pubkey: ownerKey.toBase58(),
        definition_version: 1,
        definition_hash: defHashHex,
        onchain_status: onchainStatusLabel(OnchainWorkflowStatus.Draft),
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
    if (statusEnum === OnchainWorkflowStatus.Draft) {
      return apiError(
        422,
        "INVALID_TARGET_STATUS",
        "On-chain workflow status cannot transition back to Draft; specify Active, Paused, Completed, or Cancelled."
      );
    }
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

    // Verify executorId belongs to this workspace before linking permission projection (INV-008)
    if (parsed.data.executorId) {
      const { data: wsExec } = await supabase
        .from("executors")
        .select("executor_id")
        .eq("workspace_id", workspaceId)
        .eq("executor_id", parsed.data.executorId)
        .maybeSingle();
      if (!wsExec) {
        return apiError(404, "EXECUTOR_NOT_FOUND", "Specified executor does not belong to this workspace.");
      }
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
          is_active:
            parsed.data.instruction === "authorize_executor"
              ? true
              : (parsed.data.isActive ?? true),
          sync_status: "PENDING",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "workflow_id,executor_id" }
      );
    }
  }

  // Require live recent blockhash from Solana RPC (never persist bogus zeroed blockhashes)
  let blockhash: Blockhash;
  let lastValidBlockHeight: number;
  try {
    const connection = new Connection(rpcUrl, "confirmed");
    const latest = await connection.getLatestBlockhash("confirmed");
    blockhash = latest.blockhash as Blockhash;
    lastValidBlockHeight = Number(latest.lastValidBlockHeight);
  } catch {
    return apiError(
      503,
      "RPC_UNAVAILABLE",
      `Could not fetch a recent blockhash from Solana ${parsed.data.cluster} RPC. Retry when connected.`
    );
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

  const { data: txRow, error: txErr } = await supabase
    .from("chain_transactions")
    .insert({
      workspace_id: workspaceId,
      workflow_id: workflowId,
      instruction_name: parsed.data.instruction,
      cluster: parsed.data.cluster,
      target_pda: targetPda,
      recent_blockhash: blockhash,
      last_valid_block_height: lastValidBlockHeight,
      status: "PENDING_SIGNATURE",
    })
    .select("tx_id")
    .single();

  if (txErr || !txRow) {
    return apiError(500, "TX_RECORD_FAILED", "Could not persist pending Solana transaction.");
  }

  return apiJson({
    tx_id: txRow.tx_id,
    instruction: parsed.data.instruction,
    program_id: DEFAULT_RELAY_PROGRAM_ID.toBase58(),
    workflow_pda: workflowPda.toBase58(),
    target_pda: targetPda,
    cluster: parsed.data.cluster,
    rpc_connected: true,
    unsigned_tx_base64: Buffer.from(unsignedBytes).toString("base64"),
  });
}
