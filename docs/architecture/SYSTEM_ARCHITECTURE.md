# RELAY — System Architecture

> **Document Status:** `PROPOSED` (Architecture Style, Component Decomposition & Sequences) | `UNRESOLVED` (Specific Stack Selections — see [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md))  
> **Last Updated:** 2026-11-28  
> **Owner:** Principal Software Architect  
> **Traceability:** Implements [`PRODUCT_REQUIREMENTS.md`](../product/PRODUCT_REQUIREMENTS.md) and aligns with [`WORKFLOW_ENGINE.md`](./WORKFLOW_ENGINE.md), [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md), [`API_CONTRACTS.md`](./API_CONTRACTS.md), [`PWA_ARCHITECTURE.md`](./PWA_ARCHITECTURE.md), and [`SMART_CONTRACT_SPEC.md`](./SMART_CONTRACT_SPEC.md).

---

## 1. Architectural Strategy & Trade-Off Analysis (`PROPOSED` — `DEC-004`)

Before selecting deployment topology, RELAY evaluates architectural patterns strictly against **Principle 1 (Reliability over unnecessary complexity)** and **Principle 13 (Modular and extensible architecture)**.

### 1.1 Modular Monolith vs. Microservices

| Dimension | Modular Monolith (`PROPOSED` for MVP & Phase 1–3) | Microservices (`DEFERRED` until proven bottlenecks) |
| :--- | :--- | :--- |
| **Transactional Integrity** | Strong single-DB ACID transactions across workflow state, task leases, idempotency keys, and outbox events. | Requires distributed sagas/2PC for basic state consistency; drastically increases split-brain bug surface. |
| **Operational Complexity** | Single deployable control-plane binary/bundle + stateless worker process(es). Simple CI/CD, logging, and local dev. | Service mesh, distributed schema versioning, network partitions between internal modules, high ops overhead. |
| **Failure Modes** | In-process module calls cannot partially fail over the network; crashes recover cleanly from durable DB state. | Network timeouts, partial upgrades, cascading retries between internal services. |
| **Future Extraction** | Enforced strict internal module interfaces allow extracting high-load modules (e.g., AI Orchestrator, Integration Workers, Notification Dispatcher) independently later. | Upfront tax paid before product-market fit or bottleneck evidence exists. |

**Recommendation (`PROPOSED` — `DEC-004`):** Build RELAY initially as a **Modular Monolith** split into two runtime process roles sharing one strongly consistent relational database:
1. **Control-Plane API Server(s)** (stateless, horizontally scalable HTTP/SSE endpoints handling auth, workflow authoring, approvals, executor callbacks, and queries).
2. **Background Worker Process(es)** (stateless, horizontally scalable workers running the Task Scheduler, Lease Reaper, Outbox Relay, Verification Worker, Recovery Engine, Integration/Agent Dispatchers, Notification Dispatcher, and Solana Reconciliation Worker).

### 1.2 Execution & Messaging Pattern Trade-Offs

| Pattern | Assessment for RELAY |
| :--- | :--- |
| **Synchronous Execution** | Appropriate **only** for short, deterministic control-plane mutations (create draft, submit approval, validate DAG, query state). **Never** execute external APIs, AI inference, or Solana transactions inline inside an HTTP request handler. |
| **Asynchronous Job Queues + Transactional Outbox (`PROPOSED`)** | Every workflow state transition atomically writes both the new entity state AND an outbox/job record in the same relational transaction. Workers poll/consume jobs durably, eliminating dual-write inconsistency between DB and queue (`DEC-009`). |
| **Event-Driven Architecture (Internal Domain Events)** | Valuable logically (append-only `WorkflowEvents` + outbox fan-out to Notifications, Audit, SSE subscribers, and Metrics), implemented initially over the relational outbox rather than introducing Kafka/Pulsar prematurely. |

---

## 2. Logical Components & Responsibilities (`PROPOSED`)

All 18 logical components represent **distinct architectural responsibilities**, packaged initially as clean modules within the Modular Monolith + Worker runtime and isolated external edges:

