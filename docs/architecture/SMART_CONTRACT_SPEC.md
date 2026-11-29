# RELAY — Solana Coordination & Attestation Smart Contract Specification (v1)

> **Document Status:** `CONFIRMED` (`DEC-010`: Anchor Rust under `programs/relay-coordination/`)  
> **Last Updated:** 2026-11-29  
> **Owner:** Solana/Anchor Engineering & Security Architecture  
> **Scope Boundary (`DEC-003`):** Off-chain orchestration remains primary; Solana provides opt-in verifiable workflow commitments, explicit executor permissions, and immutable per-attempt execution attestations. **Zero PII, credentials, or raw task payloads are ever stored on-chain.** *(Optional SPL escrow vaults remain deferred to a separate v2 extension.)*

---

## 1. Account Structures & Canonical PDAs

### 1.1 `WorkflowAccount` (`110` bytes incl. 8-byte Anchor discriminator)
- **Seeds:** `["workflow", owner, workflow_id]` (`workflow_id: [u8; 16]` — lossless PostgreSQL UUID bytes)
- **Fields:**
  - `owner: Pubkey` (32)
  - `workflow_id: [u8; 16]` (16)
  - `definition_hash: [u8; 32]` (32 — `RELAY:WORKFLOW:V1` SHA-256)
  - `definition_version: u32` (4)
  - `status: WorkflowStatus` (1)
  - `created_at: i64` (8)
  - `updated_at: i64` (8)
  - `bump: u8` (1)

### 1.2 `ExecutorPermission` (`90` bytes incl. 8-byte discriminator)
- **Seeds:** `["executor", workflow, executor]`
- **Fields:**
  - `workflow: Pubkey` (32)
  - `executor: Pubkey` (32)
  - `is_active: bool` (1)
  - `authorized_at: i64` (8)
  - `revoked_at: i64` (8)
  - `bump: u8` (1)
- **Lifecycle:** Controlled strictly by `workflow.owner`. Revoked accounts are retained (`is_active = false`, `revoked_at = now`) and may be reactivated cleanly via `set_executor_active(true)`.

### 1.3 `ExecutionAttestation` (`186` bytes incl. 8-byte discriminator)
- **Seeds:** `["attestation", workflow, task_id_hash, attempt_le]` (`attempt: u32` little-endian)
- **Fields:**
  - `workflow: Pubkey` (32)
  - `task_id_hash: [u8; 32]` (32 — `RELAY:TASK:V1` SHA-256)
  - `attempt: u32` (4)
  - `executor: Pubkey` (32)
  - `definition_version: u32` (4)
  - `result_hash: [u8; 32]` (32 — `RELAY:RESULT:V1` SHA-256)
  - `evidence_hash: [u8; 32]` (32 — `RELAY:EVIDENCE:V1` SHA-256)
  - `outcome: ExecutionOutcome` (1)
  - `recorded_at: i64` (8)
  - `bump: u8` (1)
- **Immutability:** Created strictly with `init` (never `init_if_needed`). Once recorded, an attestation cannot be modified, overwritten, or replayed.
- **Honesty Rule:** An `ExecutionAttestation` proves cryptographically that an authorized signing key submitted a claim for `(workflow, task_id_hash, attempt)`. Independent off-chain verification gates remain authoritative for external execution truth.

---

## 2. Enums

- **`WorkflowStatus`:** `Draft`, `Active`, `Paused`, `Completed`, `Cancelled`
  - Valid transitions: `Draft -> Active | Cancelled`, `Active -> Paused | Completed | Cancelled`, `Paused -> Active | Cancelled`. `Completed` and `Cancelled` are strictly terminal.
  - Off-chain projection: `DRAFT/VALIDATING/READY -> Draft`, `ACTIVE/RECOVERING/CANCELLING -> Active`, `PAUSED -> Paused`, `COMPLETED -> Completed`, `CANCELLED/FAILED -> Cancelled` (with immutable `ExecutionAttestation(Failure)` distinguishing failures on-chain).
- **`ExecutionOutcome`:** `Success`, `Failure`

---

## 3. Approved Instruction Set (v1)

| # | Instruction | Required Signer | Core Security Checks |
| :--- | :--- | :--- | :--- |
| 1 | `create_workflow(workflow_id, definition_hash)` | `owner` | Non-zero `definition_hash`; canonical PDA `init`; sets `Draft`, `definition_version = 1` |
| 2 | `update_workflow_definition(new_definition_hash)` | `owner` | `has_one = owner`; `status == Draft`; non-zero hash; `checked_add(1)` on `definition_version` |
| 3 | `authorize_executor()` | `owner` | `has_one = owner`; workflow not terminal; initializes `ExecutorPermission` (`is_active = true`) |
| 4 | `set_executor_active(is_active)` | `owner` | `has_one = owner`; `executor_permission.workflow == workflow.key()`; workflow not terminal; retains account on revoke |
| 5 | `set_workflow_status(new_status)` | `owner` | `has_one = owner`; strict transition matrix enforced; rejects jumps out of terminal states |
| 6 | `record_execution(task_id_hash, attempt, definition_version, result_hash, evidence_hash, outcome)` | `executor` | `workflow.status == Active`; `executor_permission.workflow == workflow.key()`; `executor_permission.executor == executor.key()`; `executor_permission.is_active == true`; `definition_version == workflow.definition_version`; `attempt >= 1`; non-zero hashes; immutable `init` PDA |

---

## 4. Finality, Reconciliation & Domain-Separated Hashing

- All hashes follow [`CANONICAL_HASHING_SPEC.md`](./CANONICAL_HASHING_SPEC.md): `SHA-256(prefix || 0x00 || RFC8785_canonical_utf8)` with prefixes `RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`.
- Backend confirmation tracking strictly distinguishes `SUBMITTED` → `CONFIRMED` → `FINALIZED` (never treating `processed` as authoritative) and reconciles on-chain PDAs against PostgreSQL projections.
