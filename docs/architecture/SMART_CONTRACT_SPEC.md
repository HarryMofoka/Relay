# RELAY — Solana & Rust Program Specification

> **Document Status:** `PROPOSED` (Conceptual Program Architecture & Consistency Model) | `UNRESOLVED` (Anchor vs. Native Rust Framework — see `DEC-010`) | **Implemented / Deployed:** `NONE` (`0` Rust source files, `0` Program IDs, `0` deployments)  
> **Last Updated:** 2026-11-28  
> **Owner:** Solana/Rust Architect & Security Engineering  
> **Anti-Hallucination Notice (`CONFIRMED`):** No program address, deployment status, finalized byte-level struct layout, or SDK method signatures exist yet. All items below define the target architectural specification prior to implementation and security audit.

---

## 1. Justified Blockchain Responsibilities (`CONFIRMED` Boundary / `PROPOSED` Scope)

RELAY applies Solana **selectively** where a shared, tamper-evident, programmable settlement ledger delivers genuine value that a single operator's relational database cannot provide alone (`DEC-003`).

### What Belongs On-Chain (`P1-Post-MVP` / `P2` Opt-In Only)
1. **Workflow & Milestone Commitments:** Anchoring compact cryptographic digests (`SHA-256` of canonical workflow manifests or verification records) so cross-organizational counterparties can independently verify that a workflow specification or completion proof was not retroactively altered.
2. **Task Ownership & Assignment Attestation (Optional High-Trust Mode):** Recording verifiable task assignment authority when external organizations or paid independent executors require non-repudiable proof of assignment.
3. **Explicit On-Chain Authority & Permissions:** Cryptographic enforcement of which keys (workflow sponsor, verified verifier authority, dispute resolver) may approve settlement or cancel escrow.
4. **Conditional Escrow & Milestone Settlement:** Holding SPL token (e.g., USDC) or SOL funds in a program-controlled PDA vault and releasing payment **only** when the authorized verification condition for a task or workflow is satisfied—or refunding cleanly under enforced cancellation/expiration rules.
5. **Verifiable Audit References:** Providing immutable slot/signature references linked from off-chain `audit_logs` (`UC-018`).

### What Must Remain Strictly Off-Chain (`CONFIRMED`)
- Ordinary workflow creation, editing, AI planning, scheduling, heartbeats, retries, and lease rotation.
- All personal information (PII), emails, names, OAuth tokens, API keys, task payloads, documents, and logs (**zero PII on-chain** — `REQ-BC-003`).
- Standard single-organization internal workflows where no counterparty settlement or external cryptographic commitment is requested.

---

## 2. Conceptual Program Architecture (`PROPOSED`)

### 2.1 Framework Evaluation (`UNRESOLVED` — `DEC-010`)
- **Option A — Anchor (Rust):** Declarative account constraints, automatic discriminator checks, IDL generation, strong ecosystem tooling; slightly larger binary/CU overhead.
- **Option B — Native Solana Rust (`solana-program` / `pinocchio`):** Maximum control over compute units, minimal dependencies, explicit validation; higher boilerplate and higher audit burden to avoid missing checks.
- **Initial Recommendation (`PROPOSED`):** Anchor (or rigorously tested modular Rust with explicit discriminator/owner/signer macros) deployed first to **Solana Devnet**; final choice requires explicit sign-off in `DECISIONS_LOG.md`.

### 2.2 Conceptual Program Accounts & PDAs (`PROPOSED`)

Every stateful account is a **Program Derived Address (PDA)** owned exclusively by the RELAY Solana program, storing its canonical bump seed on-chain to avoid redundant derivation and bump-substitution attacks:

