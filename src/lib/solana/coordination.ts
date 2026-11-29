import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import type { WorkflowStatus as OffchainWorkflowStatus } from "@/lib/engine/types";

/**
 * Default RELAY Coordination Program ID (Devnet/Localnet — overridable via env).
 * Matches `programs/relay-coordination/src/lib.rs` declare_id!.
 */
export const DEFAULT_RELAY_PROGRAM_ID = new PublicKey(
  (
    process.env.NEXT_PUBLIC_RELAY_SOLANA_PROGRAM_ID ||
    process.env.RELAY_SOLANA_PROGRAM_ID ||
    "Re1ayCoord111111111111111111111111111111111"
  ).trim()
);

export const SEED_WORKFLOW = new TextEncoder().encode("workflow");
export const SEED_EXECUTOR = new TextEncoder().encode("executor");
export const SEED_ATTESTATION = new TextEncoder().encode("attestation");

/** Exact Anchor 0.31 8-byte discriminators: SHA-256("global:<instruction>")[0..8] */
export const ANCHOR_DISCRIMINATORS = {
  create_workflow: Uint8Array.from([177, 9, 149, 151, 154, 59, 130, 191]),
  update_workflow_definition: Uint8Array.from([254, 223, 99, 177, 160, 38, 122, 75]),
  authorize_executor: Uint8Array.from([10, 47, 249, 249, 80, 106, 155, 26]),
  set_executor_active: Uint8Array.from([227, 74, 115, 203, 11, 93, 163, 248]),
  set_workflow_status: Uint8Array.from([102, 196, 49, 158, 147, 68, 5, 0]),
  record_execution: Uint8Array.from([231, 245, 144, 129, 178, 195, 89, 160]),
} as const;

export const ACCOUNT_SIZES = {
  WORKFLOW_ACCOUNT: 110,
  EXECUTOR_PERMISSION: 90,
  EXECUTION_ATTESTATION: 186,
} as const;

export enum OnchainWorkflowStatus {
  Draft = 0,
  Active = 1,
  Paused = 2,
  Completed = 3,
  Cancelled = 4,
}

export enum OnchainExecutionOutcome {
  Success = 0,
  Failure = 1,
}

export function onchainStatusLabel(status: OnchainWorkflowStatus): string {
  switch (status) {
    case OnchainWorkflowStatus.Draft:
      return "Draft";
    case OnchainWorkflowStatus.Active:
      return "Active";
    case OnchainWorkflowStatus.Paused:
      return "Paused";
    case OnchainWorkflowStatus.Completed:
      return "Completed";
    case OnchainWorkflowStatus.Cancelled:
      return "Cancelled";
  }
}

export function projectOffchainToOnchainStatus(
  status: OffchainWorkflowStatus
): OnchainWorkflowStatus {
  switch (status) {
    case "DRAFT":
    case "VALIDATING":
    case "READY":
      return OnchainWorkflowStatus.Draft;
    case "ACTIVE":
    case "RECOVERING":
    case "CANCELLING":
      return OnchainWorkflowStatus.Active;
    case "PAUSED":
      return OnchainWorkflowStatus.Paused;
    case "COMPLETED":
      return OnchainWorkflowStatus.Completed;
    case "CANCELLED":
    case "FAILED":
      return OnchainWorkflowStatus.Cancelled;
  }
}

export function isValidOnchainStatusTransition(
  from: OnchainWorkflowStatus,
  to: OnchainWorkflowStatus
): boolean {
  if (from === OnchainWorkflowStatus.Draft) {
    return to === OnchainWorkflowStatus.Active || to === OnchainWorkflowStatus.Cancelled;
  }
  if (from === OnchainWorkflowStatus.Active) {
    return (
      to === OnchainWorkflowStatus.Paused ||
      to === OnchainWorkflowStatus.Completed ||
      to === OnchainWorkflowStatus.Cancelled
    );
  }
  if (from === OnchainWorkflowStatus.Paused) {
    return to === OnchainWorkflowStatus.Active || to === OnchainWorkflowStatus.Cancelled;
  }
  return false;
}

