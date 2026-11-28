# RELAY — Testing Strategy & Adversarial Verification

> **Document Status:** `PROPOSED` (Testing Architecture, CI Quality Gates & Property/Chaos Methodology) | **Current Execution Status:** `NOT RUN` (No implementation code exists yet)  
> **Last Updated:** 2026-11-28  
> **Owner:** QA Engineering & Principal Architecture  
> **Companion Document:** Complete executable catalog of 83 test cases in [`TEST_CASES.md`](./TEST_CASES.md).

---

## 1. Testing Philosophy (`CONFIRMED` Principle)

Testing in RELAY is **not** an afterthought appended after features are coded; it is an integral part of the execution protocol's correctness proof. Because RELAY promises fault-tolerant orchestration across unreliable networks, probabilistic AI agents, multi-tenant users, offline PWAs, and optional Solana escrow:

1. **Test Failure Paths as First-Class Behavior:** Crashes, stale fencing tokens, duplicate callbacks, expired leases, prompt injections, and offline conflicts must be tested as thoroughly as happy paths.
2. **Never Fabricate Test Results (`CONFIRMED` Anti-Hallucination Rule):** Every test case remains `NOT RUN` until executed against real code with recorded evidence.
3. **Invariant-Driven Correctness:** Core state-machine, tenant-isolation, and financial invariants must be verified via automated property-based and concurrent adversarial tests, not just hand-picked examples.

---

## 2. Comprehensive Testing Levels (`PROPOSED`)

All 17 required testing layers and their exact verification responsibilities:

| # | Testing Level | Scope & What It Verifies | Execution Cadence | Target Phase |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Unit Tests** | Pure domain logic: Kahn's DAG cycle detector, state-transition guard matrices, backoff/jitter math, expression AST evaluator, secret redaction filter, JSON Schema validators. | Every commit (PR gate, < 60s) | Phase 1+ |
| 2 | **Integration Tests** | Module interactions against real ephemeral relational DB & local object storage: transactional outbox, `SKIP LOCKED` claiming, optimistic locking, KMS mock encryption. | Every PR gate | Phase 1+ |
| 3 | **API Tests** | Full HTTP/SSE route verification: request validation, status codes, error envelopes, `Idempotency-Key` replay/conflict, pagination, rate limiting, CORS/CSP/CSRF headers. | Every PR gate | Phase 1+ |
| 4 | **Database Tests** | Migration up/down/reversibility, partial unique active-lease index, AI human-approval `CHECK` constraint, `audit_logs` append-only privilege check, query plan (`EXPLAIN`) regression checks. | Every PR touching schema | Phase 1+ |
| 5 | **Contract Tests** | Schema compatibility between Backend API and Frontend PWA client, between RELAY and external executor/webhook payload versions, and between Capability `v1`/`v2` schemas. | Every PR modifying contracts | Phase 2+ |
| 6 | **Workflow Engine Tests** | Complete DAG topologies (sequential, parallel fan-out, fan-in, conditional branches, failure isolation, partial-completion preservation, pause/resume/cancel). | Every PR gate | Phase 1+ |
| 7 | **Executor Tests** | Pull-worker claiming, webhook dispatch signing, heartbeat lease renewal, stale fencing-token rejection, pre-signed artifact upload checksum verification. | Every PR gate | Phase 2+ |
| 8 | **AI Planner & Agent Tests** | Recorded/deterministic mock LLM responses covering valid plans, clarifying questions, malformed JSON repair, hallucinated capabilities, prompt injection, tool allowlist blocks, loop/budget cutoffs. | Every PR (mocked) + nightly evals (live staging LLM) | Phase 2 / 3 |
| 9 | **Security Tests** | Cross-tenant isolation matrix, IDOR fuzzing, vertical/horizontal privilege escalation, XSS/CSRF/Clickjacking header checks, SSRF private-IP/redirect tests, webhook replay/HMAC checks, SAST & dependency SCA. | Every PR (core) + pre-release full suite | Phase 1+ |
| 10 | **PWA Tests** | Web App Manifest validity, Service Worker install/activate/update, Cache Storage audit (zero sensitive API responses), offline app boot, IndexedDB drafts, reconnect sync, conflict modal, logout cache wipe. | Every PR touching frontend | Phase 2+ |
| 11 | **Browser Compatibility Tests** | Matrix execution across Chromium (Desktop & Android emulation), Firefox, and WebKit/Safari (including iOS graceful degradation when `SyncManager`/Push unavailable). | Nightly & pre-release | Phase 2+ |
| 12 | **Accessibility (a11y) Tests** | Automated WCAG 2.1 AA checks (axe-core: contrast, ARIA roles, labels) + scripted keyboard-only navigation across dashboard, workflow builder, graph/list toggle, and approval dialog. | Every PR (automated) + pre-release manual screen-reader pass | Phase 2+ |
| 13 | **Performance Tests** | API p95 latency regression, DAG validation timing on 200–1,000 node graphs, frontend Lighthouse metrics, rendering frame rate on large workflow lists/graphs. | Nightly / release candidate | Phase 2+ |
| 14 | **Load & Soak Tests** | Sustained concurrent workflow execution, noisy-neighbor multi-tenant fairness, DB connection pool & outbox throughput stability over multi-hour soak runs. | Pre-release & scaling milestones | Phase 3+ |
| 15 | **End-to-End (E2E) Tests** | Full user journeys in real headless browser against running backend + workers: Signup -> Onboard -> AI/Manual Create -> Approve -> Execute -> Fail & Recover -> Audit. | Every release PR / staging deploy | Phase 2+ |
| 16 | **Solana Program Tests** | Local validator (`solana-test-validator` / LiteSVM / Bankrun) tests for all instructions, PDA seeds, signer/owner/mint checks, duplicate settlement, overflow boundaries, CU profiling, and Devnet upgrade-compatibility tests. | Every PR touching `programs/` | Phase 4 |
| 17 | **Recovery & Chaos Tests** | Fault injection: `SIGKILL` workers mid-task, drop DB connections, inject network latency/partitions, duplicate webhook bursts, out-of-order callbacks, simulated LLM/RPC outages. | Nightly staging / pre-release | Phase 2+ |