| Logical Account | Conceptual PDA Seeds (`PROPOSED`) | Stored Data (Minimal & Privacy-Safe) | Lifecycle |
| :--- | :--- | :--- | :--- |
| **`ProtocolConfig`** | `["config"]` | `admin_authority` (Pubkey), `fee_recipient` (Pubkey), `protocol_fee_bps` (u16), `paused` (bool), `bump` (u8) | Initialized once; singleton |
| **`WorkflowCommitment`** | `["workflow", sponsor_pubkey, workflow_id_bytes_16]` | `workflow_id` (`[u8; 16]`), `sponsor` (Pubkey), `verifier_authority` (Pubkey), `dispute_authority` (Pubkey), `manifest_sha256` (`[u8; 32]`), `status` (enum: `Initialized`, `Active`, `Completed`, `Cancelled`, `Disputed`), `task_count` (u16), `settled_count` (u16), `expires_at_unix` (i64), `bump` (u8) | Created on opt-in commitment; closable after terminal settlement + grace period to reclaim rent |
| **`TaskEscrowRecord`** | `["task", workflow_pda, task_index_u16_le]` | `workflow` (Pubkey), `task_index` (u16), `executor_wallet` (Pubkey), `mint` (Pubkey), `amount` (u64), `verification_hash` (`[u8; 32]`), `status` (enum: `Open`, `Assigned`, `Verified`, `Settled`, `Refunded`, `Disputed`), `settlement_nonce` (u64), `deadline_unix` (i64), `bump` (u8) | Created per escrowed/anchored task; closed only after terminal `Settled`/`Refunded` |
| **`EscrowVault`** (Token Account PDA) | `["vault", task_escrow_pda]` | Program-owned SPL Token / Token-2022 account holding escrowed funds for a specific task | Funded on init; drained strictly by `settle_task` or `refund_task`, then closed |

> *Note:* Storing `workflow_id` as 16 raw UUID bytes keeps account sizes minimal and rent-exemption costs low.

### 2.3 Conceptual Instruction Set (`PROPOSED`)

| Instruction | Required Signer(s) | Core Validation & State Effect |
| :--- | :--- | :--- |
| `initialize_protocol` | `deployer / admin` | Initializes singleton `ProtocolConfig` with multisig admin authority. |
| `create_workflow_commitment` | `sponsor` (payer) | Derives `WorkflowCommitment` PDA, stores `manifest_sha256`, authorities, and expiry; emits `WorkflowCommitted` event. |
| `fund_task_escrow` | `sponsor` | Creates `TaskEscrowRecord` + `EscrowVault` PDA, transfers exact SPL tokens via CPI from sponsor ATA to `EscrowVault`; enforces non-zero amount and valid mint. |
| `assign_task_executor` | `sponsor` or `workflow_authority` | Records authorized `executor_wallet` on `TaskEscrowRecord` while status is `Open` (or re-assigns if previous deadline expired without settlement). |
| `record_task_verification` | `verifier_authority` | Stores `verification_hash` (`SHA-256`) and transitions `TaskEscrowRecord` -> `Verified` (cannot run if `Cancelled`/`Settled`/`Refunded`). |
| `settle_task_escrow` | `verifier_authority` or permissionless crank once `Verified` | Transfers escrowed tokens via PDA-signed CPI to `executor_wallet` ATA (minus optional protocol fee if enabled), transitions status -> `Settled` **before** or atomically with CPI, prevents duplicate settlement. |
| `open_dispute` / `resolve_dispute` | `sponsor` or `executor` (open); `dispute_authority` (resolve) | Transitions `Open`/`Assigned`/`Verified` -> `Disputed`, freezing payout until `dispute_authority` splits/releases/refunds cleanly. |
| `cancel_and_refund_task` | `sponsor` (only if `Open` or past `deadline_unix` and NOT `Verified`/`Settled`) | Refunds remaining unverified escrow to `sponsor`; explicitly **prevents sponsor from cancelling after task is already `Verified`**. |
| `close_settled_accounts` | `sponsor` (rent recipient) | Closes terminal `TaskEscrowRecord` / `WorkflowCommitment` accounts (`Settled`/`Refunded`/`Cancelled`), zeroing data and returning rent-exempt lamports. |