| # | Logical Component | Deployment Role (MVP `PROPOSED`) | Primary Responsibility |
| :--- | :--- | :--- | :--- |
| 1 | **Web Application** | Frontend SPA/SSR Bundle | Public marketing site, responsive dashboard, workflow builder, DAG/list viewer, approval UI, settings. |
| 2 | **PWA Client Layer** | Browser Service Worker + IndexedDB | App shell caching, installability manifest, offline read-only summaries, local draft staging, reconnect sync, optional Web Push subscription. |
| 3 | **Authentication & Identity** | Control-Plane Module (+ IdP if chosen) | User identity, credential verification, MFA, session lifecycle, executor/agent token issuance & revocation (`DEC-008`). |
| 4 | **Backend API Gateway / Layer** | Control-Plane HTTP/SSE Server | TLS termination (edge), request validation, idempotency middleware, tenant/RBAC authorization, rate limiting, live SSE/WS updates. |
| 5 | **Workflow Management Service** | Control-Plane Domain Module | Workflow CRUD, versioning, manual authoring, deterministic DAG/schema validation (`DRAFT` -> `VALIDATING` -> `READY`), pause/cancel commands. |
| 6 | **Workflow Execution Engine** | Core Domain Module (API + Worker) | Authoritative Workflow & Task state machines, dependency resolution, lease/fencing token enforcement, transactional transitions. |
| 7 | **Task Scheduler & Lease Reaper** | Background Worker Module | Matches `READY` tasks to eligible executors, dispatches jobs, sweeps expired leases/deadlines/approval timeouts. |
| 8 | **Executor Registry** | Control-Plane Domain Module | Manages human/app/AI executors, versioned capability contracts, trust status, health telemetry, and credential bindings. |
| 9 | **AI Planning Service** | Async Worker / Bounded API Module | Calls LLM providers with workspace capability metadata, asks clarifying questions, produces schema-validated `DRAFT` proposals (`DEC-011`). |
| 10 | **Agent Orchestration** | Worker Module (`P1` full autonomy) | Dispatches tasks to registered AI agents with least-privilege scoped tokens, enforces tool allowlists, token/cost caps, and loop breakers. |
| 11 | **Verification Service** | Worker Module | Independent validation of submitted results: JSON Schema, deterministic assertions, artifact integrity, external confirmations, human approval routing. |
| 12 | **Recovery Service** | Worker Module | Error classification, side-effect safety checks, exponential backoff + jitter scheduling, alternate executor reassignment, compensation coordination. |
| 13 | **Notification Service** | Worker Module | Persistent in-app notifications, email dispatch, optional Web Push (`P1`), escalation routing, delivery retries, secret-free payloads. |
| 14 | **Primary Relational Database** | Managed Relational DB (`DEC-005`) | Authoritative ACID storage for tenants, workflows, tasks, leases, attempts, verifications, approvals, idempotency keys, outbox, and audit logs. |
| 15 | **Queue / Event Infrastructure** | DB-Backed Transactional Outbox/Queue (`DEC-009`) | Durable job delivery and internal domain event fan-out; upgradeable to dedicated broker when measured load warrants. |
| 16 | **File & Object Storage** | Managed S3-Compatible Store (`DEC-012`) | Encrypted storage for large task inputs/outputs, reports, and attachments accessed via short-lived pre-signed URLs with SHA-256 checksums. |
| 17 | **Integration Connectors** | Outbound Worker Adapter Module | Executes scoped HTTP/OAuth integrations with SSRF filtering, KMS-decrypted credentials, timeouts, and per-integration circuit breakers. |
| 18 | **Solana Program & Chain Adapter** | Solana Rust Program + Reconciliation Worker (`P1`) | Optional on-chain commitments, conditional escrow, settlement, and background confirmation/reconciliation against Solana RPC (`DEC-010`). |

---

## 3. High-Level Architecture & Trust Boundaries (`PROPOSED`)

