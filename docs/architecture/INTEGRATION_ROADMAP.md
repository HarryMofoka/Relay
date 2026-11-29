# RELAY — Backend, Orchestration & Solana Integration Roadmap

> **Document Status:** `PROPOSED` (Pending Owner Sign-Off on `OD-1` through `OD-7` in `EXISTING_ARCHITECTURE_AUDIT.md`)  
> **Last Updated:** 2026-11-29  
> **Companion Audit:** [`EXISTING_ARCHITECTURE_AUDIT.md`](./EXISTING_ARCHITECTURE_AUDIT.md)  
> **Execution Principle:** Build incrementally on top of the verified Next.js 16 + Supabase PostgreSQL 17 + Rust Axum codebase. Never rewrite existing pages, never break working off-chain flows, and keep every stage independently verifiable before advancing.

---

## 1. Stage Dependency Graph

```mermaid
flowchart TD
  S1["Stage 1: Architecture Alignment, Canonical Hashing & UI Slider Fix"]
  S2["Stage 2: Solana Smart Contract Foundation (Accounts, PDAs, Events)"]
  S3["Stage 3: Solana Smart Contract Instructions"]
  S4["Stage 4: Smart Contract Security & Invariant Test Suite"]
  S5["Stage 5: DB Migration 0004, Backend Hardening & Chain Indexer"]
  S6["Stage 6: Real Async Execution Engine & Executor Adapters"]
  S7["Stage 7: AI Failure Analysis & Failure-Aware Recovery"]
  S8["Stage 8: Incremental Frontend Live Streams & Opt-In Wallet Integration"]

  S1 --> S2
  S2 --> S3
  S3 --> S4
  S1 --> S5
  S4 --> S5
  S5 --> S6
  S6 --> S7
  S5 --> S8
  S7 --> S8
```

> **Adaptation Note:** Unlike a greenfield build, RELAY already has all 13 frontend pages, PWA offline storage, live Supabase Auth, 23 RLS-protected tables, and 14 `/api/v1` endpoints running. Stages 1–4 therefore lock the canonical commitment spec and battle-test the Solana program first, while Stages 5–8 progressively replace the remaining synchronous simulations in `/api/v1` with the authoritative Rust execution engine and opt-in Solana verification — keeping the app working at every single commit.

---

## 2. Detailed Phased Implementation Plan

---

### Stage 1 — Architecture Alignment, Canonical Hashing & Pre-Flight Fixes
**Depends On:** Owner approval of `OD-1`–`OD-7` in [`EXISTING_ARCHITECTURE_AUDIT.md`](./EXISTING_ARCHITECTURE_AUDIT.md).  
**Goal:** Eliminate architectural drift and small known bugs before writing smart contract or orchestration code.

**Concrete Tasks:**
1. **Sign-Off & Governance Sync:**
   - Promote `DEC-010` (`Anchor` vs. Native Rust) to `CONFIRMED` in `docs/decisions/DECISIONS_LOG.md`.
   - Supersede escrow-v1 sections in `docs/architecture/SMART_CONTRACT_SPEC.md` with the approved Section 4 Coordination Program specification (`WorkflowAccount`, `ExecutorPermission`, `ExecutionAttestation`, 6+ instructions).
   - Lock decisions `OD-2` (`Failed` status mapping), `OD-3` (two-step owner transfer), `OD-4` (`update_workflow_definition` state rule), `OD-5` (`task_id_hash` preimage), `OD-6` (signer custody), and `OD-7` (opt-in Verifiable Mode).
2. **Canonical Serialization & Domain-Separated Hashing Spec + Golden Vectors:**
   - Define `docs/architecture/CANONICAL_HASHING_SPEC.md` using RFC 8785 (JCS) + `SHA256(prefix || 0x00 || canonical_bytes)` for `RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`.
   - Commit shared golden JSON/hash fixtures (`tests/fixtures/canonical-hashes.json`) and align both `src/lib/engine/validator.ts` / `verifier.ts` and `backend/src/engine/mod.rs` to produce identical 32-byte digests.
