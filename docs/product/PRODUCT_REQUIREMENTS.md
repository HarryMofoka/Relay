# RELAY — Product Requirements Document (PRD)

> **Document Status:** `CONFIRMED` (Core Product Objectives & Priority Framing) | `PROPOSED` (Detailed Requirement Specifications & Release Phasing)  
> **Last Updated:** 2026-11-28  
> **Owner:** Product & Principal Architecture  
> **Traceability:** Maps to [`USE_CASES.md`](./USE_CASES.md), [`WORKFLOW_ENGINE.md`](../architecture/WORKFLOW_ENGINE.md), [`TEST_CASES.md`](../engineering/TEST_CASES.md), and [`DEVELOPMENT_ROADMAP.md`](../engineering/DEVELOPMENT_ROADMAP.md).

---

## 1. Priority Tiers & Release Scope (`PROPOSED`)

To protect engineering focus and prevent premature complexity, every requirement is classified into one of three delivery tiers:

| Priority Tier | Scope Definition | Target Milestone |
| :--- | :--- | :--- |
| **`P0-MVP`** | Minimum Viable Protocol required for safe, observable, recoverable digital workflow execution via Web/PWA with manual + AI-assisted planning, human approvals, basic executors, and audit history. | Phase 1–2 (Core Engine + Web/PWA MVP) |
| **`P1-Post-MVP`** | Advanced autonomous AI agent orchestration, multi-integration connector catalog, selective Solana Devnet commitments/escrow, automated fallback reassignment, Web Push, and organization RBAC. | Phase 3–4 (Agents, Integrations, Solana Beta) |
| **`P2-Scale`** | Enterprise governance, multi-org cross-boundary settlement, compensating workflow templates, marketplace economics, high-throughput horizontal scaling, and future physical-world adapter hooks. | Phase 5+ (Scale & Expansion) |

> **Important Scope Rule (`CONFIRMED`):** Not all 20 documented use cases belong in the initial MVP. Every feature must still be architected with clean interfaces so `P1` and `P2` capabilities plug in without rewriting the core execution engine.

---

## 2. Functional Requirements (`PROPOSED`)

### 2.1 Identity, Workspaces, and Access Control

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-FUNC-001` | Users shall register, authenticate, verify email, reset credentials (if password auth is enabled), manage active sessions, and sign out cleanly without requiring a blockchain wallet. | `P0-MVP` | `UC-001` | `PROPOSED` |
| `REQ-FUNC-002` | Every workflow, task, integration, credential metadata record, and audit record shall belong to an explicit Workspace with strict tenant isolation. | `P0-MVP` | `UC-015` | `PROPOSED` |
| `REQ-FUNC-003` | Workspace administrators shall grant, modify, and revoke role-based and workflow-scoped permissions for human members, executors, and AI agents. | `P0-MVP` (basic roles) / `P1-Post-MVP` (fine-grained) | `UC-015` | `PROPOSED` |
| `REQ-FUNC-004` | Organizations shall support multiple Workspaces with centralized membership governance and optional MFA enforcement. | `P1-Post-MVP` | `UC-015` | `PROPOSED` |

### 2.2 Workflow Authoring & Planning

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-FUNC-005` | Users shall manually author workflows consisting of tasks, directed dependencies (sequential, parallel, fan-out, fan-in), capability requirements, schemas, deadlines, retry policies, and verification rules. | `P0-MVP` | `UC-001`, `UC-003` | `PROPOSED` |
| `REQ-FUNC-006` | Users shall submit a natural-language objective to an AI planner that identifies missing information, generates a schema-validated workflow proposal (tasks, DAG, capabilities, inputs/outputs, verification gates, risks), and presents it for review. | `P0-MVP` | `UC-001`, `UC-002` | `PROPOSED` |
| `REQ-FUNC-007` | The system shall **never** automatically activate or execute an AI-generated workflow without explicit authenticated human review and approval (`CONFIRMED` invariant). | `P0-MVP` | `UC-002` | `CONFIRMED` |
| `REQ-FUNC-008` | Prior to transition from `DRAFT` to `READY`, the workflow engine shall deterministically validate DAG acyclicity, dependency existence, schema compatibility between connected tasks, capability availability, and permission feasibility. | `P0-MVP` | `UC-001`, `UC-002`, `UC-003` | `PROPOSED` |
| `REQ-FUNC-009` | Workflows shall support conditional branching expressions evaluated deterministically against verified upstream task outputs. | `P1-Post-MVP` | `UC-003` | `PROPOSED` |