```mermaid
flowchart TB
    subgraph TB1["Trust Boundary 1: Untrusted Client / User Device"]
        WEB["Web App & PWA UI"]
        SW["Service Worker & IndexedDB Cache"]
        WEB <--> SW
    end

    subgraph TB2["Trust Boundary 2: Edge & API Perimeter"]
        EDGE["HTTPS / TLS Edge + WAF / Rate Limit"]
    end

    subgraph TB3["Trust Boundary 3: RELAY Control Plane & Execution Core"]
        API["Control-Plane API Server (Auth, RBAC, Idempotency, Workflow Mgmt, SSE)"]
        ENG["Workflow Execution Engine (State Machines, DAG Eval, Leases)"]
        WRK["Background Workers (Scheduler, Verifier, Recovery, Notifier, Chain Reconciler)"]
        AI_MOD["AI Planning & Agent Orchestrator (Schema Validation, Guardrails, Budgets)"]
        CONN["Integration Connectors (SSRF Filter, Circuit Breakers)"]
        KMS["Secrets / KMS Envelope Encryption"]
        API <--> ENG
        WRK <--> ENG
        WRK --> AI_MOD
        WRK --> CONN
        CONN --> KMS
    end

    subgraph TB4["Trust Boundary 4: Durable Data Plane"]
        DB[("Primary Relational DB (State, Outbox/Queue, Audit, Idempotency)")]
        OBJ[("Encrypted Object Storage (Task Artifacts)")]
        ENG <--> DB
        WRK <--> DB
        API <--> OBJ
    end

    subgraph TB5["Trust Boundary 5: External Untrusted / Semi-Trusted Dependencies"]
        LLM["External LLM Provider APIs"]
        EXT_API["External SaaS / Webhook APIs"]
        AGENTS["External AI Agents & App Executors"]
        SOL["Solana RPC & Custom Rust Program (P1)"]
        EMAIL["Email / Web Push Providers"]
    end

    WEB <--> EDGE
    EDGE <--> API
    AI_MOD <--> LLM
    CONN <--> EXT_API
    WRK <--> AGENTS
    AGENTS --> EDGE
    WRK <--> SOL
    WRK --> EMAIL
```

### Explicit Trust Boundary Rules (`CONFIRMED` Security Posture)
1. **TB1 -> TB2/TB3:** Never trust client state, offline queues, client-supplied tenant IDs, or client-computed state transitions. Every command is re-authenticated and re-authorized server-side.
2. **TB3 -> TB5 (LLMs & AI Agents):** Treat all LLM responses and AI agent outputs as **untrusted external input**. Validate against strict schemas, never pass raw user integration secrets to LLMs/agents, and never accept agent self-verification.
3. **TB3 -> TB5 (External APIs & Webhooks):** Enforce outbound SSRF IP/CIDR blocks and strict timeouts; verify cryptographic signatures and freshness on all inbound webhooks.
4. **TB3 -> TB5 (Solana RPC):** Treat RPC nodes as fallible relays; verify on-chain state at appropriate commitment levels (`confirmed`/`finalized`) and never assume a submitted transaction succeeded until reconciled.

---

## 4. Component Responsibility Diagram (`PROPOSED`)

```mermaid
flowchart LR
    subgraph Authoring["Authoring & Governance"]
        WM["Workflow Mgmt"]
        AIP["AI Planner"]
        REG["Executor & Capability Registry"]
        AUTH["Auth & RBAC"]
    end

    subgraph ExecutionCore["Deterministic Execution Core"]
        SM["Workflow & Task State Machines"]
        DAG["DAG & Dependency Evaluator"]
        SCH["Task Scheduler & Lease Reaper"]
        VER["Independent Verification Service"]
        REC["Recovery & Compensation Service"]
    end

    subgraph Adapters["I/O & External Adapters"]
        AGO["Agent Orchestrator"]
        INT["Integration Connectors"]
        NOTIF["Notification Service"]
        SOLA["Solana Chain Adapter (P1)"]
    end

    subgraph Persistence["Persistence"]
        RDB[("Relational DB + Outbox")]
        STORE[("Object Storage")]
    end

    AUTH --> WM
    AUTH --> REG
    AIP --> WM
    WM --> SM
    SM <--> DAG
    SM <--> RDB
    SCH --> SM
    SCH --> REG
    SCH --> AGO
    SCH --> INT
    AGO --> VER
    INT --> VER
    VER --> SM
    VER --> REC
    REC --> SM
    SM --> NOTIF
    SM --> SOLA
    VER <--> STORE
```

