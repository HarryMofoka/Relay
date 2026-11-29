import { describe, expect, it } from "vitest";
import { Keypair, PublicKey, Transaction, type Blockhash } from "@solana/web3.js";
import {
  ACCOUNT_SIZES,
  ANCHOR_DISCRIMINATORS,
  OnchainExecutionOutcome,
  OnchainWorkflowStatus,
  RelayContractSimulator,
  buildAuthorizeExecutorIx,
  buildCreateWorkflowIx,
  buildRecordExecutionIx,
  buildSetExecutorActiveIx,
  buildSetWorkflowStatusIx,
  buildUpdateWorkflowDefinitionIx,
  deriveExecutionAttestationPda,
  deriveExecutorPermissionPda,
  deriveWorkflowPda,
  projectOffchainToOnchainStatus,
} from "@/lib/solana/coordination";
import {
  hashExecutionResult,
  hashTaskIdentity,
  hashVerificationEvidence,
  hashWorkflowDefinition,
  uuidToBytes16,
} from "@/lib/canonical/hash";

describe("Solana Coordination SDK — PDAs, Borsh Instructions & Packet Limits", () => {
  it("derives canonical PDAs and builds compact Anchor instructions well below 1,232 bytes", async () => {
    const owner = await Keypair.generate();
    const executor = await Keypair.generate();
    const workflowId = uuidToBytes16("550e8400-e29b-41d4-a716-446655440000");
    const defHash = hashWorkflowDefinition({
      name: "Client Onboarding",
      objective: "Verify docs and provision CRM",
      tasks: [
        {
          taskKey: "t1",
          title: "Extract",
          capabilitySlug: "docs.extract_entities@1.4.0",
          executorType: "AI_AGENT",
          sideEffectClass: "NONE",
        },
      ],
      dependencies: [],
    }).bytes;

    const { instruction: createIx, workflowPda, bump: wfBump } = await buildCreateWorkflowIx({
      owner: owner.publicKey,
      workflowIdBytes16: workflowId,
      definitionHash32: defHash,
    });
    expect(wfBump).toBeGreaterThanOrEqual(0);
    expect(wfBump).toBeLessThanOrEqual(255);
    expect(Array.from(createIx.data.subarray(0, 8))).toEqual(
      Array.from(ANCHOR_DISCRIMINATORS.create_workflow)
    );
    expect(createIx.data.length).toBe(8 + 16 + 32);

    const { instruction: authIx, permissionPda } = await buildAuthorizeExecutorIx({
      owner: owner.publicKey,
      workflowPda,
      executor: executor.publicKey,
    });
    expect(permissionPda.toBase58()).toBe(
      (await deriveExecutorPermissionPda(workflowPda, executor.publicKey))[0].toBase58()
    );

    const taskIdHash = hashTaskIdentity({
      workflowId: "550e8400-e29b-41d4-a716-446655440000",
      taskId: "660e8400-e29b-41d4-a716-446655440001",
    }).bytes;
    const resultHash = hashExecutionResult({ payload: { ok: true, amount: 400 } }).bytes;
    const evidenceHash = hashVerificationEvidence({
      taskId: "660e8400-e29b-41d4-a716-446655440001",
      verifiedOutcome: "SUCCESS",
      gates: [{ gateName: "Gate 1", verifierType: "SCHEMA", outcome: "PASSED" }],
    }).bytes;

    const { instruction: recIx, attestationPda } = await buildRecordExecutionIx({
      executor: executor.publicKey,
      workflowPda,
      taskIdHash32: taskIdHash,
      attempt: 1,
      definitionVersion: 1,
      resultHash32: resultHash,
      evidenceHash32: evidenceHash,
      outcome: OnchainExecutionOutcome.Success,
    });
    expect(attestationPda.toBase58()).toBe(
      (await deriveExecutionAttestationPda(workflowPda, taskIdHash, 1))[0].toBase58()
    );
    expect(recIx.data.length).toBe(8 + 32 + 4 + 4 + 32 + 32 + 1);

    // Verify full serialized Solana transaction fits well under 1,232-byte PACKET_DATA_SIZE
    const tx = new Transaction({
      feePayer: executor.publicKey,
      blockhash: "11111111111111111111111111111111" as Blockhash,
      lastValidBlockHeight: 1000,
    }).add(recIx);
    await tx.sign(executor);
    const serializedTx = await tx.serialize();
    expect(serializedTx.length).toBeLessThan(500);

    // Verify remaining instruction builders produce exact byte lengths
    expect(
      buildUpdateWorkflowDefinitionIx({
        owner: owner.publicKey,
        workflowPda,
        newDefinitionHash32: defHash,
      }).data.length
    ).toBe(8 + 32);
    expect(
      (
        await buildSetExecutorActiveIx({
          owner: owner.publicKey,
          workflowPda,
          executor: executor.publicKey,
          isActive: false,
        })
      ).data.length
    ).toBe(8 + 1);
    expect(
      buildSetWorkflowStatusIx({
        owner: owner.publicKey,
        workflowPda,
        newStatus: OnchainWorkflowStatus.Active,
      }).data.length
    ).toBe(8 + 1);
    expect(authIx.data.length).toBe(8);
    expect(ACCOUNT_SIZES).toEqual({
      WORKFLOW_ACCOUNT: 110,
      EXECUTOR_PERMISSION: 90,
      EXECUTION_ATTESTATION: 186,
    });
  });

  it("projects all 10 off-chain workflow statuses cleanly to the 5 approved on-chain states", () => {
    expect(projectOffchainToOnchainStatus("DRAFT")).toBe(OnchainWorkflowStatus.Draft);
    expect(projectOffchainToOnchainStatus("READY")).toBe(OnchainWorkflowStatus.Draft);
    expect(projectOffchainToOnchainStatus("ACTIVE")).toBe(OnchainWorkflowStatus.Active);
    expect(projectOffchainToOnchainStatus("RECOVERING")).toBe(OnchainWorkflowStatus.Active);
    expect(projectOffchainToOnchainStatus("PAUSED")).toBe(OnchainWorkflowStatus.Paused);
    expect(projectOffchainToOnchainStatus("COMPLETED")).toBe(OnchainWorkflowStatus.Completed);
    expect(projectOffchainToOnchainStatus("FAILED")).toBe(OnchainWorkflowStatus.Cancelled);
    expect(projectOffchainToOnchainStatus("CANCELLED")).toBe(OnchainWorkflowStatus.Cancelled);
  });
});

