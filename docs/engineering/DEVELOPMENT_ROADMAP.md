# RELAY — Development Roadmap & Sequenced Execution Plan

> **Document Status:** `PROPOSED` (Phased Engineering Sequence & Exit Gates)  
> **Last Updated:** 2026-11-28  
> **Owner:** Principal Software Architect & Product  
> **Core Principle:** Build the deterministic, fault-tolerant execution engine **first**, validate reliability and security early, ship an honest Web/PWA MVP, and layer autonomous AI agents and selective Solana settlement only after the core control plane is rock-solid.

---

## 1. Phase Overview (`PROPOSED`)

```mermaid
flowchart LR
    P0["Phase 0: Decisions & Repo Bootstrap"] --> P1["Phase 1: Deterministic Engine Core"]
    P1 --> P2["Phase 2: Web/PWA MVP & Manual/AI Plan"]
    P2 --> P3["Phase 3: AI Agents, OAuth & Auto-Recovery"]
    P3 --> P4["Phase 4: Solana Devnet Escrow & Anchors"]
    P4 --> P5["Phase 5: Scale, Enterprise & Extensions"]
```

---

## 2. Detailed Phase Specifications & Exit Gates (`PROPOSED`)

### Phase 0 — Architectural Decisions & Foundation Bootstrap
- **Goal:** Resolve blocking technology choices (`DEC-004` through `DEC-013`), initialize version control, establish CI quality gates, and create the clean modular monolith workspace skeleton.
- **Blocking Unresolved Decisions:**
  - `DEC-004` (Modular Monolith confirmation)
  - `DEC-005` (Relational Database selection)
  - `DEC-006` (Frontend Web/PWA framework)
  - `DEC-007` (Backend runtime/language)
  - `DEC-008` (Authentication strategy)
  - `DEC-009` (Transactional outbox/queue strategy)
  - `DEC-011` (LLM adapter provider strategy)
  - `DEC-012` (Object storage provider)
  - `DEC-013` (KMS / Secrets vault)
- **Deliverables:** Initialized Git repo, CI pipeline (lint, typecheck, secret scan, test harness), local dev environment, baseline structured logger with secret redaction, baseline DB migration toolchain.
- **Exit Gate:** CI runs green on empty skeleton; all Phase 0 `DEC-*` items promoted from `UNRESOLVED` to `CONFIRMED` in [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md).

---