---

## 5. Core Operational Sequence Diagrams (`PROPOSED`)

### 5.1 Authentication Sequence

```mermaid
sequenceDiagram
    actor User
    participant Client as Web/PWA Client
    participant API as Backend API
    participant Auth as Auth & Identity Module
    participant DB as Relational DB
    participant Audit as Audit Log

    User->>Client: Submit login credentials
    Client->>API: POST /api/v1/auth/login (HTTPS)
    API->>Auth: Check rate limits & verify credentials
    Auth->>DB: Load user credential hash & status
    alt Invalid credentials
        Auth->>DB: Increment failed attempt counter
        Auth->>Audit: Log auth.login_failed
        Auth-->>Client: 401 Generic Invalid Credentials
    else Valid credentials
        opt MFA Required
            Auth-->>Client: 200 MFA Challenge Required
            User->>Client: Enter TOTP / Passkey
            Client->>API: POST /api/v1/auth/mfa/verify
            Auth->>Auth: Validate second factor
        end
        Auth->>DB: Create server-side Session record (TTL + device metadata)
        Auth->>Audit: Log auth.login_succeeded
        Auth-->>Client: 200 Set-Cookie (HttpOnly, Secure, SameSite=Lax) + User Profile
    end
```

### 5.2 AI Planning Sequence

```mermaid
sequenceDiagram
    actor User
    participant API as Backend API
    participant Plan as AI Planning Service
    participant Reg as Capability Registry
    participant LLM as LLM Provider API
    participant Val as Deterministic Validator
    participant DB as Relational DB

    User->>API: POST /workflows/{id}/plan (objective + context)
    API->>DB: Verify workflow is DRAFT & workspace AI budget available
    API->>Reg: Fetch read-only authorized capability metadata
    API->>Plan: Dispatch planning request (no integration secrets)
    Plan->>LLM: Structured-output prompt + capability catalog
    LLM-->>Plan: Raw JSON proposal (or clarifying questions)
    Plan->>DB: Record AI token usage & cost telemetry
    Plan->>Val: Validate JSON Schema, DAG acyclicity, capability existence
    alt Validation fails
        Plan->>LLM: Bounded repair attempt (max 1-2 retries) with validation errors
        alt Still invalid
            Plan-->>API: Return structured error -> fallback to Manual Builder
        end
    end
    Val-->>DB: Persist versioned proposal in DRAFT state (NOT activated)
    API-->>User: Present proposal graph, risk summary & explicit Approval CTA
```

### 5.3 Workflow Execution Sequence

```mermaid
sequenceDiagram
    participant API as Control Plane
    participant DB as Relational DB (+ Outbox)
    participant Sch as Task Scheduler Worker
    participant Exe as Executor / Integration
    participant Ver as Verification Worker

    API->>DB: TX: Workflow READY -> ACTIVE; Root tasks PENDING -> READY; insert Outbox events
    Sch->>DB: TX: SELECT READY tasks FOR UPDATE SKIP LOCKED; Task -> ASSIGNED (Lease + Fencing Token #1)
    Sch->>Exe: Dispatch task + scoped inputs + Idempotency Key + Fencing Token #1
    Exe->>API: POST /tasks/{id}/accept (Token #1) -> ACCEPTED -> RUNNING
    Exe->>API: POST /tasks/{id}/submit (Token #1, Idempotency-Key, Output)
    API->>DB: TX: Validate Token #1 & active lease; save ExecutionResult; Task -> SUBMITTED
    Ver->>DB: Claim SUBMITTED task -> VERIFYING
    Ver->>Ver: Execute schema, deterministic & independent verification gates
    Ver->>DB: TX: Save VerificationRecord(PASSED); Task -> VERIFIED -> COMPLETED; Unlock dependents -> READY
```