### 2.3 Capability Registry & Executors

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-FUNC-010` | Developers and administrators shall register versioned Capabilities specifying accepted input JSON Schema, expected output JSON Schema, required permission scopes, and side-effect classification (`NONE`, `IDEMPOTENT_EXTERNAL`, `NON_IDEMPOTENT_EXTERNAL`). | `P0-MVP` | `UC-005` | `PROPOSED` |
| `REQ-FUNC-011` | Executors (human, HTTP/app service, or AI agent) shall authenticate independently, bind to declared capabilities, and undergo trust/authorization verification before claiming tasks. | `P0-MVP` (human + HTTP) / `P1-Post-MVP` (autonomous AI agents) | `UC-004`, `UC-005` | `PROPOSED` |
| `REQ-FUNC-012` | Users shall connect, authorize (e.g., OAuth2 or scoped API token), test health, rotate credentials, and disconnect external integrations cleanly. | `P0-MVP` (basic webhook/API) / `P1-Post-MVP` (OAuth connector suite) | `UC-020` | `PROPOSED` |

### 2.4 Execution, Verification, and Human Approvals

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-FUNC-013` | The execution engine shall enforce explicit server-authoritative state machines for Workflows and Tasks, rejecting all invalid or unauthorized state transitions. | `P0-MVP` | `UC-006`, `UC-012` | `PROPOSED` |
| `REQ-FUNC-014` | Tasks shall be assigned to authorized, capability-compatible executors via lease-based claiming with monotonically increasing fencing tokens to prevent duplicate concurrent execution. | `P0-MVP` | `UC-004`, `UC-006`, `UC-014` | `PROPOSED` |
| `REQ-FUNC-015` | All task execution endpoints and callbacks shall require idempotency keys and reject or safely deduplicate repeated requests. | `P0-MVP` | `UC-014` | `PROPOSED` |
| `REQ-FUNC-016` | Submitted task outputs shall pass through an independent Verification Service (JSON Schema validation, deterministic assertions, external checks, or human approval) before unlocking downstream tasks. | `P0-MVP` | `UC-007` | `PROPOSED` |
| `REQ-FUNC-017` | Human approval tasks shall pause affected branches, notify authorized reviewers, display submitted evidence, record approve/reject decisions with rationale, and enforce timeout/escalation policies. | `P0-MVP` | `UC-010` | `PROPOSED` |

### 2.5 Failure Handling, Recovery, Cancellation, and Resumption

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-FUNC-018` | When a task fails or misses its lease/deadline, RELAY shall preserve all `VERIFIED`/`COMPLETED` upstream and sibling tasks without rolling back unrelated completed work (`CONFIRMED` core principle). | `P0-MVP` | `UC-008`, `UC-009` | `CONFIRMED` |
| `REQ-FUNC-019` | The recovery engine shall classify errors as retryable vs. non-retryable, evaluate side-effect safety before retrying, apply exponential backoff with jitter, and route unsafe or exhausted failures to reassignment or manual operator intervention. | `P0-MVP` (retry + manual reassign) / `P1-Post-MVP` (automated fallback routing & compensation) | `UC-008`, `UC-009`, `UC-013` | `PROPOSED` |
| `REQ-FUNC-020` | Authorized users shall pause, resume, or cancel active workflows according to explicit cancellation policies that handle in-flight tasks, pending queues, external side effects, and optional escrow unwind. | `P0-MVP` (pause/cancel) / `P1-Post-MVP` (escrow unwind & compensation) | `UC-011` | `PROPOSED` |
| `REQ-FUNC-021` | After a server crash, worker restart, or network partition, RELAY shall reconstruct active workflow state exclusively from persisted transactional storage and resume eligible tasks without corrupting state. | `P0-MVP` | `UC-017` | `PROPOSED` |

### 2.6 Monitoring, Audit History, and Notifications

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-FUNC-022` | Users and operators shall monitor live workflow graphs, task states, attempt logs, error diagnostics, and recovery actions from desktop and mobile views. | `P0-MVP` | `UC-012` | `PROPOSED` |
| `REQ-FUNC-023` | Every workflow definition change, approval, assignment, attempt, verification decision, failure, recovery, and permission mutation shall append an immutable, timestamped, actor-attributed audit record. | `P0-MVP` | `UC-018` | `PROPOSED` |
| `REQ-FUNC-024` | Users shall configure and receive event notifications (in-app inbox + email at MVP; Web Push + webhooks in `P1`) for approvals, failures, reassignments, and completions; critical alerts shall never rely solely on Web Push. | `P0-MVP` (in-app + email) / `P1-Post-MVP` (Web Push + Slack/webhook) | `UC-019` | `PROPOSED` |

