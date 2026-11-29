/**
 * RELAY Coordination Anchor Program Integration Test Suite (Stage 4)
 * Executed via `anchor test` in Linux/WSL2/CI against a live local Solana validator.
 * Covers all positive transitions, permission revocation/reactivation, failure-recovery
 * multi-attempt attestations, and adversarial negative checks.
 */

import * as anchor from "@coral-xyz/anchor";
import { expect } from "chai";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import crypto from "crypto";

function domainSha256(prefix: string, payload: string): number[] {
  const hash = crypto
    .createHash("sha256")
    .update(Buffer.from(prefix, "ascii"))
    .update(Buffer.from([0x00]))
    .update(Buffer.from(payload, "utf8"))
    .digest();
  return Array.from(hash);
}

describe("relay-coordination Anchor Program", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.RelayCoordination as anchor.Program;
  const owner = provider.wallet as anchor.Wallet;
  const attacker = Keypair.generate();
  const executorA = Keypair.generate();
  const executorB = Keypair.generate();

  const workflowId = Array.from(Buffer.from("550e8400e29b41d4a716446655440000", "hex"));
  const hashV1 = domainSha256("RELAY:WORKFLOW:V1", '{"name":"Onboarding","v":1}');
  const hashV2 = domainSha256("RELAY:WORKFLOW:V1", '{"name":"Onboarding","v":2}');
  const taskIdHash = domainSha256("RELAY:TASK:V1", '{"task_id":"t4","workflow_id":"wf1"}');
  const resultHash = domainSha256("RELAY:RESULT:V1", '{"payload":{"ok":true}}');
  const evidenceHash = domainSha256("RELAY:EVIDENCE:V1", '{"gates":["schema"],"outcome":"SUCCESS"}');

  const [workflowPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("workflow"), owner.publicKey.toBuffer(), Buffer.from(workflowId)],
    program.programId
  );
  const [permAPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("executor"), workflowPda.toBuffer(), executorA.publicKey.toBuffer()],
    program.programId
  );
  const [permBPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("executor"), workflowPda.toBuffer(), executorB.publicKey.toBuffer()],
    program.programId
  );

  before(async () => {
    for (const kp of [attacker, executorA, executorB]) {
      const sig = await provider.connection.requestAirdrop(kp.publicKey, 2 * anchor.web3.LAMPORTS_PER_SOL);
      await provider.connection.confirmTransaction(sig, "confirmed");
    }
  });

  it("creates WorkflowAccount PDA in Draft status at version 1 and blocks duplicate creation", async () => {
    await program.methods
      .createWorkflow(workflowId, hashV1)
      .accounts({
        owner: owner.publicKey,
        workflow: workflowPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const acct = await program.account.workflowAccount.fetch(workflowPda);
    expect(acct.owner.toBase58()).to.equal(owner.publicKey.toBase58());
    expect(acct.definitionVersion).to.equal(1);
    expect(acct.status).to.deep.equal({ draft: {} });

    let failed = false;
    try {
      await program.methods
        .createWorkflow(workflowId, hashV1)
        .accounts({
          owner: owner.publicKey,
          workflow: workflowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    } catch {
      failed = true;
    }
    expect(failed).to.equal(true);
  });

  it("updates Draft definition hash & version and rejects non-owner updates", async () => {
    await program.methods
      .updateWorkflowDefinition(hashV2)
      .accounts({ owner: owner.publicKey, workflow: workflowPda })
      .rpc();

    const acct = await program.account.workflowAccount.fetch(workflowPda);
    expect(acct.definitionVersion).to.equal(2);

    let unauthorizedRejected = false;
    try {
      await program.methods
        .updateWorkflowDefinition(hashV1)
        .accounts({ owner: attacker.publicKey, workflow: workflowPda })
        .signers([attacker])
        .rpc();
    } catch {
      unauthorizedRejected = true;
    }
    expect(unauthorizedRejected).to.equal(true);
  });

  it("authorizes executors, enforces failure-recovery reassignment, blocks replays & revocations, and completes", async () => {
    await program.methods
      .authorizeExecutor()
      .accounts({
        owner: owner.publicKey,
        workflow: workflowPda,
        executor: executorA.publicKey,
        executorPermission: permAPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    await program.methods
      .authorizeExecutor()
      .accounts({
        owner: owner.publicKey,
        workflow: workflowPda,
        executor: executorB.publicKey,
        executorPermission: permBPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    await program.methods
      .setWorkflowStatus({ active: {} })
      .accounts({ owner: owner.publicKey, workflow: workflowPda })
      .rpc();

    const attempt1Le = Buffer.alloc(4);
    attempt1Le.writeUInt32LE(1, 0);
    const [att1Pda] = PublicKey.findProgramAddressSync(
      [Buffer.from("attestation"), workflowPda.toBuffer(), Buffer.from(taskIdHash), attempt1Le],
      program.programId
    );

    // Attempt 1 fails on Executor A
    await program.methods
      .recordExecution(taskIdHash, 1, 2, resultHash, evidenceHash, { failure: {} })
      .accounts({
        executor: executorA.publicKey,
        workflow: workflowPda,
        executorPermission: permAPda,
        attestation: att1Pda,
        systemProgram: SystemProgram.programId,
      })
      .signers([executorA])
      .rpc();

    // Replay of attempt 1 rejected
    let replayBlocked = false;
    try {
      await program.methods
        .recordExecution(taskIdHash, 1, 2, resultHash, evidenceHash, { success: {} })
        .accounts({
          executor: executorA.publicKey,
          workflow: workflowPda,
          executorPermission: permAPda,
          attestation: att1Pda,
          systemProgram: SystemProgram.programId,
        })
        .signers([executorA])
        .rpc();
    } catch {
      replayBlocked = true;
    }
    expect(replayBlocked).to.equal(true);

    // Revoke Executor A (retained on-chain) and verify blocked on attempt 2
    await program.methods
      .setExecutorActive(false)
      .accounts({
        owner: owner.publicKey,
        workflow: workflowPda,
        executorPermission: permAPda,
      })
      .rpc();

    const attempt2Le = Buffer.alloc(4);
    attempt2Le.writeUInt32LE(2, 0);
    const [att2Pda] = PublicKey.findProgramAddressSync(
      [Buffer.from("attestation"), workflowPda.toBuffer(), Buffer.from(taskIdHash), attempt2Le],
      program.programId
    );

    let revokedBlocked = false;
    try {
      await program.methods
        .recordExecution(taskIdHash, 2, 2, resultHash, evidenceHash, { success: {} })
        .accounts({
          executor: executorA.publicKey,
          workflow: workflowPda,
          executorPermission: permAPda,
          attestation: att2Pda,
          systemProgram: SystemProgram.programId,
        })
        .signers([executorA])
        .rpc();
    } catch {
      revokedBlocked = true;
    }
    expect(revokedBlocked).to.equal(true);

    // Backup Executor B succeeds on Attempt 2
    await program.methods
      .recordExecution(taskIdHash, 2, 2, resultHash, evidenceHash, { success: {} })
      .accounts({
        executor: executorB.publicKey,
        workflow: workflowPda,
        executorPermission: permBPda,
        attestation: att2Pda,
        systemProgram: SystemProgram.programId,
      })
      .signers([executorB])
      .rpc();

    const att2 = await program.account.executionAttestation.fetch(att2Pda);
    expect(att2.attempt).to.equal(2);
    expect(att2.outcome).to.deep.equal({ success: {} });

    // Reactivate Executor A cleanly, then Complete workflow
    await program.methods
      .setExecutorActive(true)
      .accounts({
        owner: owner.publicKey,
        workflow: workflowPda,
        executorPermission: permAPda,
      })
      .rpc();

    await program.methods
      .setWorkflowStatus({ completed: {} })
      .accounts({ owner: owner.publicKey, workflow: workflowPda })
      .rpc();
  });
});