### 5.4 Failure Recovery Sequence

```mermaid
sequenceDiagram
    participant Reaper as Lease Reaper Worker
    participant DB as Relational DB
    participant Rec as Recovery Service
    participant Sch as Task Scheduler
    participant Notif as Notification Service

    Reaper->>DB: Scan RUNNING/ASSIGNED tasks where lease_expires_at < NOW()
    Reaper->>DB: TX: Mark Attempt #1 EXPIRED; Task -> EXPIRED; Workflow -> RECOVERING (Completed tasks untouched)
    Rec->>DB: Inspect Task side_effect_class, retry_count, retry_budget
    alt Safe to retry & retries remaining
        Rec->>DB: TX: Create RecoveryOperation(RETRY/REASSIGN); schedule backoff_until; reset Task -> READY
        Sch->>DB: Assign to healthy alternate executor with Fencing Token #2
    else Unsafe side effect or retries exhausted
        Rec->>DB: TX: Task -> PERMANENT_FAILURE; Create RecoveryOperation(NEEDS_HUMAN)
        Rec->>Notif: Enqueue high-priority failure alert (In-App + Email)
    end
```

### 5.5 Selective Blockchain Interaction Sequence (`P1-Post-MVP`)

```mermaid
sequenceDiagram
    participant Eng as Workflow Engine
    participant DB as Relational DB
    participant Chain as Solana Adapter Worker
    participant RPC as Solana RPC (Devnet/Mainnet)
    participant Prog as RELAY Solana Rust Program

    Eng->>DB: TX: Task VERIFIED -> insert Outbox(solana.commit_milestone, payload_hash)
    Chain->>DB: Claim outbox job; record SolanaTx(PENDING_SUBMISSION)
    Chain->>RPC: Fetch recent blockhash & simulate transaction
    Chain->>RPC: Submit signed transaction (commitment hash only — ZERO PII)
    RPC-->>Chain: tx_signature
    Chain->>DB: Update SolanaTx(PENDING_CONFIRMATION, signature, last_valid_block_height)
    loop Reconciliation Poller / Subscription
        Chain->>RPC: Query signature status & on-chain PDA state
        alt Finalized / Confirmed per policy
            RPC-->>Chain: Confirmed/Finalized + PDA matches expected digest
            Chain->>DB: TX: Update SolanaTx(FINALIZED); attach audit reference
        else Blockhash expired / Transaction failed
            RPC-->>Chain: Expired or ProgramError
            Chain->>DB: Inspect on-chain PDA before safe retry or operator alert
        end
    end
```

---

## 6. External Dependencies & Resilience Posture (`PROPOSED`)

| External Dependency | Criticality | Failure Isolation Strategy |
| :--- | :--- | :--- |
| **Primary Relational DB** | Critical (Core) | Automated backups, connection pooling, readiness probes; fail closed on DB unavailability. |
| **Object Storage** | High (Artifacts) | Pre-signed direct upload/download; checksums stored in DB; retryable transfers. |
| **LLM Providers** | Medium (Planning & AI Agents) | Provider-agnostic adapter, timeouts, fallback model routing, graceful degradation to Manual Builder. |
| **External SaaS / User Integrations** | Isolated per task | Per-connector timeouts, SSRF proxy/filter, circuit breakers, retry classification, never block unrelated workflows. |
| **Email / Web Push Providers** | Medium (Alerts) | Async outbox delivery with retries; persistent in-app notification inbox guarantees zero lost alerts. |
| **Solana RPC Cluster (`P1`)** | Isolated (Opt-in workflows only) | Secondary RPC failover, blockhash expiry tracking, background state reconciliation; never blocks off-chain workflows. |