3. **Pre-Flight Existing UI & API Fixes (Non-Destructive):**
   - Fix `src/app/(app)/settings/page.tsx:96` payload (`{ name, type, display_name }`) to match `POST /api/v1/workspaces`.
   - Build reusable custom-made Liquid-Glass **`<RangeSlider />`** (`src/components/ui/RangeSlider.tsx`: pointer/touch drag, keyboard navigation, ARIA `role="slider"`, Obsidian liquid-glass styling) and replace the native `<input type="range">` in `src/app/(app)/executors/page.tsx:533`. Enforce custom sliders for all future numeric range inputs (lease duration, retry budget, concurrency, timeout settings).

**Exit Criteria:**
- `OD-1`–`OD-7` resolved and recorded in `DECISIONS_LOG.md`.
- Identical SHA-256 golden-vector test passes in Vitest (and ready for Rust `cargo test`).
- Zero native `<input type="range">` elements remain in `src/`.
- `npm test && npm run typecheck && npm run lint && npm run build` exit 0.

---

### Stage 2 — Solana Smart Contract Foundation
**Depends On:** Stage 1 (`DEC-010` approved + Rust/Solana/Anchor toolchain available via WSL2/Linux or CI).  
**Goal:** Establish the Anchor program crate, account layouts, PDAs, enums, custom errors, and events without business-logic ambiguity.

**Concrete Tasks:**
1. Initialize isolated Solana program workspace under `programs/relay-coordination/` (leaving root `package.json` and `backend/Cargo.toml` cleanly decoupled).
2. Define exact account structs with explicit `InitSpace` / fixed byte sizing and canonical `bump: u8`:
   - `WorkflowAccount` (`["workflow", owner, workflow_id]`, `workflow_id: [u8; 16]`, `definition_hash: [u8; 32]`, `definition_version: u32`, `status: WorkflowStatus`, `created_at: i64`, `updated_at: i64`, `bump: u8`).
   - `ExecutorPermission` (`["executor", workflow, executor]`, `workflow: Pubkey`, `executor: Pubkey`, `is_active: bool`, `authorized_at: i64`, `revoked_at: i64`, `bump: u8`).
   - `ExecutionAttestation` (`["attestation", workflow, task_id_hash, attempt_le]`, `workflow: Pubkey`, `task_id_hash: [u8; 32]`, `attempt: u32`, `executor: Pubkey`, `definition_version: u32`, `result_hash: [u8; 32]`, `evidence_hash: [u8; 32]`, `outcome: ExecutionOutcome`, `recorded_at: i64`, `bump: u8`).
3. Define `WorkflowStatus` (`Draft`, `Active`, `Paused`, `Completed`, `Cancelled` [+ `Failed` if `OD-2` selects Option B]) and `ExecutionOutcome` (`Success`, `Failure`).
4. Define explicit custom errors (`UnauthorizedOwner`, `ExecutorNotAuthorized`, `ExecutorRevoked`, `InvalidStatusTransition`, `WorkflowNotActive`, `WorkflowNotDraft`, `DefinitionVersionMismatch`, `InvalidAttemptNumber`, `ZeroHashNotAllowed`, `ArithmeticOverflow`) and structured Anchor events (`WorkflowCreated`, `WorkflowDefinitionUpdated`, `ExecutorAuthorized`, `ExecutorStatusChanged`, `WorkflowStatusChanged`, `ExecutionRecorded`).
5. Enable `overflow-checks = true` in release profile and add Solana CI job to `.github/workflows/ci.yml`.

**Exit Criteria:**
- `anchor build` compiles cleanly with generated IDL (`target/idl/relay_coordination.json`).
- Account byte sizes verified explicitly against rent-exemption constants and transaction size (`< 1,232` bytes).

---

### Stage 3 — Solana Smart Contract Instructions
**Depends On:** Stage 2.  
**Goal:** Implement all 6 approved instructions (plus optional 2-step ownership transfer if `OD-3` approves) with strict signer, owner, PDA, and state-transition validation.