### Phase 1 — Deterministic Workflow Engine & Multi-Tenant Control Plane (`P0-MVP` Core)
- **Goal:** Prove RELAY's foundational reliability promise in code before building advanced UX or AI autonomy.
- **Deliverables:**
  - Auth, Users, Workspaces, Memberships, RBAC, and tenant isolation middleware (`UC-015` baseline).
  - Core relational schema migrations (`workflows`, `tasks`, `dependencies`, `capabilities`, `executors`, `assignments`, `execution_attempts`, `execution_results`, `verification_records`, `approvals`, `workflow_events`, `audit_logs`, `recovery_operations`, `idempotency_keys`, `outbox_events`).
  - Deterministic Validator (iterative Kahn's cycle check, schema compatibility, capability existence).
  - Authoritative Workflow & Task State Machines (`WORKFLOW_ENGINE.md`) with optimistic locking.
  - Task Scheduler (`SKIP LOCKED`), Execution Leases, Monotonic Fencing Tokens, Lease Reaper, Transactional Outbox Relay.
  - Independent Verification Service (Gate 1 JSON Schema, Gate 2 Deterministic Rules, Artifact SHA-256 checks).
  - Failure classification, exponential backoff + jitter retries, strict `NON_IDEMPOTENT_EXTERNAL` safety gate (`INV-009`), manual operator recovery (`UC-008`, `UC-009`, `UC-014`, `UC-017`).
  - Append-only `audit_logs` (`UC-018`) & KMS-encrypted `credentials_metadata` foundation.
- **Exit Gate:** 100% pass on Phase 1 unit, DB, concurrency race (`TC-ASG-004`), crash recovery (`TC-REL-002`, `TC-REL-003`), cross-tenant isolation (`TC-AUTH-004`), and invariants `INV-001` through `INV-009`.

---

### Phase 2 — Web & PWA MVP, Human Approvals, Manual + AI Planning (`P0-MVP` Release)
- **Goal:** Deliver a usable, accessible, installable Web + PWA product enabling real digital workflows end-to-end.
- **Deliverables:**
  - Public landing/trust pages, wallet-free authentication & guided first-time onboarding (`USER_FLOWS.md` Sec 1–3).
  - Responsive Dashboard prioritizing Pending Approvals and Failed/Recovering Workflows.
  - Manual Workflow Builder (`UC-003`) + AI-Assisted Planner (`UC-002`) with clarifying questions, strict schema validation, unresolved-capability badges, and **mandatory human approval gate (`DEC-002`)**.
  - Interactive Desktop DAG canvas + Accessible Mobile Stage/Dependency List view (`UX_REQUIREMENTS.md`).
  - Human Approval Interface with evidence inspection, rationale, timeout/escalation (`UC-010`).
  - Human executors + custom HTTPS webhook/API executors with SSRF filtering & HMAC verification (`UC-005`, `UC-013`, `UC-020` basic).
  - Live SSE execution monitoring (`UC-012`), Audit History UI (`UC-018`), In-App + Email Notifications (`UC-019`).
  - PWA Shell: Web App Manifest, safe Service Worker (app shell only, zero sensitive API cache), offline read-only summaries, local IndexedDB drafts, reconnect sync & conflict resolution, logout cache wipe (`PWA_ARCHITECTURE.md`).
- **Exit Gate:** All `P0` test cases in [`TEST_CASES.md`](./TEST_CASES.md) pass (`TC-AUTH-*`, `TC-WFC-*`, `TC-WFE-*`, `TC-ASG-*`, `TC-REL-*`, `TC-REC-*`, `TC-VER-*`, `TC-PWA-*`), WCAG 2.1 AA automated + keyboard audit passes, security regression & SSRF/XSS/CSRF suite passes.

---

### Phase 3 — Autonomous AI Agents, OAuth Integrations, Automated Reassignment & Web Push (`P1-Post-MVP`)
- **Goal:** Expand execution breadth safely with bounded autonomous AI agents, richer connectors, and automated failover.
- **Deliverables:**
  - `agent_registrations` + Agent Orchestrator with server-side Tool Proxy, default-deny tool allowlists, hard token/USD spend caps, loop breakers, and prompt-injection telemetry (`UC-016`, `AI_ORCHESTRATION.md`).
  - Conditional workflow branching (`REQ-FUNC-009`) & independent verification agents (`Gate 5`) + `DISPUTED` resolution UI.
  - Automated alternate-executor reassignment & compensating task execution hooks (`UC-009`, `UC-011`).
  - OAuth2 Integration Connector catalog with proactive token refresh & per-integration circuit breakers (`UC-020`).
  - Organisation multi-workspace governance, fine-grained workflow ACLs, optional MFA enforcement (`REQ-FUNC-004`).
  - Optional Web Push notifications (with iOS Home Screen guidance and redundant in-app/email channels).
  - POPIA/GDPR self-service account deletion/de-identification & data export tooling (`PRIVACY_AND_DATA_GOVERNANCE.md`).
- **Exit Gate:** All `TC-AI-*` and `P1` security/agent adversarial tests pass; sustained load/soak tests meet Phase 3 latency targets.

---

### Phase 4 — Selective Solana Devnet Integration & Security Audit (`P1-Post-MVP` Beta)
- **Goal:** Deliver verifiable on-chain workflow commitments and conditional escrow for opt-in workflows—without impacting standard off-chain workflows.
- **Blocking Unresolved Decision:** `DEC-010` (Anchor vs. Native Solana Rust framework).
- **Deliverables:**
  - Custom Solana Rust program (`ProtocolConfig`, `WorkflowCommitment`, `TaskEscrowRecord`, `EscrowVault` PDAs) matching [`SMART_CONTRACT_SPEC.md`](../architecture/SMART_CONTRACT_SPEC.md).
  - Local validator test suite + fuzzing + CU profiling + V1-to-V2 upgrade compatibility rehearsal.
  - Backend Solana Adapter & Reconciliation Worker (`blockchain_anchors`), primary/secondary RPC failover, `finalized` confirmation handling.
  - Opt-in UI flows for workflow commitment anchoring, escrow funding, dispute resolution, and audit reference verification (zero wallet forced on non-blockchain users).
  - Devnet deployment under hardware multisig upgrade authority.
- **Exit Gate:** All `TC-BC-*` test cases & `INV-010` escrow conservation pass on Localnet and Devnet; **external third-party Solana security audit completed before any Mainnet-Beta deployment**.

---

### Phase 5 — Scale, Monetization, Enterprise Governance & Future Extension Points (`P2-Scale`)
- **Goal:** Scale horizontally on proven bottlenecks, activate sustainable pricing, and open clean extension points for future domains.
- **Deliverables:**
  - Usage-based billing & subscription enforcement wired cleanly to `billing_records` (`PRODUCT_STRATEGY.md`).
  - Read replicas, table partitioning, or dedicated event broker **only where measured telemetry hits scaling triggers** (`PERFORMANCE_AND_SCALABILITY.md` Section 4).
  - Enterprise features: SSO/SAML, regional data residency deployments (South Africa / EU), legal holds, nested sub-workflows.
  - Curated partner capability ecosystem & optional future physical-world task adapters (`PRODUCT_STRATEGY.md` Section 5) leveraging existing human executor, evidence artifact, and escrow primitives.
