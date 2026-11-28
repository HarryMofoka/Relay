# RELAY — Data Flow Architecture

> **Document Status:** `PROPOSED` (Data Pipelines, Boundary Sanitization & State Sync Flows) | `CONFIRMED` (Zero Secrets to AI, Zero PII On-Chain, Server-Authoritative State)  
> **Last Updated:** 2026-11-28  
> **Owner:** Principal Software Architect & Security Engineering  
> **Traceability:** Connects [`SYSTEM_ARCHITECTURE.md`](./SYSTEM_ARCHITECTURE.md), [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md), [`PWA_ARCHITECTURE.md`](./PWA_ARCHITECTURE.md), [`SMART_CONTRACT_SPEC.md`](./SMART_CONTRACT_SPEC.md), and [`PRIVACY_AND_DATA_GOVERNANCE.md`](../security/PRIVACY_AND_DATA_GOVERNANCE.md).

---

## 1. End-to-End Core Data Flow (`PROPOSED`)

The diagram below traces how workflow definitions, inputs, credentials, large artifacts, verification records, audit logs, and optional blockchain hashes flow across RELAY's trust boundaries—and crucially, **where sensitive data is strictly stopped from crossing**.

```mermaid
flowchart LR
    subgraph ClientZone["Client Device (Browser / PWA)"]
        UI["UI State"]
        IDB["IndexedDB (Non-Sensitive Summaries & Local Drafts Only)"]
        UI <--> IDB
    end

    subgraph ControlPlane["RELAY Control Plane & Workers"]
        API["API & Auth/RBAC Gate"]
        WF["Workflow Engine & Validator"]
        VER["Verification Service"]
        REDACT["Secret & PII Redaction Filter"]
        PROXY["Credential & Tool Proxy"]
    end

    subgraph StorageZone["Encrypted Storage Plane"]
        DB[("Primary Relational DB (State, Outbox, Masked Cred Metadata, Audit)")]
        KMS[("KMS / Vault (Encrypted OAuth/API Secrets)")]
        OBJ[("Encrypted Object Storage (Artifacts + SHA-256)")]
    end

    subgraph ExternalZone["External Systems"]
        LLM["LLM Planner / AI Agents (NO Raw Credentials)"]
        SAAS["External SaaS / APIs (Scoped Auth Injected by Proxy)"]
        SOL["Solana Program (P1) (Hashes & Escrow Only - ZERO PII)"]
        OBS["Observability / Logs (Redacted Structured Logs)"]
    end

    UI -- "HTTPS JSON + Idempotency-Key" --> API
    API -- "Authenticated & Scoped Commands" --> WF
    WF <--> DB
    API -- "Pre-signed Upload/Download URL" --> OBJ
    WF -- "Capability Metadata + Scoped Context" --> LLM
    LLM -- "Untrusted Proposal / Output" --> VER
    VER -- "Validated Output" --> WF
    WF -- "Scoped Tool Call" --> PROXY
    PROXY <--> KMS
    PROXY -- "Authenticated Outbound Call (SSRF-Filtered)" --> SAAS
    SAAS -- "Sanitized Response" --> PROXY
    WF -- "Commitment Hash Only" --> SOL
    WF --> REDACT
    REDACT --> OBS
```

---

## 2. Data Flows by Domain

### 2.1 Workflow & Task Payload Flow
1. **Ingress:** User submits objective or manual workflow manifest over TLS 1.2+. API validates payload size, JSON Schema, and workspace authorization.
2. **Persistence:** Normalized workflow metadata, tasks, and dependency edges write transactionally into the relational DB; binary/large attachments (> proposed threshold, e.g., 256 KB) bypass DB rows and upload directly to encrypted Object Storage via short-lived pre-signed URLs with mandatory SHA-256 verification.
3. **Inter-Task Data Propagation:** When Task `A` reaches `COMPLETED`, downstream Task `B` receives **only** the explicitly mapped fields defined in `B.input_mapping` sourced from `A`'s verified output—never the entire workspace or unmapped upstream secrets.