**Concrete Tasks:**
1. **`create_workflow(workflow_id: [u8; 16], definition_hash: [u8; 32])`:** Payer & `owner` signer initializes `WorkflowAccount` PDA (`status = Draft`, `definition_version = 1`, non-zero hash check, `created_at = updated_at = clock.unix_timestamp`).
2. **`update_workflow_definition(new_definition_hash: [u8; 32])`:** Requires `owner` signer (`has_one = owner`), verifies `status == Draft` (per `OD-4`), rejects zero hash, increments `definition_version` via `checked_add(1)`, updates `definition_hash` & `updated_at`.
3. **`authorize_executor()`:** Requires `owner` signer, verifies workflow is not terminal (`Completed`/`Cancelled`), initializes `ExecutorPermission` PDA (`is_active = true`, `authorized_at = now`, `revoked_at = 0`).
4. **`set_executor_active(is_active: bool)`:** Requires `owner` signer + `has_one = workflow`, updates `is_active`; preserves PDA on revoke (`revoked_at = now`) and supports reactivation (`is_active = true`, `authorized_at = now`, `revoked_at = 0`).
5. **`set_workflow_status(new_status: WorkflowStatus)`:** Requires `owner` signer; enforces strict transition matrix (`Draft -> Active | Cancelled`, `Active -> Paused | Completed | Cancelled`, `Paused -> Active | Cancelled`); rejects transitions out of terminal states.
6. **`record_execution(task_id_hash: [u8; 32], attempt: u32, definition_version: u32, result_hash: [u8; 32], evidence_hash: [u8; 32], outcome: ExecutionOutcome)`:**
   - Requires `executor` signer (`executor_permission.executor == executor.key()`).
   - Verifies `workflow.status == Active`, `executor_permission.workflow == workflow.key()`, `executor_permission.is_active == true`, `definition_version == workflow.definition_version`, `attempt >= 1`, and non-zero `task_id_hash` / `result_hash` / `evidence_hash`.
   - Uses strict `init` on `ExecutionAttestation` PDA so `(workflow, task_id_hash, attempt)` is **immutable and impossible to overwrite or replay**.
7. *(If `OD-3` approved)* **`propose_workflow_owner` / `accept_workflow_owner`:** Safe two-step ownership handoff without re-deriving `WorkflowAccount` seeds (keeping original `creator` seed immutable if PDA uses original owner — *note: if ownership transfer is approved in `OD-3`, `WorkflowAccount` must store `creator: Pubkey` for PDA seed validation separately from mutable `owner: Pubkey`!*).

**Exit Criteria:**
- All instructions build cleanly with zero Clippy warnings and emit structured events on every mutation.

---

### Stage 4 — Smart Contract Testing & Security Verification
**Depends On:** Stage 3.  
**Goal:** Prove every positive flow, negative attack vector, and PDA constraint before connecting any backend or frontend.