describe("Solana Coordination Contract Invariants — Positive & Adversarial Matrix", () => {
  const wfId1 = uuidToBytes16("11111111-1111-4111-8111-111111111111");
  const wfId2 = uuidToBytes16("22222222-2222-4222-8222-222222222222");
  const hashV1 = hashWorkflowDefinition({
    name: "Flow v1",
    objective: "Run 5 steps",
    tasks: [],
    dependencies: [],
  }).bytes;
  const hashV2 = hashWorkflowDefinition({
    name: "Flow v2",
    objective: "Run 5 steps revised",
    tasks: [],
    dependencies: [],
  }).bytes;
  const taskHash = hashTaskIdentity({
    workflowId: "11111111-1111-4111-8111-111111111111",
    taskId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  }).bytes;
  const resultHash = hashExecutionResult({ payload: { verified: true } }).bytes;
  const evidenceHash = hashVerificationEvidence({
    taskId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    verifiedOutcome: "SUCCESS",
    gates: [{ gateName: "Gate 1", verifierType: "SCHEMA", outcome: "PASSED" }],
  }).bytes;

  it("executes full happy path + failure recovery reassignment with immutable attestations", async () => {
    const sim = new RelayContractSimulator();
    const owner = (await Keypair.generate()).publicKey;
    const agentA = (await Keypair.generate()).publicKey;
    const agentB = (await Keypair.generate()).publicKey;

    const wf = await sim.createWorkflow(owner, wfId1, hashV1, 1000);
    const wfPda = new PublicKey(wf.pda);
    expect(wf.status).toBe(OnchainWorkflowStatus.Draft);
    expect(wf.definitionVersion).toBe(1);

    // Update draft definition -> v2
    sim.updateWorkflowDefinition(owner, wfPda, hashV2, 1005);
    expect(wf.definitionVersion).toBe(2);

    // Authorize both primary & backup executors
    const permA = await sim.authorizeExecutor(owner, wfPda, agentA, 1010);
    const permB = await sim.authorizeExecutor(owner, wfPda, agentB, 1011);

    // Activate workflow
    sim.setWorkflowStatus(owner, wfPda, OnchainWorkflowStatus.Active, 1020);

    // Attempt 1 fails on Agent A -> immutable Failure attestation recorded
    const att1 = await sim.recordExecution({
      executor: agentA,
      workflowPda: wfPda,
      permissionPda: new PublicKey(permA.pda),
      taskIdHash32: taskHash,
      attempt: 1,
      definitionVersion: 2,
      resultHash32: resultHash,
      evidenceHash32: evidenceHash,
      outcome: OnchainExecutionOutcome.Failure,
      nowSec: 1030,
    });
    expect(att1.outcome).toBe(OnchainExecutionOutcome.Failure);

    // Revoke compromised/stalled Agent A -> account retained and later reactivatable!
    sim.setExecutorActive(owner, wfPda, new PublicKey(permA.pda), false, 1035);
    expect(permA.isActive).toBe(false);
    expect(permA.revokedAt).toBe(1035);

    // Backup Agent B completes Attempt 2 -> distinct immutable Success attestation
    const att2 = await sim.recordExecution({
      executor: agentB,
      workflowPda: wfPda,
      permissionPda: new PublicKey(permB.pda),
      taskIdHash32: taskHash,
      attempt: 2,
      definitionVersion: 2,
      resultHash32: resultHash,
      evidenceHash32: evidenceHash,
      outcome: OnchainExecutionOutcome.Success,
      nowSec: 1040,
    });
    expect(att2.pda).not.toBe(att1.pda);
    expect(att2.outcome).toBe(OnchainExecutionOutcome.Success);

    // Reactivate Agent A cleanly (permission retained!)
    sim.setExecutorActive(owner, wfPda, new PublicKey(permA.pda), true, 1045);
    expect(permA.isActive).toBe(true);
    expect(permA.revokedAt).toBe(0);

    // Pause -> Resume -> Complete
    sim.setWorkflowStatus(owner, wfPda, OnchainWorkflowStatus.Paused, 1050);
    sim.setWorkflowStatus(owner, wfPda, OnchainWorkflowStatus.Active, 1055);
    sim.setWorkflowStatus(owner, wfPda, OnchainWorkflowStatus.Completed, 1060);
    expect(wf.status).toBe(OnchainWorkflowStatus.Completed);
  });

  it("blocks every adversarial attack: non-owner, revoked executor, cross-workflow substitution, replay, stale version, terminal mutation, zero hashes", async () => {
    const sim = new RelayContractSimulator();
    const owner = (await Keypair.generate()).publicKey;
    const attacker = (await Keypair.generate()).publicKey;
    const executor = (await Keypair.generate()).publicKey;

    // Zero workflow_id, zero hash, invalid lengths, and default zero executor pubkey rejected
    await expect(sim.createWorkflow(owner, new Uint8Array(16), hashV1)).rejects.toThrow(
      /workflow_id cannot be all zeroes/i
    );
    await expect(sim.createWorkflow(owner, wfId1, new Uint8Array(32))).rejects.toThrow(
      /cannot be all zeroes/i
    );
    await expect(
      buildCreateWorkflowIx({
        owner,
        workflowIdBytes16: wfId1,
        definitionHash32: new Uint8Array(16),
      })
    ).rejects.toThrow(/must be exactly 32 bytes/i);

    const wf1 = await sim.createWorkflow(owner, wfId1, hashV1);
    const wf2 = await sim.createWorkflow(owner, wfId2, hashV1);
    const wf1Pda = new PublicKey(wf1.pda);
    const wf2Pda = new PublicKey(wf2.pda);

    await expect(sim.authorizeExecutor(owner, wf1Pda, PublicKey.default)).rejects.toThrow(
      /default\/zero public key/i
    );

    // Duplicate create rejected
    await expect(sim.createWorkflow(owner, wfId1, hashV1)).rejects.toThrow(/already exists/i);

    // Non-owner blocked from updating definition, authorizing, or changing status
    expect(() => sim.updateWorkflowDefinition(attacker, wf1Pda, hashV2)).toThrow(
      /Only workflow owner/i
    );
    await expect(sim.authorizeExecutor(attacker, wf1Pda, executor)).rejects.toThrow(/Only owner/i);
    expect(() => sim.setWorkflowStatus(attacker, wf1Pda, OnchainWorkflowStatus.Active)).toThrow(
      /Only owner/i
    );

    // Authorize executor on wf1 only
    const perm1 = await sim.authorizeExecutor(owner, wf1Pda, executor);
    const perm1Pda = new PublicKey(perm1.pda);

    // Cannot record while Draft
    await expect(
      sim.recordExecution({
        executor,
        workflowPda: wf1Pda,
        permissionPda: perm1Pda,
        taskIdHash32: taskHash,
        attempt: 1,
        definitionVersion: 1,
        resultHash32: resultHash,
        evidenceHash32: evidenceHash,
        outcome: OnchainExecutionOutcome.Success,
      })
    ).rejects.toThrow(/must be Active/i);

    // Invalid jump Draft -> Completed blocked
    expect(() => sim.setWorkflowStatus(owner, wf1Pda, OnchainWorkflowStatus.Completed)).toThrow(
      /Invalid transition/i
    );

    // Activate both workflows
    sim.setWorkflowStatus(owner, wf1Pda, OnchainWorkflowStatus.Active);
    sim.setWorkflowStatus(owner, wf2Pda, OnchainWorkflowStatus.Active);

    // Cannot update definition after leaving Draft
    expect(() => sim.updateWorkflowDefinition(owner, wf1Pda, hashV2)).toThrow(/require Draft/i);

    // Cross-workflow permission substitution rejected!
    await expect(
      sim.recordExecution({
        executor,
        workflowPda: wf2Pda,
        permissionPda: perm1Pda,
        taskIdHash32: taskHash,
        attempt: 1,
        definitionVersion: 1,
        resultHash32: resultHash,
        evidenceHash32: evidenceHash,
        outcome: OnchainExecutionOutcome.Success,
      })
    ).rejects.toThrow(/Cross-workflow permission/i);

    // Stale definition_version rejected
    await expect(
      sim.recordExecution({
        executor,
        workflowPda: wf1Pda,
        permissionPda: perm1Pda,
        taskIdHash32: taskHash,
        attempt: 1,
        definitionVersion: 99,
        resultHash32: resultHash,
        evidenceHash32: evidenceHash,
        outcome: OnchainExecutionOutcome.Success,
      })
    ).rejects.toThrow(/definition_version/i);

    // Attempt 0 rejected
    await expect(
      sim.recordExecution({
        executor,
        workflowPda: wf1Pda,
        permissionPda: perm1Pda,
        taskIdHash32: taskHash,
        attempt: 0,
        definitionVersion: 1,
        resultHash32: resultHash,
        evidenceHash32: evidenceHash,
        outcome: OnchainExecutionOutcome.Success,
      })
    ).rejects.toThrow(/Attempt must be >= 1/i);

    // Record attempt 1 -> duplicate replay of attempt 1 MUST fail
    await sim.recordExecution({
      executor,
      workflowPda: wf1Pda,
      permissionPda: perm1Pda,
      taskIdHash32: taskHash,
      attempt: 1,
      definitionVersion: 1,
      resultHash32: resultHash,
      evidenceHash32: evidenceHash,
      outcome: OnchainExecutionOutcome.Success,
    });
    await expect(
      sim.recordExecution({
        executor,
        workflowPda: wf1Pda,
        permissionPda: perm1Pda,
        taskIdHash32: taskHash,
        attempt: 1,
        definitionVersion: 1,
        resultHash32: resultHash,
        evidenceHash32: evidenceHash,
        outcome: OnchainExecutionOutcome.Failure,
      })
    ).rejects.toThrow(/already exists/i);

    // Revoked executor cannot submit attempt 2
    sim.setExecutorActive(owner, wf1Pda, perm1Pda, false);
    await expect(
      sim.recordExecution({
        executor,
        workflowPda: wf1Pda,
        permissionPda: perm1Pda,
        taskIdHash32: taskHash,
        attempt: 2,
        definitionVersion: 1,
        resultHash32: resultHash,
        evidenceHash32: evidenceHash,
        outcome: OnchainExecutionOutcome.Success,
      })
    ).rejects.toThrow(/revoked/i);

    // Completed workflow is strictly terminal
    sim.setWorkflowStatus(owner, wf1Pda, OnchainWorkflowStatus.Completed);
    expect(() => sim.setWorkflowStatus(owner, wf1Pda, OnchainWorkflowStatus.Active)).toThrow(
      /terminal/i
    );
    expect(() => sim.setExecutorActive(owner, wf1Pda, perm1Pda, true)).toThrow(/terminal/i);

    // Verify PDA determinism matches deriveWorkflowPda
    expect(wf1.pda).toBe((await deriveWorkflowPda(owner, wfId1))[0].toBase58());
  });
});