### 2.4 Protocol Engineering Constraints (`CONFIRMED` Solana Mechanics)
- **Transaction Size Limits (`CONFIRMED`):** Legacy and v0 Solana transactions are capped at **1,232 bytes** (`PACKET_DATA_SIZE`), while Solana's v1 transaction format (SIMD-0296 / SIMD-0385) expands the limit to **4,096 bytes**. RELAY instructions should be designed conservatively to fit comfortably inside **1,232 bytes** (single task funding/settlement per instruction, small fixed-size inputs) for maximum wallet/RPC compatibility, using v0 Address Lookup Tables (ALTs) or batching only if genuinely needed.
- **Compute Budget (`CONFIRMED`):** Explicitly budget Compute Units (CUs) and attach bounded dynamic priority fees during congestion; verify worst-case CU usage in local validator tests (well below the 1,400,000 CU transaction ceiling).
- **Rent Exemption & Lifecycle:** All PDAs must be created rent-exempt; terminal accounts must implement secure closure (zeroing discriminator/data + transferring lamports to authorized recipient) to prevent permanent rent lockup and revival attacks.
- **Events & Custom Errors:** Emit structured program logs/events for every state mutation (`WorkflowCommitted`, `TaskEscrowFunded`, `TaskVerified`, `TaskSettled`, `TaskRefunded`, `DisputeOpened`, `DisputeResolved`) and explicit custom error codes (`UnauthorizedAuthority`, `InvalidStateTransition`, `AlreadySettled`, `DeadlineNotElapsed`, `ArithmeticOverflow`, `InvalidPdaDerivation`, `ProtocolPaused`, `MintMismatch`).
- **CPI Safety:** Restrict CPI targets to explicitly validated canonical Program IDs (System Program, SPL Token / Token-2022 Program); never accept arbitrary unchecked program accounts for CPI.
- **Program Upgrade Authority Governance:** During Devnet/early Beta, upgrade authority must reside in a **hardware-backed multisig** (never a single developer hot keypair), with a documented timelock/migration plan and optional future immutability path once audited.

---

## 3. Solana Program Security Risks & Mitigations (`PROPOSED`)

| Risk | Attack Mechanism | Mandatory Program Mitigation |
| :--- | :--- | :--- |
| **Account Substitution** | Attacker passes a spoofed `EscrowVault` or fake `WorkflowCommitment` account. | Verify exact PDA seeds + canonical bump, cross-check `task.workflow == workflow.key()`, and verify vault mint & owner. |
| **Incorrect PDA Derivation** | Attacker supplies non-canonical bump to derive alternate PDA. | Always derive with `find_program_address` / verify stored canonical `bump` on every instruction. |
| **Missing Signer Checks** | Unauthenticated caller invokes `record_task_verification` or `resolve_dispute`. | Enforce `is_signer == true` on every authority account and assert exact Pubkey match against stored account authority. |
| **Missing Owner Checks** | Attacker passes an account with identical byte layout owned by another program. | Verify `account.owner == crate::ID` (and expected Token Program ID for token accounts) plus 8-byte account type discriminator. |
| **Insufficient Account Validation** | Passing wrong SPL token mint, uninitialized account, or closed account revived in same tx. | Validate discriminators, mint equality, ATA ownership (`ata.owner == executor_wallet`), and zero discriminators on close. |
| **Integer Overflow / Underflow** | Fee or split math overflows `u64` wrapping to tiny payout or huge refund. | Mandatory `checked_add`, `checked_sub`, `checked_mul`, `checked_div` everywhere; enable `overflow-checks = true` in release `Cargo.toml`. |
| **Incorrect Authority Transfer** | Typo or hijack permanently bricks `ProtocolConfig` admin authority. | Two-step authority transfer (`propose_authority` -> `accept_authority` signed by new key). |
| **Replay Attacks** | Re-submitting an old signed settlement or verification instruction. | Strict monotonic state transitions (`Verified -> Settled` only once) + unique PDA per `(workflow_id, task_index)`. |
| **Duplicate Settlement** | Calling `settle_task_escrow` twice to drain pooled vaults. | Isolated per-task `EscrowVault` PDA + atomic check `status == Verified` -> mutate `status = Settled` before CPI transfer. |
| **CPI / Re-entrancy-like Risks** | Malicious token hook (Token-2022 transfer hook) or unchecked CPI re-entering or mutating state unexpectedly. | Apply Checks-Effects-Interactions (CEI), reload/re-verify accounts if needed after CPI, restrict supported token extensions explicitly. |
| **Unauthorized State Transitions** | Sponsor cancelling after task already verified to steal work (`THR-WF-007`). | Hard state guard: `cancel_and_refund_task` fails if `status` is `Verified`, `Settled`, or `Disputed`. |
| **Malicious Accounts (Remaining Accounts / Arbitrary Programs)** | Attacker injects unexpected writable accounts or fake token program. | Pin canonical Program IDs strictly; reject unused/unvalidated accounts. |
| **Upgrade Authority Compromise** | Stolen deployer key replaces program bytecode to drain all escrow vaults. | Multisig upgrade authority, CI reproducible builds (`solana-verify`), monitoring alert on upgrade authority tx, separate Devnet/Mainnet keys. |