**Mandatory Test Matrix (`anchor test` / Bankrun / LiteSVM):**
- **Positive Flows:** Create workflow (`Draft`, `v1`) → update definition (`v2`) → authorize executor → activate (`Active`) → record attempt 1 (`Failure`) → revoke executor → reactivate or authorize backup executor → record attempt 2 (`Success`) → pause → resume → complete (`Completed`).
- **Negative / Adversarial Tests:**
  - Duplicate `create_workflow` with same `(owner, workflow_id)` fails.
  - Non-owner calling `update_workflow_definition`, `authorize_executor`, `set_executor_active`, or `set_workflow_status` fails (`UnauthorizedOwner`).
  - Updating definition while `Active`/`Completed`/`Cancelled` fails (`WorkflowNotDraft`).
  - Unauthorized or revoked (`is_active == false`) executor calling `record_execution` fails (`ExecutorRevoked`).
  - Cross-workflow `ExecutorPermission` substitution (passing Workflow A's permission PDA to Workflow B) fails (`has_one = workflow` constraint).
  - Replaying `record_execution` for the same `(workflow, task_id_hash, attempt)` fails (PDA already initialized).
  - Recording execution while `Draft`, `Paused`, `Completed`, or `Cancelled` fails (`WorkflowNotActive`).
  - Recording execution with stale `definition_version` fails (`DefinitionVersionMismatch`).
  - Attempting transition out of terminal `Completed` or `Cancelled` fails (`InvalidStatusTransition`).
  - Non-canonical bump or spoofed account owner fails Anchor discriminator/PDA checks.

**Exit Criteria:**
- 100% of positive and adversarial contract tests pass in CI (`anchor test` / `cargo test`).
- Contract IDL frozen as `v1.0.0` for backend & frontend client generation.

---

### Stage 5 — Database Migration, Backend Hardening & Solana Indexer
**Depends On:** Stage 1 + Stage 4.  
**Goal:** Prepare Supabase PostgreSQL 17 and the Rust `backend/` modular monolith to serve as the authoritative control plane and Solana reconciler.

**Concrete Tasks:**
1. **Apply `supabase/migrations/0004_solana_and_orchestration.sql`:**
   - Add `public.user_wallets` (user ↔ SIWS-verified `solana_pubkey`, unique pubkey, linked timestamp).
   - Add `public.executor_signing_authorities` (executor ↔ `solana_pubkey`, `custody_mode: USER_WALLET | KMS_DELEGATED | EXTERNAL_WORKER`, `kms_key_ref` locked to server role).
   - Add `public.workflow_onchain_records` (`workflow_id`, `onchain_pda`, `owner_pubkey`, `definition_version`, `definition_hash`, `onchain_status`, `sync_status`, `last_tx_signature`, `last_finalized_slot`).
   - Add `public.workflow_executor_permissions` (per-workflow executor permission mirror: `permission_pda`, `is_active`, `authorized_at`, `revoked_at`, `sync_status`).
   - Add `public.execution_attestations` (`attempt_id`, `attestation_pda`, `task_id_hash`, `attempt_number`, `executor_pubkey`, `definition_version`, `result_hash`, `evidence_hash`, `outcome`, `tx_signature`, `commitment_status`).
   - Add `public.chain_transactions` (pending tx lifecycle: `tx_signature`, `recent_blockhash`, `last_valid_block_height`, `status`, `error_code`) & `public.chain_indexer_cursors`.
   - Enable RLS on all new tables (`SELECT` scoped to workspace members; write policies restricted to server/service role).
   - Tighten direct authenticated-role `UPDATE` policies on `public.tasks`, `public.workflows`, and `public.verification_records` so browser clients cannot bypass server state machines.
2. **Harden Rust `backend/` Security & Core APIs:**
   - Upgrade `backend/src/auth/mod.rs` to verify Supabase JWKS / strict `iss`/`aud`/`exp` (remove placeholder secret fallback).
   - Replace `CorsLayer::permissive()` in `backend/src/routes/mod.rs` with explicit `RELAY_WEB_ORIGIN` allowlist.
   - Add `Idempotency-Key` middleware backed by `public.idempotency_keys` on mutating endpoints.
   - Implement `PUT /api/v1/workspaces/{id}/workflows/{id}/definition` (edit `DRAFT` steps + bump `definition_version` + recompute `RELAY:WORKFLOW:V1` hash).
   - Persist encrypted integration credentials into `public.credentials_metadata` (matching `src/lib/crypto/envelope.ts`) and implement real SSRF-hardened outbound HTTPS health probes for `test_connection`.
3. **Implement Rust `modules/solana` (Builder, Watcher & Reconciler):**
   - **Unsigned Tx Builder (`prepare-tx`):** Constructs unsigned transactions for `create_workflow`, `update_workflow_definition`, `authorize_executor`, `set_executor_active`, `set_workflow_status` for human owner wallet signing.
   - **Delegated Attestor (`record_execution`):** Signs and submits `ExecutionAttestation` transactions for backend-managed AI/HTTP executors using KMS-backed signing keys after off-chain verification completes.
   - **RPC Pool & Commitment Watcher:** Primary + secondary RPC failover, slot freshness guard, tracks every submitted tx from `SUBMITTED → CONFIRMED → FINALIZED` (or `EXPIRED` past `last_valid_block_height`, inspecting PDA before rebuilding).
   - **Reconciliation Worker:** Polls finalized PDA state, updates `workflow_onchain_records` / `workflow_executor_permissions` / `execution_attestations`, detects DB vs. on-chain drift, and emits `SECURITY_ALERT` notifications on unexpected divergence.

**Exit Criteria:**
- `0004` migration applied and passes Supabase Security & Performance Advisors with zero `ERROR`s.
- Rust `cargo test` & `cargo clippy` pass with zero warnings in CI (and WSL2/Linux).
- Devnet round-trip test confirms `prepare-tx` → sign → `FINALIZED` → indexed in PostgreSQL.

---

### Stage 6 — Real Asynchronous Execution Engine & Executor Adapters
**Depends On:** Stage 5.  
**Goal:** Replace every synchronous simulated execution shortcut in Next.js `/api/v1` with real asynchronous scheduling, verification, and live streaming.

**Concrete Tasks:**
1. **Replace Simulated Paths:**
   - Refactor `POST .../activate` so it transitions `DRAFT/READY -> ACTIVE`, marks only root Stage-1 tasks `READY`, writes `outbox_events`, and returns immediately (`202`/`200`) without fabricating step outputs.
   - Refactor `POST .../approvals/[id]/decision` so approving marks the human task verified + `COMPLETED` and unlocks ready downstream dependencies into `READY` (rather than fabricating downstream results).
   - Refactor `POST .../tasks/[taskId]/recover` so `RETRY_SAME` / `REASSIGN_EXECUTOR` sets task back to `READY` (with optional preferred replacement executor) and enqueues real execution.
2. **Build Real Rust Execution Workers (`backend/src/workers/`):**
   - **DAG Scheduler & Unlocker:** Claims tasks atomically via `private.claim_next_ready_task` (`FOR UPDATE SKIP LOCKED`), checks `workflows.status == 'ACTIVE'` (respecting `PAUSED`/`CANCELLING`), enforces `fencing_token`, and unlocks downstream tasks when all upstream dependencies reach `COMPLETED`.
   - **AI Agent Adapter:** Runs bounded tool-calling / structured-JSON tasks honoring `agent_registrations` (`max_iterations`, `max_tokens_per_attempt`, `max_cost_microusd_per_attempt`, `allowed_tools`).
   - **External HTTP / Integration Adapter:** Decrypts `credentials_metadata` server-side, validates resolved DNS IP against private CIDRs (anti-DNS-rebinding SSRF), attaches `outbound_idempotency_key`, enforces timeouts & per-integration circuit breakers (`CLOSED/OPEN/HALF_OPEN`).
   - **Human Interactive Adapter:** Creates `approvals` + `notifications` for `HUMAN` tasks without holding an active worker lease indefinitely.
   - **Independent Verification Worker:** Evaluates Gates 1–6 (`SCHEMA`, `DETERMINISTIC_RULE`, `ARTIFACT_INTEGRITY`, `EXTERNAL_CHECK`, `HUMAN_APPROVAL`), rejects confidence-only self-reports (`REQ-AI-005`), computes canonical `RELAY:RESULT:V1` & `RELAY:EVIDENCE:V1` digests, and enqueues `record_execution` when Verifiable Mode is active.
3. **Live Event Stream (`SSE`):** Expose `GET /api/v1/workspaces/{id}/workflows/{id}/events/stream` backed by `workflow_events.sequence_num` and `Last-Event-ID` resume.

**Exit Criteria:**
- Real 5-task workflow (AI Agent + Rules Service + Human Approval + External HTTP Webhook) runs end-to-end with zero fabricated outputs.
- Concurrent 50-worker claim stress test (`TC-ASG-004`) assigns each `READY` task to exactly 1 worker.
- Stale zombie submission with old `fencing_token` rejected `409` (`TC-REL-004`).

---

### Stage 7 — AI Failure Analysis & Failure-Aware Recovery
**Depends On:** Stage 6.  
**Goal:** Deliver RELAY's defining capability — preserving completed work, diagnosing failures intelligently, safely reassigning compatible executors, and protecting non-idempotent side effects.

**Concrete Tasks:**
1. **Automated Safe Recovery Loop:**
   - Lease Reaper detects crashed/timed-out workers cleanly.
   - `NONE` / `IDEMPOTENT_EXTERNAL`: Computes full-jitter exponential backoff (`RETRY_SAME`) or automatically selects a healthy backup verified executor with matching `capability_slug` (`REASSIGN_EXECUTOR`). If Verifiable Mode is active, confirms the backup executor holds an active `ExecutorPermission` PDA before dispatch (or prompts owner to authorize it!).
   - `NON_IDEMPOTENT_EXTERNAL`: Ambiguous timeout strictly transitions to `PERMANENT_FAILURE (AMBIGUOUS_SIDE_EFFECT)`, records optional `ExecutionAttestation(Failure)` on-chain, freezes downstream tasks, preserves all completed upstream tasks (`INV-005`), and alerts operators immediately (`INV-009`).
2. **AI Failure Analyst (`POST .../tasks/[taskId]/diagnose`):**
   - Consumes redacted error diagnostics, verification gate failures, attempt history, and available backup executors to propose a ranked recovery plan (`RETRY_SAME`, `REASSIGN_EXECUTOR`, `COMPENSATE`, `MANUAL_OVERRIDE`, `OPERATOR_ABORT`) — advisory only, never auto-executes over `INV-009` or human approvals.
3. **AI Executor Recommendation in Planner:** Enrich `POST .../workflows/plan` to inspect workspace `executors` and recommend verified primary + backup workers per step.

**Exit Criteria:**
- End-to-end 5-task failure recovery scenario passes (`Tasks 1–3` stay `COMPLETED` with `attempt_count == 1`; `Task 4` fails on Agent A → reassigned to Agent B → verified → `ExecutionAttestation(attempt=2, Success)` recorded → `Task 5` completes).
- `TC-REL-007`, `TC-REC-004`, `TC-REC-006`, and `TC-REC-007` pass end-to-end against live Postgres + Devnet.

---

### Stage 8 — Incremental Frontend Live Sync & Opt-In Wallet Integration
**Depends On:** Stage 5 + Stage 7 (UI plumbing can begin in parallel after Stage 5).  
**Goal:** Wire the existing Obsidian & Liquid-Glass pages cleanly to real SSE updates, AI failure diagnostics, and opt-in Solana wallet signing without redesigning the UI or burdening non-crypto users.

**Concrete Tasks (Preserving Every Existing Page & Layout):**
1. **Opt-In Wallet Provider (`src/components/WalletProvider.tsx`):** Lazy-loaded Solana wallet adapter (Phantom, Solflare, Backpack) mounted cleanly without forcing wallet prompts on `/`, `/signup`, `/login`, or standard off-chain workflows (`DEC-003`).
2. **`/settings` Enhancement:** Add **Wallet & Verifiable Signing** section (Connect/Disconnect wallet, SIWS ownership challenge via `POST /api/v1/auth/wallet/challenge` & `verify`, network badge `Devnet`/`Mainnet`, and clear logout cleanup).
3. **`/workflows/new` Enhancement:** Add opt-in **"Verifiable Record (Solana)"** toggle (default OFF for zero friction; when ON and wallet connected, prompts owner signature for `create_workflow` after saving draft, showing crisp `Signing → Confirming → Finalized` state pill) + wire draft editing (`PUT /definition`).
4. **`/workflows/[id]` Enhancement:**
   - Subscribe to live SSE `/events/stream` (replacing manual refresh; fallback polling on transient disconnect).
   - Add **AI Failure Diagnosis** panel inside the Task Inspector Recovery tab (`POST .../diagnose`).
   - Display **Verifiable Proof Strip** (on-chain PDA address, `definition_version`, `finalized` status badge, per-attempt immutable `ExecutionAttestation` link) when Verifiable Mode is enabled.
   - Trigger owner wallet signature when changing status (`set_workflow_status`) on verifiable workflows.
5. **`/executors` Enhancement:** Display optional Solana signing public key + per-workflow on-chain permission status (`Authorized` / `Revoked — Reactivatable`) and trigger `authorize_executor` / `set_executor_active` for verifiable workflows.
6. **`/approvals` & `/audit` Enhancement:** Optional wallet-signed approval attestation in `/approvals` (still strictly disabled offline per `DEC-015`) and finalized transaction signature links in `/audit`.
7. **End-to-End QA & Documentation Sync:** Execute Playwright E2E suite (desktop + mobile viewport + offline PWA verification), update `docs/engineering/TEST_CASES.md`, `docs/status/CURRENT_STATE.md`, and `CHANGELOG.md`.

**Exit Criteria:**
- All existing off-chain workflows continue working with zero wallet required.
- Opt-in verifiable workflows complete full lifecycle from browser wallet signature through Devnet finalization and indexed display in `/workflows/[id]` and `/audit`.
- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, Rust `cargo test`, Anchor contract tests, and Playwright E2E suite all pass with zero fabricated results.

---

## 3. Recommended Immediate Next Step (Once Approved)

Upon your approval of decisions **`OD-1` through `OD-7`** in [`EXISTING_ARCHITECTURE_AUDIT.md`](./EXISTING_ARCHITECTURE_AUDIT.md), execute **Stage 1** first as three crisp, atomic commits:
1. Update `DECISIONS_LOG.md` & `SMART_CONTRACT_SPEC.md` to lock `DEC-010` and the Section 4 v1 coordination program specification.
2. Implement RFC 8785 canonical domain-separated hashing (`RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`) with shared golden fixtures across TypeScript and Rust.
3. Build the reusable custom-made Liquid-Glass `<RangeSlider />` (replacing the native range input on `/executors`) and fix the `/settings` workspace creation payload mismatch.