---

## 3. AI & Agent Requirements (`PROPOSED`)

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-AI-001` | AI Planner output shall conform strictly to a versioned JSON Schema; invalid planner payloads shall be rejected and retried with validation errors or surfaced cleanly for manual editing. | `P0-MVP` | `UC-002` | `PROPOSED` |
| `REQ-AI-002` | AI Planner shall only reference capabilities that actually exist in the workspace's authorized Capability Registry or explicitly mark missing capabilities as "unresolved requirement" placeholders requiring user action. | `P0-MVP` | `UC-002` | `PROPOSED` |
| `REQ-AI-003` | AI Execution Agents shall operate under strict least-privilege capability tokens with explicit tool allowlists, resource boundaries, token/cost caps, and wall-clock timeouts. | `P1-Post-MVP` | `UC-006`, `UC-016` | `PROPOSED` |
| `REQ-AI-004` | Untrusted external inputs (documents, web content, third-party API payloads) passed to AI agents shall be isolated as data rather than privileged instructions, with prompt-injection defenses and output schema verification. | `P0-MVP` (planner) / `P1-Post-MVP` (agents) | `UC-016` | `PROPOSED` |
| `REQ-AI-005` | AI self-reported confidence scores shall **never** satisfy a verification gate on their own (`CONFIRMED` principle). | `P0-MVP` | `UC-007`, `UC-016` | `CONFIRMED` |

---

## 4. Web & Progressive Web App Requirements (`PROPOSED`)

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-PWA-001` | RELAY shall operate as a responsive web application across modern desktop and mobile browsers (Chrome, Edge, Firefox, Safari/iOS) and be installable as a PWA with a valid Web App Manifest and HTTPS. | `P0-MVP` | `UC-012` | `PROPOSED` |
| `REQ-PWA-002` | Complex workflow graphs shall automatically degrade or toggle cleanly to accessible list/timeline views on narrow viewports (< 768px). | `P0-MVP` | `UC-012` | `PROPOSED` |
| `REQ-PWA-003` | While offline, the PWA shall permit viewing previously synced non-sensitive workflow summaries and drafting local workflow objectives, while clearly indicating offline status and blocking authoritative server mutations (approvals, task claims, activations, settlements). | `P0-MVP` (offline shell + drafts) / `P1-Post-MVP` (reconciliation queue) | `UC-017` | `PROPOSED` |
| `REQ-PWA-004` | The client shall never misrepresent a locally queued draft or unsynced change as confirmed server-side state (`CONFIRMED` principle). | `P0-MVP` | `UC-017` | `CONFIRMED` |
| `REQ-PWA-005` | The Service Worker shall cache only static application shell assets and strictly non-sensitive, explicitly opted-in views—never credentials, tokens, or restricted payloads—and shall purge local caches upon logout. | `P0-MVP` | `UC-015` | `PROPOSED` |
| `REQ-PWA-006` | The UI shall conform to WCAG 2.1 Level AA for contrast, keyboard navigation, focus management, ARIA landmarks, and reduced-motion preferences. | `P0-MVP` | All | `PROPOSED` |

---