### 2.2 Credential & Secret Isolation Flow (`CONFIRMED` Rule)
- **Write Path:** Workspace admin enters API key or completes OAuth2 PKCE flow -> Backend encrypts secret via KMS envelope encryption (unique data encryption key per secret/workspace) -> Primary DB stores only ciphertext + `CredentialMetadata` (provider, masked last-4, scopes, expiry).
- **Read Path:** Only the server-side Integration Connector / Tool Proxy may request decryption for an active, authorized `attempt_id`.
- **Prohibited Paths:** Raw secrets **never** flow to:
  - Browser / PWA responses, Service Worker caches, or IndexedDB.
  - LLM prompts or AI execution agent contexts.
  - Application logs, error trackers, or Audit Log tables.
  - Solana transactions or on-chain accounts.

### 2.3 PWA Client Cache & Offline Synchronization Flow

```mermaid
sequenceDiagram
    participant User
    participant PWA as PWA App + IndexedDB
    participant SW as Service Worker
    participant API as Backend API

    Note over PWA,SW: Online Read Path
    User->>PWA: View Dashboard
    PWA->>API: GET /api/v1/workflows?summary=true
    API-->>PWA: Non-sensitive workflow summaries + ETag/version
    PWA->>PWA: Store summary snapshot in IndexedDB (marked with synced_at)
    Note over SW: SW caches static app shell ONLY — never auth cookies or restricted payloads

    Note over PWA: Device Goes Offline
    User->>PWA: Create Workflow Draft (Offline)
    PWA->>PWA: Save to IndexedDB local_drafts (sync_status = PENDING_LOCAL)
    User->>PWA: Attempts "Approve Task"
    PWA-->>User: Blocked: Authoritative action requires server connection

    Note over PWA,API: Device Reconnects
    PWA->>API: Verify active session
    alt Session expired
        PWA-->>User: Re-authenticate (local drafts preserved safely)
    else Session valid
        PWA->>API: POST /api/v1/workflows (Idempotency-Key + local draft)
        API-->>PWA: 201 Created (Authoritative workflow_id + version)
        PWA->>PWA: Replace local draft with server record
    end
```

### 2.4 Audit, Telemetry, and Privacy Boundary Flow
- Every state change writes two distinct artifacts:
  1. **Authoritative Audit Record (`audit_logs`):** Stored in the relational DB using pseudonymized/indirect actor references (`actor_id` referencing `users`, avoiding redundant raw email/name duplication across millions of audit rows) so POPIA/GDPR user deletion can destroy/de-identify PII in `users` without breaking audit integrity (`DEC-016`).
  2. **Operational Telemetry (Logs/Metrics/Traces):** Passes through a mandatory **Redaction Middleware** stripping Authorization headers, cookies, API keys, JWTs, and configured PII fields before shipping to centralized observability.

### 2.5 Selective Solana Data Flow (`P1-Post-MVP`)
- **Off-Chain -> On-Chain:** Only deterministic cryptographic digests (`SHA-256(canonical_workflow_manifest)` or `SHA-256(verification_record)`), compact workflow/task identifiers, authority public keys, escrow mint/amount, and status enums leave RELAY for Solana.
- **On-Chain -> Off-Chain:** Reconciliation worker reads PDA account state and transaction finality from Solana RPC and updates the off-chain `blockchain_anchors` projection table. Raw business data never touches the chain.

---

## 3. Data Sensitivity & Crossing Matrix (`PROPOSED`)

| Data Class | Relational DB | Object Storage | Browser IndexedDB | LLM / AI Agent | Observability Logs | Solana On-Chain |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Secrets & OAuth Tokens** | Ciphertext Only (KMS) | Forbidden | Forbidden | Forbidden | Forbidden | Forbidden |
| **User PII (Email, Name)** | Encrypted at Rest | Avoid / Encrypted | Minimal Active Profile (Cleared on Logout) | Minimized / Redacted | Redacted / Pseudonymized | **Strictly Forbidden** |
| **Workflow & Task Definitions** | Yes | Optional Export | Non-Sensitive Summaries / Local Drafts | Scoped Task Context Only | IDs & Status Only | SHA-256 Hash Only (`P1`) |
| **Task Output Artifacts** | Metadata + Checksum Only | Encrypted at Rest | Opt-in Non-Sensitive Preview Only | Only If Declared Upstream Input | Metadata Only | SHA-256 Hash Only (`P1`) |
| **Audit & State Metadata** | Append-Only Table | Archive Export (`P1`) | Read-Only Synced Slice | Forbidden | Structured IDs & Transitions | Optional Root Hash (`P1`) |