---

## 3. Property-Based & Adversarial Testing (`PROPOSED`)

Hand-written unit tests miss subtle interleavings in distributed workflows and smart contracts. RELAY mandates automated **property-based testing** and **adversarial simulation** for its core engines:

### 3.1 Target Adversarial Domains
1. **Randomized Workflow DAG Generation:** Generate thousands of random acyclic and cyclic graphs (dense fan-in/fan-out, disconnected components, conditional branches) to verify Kahn's validator never panics, always rejects cycles, and executes every valid DAG to completion in valid topological order.
2. **Concurrent Execution Fuzzing:** Spawn 20–100 concurrent threads/coroutines racing to claim the same task, submit conflicting results, cancel while completing, or approve while timing out.
3. **Random State-Transition Walks:** Issue random sequences of legal and illegal API/engine transitions against workflows and tasks to prove the state machine never enters an impossible state or leaves terminal states.
4. **Duplicate & Out-of-Order Message Chaos:** Randomly duplicate (2x–5x), reorder, and delay outbox events, executor callbacks, and webhooks under an adversarial network proxy.
5. **Repeated Solana Transaction Replay:** Submit duplicated settlement, verification, funding, and refund instructions across randomized account permutations and `u64` boundary values.
6. **Malicious Executor & Prompt Injection Corpus:** Maintain a versioned regression corpus of poisoned JSON payloads, oversized files, XSS strings, SSRF redirect chains, and indirect prompt-injection documents run continuously against Verification, Tool Proxy, and UI renderers.
7. **Unexpected Network Interruption & Conflicting State Updates:** Drop client connectivity mid-draft/mid-approval and inject concurrent online server mutations to prove server authority and non-destructive conflict resolution.

### 3.2 Mandatory System Invariants (Must Hold Under ALL Property/Chaos Tests)

| Invariant ID | Formal Statement (`CONFIRMED` Protocol Truth) |
| :--- | :--- |
| **`INV-001`** | **No Premature Execution:** No task ever enters `RUNNING` while any required upstream dependency is not `COMPLETED`. |
| **`INV-002`** | **Single Active Lease:** At any instant, a task has at most **one** `Assignment` in `ACTIVE`/`ACCEPTED` state. |
| **`INV-003`** | **Monotonic Fencing:** Every new attempt on a task has strictly greater `fencing_token`, and no submission with `token < task.fencing_token` ever mutates task state. |
| **`INV-004`** | **Terminal Immutability:** Once a workflow is `COMPLETED`/`CANCELLED` or a task is `COMPLETED`/`CANCELLED`, its status never transitions again. |
| **`INV-005`** | **Preservation of Verified Work:** Recovery or failure of task `T_j` never revokes or erases the `COMPLETED` status or verified output of any previously completed task `T_i`. |
| **`INV-006`** | **Mandatory Human Approval for AI Plans:** No workflow with `authoring_mode = AI_ASSISTED` ever enters `ACTIVE` with `plan_approved_by_user_id IS NULL`. |
| **`INV-007`** | **Mandatory Verification:** No task reaches `COMPLETED` without at least one `PASSED` `VerificationRecord` covering all configured gates. |
| **`INV-008`** | **Strict Tenant Isolation:** No API call, SSE stream, or executor claim by workspace `W_A` ever reads or mutates a resource belonging to workspace `W_B`. |
| **`INV-009`** | **No Auto-Retry of Ambiguous External Writes:** No task with `side_effect_class = NON_IDEMPOTENT_EXTERNAL` automatically creates Attempt `N+1` after an ambiguous timeout/expiry. |
| **`INV-010`** | **Escrow Conservation (`P1` Solana):** For every `TaskEscrowRecord`, `total_settled + total_refunded + current_vault_balance == total_funded`, and `settle_task_escrow` executes at most once per task. |

---

## 4. Test Environment & CI Gating Rules (`PROPOSED`)

- **No Merging Without Green Gates:** Pull requests must pass linting, type-checking, secret scanning, unit tests, DB/API integration tests, and security regression tests before merge.
- **Deterministic Fixtures:** Unit/integration/AI tests use deterministic seeds and recorded HTTP/LLM fixtures so CI never flakes due to external vendor outages.
- **Staging Shadow / Chaos Validation:** Before promoting any staging release to production, automated E2E + chaos recovery + PWA Lighthouse + WCAG axe suites must pass cleanly.