## 5. Security & Privacy Requirements (`PROPOSED`)

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-SEC-001` | All external traffic shall require TLS 1.2+ (HTTPS/WSS), strict Content Security Policy (CSP), HSTS, and secure cookie/CSRF controls. | `P0-MVP` | All | `PROPOSED` |
| `REQ-SEC-002` | All integration secrets and credentials shall be encrypted at rest using envelope encryption (KMS-backed), never exposed in plaintext logs, never sent to AI agents directly, and scoped to minimum permissions. | `P0-MVP` | `UC-015`, `UC-020` | `PROPOSED` |
| `REQ-SEC-003` | Every API endpoint shall enforce server-side authentication, tenant/workspace ownership checks (preventing IDOR), input validation, and rate limiting. | `P0-MVP` | All | `PROPOSED` |
| `REQ-SEC-004` | Webhook ingress shall verify cryptographic signatures and timestamp freshness windows, while outbound integration calls shall enforce SSRF protection (blocking private/metadata IP ranges). | `P0-MVP` | `UC-013`, `UC-020` | `PROPOSED` |
| `REQ-SEC-005` | Data handling shall comply with South Africa's POPIA (including Sections 14 and 24) and GDPR where applicable, supporting data export, deletion/de-identification, and zero PII on public blockchains. | `P0-MVP` (classification & zero PII on-chain) / `P1-Post-MVP` (automated DSAR workflows) | `UC-018` | `PROPOSED` |

---

## 6. Solana & Blockchain Requirements (`PROPOSED`)

| Req ID | Requirement | Priority | Related UCs | Status |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-BC-001` | Ordinary workflow authoring, onboarding, and digital execution shall operate 100% off-chain with zero wallet requirement (`CONFIRMED` principle). | `P0-MVP` | `UC-001`–`UC-010` | `CONFIRMED` |
| `REQ-BC-002` | Where enabled for a workflow (e.g., cross-organization commitment, conditional escrow, or verifiable audit anchor), RELAY shall interact with a custom Solana Rust program deployed initially to **Solana Devnet**. | `P1-Post-MVP` | `UC-007`, `UC-011`, `UC-018` | `PROPOSED` |
| `REQ-BC-003` | On-chain accounts shall store strictly cryptographic hashes/commitments, authority public keys, escrow parameters, and compact status enums—never raw PII, credentials, or sensitive workflow documents. | `P1-Post-MVP` | `UC-018` | `CONFIRMED` |
| `REQ-BC-004` | The backend shall treat submitted Solana transactions as `PENDING_CONFIRMATION` until achieving the configured commitment level (`confirmed` for UI progress, `finalized` for irreversible settlement) and shall run reconciliation against on-chain account state. | `P1-Post-MVP` | `UC-011`, `UC-017` | `PROPOSED` |

---

## 7. Non-Functional Requirements Summary (`PROPOSED` Targets)

> **Notice:** All numerical figures below are **`PROPOSED` design targets**, not measured production benchmarks. Detailed capacity analysis lives in [`PERFORMANCE_AND_SCALABILITY.md`](../engineering/PERFORMANCE_AND_SCALABILITY.md).

| Req ID | Category | Proposed Target | Priority |
| :--- | :--- | :--- | :--- |
| `REQ-NFR-001` | API Latency | p95 synchronous control-plane read/write API response < 300 ms (excluding AI inference and external integrations). | `P0-MVP` |
| `REQ-NFR-002` | Dispatch Latency | p95 task readiness-to-dispatch scheduling delay < 2 seconds under nominal MVP load. | `P0-MVP` |
| `REQ-NFR-003` | Durability | Zero acknowledged workflow state transitions lost on single application process restart (transactional persistence). | `P0-MVP` |
| `REQ-NFR-004` | Availability | 99.5% control-plane availability during beta; architecture capable of 99.9% in production. | `P1-Post-MVP` |
| `REQ-NFR-005` | Observability | 100% of execution logs structured (JSON) with `correlation_id`, `workspace_id`, `workflow_id`, `task_id`, and `attempt_id`, with automated secret redaction. | `P0-MVP` |
| `REQ-NFR-006` | Graph Scale | Support workflows up to 200 tasks in MVP UI cleanly and 1,000+ tasks at engine scale (`P1`/`P2`). | `P0-MVP` / `P2-Scale` |

---

## 8. Requirement Acceptance Gate (`CONFIRMED`)

No feature shall be marked `IMPLEMENTED` or `TESTED` in [`CURRENT_STATE.md`](../status/CURRENT_STATE.md) until:
1. Code exists in the repository matching the approved specification.
2. Associated test cases in [`TEST_CASES.md`](../engineering/TEST_CASES.md) are executed with recorded passing results.
3. Security controls mapped in [`SECURITY_THREAT_MODEL.md`](../security/SECURITY_THREAT_MODEL.md) are verified.