---

## 4. On-Chain / Off-Chain Consistency & Reconciliation (`PROPOSED`)

**Core Rule (`CONFIRMED`):** The RELAY backend must **never** assume a submitted Solana transaction succeeded just because `sendTransaction` returned a signature.

### 4.1 Commitment & Finality Policy (`CONFIRMED` Solana Levels)
- **`processed`:** Never used as business confirmation (high fork/drop risk).
- **`confirmed`:** Accepted by validator supermajority; acceptable for optimistic UI progress indicators (*"Confirming on Solana..."*), **not** for irreversible high-value off-chain payout finalization.
- **`finalized`:** Rooted and irreversible; **required** before marking `blockchain_anchors.status = FINALIZED` or finalizing escrow-backed workflow completion.

### 4.2 Handling Every Transaction Failure Mode

| Scenario | Backend Handling (`PROPOSED`) |
| :--- | :--- |
| **Pending Transaction** | Stored as `PENDING_CONFIRMATION` alongside `tx_signature`, `recent_blockhash`, and `last_valid_block_height`. |
| **Expired Transaction** | Once cluster block height exceeds `last_valid_block_height` without confirmation, transaction is definitively dropped by the network. Reconciliation worker inspects the target PDA state on-chain first (in case it actually landed right before expiry) before building a fresh transaction with a new blockhash. |
| **Failed Transaction (`InstructionError`)** | Parse deterministic program error (e.g., `AlreadySettled`, `InvalidStateTransition`, `InsufficientFunds`). Do **not** blindly retry deterministic failures; reconcile on-chain PDA state or alert operator. |
| **RPC Unavailability / Stale RPC** | Rotate across primary + secondary RPC providers; cross-check slot height to reject lagged RPC nodes. |
| **Duplicate Transaction Submission** | Deterministic PDA addresses and strict on-chain state machines make duplicate instructions idempotent or cleanly rejected (`AlreadyInitialized` / `AlreadySettled`) without double-charging or double-settling. |
| **DB vs. Blockchain Disagreement** | For any escrowed/anchored property owned by the smart contract (e.g., `EscrowVault` balance, `Settled` vs. `Refunded` status), **finalized on-chain PDA state is authoritative**. A periodic **Reconciliation Worker** compares `blockchain_anchors` against on-chain PDAs, repairs projection drift, and triggers high-priority operator alerts on unexpected divergence. |