export function hexToFixedBytes(hex: string, expectedLength: number): Uint8Array {
  const cleaned = hex.trim().toLowerCase().replace(/^0x/, "").replace(/-/g, "");
  if (cleaned.length !== expectedLength * 2 || !/^[0-9a-f]+$/.test(cleaned)) {
    throw new Error(
      `Expected ${expectedLength}-byte hex string, received length ${cleaned.length / 2}.`
    );
  }
  const out = new Uint8Array(expectedLength);
  for (let i = 0; i < expectedLength; i++) {
    out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function u32ToLeBytes(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new Error(`Invalid u32 value: ${value}`);
  }
  const buf = new Uint8Array(4);
  const view = new DataView(buf.buffer);
  view.setUint32(0, value, true);
  return buf;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Validates fixed-width Borsh byte arrays before serializing Solana instruction payloads
 * so malformed inputs fail loudly instead of silently shifting Anchor field offsets.
 */
function assertFixedBytes(bytes: Uint8Array, expectedLength: number, fieldName: string): void {
  if (bytes.length !== expectedLength) {
    throw new Error(`${fieldName} must be exactly ${expectedLength} bytes (received ${bytes.length}).`);
  }
}

// =============================================================================
// Canonical PDA Derivations (Exact match to programs/relay-coordination)
// =============================================================================

export async function deriveWorkflowPda(
  owner: PublicKey,
  workflowIdBytes16: Uint8Array,
  programId: PublicKey = DEFAULT_RELAY_PROGRAM_ID
): Promise<[PublicKey, number]> {
  if (workflowIdBytes16.length !== 16) {
    throw new Error("workflow_id seed must be exactly 16 bytes.");
  }
  return PublicKey.findProgramAddress(
    [SEED_WORKFLOW, owner.toBytes(), workflowIdBytes16],
    programId
  );
}

export async function deriveExecutorPermissionPda(
  workflowPda: PublicKey,
  executor: PublicKey,
  programId: PublicKey = DEFAULT_RELAY_PROGRAM_ID
): Promise<[PublicKey, number]> {
  return PublicKey.findProgramAddress(
    [SEED_EXECUTOR, workflowPda.toBytes(), executor.toBytes()],
    programId
  );
}

export async function deriveExecutionAttestationPda(
  workflowPda: PublicKey,
  taskIdHash32: Uint8Array,
  attempt: number,
  programId: PublicKey = DEFAULT_RELAY_PROGRAM_ID
): Promise<[PublicKey, number]> {
  if (taskIdHash32.length !== 32) {
    throw new Error("task_id_hash seed must be exactly 32 bytes.");
  }
  return PublicKey.findProgramAddress(
    [SEED_ATTESTATION, workflowPda.toBytes(), taskIdHash32, u32ToLeBytes(attempt)],
    programId
  );
}

// =============================================================================
// Anchor Borsh Instruction Builders (All 6 Approved Instructions)
// =============================================================================

export async function buildCreateWorkflowIx(params: {
  owner: PublicKey;
  workflowIdBytes16: Uint8Array;
  definitionHash32: Uint8Array;
  programId?: PublicKey;
}): Promise<{ instruction: TransactionInstruction; workflowPda: PublicKey; bump: number }> {
  assertFixedBytes(params.workflowIdBytes16, 16, "workflowIdBytes16");
  assertFixedBytes(params.definitionHash32, 32, "definitionHash32");
  const programId = params.programId ?? DEFAULT_RELAY_PROGRAM_ID;
  const [workflowPda, bump] = await deriveWorkflowPda(
    params.owner,
    params.workflowIdBytes16,
    programId
  );
  const data = concatBytes(
    ANCHOR_DISCRIMINATORS.create_workflow,
    params.workflowIdBytes16,
    params.definitionHash32
  );

  return {
    workflowPda,
    bump,
    instruction: new TransactionInstruction({
      programId,
      keys: [
        { pubkey: params.owner, isSigner: true, isWritable: true },
        { pubkey: workflowPda, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data,
    }),
  };
}

export function buildUpdateWorkflowDefinitionIx(params: {
  owner: PublicKey;
  workflowPda: PublicKey;
  newDefinitionHash32: Uint8Array;
  programId?: PublicKey;
}): TransactionInstruction {
  assertFixedBytes(params.newDefinitionHash32, 32, "newDefinitionHash32");
  const programId = params.programId ?? DEFAULT_RELAY_PROGRAM_ID;
  const data = concatBytes(
    ANCHOR_DISCRIMINATORS.update_workflow_definition,
    params.newDefinitionHash32
  );
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.owner, isSigner: true, isWritable: false },
      { pubkey: params.workflowPda, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export async function buildAuthorizeExecutorIx(params: {
  owner: PublicKey;
  workflowPda: PublicKey;
  executor: PublicKey;
  programId?: PublicKey;
}): Promise<{ instruction: TransactionInstruction; permissionPda: PublicKey; bump: number }> {
  const programId = params.programId ?? DEFAULT_RELAY_PROGRAM_ID;
  const [permissionPda, bump] = await deriveExecutorPermissionPda(
    params.workflowPda,
    params.executor,
    programId
  );
  return {
    permissionPda,
    bump,
    instruction: new TransactionInstruction({
      programId,
      keys: [
        { pubkey: params.owner, isSigner: true, isWritable: true },
        { pubkey: params.workflowPda, isSigner: false, isWritable: false },
        { pubkey: params.executor, isSigner: false, isWritable: false },
        { pubkey: permissionPda, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data: new Uint8Array(ANCHOR_DISCRIMINATORS.authorize_executor),
    }),
  };
}

export async function buildSetExecutorActiveIx(params: {
  owner: PublicKey;
  workflowPda: PublicKey;
  executor: PublicKey;
  isActive: boolean;
  programId?: PublicKey;
}): Promise<TransactionInstruction> {
  const programId = params.programId ?? DEFAULT_RELAY_PROGRAM_ID;
  const [permissionPda] = await deriveExecutorPermissionPda(
    params.workflowPda,
    params.executor,
    programId
  );
  const data = concatBytes(
    ANCHOR_DISCRIMINATORS.set_executor_active,
    Uint8Array.from([params.isActive ? 1 : 0])
  );
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.owner, isSigner: true, isWritable: false },
      { pubkey: params.workflowPda, isSigner: false, isWritable: false },
      { pubkey: permissionPda, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export function buildSetWorkflowStatusIx(params: {
  owner: PublicKey;
  workflowPda: PublicKey;
  newStatus: OnchainWorkflowStatus;
  programId?: PublicKey;
}): TransactionInstruction {
  const programId = params.programId ?? DEFAULT_RELAY_PROGRAM_ID;
  const data = concatBytes(
    ANCHOR_DISCRIMINATORS.set_workflow_status,
    Uint8Array.from([params.newStatus])
  );
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.owner, isSigner: true, isWritable: false },
      { pubkey: params.workflowPda, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export async function buildRecordExecutionIx(params: {
  executor: PublicKey;
  workflowPda: PublicKey;
  taskIdHash32: Uint8Array;
  attempt: number;
  definitionVersion: number;
  resultHash32: Uint8Array;
  evidenceHash32: Uint8Array;
  outcome: OnchainExecutionOutcome;
  programId?: PublicKey;
}): Promise<{ instruction: TransactionInstruction; attestationPda: PublicKey; bump: number }> {
  assertFixedBytes(params.taskIdHash32, 32, "taskIdHash32");
  assertFixedBytes(params.resultHash32, 32, "resultHash32");
  assertFixedBytes(params.evidenceHash32, 32, "evidenceHash32");
  const programId = params.programId ?? DEFAULT_RELAY_PROGRAM_ID;
  const [permissionPda] = await deriveExecutorPermissionPda(
    params.workflowPda,
    params.executor,
    programId
  );
  const [attestationPda, bump] = await deriveExecutionAttestationPda(
    params.workflowPda,
    params.taskIdHash32,
    params.attempt,
    programId
  );

  const data = concatBytes(
    ANCHOR_DISCRIMINATORS.record_execution,
    params.taskIdHash32,
    u32ToLeBytes(params.attempt),
    u32ToLeBytes(params.definitionVersion),
    params.resultHash32,
    params.evidenceHash32,
    Uint8Array.from([params.outcome])
  );

  return {
    attestationPda,
    bump,
    instruction: new TransactionInstruction({
      programId,
      keys: [
        { pubkey: params.executor, isSigner: true, isWritable: true },
        { pubkey: params.workflowPda, isSigner: false, isWritable: false },
        { pubkey: permissionPda, isSigner: false, isWritable: false },
        { pubkey: attestationPda, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data,
    }),
  };
}

// =============================================================================
// Deterministic Contract Invariant Mirror (for fast local Vitest verification)
// =============================================================================

export class RelayProgramRuleError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = "RelayProgramRuleError";
  }
}

export interface SimulatedWorkflowAccount {
  pda: string;
  owner: string;
  workflowIdHex: string;
  definitionHashHex: string;
  definitionVersion: number;
  status: OnchainWorkflowStatus;
  createdAt: number;
  updatedAt: number;
  bump: number;
}

export interface SimulatedExecutorPermission {
  pda: string;
  workflowPda: string;
  executor: string;
  isActive: boolean;
  authorizedAt: number;
  revokedAt: number;
  bump: number;
}

export interface SimulatedExecutionAttestation {
  pda: string;
  workflowPda: string;
  taskIdHashHex: string;
  attempt: number;
  executor: string;
  definitionVersion: number;
  resultHashHex: string;
  evidenceHashHex: string;
  outcome: OnchainExecutionOutcome;
  recordedAt: number;
  bump: number;
}

function isAllZero(bytes: Uint8Array): boolean {
  return bytes.every((b) => b === 0);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Deterministic in-memory mirror of `programs/relay-coordination` enforcing identical PDA seeds,
 * owner/executor checks, status transition matrix, and attestation immutability for unit testing.
 */
export class RelayContractSimulator {
  readonly workflows = new Map<string, SimulatedWorkflowAccount>();
  readonly permissions = new Map<string, SimulatedExecutorPermission>();
  readonly attestations = new Map<string, SimulatedExecutionAttestation>();

  constructor(private readonly programId: PublicKey = DEFAULT_RELAY_PROGRAM_ID) {}

  async createWorkflow(
    owner: PublicKey,
    workflowIdBytes16: Uint8Array,
    definitionHash32: Uint8Array,
    nowSec = Math.floor(Date.now() / 1000)
  ): Promise<SimulatedWorkflowAccount> {
    assertFixedBytes(workflowIdBytes16, 16, "workflowIdBytes16");
    assertFixedBytes(definitionHash32, 32, "definitionHash32");
    if (isAllZero(workflowIdBytes16)) {
      throw new RelayProgramRuleError(
        "ZeroWorkflowIdNotAllowed",
        "workflow_id cannot be all zeroes."
      );
    }
    if (isAllZero(definitionHash32)) {
      throw new RelayProgramRuleError("ZeroHashNotAllowed", "definition_hash cannot be all zeroes.");
    }
    const [pda, bump] = await deriveWorkflowPda(owner, workflowIdBytes16, this.programId);
    const key = pda.toBase58();
    if (this.workflows.has(key)) {
      throw new RelayProgramRuleError("AccountAlreadyInUse", "WorkflowAccount PDA already exists.");
    }
    const account: SimulatedWorkflowAccount = {
      pda: key,
      owner: owner.toBase58(),
      workflowIdHex: bytesToHex(workflowIdBytes16),
      definitionHashHex: bytesToHex(definitionHash32),
      definitionVersion: 1,
      status: OnchainWorkflowStatus.Draft,
      createdAt: nowSec,
      updatedAt: nowSec,
      bump,
    };
    this.workflows.set(key, account);
    return account;
  }

  updateWorkflowDefinition(
    signer: PublicKey,
    workflowPda: PublicKey,
    newDefinitionHash32: Uint8Array,
    nowSec = Math.floor(Date.now() / 1000)
  ): SimulatedWorkflowAccount {
    if (isAllZero(newDefinitionHash32)) {
      throw new RelayProgramRuleError("ZeroHashNotAllowed", "new_definition_hash cannot be zero.");
    }
    const wf = this.workflows.get(workflowPda.toBase58());
    if (!wf) throw new RelayProgramRuleError("AccountNotInitialized", "Workflow not found.");
    if (wf.owner !== signer.toBase58()) {
      throw new RelayProgramRuleError("UnauthorizedOwner", "Only workflow owner may update definition.");
    }
    if (wf.status !== OnchainWorkflowStatus.Draft) {
      throw new RelayProgramRuleError("WorkflowNotDraft", "Definition updates require Draft status.");
    }
    wf.definitionHashHex = bytesToHex(newDefinitionHash32);
    wf.definitionVersion += 1;
    wf.updatedAt = nowSec;
    return wf;
  }

  async authorizeExecutor(
    signer: PublicKey,
    workflowPda: PublicKey,
    executor: PublicKey,
    nowSec = Math.floor(Date.now() / 1000)
  ): Promise<SimulatedExecutorPermission> {
    if (executor.equals(PublicKey.default)) {
      throw new RelayProgramRuleError(
        "InvalidExecutorPubkey",
        "Executor public key cannot be the default/zero public key."
      );
    }
    const wf = this.workflows.get(workflowPda.toBase58());
    if (!wf) throw new RelayProgramRuleError("AccountNotInitialized", "Workflow not found.");
    if (wf.owner !== signer.toBase58()) {
      throw new RelayProgramRuleError("UnauthorizedOwner", "Only owner may authorize executors.");
    }
    if (
      wf.status === OnchainWorkflowStatus.Completed ||
      wf.status === OnchainWorkflowStatus.Cancelled
    ) {
      throw new RelayProgramRuleError("WorkflowTerminal", "Workflow is terminal.");
    }
    const [permPda, bump] = await deriveExecutorPermissionPda(workflowPda, executor, this.programId);
    const key = permPda.toBase58();
    if (this.permissions.has(key)) {
      throw new RelayProgramRuleError("AccountAlreadyInUse", "Permission PDA already exists.");
    }
    const perm: SimulatedExecutorPermission = {
      pda: key,
      workflowPda: workflowPda.toBase58(),
      executor: executor.toBase58(),
      isActive: true,
      authorizedAt: nowSec,
      revokedAt: 0,
      bump,
    };
    this.permissions.set(key, perm);
    return perm;
  }

  setExecutorActive(
    signer: PublicKey,
    workflowPda: PublicKey,
    permissionPda: PublicKey,
    isActive: boolean,
    nowSec = Math.floor(Date.now() / 1000)
  ): SimulatedExecutorPermission {
    const wf = this.workflows.get(workflowPda.toBase58());
    if (!wf) throw new RelayProgramRuleError("AccountNotInitialized", "Workflow not found.");
    if (wf.owner !== signer.toBase58()) {
      throw new RelayProgramRuleError("UnauthorizedOwner", "Only owner may toggle executor state.");
    }
    if (
      wf.status === OnchainWorkflowStatus.Completed ||
      wf.status === OnchainWorkflowStatus.Cancelled
    ) {
      throw new RelayProgramRuleError("WorkflowTerminal", "Workflow is terminal.");
    }
    const perm = this.permissions.get(permissionPda.toBase58());
    if (!perm) throw new RelayProgramRuleError("AccountNotInitialized", "Permission not found.");
    if (perm.workflowPda !== workflowPda.toBase58()) {
      throw new RelayProgramRuleError(
        "PermissionWorkflowMismatch",
        "Permission does not belong to target workflow."
      );
    }
    perm.isActive = isActive;
    if (isActive) {
      perm.authorizedAt = nowSec;
      perm.revokedAt = 0;
    } else {
      perm.revokedAt = nowSec;
    }
    return perm;
  }

  setWorkflowStatus(
    signer: PublicKey,
    workflowPda: PublicKey,
    newStatus: OnchainWorkflowStatus,
    nowSec = Math.floor(Date.now() / 1000)
  ): SimulatedWorkflowAccount {
    const wf = this.workflows.get(workflowPda.toBase58());
    if (!wf) throw new RelayProgramRuleError("AccountNotInitialized", "Workflow not found.");
    if (wf.owner !== signer.toBase58()) {
      throw new RelayProgramRuleError("UnauthorizedOwner", "Only owner may update status.");
    }
    if (
      wf.status === OnchainWorkflowStatus.Completed ||
      wf.status === OnchainWorkflowStatus.Cancelled
    ) {
      throw new RelayProgramRuleError("WorkflowTerminal", "Workflow is terminal.");
    }
    if (!isValidOnchainStatusTransition(wf.status, newStatus)) {
      throw new RelayProgramRuleError(
        "InvalidStatusTransition",
        `Invalid transition ${onchainStatusLabel(wf.status)} -> ${onchainStatusLabel(newStatus)}.`
      );
    }
    wf.status = newStatus;
    wf.updatedAt = nowSec;
    return wf;
  }

  async recordExecution(params: {
    executor: PublicKey;
    workflowPda: PublicKey;
    permissionPda: PublicKey;
    taskIdHash32: Uint8Array;
    attempt: number;
    definitionVersion: number;
    resultHash32: Uint8Array;
    evidenceHash32: Uint8Array;
    outcome: OnchainExecutionOutcome;
    nowSec?: number;
  }): Promise<SimulatedExecutionAttestation> {
    if (params.attempt < 1) {
      throw new RelayProgramRuleError("InvalidAttemptNumber", "Attempt must be >= 1.");
    }
    if (
      isAllZero(params.taskIdHash32) ||
      isAllZero(params.resultHash32) ||
      isAllZero(params.evidenceHash32)
    ) {
      throw new RelayProgramRuleError("ZeroHashNotAllowed", "Commitment hashes cannot be zero.");
    }
    const wf = this.workflows.get(params.workflowPda.toBase58());
    if (!wf) throw new RelayProgramRuleError("AccountNotInitialized", "Workflow not found.");
    if (wf.status !== OnchainWorkflowStatus.Active) {
      throw new RelayProgramRuleError("WorkflowNotActive", "Workflow must be Active.");
    }
    const perm = this.permissions.get(params.permissionPda.toBase58());
    if (!perm) throw new RelayProgramRuleError("UnauthorizedExecutor", "Permission missing.");
    if (perm.workflowPda !== params.workflowPda.toBase58()) {
      throw new RelayProgramRuleError(
        "PermissionWorkflowMismatch",
        "Cross-workflow permission rejected."
      );
    }
    if (perm.executor !== params.executor.toBase58()) {
      throw new RelayProgramRuleError("UnauthorizedExecutor", "Signer mismatch.");
    }
    if (!perm.isActive) {
      throw new RelayProgramRuleError("ExecutorNotActive", "Executor permission is revoked.");
    }
    if (params.definitionVersion !== wf.definitionVersion) {
      throw new RelayProgramRuleError(
        "DefinitionVersionMismatch",
        "definition_version does not match current WorkflowAccount."
      );
    }

    const [attPda, bump] = await deriveExecutionAttestationPda(
      params.workflowPda,
      params.taskIdHash32,
      params.attempt,
      this.programId
    );
    const key = attPda.toBase58();
    if (this.attestations.has(key)) {
      throw new RelayProgramRuleError(
        "AccountAlreadyInUse",
        "ExecutionAttestation PDA already exists (immutable)."
      );
    }

    const att: SimulatedExecutionAttestation = {
      pda: key,
      workflowPda: params.workflowPda.toBase58(),
      taskIdHashHex: bytesToHex(params.taskIdHash32),
      attempt: params.attempt,
      executor: params.executor.toBase58(),
      definitionVersion: params.definitionVersion,
      resultHashHex: bytesToHex(params.resultHash32),
      evidenceHashHex: bytesToHex(params.evidenceHash32),
      outcome: params.outcome,
      recordedAt: params.nowSec ?? Math.floor(Date.now() / 1000),
      bump,
    };
    this.attestations.set(key, att);
    return att;
  }
}
