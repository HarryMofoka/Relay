# RELAY

**Work that keeps moving.**

RELAY is a fault-tolerant **Digital Workflow Execution Protocol** delivered as a full-screen Website and installable Progressive Web App (PWA). It coordinates **human participants, AI agents, external applications, and business APIs** inside one resilient workspace — engineered around a single central premise: **a workflow should not collapse simply because one of its components fails**.

> **Verified Repository Status (`2026-11-29`):**  
> **Next.js 16 Full-Screen PWA & 20 `/api/v1` Endpoints:** `IMPLEMENTED & TESTED` · **Supabase PostgreSQL 17 Schema (`32` RLS tables, migrations `0001`–`0005`):** `LIVE & VERIFIED (0 Security Advisor Errors)` · **Rust Axum Backend (`backend/`):** `IMPLEMENTED (CI / Docker)` · **Solana Anchor Coordination Program (`programs/relay-coordination/`):** `IMPLEMENTED (TS SDK + Vitest Verified, Anchor Validator Spec & CI Check)` · **Automated Vitest Suite:** **`41/41` PASSING (`11/11` suites)** · **Vercel Multi-Service Deploy (`vercel.json`):** `CONFIGURED`

---

## Table of Contents

1. [Who Is RELAY For?](#who-is-relay-for)
2. [What Does RELAY Do?](#what-does-relay-do)
3. [How Does RELAY Do It?](#how-does-relay-do-it)
4. [Why Blockchain (Solana) — And Why Selective Anchoring?](#why-blockchain-solana--and-why-selective-anchoring)
5. [Business Value](#business-value)
6. [Product Demo & UI Showcase](#product-demo--ui-showcase)
7. [Core Protocol Guarantees (Non-Negotiable Invariants)](#core-protocol-guarantees-non-negotiable-invariants)
8. [System Architecture & Diagrams](#system-architecture--diagrams)
9. [Solana Smart Contract (`relay-coordination`) Reference](#solana-smart-contract-relay-coordination-reference)
10. [Solana Devnet & Localnet Setup Guide](#solana-devnet--localnet-setup-guide)
11. [Tech Stack, Application Surfaces & API Reference](#tech-stack-application-surfaces--api-reference)
12. [Database Schema (`supabase/migrations/`)](#database-schema-supabasemigrations)
13. [How to Run Locally](#how-to-run-locally)
14. [Deploying to Vercel (Multi-Service Project)](#deploying-to-vercel-multi-service-project)
15. [Testing, Verification & CI/CD](#testing-verification--cicd)
16. [Complete Documentation Index (`35` Specs)](#complete-documentation-index-35-specs)

---

## Who Is RELAY For?

RELAY is built for organizations where multi-step operational work crosses **people, AI models, and external software systems** — and where silent failures, duplicate payments, or unverifiable audit trails are unacceptable:

- **Finance, Procurement & Operations Teams** running multi-step pipelines (client onboarding, vendor invoice verification & payout, claims processing, contract approval) where restarting a whole process after a late failure wastes hours or risks duplicate disbursements.
- **AI & Automation Engineering Teams** deploying LLM agents alongside deterministic microservices and human reviewers, who need strict operational guardrails so AI can plan and extract data **without** ever silently triggering production side effects or grading its own homework.
- **Regulated & Cross-Organization Teams** (B2B marketplaces, agencies, supply chains, legal/compliance ops, and Web3/fintech operators) that share workflows across independent parties and need tamper-evident proof of *what* was approved, *who* ran each step, and *what* evidence passed — without leaking sensitive customer PII.
- **Distributed & Mobile Operators** who review approvals, monitor incidents, and inspect read-only workflow summaries on the move via an installable desktop/mobile PWA with honest offline boundaries.

---

## What Does RELAY Do?

1. **Dual-Mode Workflow Authoring (Human + Bounded AI):** Teams build workflows manually in the visual studio or describe a goal to the **draft-only AI Planner**. Every workflow is validated as an acyclic task graph (DAG) with explicit capabilities, retry budgets, lease timeouts, and side-effect classes. AI-generated plans stay locked in `DRAFT` until an authorized human explicitly approves launch (`DEC-002`).
2. **Heterogeneous Multi-Actor Execution:** Coordinates **humans** (approval & review gates), **AI agents** (document extraction, classification, drafting), and **external apps/APIs** (webhooks, billing, CRM, ERP) inside one state machine.
3. **Independent Verification Before Progression:** Every submitted task output passes independent automated and/or human verification gates (required schema fields, deterministic business rules, artifact SHA-256 digests, and human approval checkpoints). Executor self-reports and AI confidence scores are never accepted as proof (`REQ-AI-005`).
4. **Failure Isolation & Zero-Waste Recovery:** When a worker crashes, an API times out, or an AI agent produces bad output, RELAY isolates only the failed task, **locks and preserves all previously completed upstream work (`INV-005`)**, runs an advisory **AI Failure Analyst** to diagnose root cause and recommend verified backup workers, and lets operators safely retry or hot-swap executors.
5. **Duplicate-Safe External Actions:** Tasks classified as `NON_IDEMPOTENT_EXTERNAL` (such as triggering a vendor bank transfer or issuing a one-time external provision) **never** auto-retry after an ambiguous timeout (`INV-009`). RELAY pauses safely and requires explicit operator confirmation before any re-execution.
6. **Optional Verifiable Mode (Solana Anchoring):** Ordinary day-to-day workflows run 100% off-chain with zero wallet friction. For high-assurance or cross-organization workflows, teams can opt in to anchor compact cryptographic commitments (workflow definition hash, authorized worker permissions, and immutable per-attempt attestations) onto **Solana** (`REQ-BC-003`).

---

## How Does RELAY Do It?

RELAY separates **high-speed workflow orchestration & private data** from **selective cryptographic verifiability**:

- **Deterministic DAG Engine (`src/lib/engine/` + `backend/src/engine/`):** Iterative Kahn's `O(V + E)` topological validation prevents cycles, computes execution stages, and hashes the canonical workflow manifest. At runtime, tasks only unlock once all upstream dependencies are independently verified and `COMPLETED`.
- **Leases, Fencing Tokens & Atomic Claims (`INV-003`):** Every execution attempt receives a bounded lease (`10s`–`3600s`) enforced by a PostgreSQL partial unique active-lease index (`assignments_active_task_uidx`) and a monotonic `fencing_token`. Stale "zombie" workers returning after a timeout are rejected automatically. The Rust backend runs transactional `FOR UPDATE SKIP LOCKED` claims, a row-locked Lease Reaper, and a Transactional Outbox Relay.
- **Defense-in-Depth Security (`INV-008`):** Every one of the **32 PostgreSQL tables** enforces Row-Level Security (RLS) plus composite `(workspace_id, <pk>)` foreign keys and DB immutability triggers. Integration API keys are encrypted per workspace using strict 16-byte-tag **AES-256-GCM envelope encryption** (write-only RPC; raw secrets never return to browsers, logs, AI prompts, or Solana). Outbound webhooks pass a **128-bit IPv6 + DNS-resolving SSRF guard** with redirects disabled (`redirect: "manual"`).
- **Bit-for-Bit Canonical Hashing Across TypeScript & Rust:** Both `src/lib/canonical/hash.ts` and `backend/src/canonical/mod.rs` serialize JSON using RFC 8785 UTF-16 code-unit key ordering and domain-separated SHA-256 (`RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`), verified against a shared cross-language golden hash vector.
- **Live SSE + Honest PWA Offline Architecture (`DEC-015`):** Active workflows stream live state transitions over Server-Sent Events (`Last-Event-ID` cursor resume). When offline, the Service Worker serves the `/offline` shell and IndexedDB displays read-only cached summaries and local unconfirmed drafts — while strictly disabling approvals, launches, and server mutations until reconnected.

---

## Why Blockchain (Solana) — And Why Selective Anchoring?

Most workflow tools either **ignore verifiability completely** (locking all records in one vendor's mutable database) or **over-use blockchain** (forcing wallets on every user, paying gas on every UI click, and leaking sensitive business data onto public ledgers). RELAY takes a disciplined middle path:

### Why a Database Alone Is Not Enough Across Trust Boundaries
When a workflow spans **multiple organizations or accountable parties** — for example, a client workspace, an external AI agent vendor, a finance approver, and an external auditor — a single operator's private PostgreSQL database is a single point of trust. After a missed SLA, contested vendor payment, or compliance audit, any party can question whether:
- the workflow rules were silently edited *after* execution began,
- an unauthorized or previously revoked worker/agent submitted the result, or
- an earlier failed attempt was deleted from the logs to hide an incident.

### Why Solana?
- **Deterministic Account Addressing (PDAs):** RELAY derives each `ExecutionAttestation` PDA from `["attestation", workflow_pda, task_id_hash, attempt_u32_le]`. Solana's runtime makes overwriting or replaying a recorded attempt **structurally impossible** — every attempt (`1`, `2`, `3`...) is permanently preserved as its own immutable account.
- **Speed & Micro-Cent Economics:** Sub-second confirmation (~400ms slots) and sub-cent transaction fees keep anchoring viable for real operational workflows, while compact account sizes (`110B` / `90B` / `186B`) keep rent minimal and every transaction well under Solana's `1,232`-byte packet limit.
- **Native Ed25519 Identity:** Browser signing keys (Phantom, Solflare, Backpack) and backend executor authorities share native Ed25519 cryptography, enabling clean **Sign-In With Solana (SIWS)** verification without heavyweight client SDKs.

### Why *Selective*, Opt-In, Zero-PII Anchoring (`REQ-BC-003`)
- **Zero forced wallets:** Ordinary internal workflows run **100% off-chain** with standard email/password or OAuth auth.
- **Zero PII or business payloads on-chain:** Customer names, invoices, prompts, API secrets, and files **never** touch Solana. Only 32-byte canonical SHA-256 digests, signing pubkeys, integer versions, timestamps, and compact status enums go on-chain — keeping GDPR/POPIA compliance intact.
- **Honest Cryptographic Scope:** An on-chain `ExecutionAttestation` cryptographically proves *which owner-authorized key* committed *which result and verification-evidence hashes* against *which exact workflow definition version and attempt number* at *which block time*. It prevents silent retroactive tampering without falsely claiming that a smart contract can directly observe off-chain physical or bank-ledger truth.

---

## Business Value

| Business Challenge | How RELAY Solves It | Measurable Impact |
| :--- | :--- | :--- |
| **Brittle multi-step automations collapse on partial failure** | Isolates failed steps and locks verified upstream outputs (`INV-005`) while reassigning only the failed step to a healthy backup worker. | Eliminates redundant AI token spend, wasted API calls, and repeated human approvals after mid-workflow failures. |
| **Catastrophic duplicate payouts or side effects** | Hard-blocks automatic retries on `NON_IDEMPOTENT_EXTERNAL` tasks after ambiguous timeouts (`INV-009`) and enforces stable logical-run `Idempotency-Key`s. | Prevents double charges, duplicate vendor transfers, and manual reconciliation cleanups. |
| **Compliance blocks AI agent rollouts** | Enforces human approval before activating AI plans (`DEC-002`), independent multi-gate verification (`REQ-AI-005`), and advisory-only AI failure diagnosis. | Lets teams adopt AI automation safely inside finance, legal, and operations without losing human accountability. |
| **Slow incident recovery & vendor lock-in** | Advisory AI Failure Analyst surfaces root causes and verified backup workers (AI, API, or human) for one-click hot-swap recovery. | Cuts mean-time-to-recovery (MTTR) and keeps SLAs green even when an LLM provider or third-party webhook goes down. |
| **Costly cross-company disputes & audit prep** | Append-only PostgreSQL `audit_logs` paired with optional immutable Solana commitments (`WorkflowAccount`, `ExecutorPermission`, `ExecutionAttestation`). | Turns weeks of manual log forensics into instant cryptographic hash verification across partner boundaries. |
| **High user adoption friction in Web3 tools** | Zero-wallet default onboarding + progressive opt-in Verifiable Mode + installable mobile/desktop PWA. | Non-technical operations staff can launch workflows on day one and enable Solana proofs only where needed. |

---

## Product Demo & UI Showcase

- **Narrated 1080p Pitch & UI Walkthrough Video (`02:44`):** [`./relay-demo.mp4`](./relay-demo.mp4) (`1920×1080`, 30fps H.264 + stereo AAC)
- **Live Interactive Sandbox (No Sign-Up Required):** Run locally and open [`http://localhost:3000/demo`](http://localhost:3000/demo) to walk through failure recovery, custom Liquid-Glass controls, human approvals, worker governance, and verifiable proof logs.
- **Full HD Screenshot Pack (`14` captures):** [`./screenshots/`](./screenshots/)

| Cinematic Landing Hero | Live Failure Isolation & AI Recovery Advisor |
| :---: | :---: |
| ![RELAY Landing Hero](./screenshots/01-landing-hero.png) | ![Live Failure Isolation and AI Recovery Advisor](./screenshots/07-execution-failure-advisor.png) |

| Verified Recovery Completion (Steps 1–3 Preserved) | Workflow Studio with Custom Liquid-Glass Sliders |
| :---: | :---: |
| ![Verified Recovery Completion](./screenshots/08-execution-recovered-complete.png) | ![Workflow Studio Custom Sliders](./screenshots/09-workflow-studio-custom-sliders.png) |

| Human Approvals Workspace | Installable Mobile PWA (`390×844`) |
| :---: | :---: |
| ![Human Approvals Workspace](./screenshots/10-approvals-workspace.png) | ![Mobile PWA View](./screenshots/14-mobile-pwa-demo.png) |

---

## Core Protocol Guarantees (Non-Negotiable Invariants)

| Invariant / Decision | Guarantee | How RELAY Enforces It |
| :--- | :--- | :--- |
| **`INV-005` — Preserve Completed Work** | Downstream failure or recovery never erases or re-runs previously verified `COMPLETED` tasks. | Enforced in TS/Rust state machines **and** PostgreSQL DB trigger (`trg_tasks_completed_immutable`, migration `0005`). |
| **`DEC-002` — No Silent AI Execution** | AI proposes `DRAFT` workflows only; explicit human approval is required before activation. | Enforced in state machines, PostgreSQL `CHECK` constraint (`workflows_ai_human_plan_approval_chk`), and `AI_ASSISTED` immutability trigger. |
| **`REQ-AI-005` — Independent Verification** | Executor self-reports, runner metadata, and AI confidence scores are never accepted as proof. | Fail-closed independent gates in [`src/lib/engine/verifier.ts`](./src/lib/engine/verifier.ts) (rejects prototype lookups, metadata-only payloads, invalid regexes, and unknown rule operators). |
| **`INV-009` — Duplicate-Safe Side Effects** | `NON_IDEMPOTENT_EXTERNAL` tasks never auto-retry on transient or ambiguous failures. | Engine marks `PERMANENT_FAILURE` (`AMBIGUOUS_SIDE_EFFECT`) and requires explicit operator risk acknowledgment before recovery. |
| **`INV-003` — Fencing Tokens & Leases** | Stale/zombie workers cannot overwrite state after a lease expires. | Partial unique active-lease index (`assignments_active_task_uidx`) + monotonic fencing tokens checked by both orchestrator and Rust Lease Reaper. |
| **`INV-008` — Tenant & Secret Isolation** | Strict `workspace_id` isolation; raw API keys never reach browsers, logs, AI agents, or Solana. | 100% RLS + composite `(workspace_id, <pk>)` foreign keys across all 32 tables, per-workspace AES-256-GCM envelope encryption (16B tag + key zeroization), 128-bit IPv6/DNS SSRF guard, and secret-redacting logger. |
| **`REQ-BC-003` — Zero PII On-Chain** | Ordinary workflows run 100% off-chain; opt-in Solana stores hashes, pubkeys, and compact enums only. | Bit-for-bit RFC 8785 canonical JSON + domain-separated SHA-256 (`RELAY:{WORKFLOW,TASK,RESULT,EVIDENCE}:V1`) in TS & Rust. |
| **`DEC-015` — Honest PWA Offline Mode** | Offline mode never fakes server confirmation or allows offline approvals/launches. | Service Worker `v2` excludes `/api/*` and `/auth/*` (`NetworkOnly`); deadlock-free IndexedDB caches read-only summaries & local drafts only, with full logout purge. |

---

## System Architecture & Diagrams

### High-Level Architecture

```mermaid
flowchart TB
    subgraph Client["Browser & Installable PWA (Obsidian + Liquid-Glass)"]
        UI["Next.js 16 React 19 UI + GSAP + Custom RangeSlider"]
        SW["Service Worker v2 (public/sw.js)\nApp-shell cache · NetworkOnly /api & /auth"]
        IDB["IndexedDB (offline-store.ts)\nRead-only summaries & full local drafts"]
        Wallet["Opt-In Browser Signing Key\nPhantom / Solflare / Backpack · SIWS Ed25519"]
    end

    subgraph Vercel["Vercel Multi-Service Project (vercel.json)"]
        App["Service: app (Public: /(.*))\nNext.js 16 App Router + 20 /api/v1 BFF Routes\nDAG Orchestrator · Verifier · AI Planner · AI Failure Analyst · SSE"]
        Backend["Service: backend (Internal Container)\nRust Axum 0.8 + Tokio + SQLx\nLease Reaper · Transactional Outbox Relay · SKIP LOCKED Claim"]
    end

    subgraph Data["Persistence & Auth (Supabase PostgreSQL 17)"]
        Auth["Supabase Auth (SSR Cookies + JWT)"]
        DB["32 Public Tables + 100% RLS + Composite Tenant FKs\nVaulted AES-256-GCM Credentials · Immutable DB Triggers · Append-Only Audit Log"]
    end

    subgraph External["External Executors & Optional Verifiability"]
        AI["AI Providers (Gemini / OpenAI / Anthropic)\nDraft-Only Planner & Advisory Failure Analyst"]
        Hooks["External HTTPS Webhooks / APIs\nDNS-Resolved SSRF Guard · redirect: manual"]
        Solana["Opt-In Solana Anchor Program (relay_coordination)\nDevnet / Localnet / Mainnet\nWorkflowAccount · ExecutorPermission · ExecutionAttestation"]
    end

    UI <-->|"HTTPS + SSE /api/v1/*"| App
    UI <--> SW
    UI <--> IDB
    Wallet -.->|"Opt-in Signed Anchor Tx & SIWS"| App
    App -->|"Private Vercel Binding (BACKEND_URL)"| Backend
    App <--> Auth
    App <--> DB
    Backend <--> DB
    App -->|"Draft / Diagnose"| AI
    App -->|"SSRF-Checked HTTPS"| Hooks
    App -.->|"Unsigned Anchor Tx & RPC Finality Check"| Solana
```

### Failure-Aware Recovery Flow

```mermaid
sequenceDiagram
    autonumber
    participant Op as Human Operator
    participant Engine as RELAY Orchestrator
    participant AgentA as Primary AI Agent
    participant Advisor as AI Failure Analyst (Advisory Only)
    participant AgentB as Backup Reasoning Agent
    participant Chain as Solana Coordination (Opt-In)

    Note over Engine: Steps 1-3 COMPLETED & independently verified (locked per INV-005)
    Engine->>AgentA: Dispatch Step 4 (Attempt #1, Lease + Fencing Token #1)
    AgentA--xEngine: Heartbeat missed -> LEASE_EXPIRED
    Engine->>Engine: Revoke Lease #1, mark Step 4 FAILED, protect Step 5 payout
    Engine--)Chain: Record ExecutionAttestation (Attempt #1, Failure)
    Op->>Advisor: Request Diagnosis (POST /tasks/:id/diagnose)
    Advisor-->>Op: Root cause + safe recommendation (Backup Reasoning Agent)
    Note over Op,Advisor: Advisory only — AI never executes recovery without operator action
    Op->>Engine: Approve Reassignment (POST /tasks/:id/recover)
    Engine->>AgentB: Dispatch Step 4 (Attempt #2, Fencing Token #2)
    AgentB-->>Engine: Submit output artifact
    Engine->>Engine: Run Independent Verification Gates (REQ-AI-005)
    Engine--)Chain: Record ExecutionAttestation (Attempt #2, Success)
    Engine->>Engine: Unlock Step 5 (One-Time Action, guarded by INV-009)
    Note over Engine: Workflow COMPLETED — Steps 1-3 never re-ran
```

### Workflow Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Manual or AI Draft (DEC-002)
    DRAFT --> VALIDATING: Submit for Kahn DAG Check
    VALIDATING --> READY: Acyclic + Capabilities Valid
    VALIDATING --> DRAFT: Cycle or Validation Error
    READY --> ACTIVE: Explicit Human Approval Required
    ACTIVE --> PAUSED: Operator Pause / Human Gate
    PAUSED --> ACTIVE: Resume / Approval Granted
    ACTIVE --> RECOVERING: Task Failure or Lease Expiry
    RECOVERING --> ACTIVE: Safe Retry or Backup Reassignment
    ACTIVE --> COMPLETED: All Tasks Verified
    ACTIVE --> FAILED: Unrecoverable Terminal Failure
    DRAFT --> CANCELLED: Operator Cancel
    READY --> CANCELLED: Operator Cancel
    PAUSED --> CANCELLED: Operator Cancel
    RECOVERING --> CANCELLED: Operator Cancel
```

---

## Solana Smart Contract (`relay-coordination`) Reference

The opt-in on-chain coordination layer lives in [`programs/relay-coordination/`](./programs/relay-coordination/) and is built with **Anchor `0.31.1`** (`solana_version = "2.1.0"`, Rust `edition = 2021`, `overflow-checks = true`), mirrored by a zero-bloat TypeScript Borsh SDK & invariant simulator in [`src/lib/solana/coordination.ts`](./src/lib/solana/coordination.ts) and SIWS Ed25519 verifier in [`src/lib/solana/siws.ts`](./src/lib/solana/siws.ts).

> **Program ID Note:** The repository declares a deterministic placeholder ID (`Re1ayCoord111111111111111111111111111111111`) in [`lib.rs`](./programs/relay-coordination/src/lib.rs) and [`Anchor.toml`](./programs/relay-coordination/Anchor.toml) for local development and tests. When you deploy to **Solana Devnet** (see setup steps below), generate your own program keypair, sync it with `anchor keys sync`, and set `NEXT_PUBLIC_RELAY_SOLANA_PROGRAM_ID` to your deployed Devnet Program ID.

### On-Chain Account Model (Exact PDAs & Sizes)

```mermaid
erDiagram
    WORKFLOW_ACCOUNT {
        pubkey owner "Workspace / user authority (32B)"
        bytes16 workflow_id "Lossless UUIDv4 bytes (16B) · Seed: [workflow, owner, workflow_id]"
        bytes32 definition_hash "SHA-256(RELAY:WORKFLOW:V1 || 0x00 || canonical_json)"
        u32 definition_version "Starts at 1; incremented on Draft updates"
        enum status "Draft | Active | Paused | Completed | Cancelled"
        i64 created_at "Solana Clock unix timestamp"
        i64 updated_at "Solana Clock unix timestamp"
        u8 bump "Canonical PDA bump (Total account size: 110 bytes)"
    }

    EXECUTOR_PERMISSION {
        pubkey workflow "Parent WorkflowAccount PDA (32B)"
        pubkey executor "Authorized worker signing pubkey (32B) · Seed: [executor, workflow, executor]"
        bool is_active "Revocable & reactivatable while retaining history"
        i64 authorized_at "Timestamp of authorization / reactivation"
        i64 revoked_at "0 when active; timestamp when revoked"
        u8 bump "Canonical PDA bump (Total account size: 90 bytes)"
    }

    EXECUTION_ATTESTATION {
        pubkey workflow "Parent WorkflowAccount PDA (32B)"
        bytes32 task_id_hash "SHA-256(RELAY:TASK:V1) · Seed: [attestation, workflow, task_id_hash, attempt_u32_le]"
        u32 attempt "1-indexed monotonic attempt number (immutable PDA)"
        pubkey executor "Authorized signer who recorded attempt"
        u32 definition_version "Must equal WorkflowAccount.definition_version"
        bytes32 result_hash "SHA-256(RELAY:RESULT:V1 || 0x00 || canonical_json)"
        bytes32 evidence_hash "SHA-256(RELAY:EVIDENCE:V1 || 0x00 || canonical_json)"
        enum outcome "Success | Failure"
        i64 recorded_at "Solana Clock unix timestamp"
        u8 bump "Canonical PDA bump (Total account size: 186 bytes)"
    }

    WORKFLOW_ACCOUNT ||--o{ EXECUTOR_PERMISSION : "authorizes"
    WORKFLOW_ACCOUNT ||--o{ EXECUTION_ATTESTATION : "anchors immutable attempts"
```

### Approved Program Instructions (`programs/relay-coordination/src/instructions/`)

| # | Instruction | Signer | Account Size / PDA Seeds | Guards & Behavior |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `create_workflow` | `owner` | `WorkflowAccount` (`110B`)<br/>`["workflow", owner, workflow_id]` | Rejects all-zero `workflow_id` (`ZeroWorkflowIdNotAllowed`) and all-zero `definition_hash` (`ZeroHashNotAllowed`). Initializes `status = Draft`, `definition_version = 1`. Emits `WorkflowCreated`. |
| 2 | `update_workflow_definition` | `owner` | Existing `WorkflowAccount` | Owner-only, `Draft`-only (`WorkflowNotDraft`), non-zero hash, checked version increment (`ArithmeticOverflow`). Emits `WorkflowDefinitionUpdated`. |
| 3 | `authorize_executor` | `owner` | `ExecutorPermission` (`90B`)<br/>`["executor", workflow, executor]` | Owner-only, non-terminal workflow (`WorkflowTerminal`), rejects `Pubkey::default()` (`InvalidExecutorPubkey`). Sets `is_active = true`, `revoked_at = 0`. Emits `ExecutorAuthorized`. |
| 4 | `set_executor_active` | `owner` | Existing `ExecutorPermission` | Owner-only, non-terminal workflow, verifies `permission.workflow == workflow.key()`. Toggles `is_active` (`false` revokes and stamps `revoked_at`; `true` reactivates) without deleting historical proofs. Emits `ExecutorStatusUpdated`. |
| 5 | `set_workflow_status` | `owner` | Existing `WorkflowAccount` | Owner-only, enforces strict 5-state transition matrix (`Draft → Active|Cancelled`, `Active → Paused|Completed|Cancelled`, `Paused → Active|Cancelled`). Terminal states are immutable. Emits `WorkflowStatusUpdated`. |
| 6 | `record_execution` | `executor` | `ExecutionAttestation` (`186B`)<br/>`["attestation", workflow, task_id_hash, attempt_le]` | Requires `workflow.status == Active`, active `ExecutorPermission` bound to the exact workflow & signer (`PermissionWorkflowMismatch`, `ExecutorNotActive`), `attempt >= 1`, `definition_version == workflow.definition_version`, and non-zero commitment hashes. Immutable PDA prevents replay/overwrite. Emits `ExecutionRecorded`. |

### Canonical Domain-Separated Hashing (`src/lib/canonical/hash.ts` & `backend/src/canonical/mod.rs`)
Both TypeScript and Rust serialize JSON using **RFC 8785** (UTF-16 code-unit key sorting, `-0` → `0`, whole float normalization, deduplicated dependency edges) and compute:

```text
digest = SHA-256( ASCII(domain) || 0x00 || UTF-8(canonical_json(payload)) )
```

- `RELAY:WORKFLOW:V1` — Full workflow definition manifest commitment (`WorkflowAccount.definition_hash`)
- `RELAY:TASK:V1` — Deterministic `(workflow_id, task_id)` identity (`ExecutionAttestation.task_id_hash`)
- `RELAY:RESULT:V1` — Verified task output payload & artifact refs (`ExecutionAttestation.result_hash`)
- `RELAY:EVIDENCE:V1` — Independent verification gates & outcome (`ExecutionAttestation.evidence_hash`)

### Off-Chain → On-Chain Projection & Finality Verification (`POST /api/v1/workspaces/[id]/workflows/[wfId]/chain`)
RELAY never auto-signs user wallets on the server. Instead:
1. The server checks that the caller owns the requested `ownerPubkey` in `public.user_wallets` (verified earlier via single-use **SIWS Ed25519** challenge at `/api/v1/auth/wallet`).
2. The `/chain` endpoint fetches a live blockhash from `SOLANA_DEVNET_RPC_URL` (or `SOLANA_MAINNET_RPC_URL`), builds the exact unsigned Borsh `TransactionInstruction`, and returns the serialized unsigned transaction to the browser.
3. The user's wallet (Phantom / Solflare / Backpack) signs and broadcasts directly to Solana.
4. On confirmation callback, RELAY verifies the real transaction signature directly against Solana RPC (`getSignatureStatuses`) before transitioning `chain_transactions` to `CONFIRMED`/`FINALIZED` and updating `workflow_onchain_records` or `workflow_executor_permissions`. (`localnet` RPC calls are automatically blocked in production.)

---

## Solana Devnet & Localnet Setup Guide

> **Platform Tip:** Solana & Anchor CLIs run natively on **Linux, macOS, and Windows WSL2 (Ubuntu)**. The Next.js Web App, TypeScript Solana SDK, and all `41` Vitest tests (including PDA, Borsh, SIWS, and contract-rule tests) run natively on Windows, macOS, and Linux without requiring the Anchor CLI.

### 1. Install Solana & Anchor Toolchain (Linux / macOS / WSL2)
```bash
# 1. Install Rust (if not already installed)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"

# 2. Install Solana CLI (Agave v2.1.0 matching Anchor.toml)
sh -c "$(curl -sSfL https://release.anza.xyz/v2.1.0/install)"
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

# 3. Install Anchor Version Manager (AVM) & Anchor CLI 0.31.1
cargo install --git https://github.com/coral-xyz/anchor avm --force
avm install 0.31.1
avm use 0.31.1

# Verify versions
rustc --version
solana --version
anchor --version
```

### 2. Configure Solana CLI for Devnet & Fund a Deployer Wallet
```bash
# Point Solana CLI to Devnet
solana config set --url https://api.devnet.solana.com

# Create a local Devnet deployer keypair (skip if ~/.config/solana/id.json already exists)
solana-keygen new --outfile ~/.config/solana/id.json

# View your deployer public key
solana address

# Request free Devnet SOL for deployment rent & transaction fees
solana airdrop 2
solana balance
```
> If the CLI faucet rate-limits your IP, request free Devnet SOL using your address at [https://faucet.solana.com](https://faucet.solana.com).

### 3. Build & Run Anchor Integration Tests on Localnet (`solana-test-validator`)
```bash
cd programs/relay-coordination
anchor build
anchor test
```
This spins up a fresh local validator and executes [`tests/relay-coordination.spec.ts`](./programs/relay-coordination/tests/relay-coordination.spec.ts), verifying all 6 instructions, PDA seeds, permission revocation/reactivation, multi-attempt failure recovery, and adversarial attacks.

### 4. Deploy `relay-coordination` to Solana Devnet
```bash
cd programs/relay-coordination

# 1. Inspect the generated program keypair ID (created by `anchor build`)
anchor keys list

# 2. Sync that real Program ID into `src/lib.rs` (declare_id!) and `Anchor.toml`
anchor keys sync

# 3. Rebuild with your synced Program ID
anchor build

# 4. Deploy to Solana Devnet
anchor deploy --provider.cluster devnet
```
Copy the deployed `Program Id` printed at the end of `anchor deploy` and inspect it on Solana Explorer:
`https://explorer.solana.com/address/<YOUR_PROGRAM_ID>?cluster=devnet`

### 5. Connect RELAY Web App (Local & Vercel) to Your Devnet Deployment
Add or update these environment variables in `.env.local` (and in **Vercel → Project Settings → Environment Variables**):

```bash
# Public client config (use `visibility: config` on Vercel)
NEXT_PUBLIC_SOLANA_CLUSTER="devnet"
NEXT_PUBLIC_RELAY_SOLANA_PROGRAM_ID="<YOUR_DEPLOYED_DEVNET_PROGRAM_ID>"

# Server-only RPC & SIWS domain config (use `visibility: secret` on Vercel)
SOLANA_DEVNET_RPC_URL="https://api.devnet.solana.com"          # Or a Helius / QuickNode Devnet RPC URL
SOLANA_MAINNET_RPC_URL="https://api.mainnet-beta.solana.com"   # Only needed when targeting mainnet-beta
RELAY_SIWS_DOMAIN="localhost:3000"                             # Set to your Vercel domain in production (e.g. relay.vercel.app)
```

### 6. Connect a Browser Wallet & Anchor a Workflow on Devnet
1. Install **Phantom**, **Solflare**, or **Backpack** in Chrome/Brave/Edge.
2. Switch the wallet to **Solana Devnet** (in Phantom: *Settings → Developer Settings → Testnet Mode → Solana Devnet*).
3. Fund your browser wallet address with free Devnet SOL via `solana airdrop 1 <BROWSER_WALLET_ADDRESS> --url devnet` or [https://faucet.solana.com](https://faucet.solana.com).
4. Start RELAY (`npm run dev`), sign in, and open **`/settings`**.
5. In **Signing Keys (Optional Verifiable Mode)**, click **Connect Signing Key** and approve the **Sign-In With Solana (SIWS)** message. RELAY verifies the Ed25519 signature against your canonical `RELAY_SIWS_DOMAIN` and binds the wallet to your account.
6. Open any workflow at **`/workflows/[id]`**, open the **Verifiable Mode / On-Chain Anchoring** controls, and sign the unsigned transaction (`create_workflow` → `authorize_executor` → `set_workflow_status` → `record_execution`). Once confirmed via RPC, the transaction link and on-chain status appear directly in the workflow console and `/audit` proof log.

---

## Tech Stack, Application Surfaces & API Reference

### Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Web App & PWA** | Next.js `16.4.6` (App Router, Turbopack), React `19.3.1`, TypeScript `5.8`, Tailwind CSS `4.3`, GSAP `3.15`, `lucide-react`, `zod` `4.6` |
| **Database & Auth** | Supabase PostgreSQL 17 (`32` public tables, 100% RLS, migrations `0001`–`0005`), `@supabase/supabase-js`, `@supabase/ssr` |
| **Rust Engine Service** | Rust (`edition = 2021`), Axum `0.8`, Tokio `1`, SQLx `0.8` (Rustls Postgres), `jsonwebtoken`, `tower-http`, `tracing` |
| **Solana Coordination** | Anchor `0.31.1` Rust program (`programs/relay-coordination/`), `@solana/web3.js` `3.2.1`, native Node Ed25519 SIWS verifier |
| **Testing & Quality** | Vitest `5.1.2` (`11` suites, `41` tests), ESLint `9`, TypeScript strict checking, GitHub Actions CI |
| **Deployment** | Vercel Multi-Service Project (`vercel.json` + `.vercelignore` — public Next.js `app` + internal containerized Rust `backend`) |

### Frontend Routes (`src/app/`)

| Route | Access | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Cinematic Obsidian & Liquid-Glass landing page with interactive flow & recovery diagrams |
| `/demo` | Public | Full-screen interactive product tour (execution recovery, custom sliders, approvals, governance, verifiable proofs) |
| `/signup` | Public | Full-screen split 3-step onboarding (frosted glass left, video backdrop right) + Supabase workspace bootstrap |
| `/login` | Public | Reversed full-screen split sign-in (password, magic link, OAuth) |
| `/offline` | Public | Honest offline fallback displaying IndexedDB cached summaries & local drafts with authoritative actions locked (`DEC-015`) |
| `/dashboard` | Authenticated | Operations overview: Attention Banner, 1-click Guided Sandbox launcher, workflow feed, offline summary sync |
| `/workflows/new` | Authenticated | Dual-mode AI Planner & Manual Studio with custom Liquid-Glass `RangeSlider`s, cycle validator, local draft save & human approval gate |
| `/workflows/[id]` | Authenticated | Live SSE execution console, Flow Graph / Stage List toggle, downstream impact highlight, 4-tab Inspector, AI Recovery Advisor & On-Chain Anchoring |
| `/approvals` | Authenticated | Split approval queue/review workspace with downstream impact preview and mandatory reject rationale |
| `/executors` | Authenticated | Team, AI Agent & API worker directory with capability scopes, SSRF HTTPS checks, custom concurrency slider & trust controls |
| `/integrations` | Authenticated | Write-only AES-256-GCM credential vault, real timed SSRF-checked HTTPS probes, `DEGRADED` status & active-workflow Disconnect Guard |
| `/audit` | Authenticated | Read-only chronological activity & verifiable proof log with before/after snapshot inspector and JSON export |
| `/notifications` | Authenticated | Severity-filtered alert inbox synced with AppShell badges |
| `/settings` | Authenticated | Workspace switcher/creator, POPIA/GDPR privacy summary, opt-in Solana SIWS signing key manager, PWA install & deadlock-free local cache purge |

### Next.js `/api/v1` Endpoints (`20` routes in `src/app/api/v1/`)
- **Health & Auth:** `GET /api/v1/health` (returns `503` if bound backend is unreachable), `GET /api/v1/auth/me`, `GET|POST|DELETE /api/v1/auth/wallet` (SIWS Ed25519)
- **Workspaces & Alerts:** `GET|POST /api/v1/workspaces`, `GET|PATCH /api/v1/notifications`
- **Workflows:** `GET|POST /api/v1/workspaces/[id]/workflows`, `POST .../workflows/plan`, `GET .../workflows/[wfId]`, `PUT .../workflows/[wfId]/definition`, `POST .../workflows/[wfId]/activate`, `POST .../workflows/[wfId]/control`, `POST .../workflows/[wfId]/chain`, `GET .../workflows/[wfId]/events/stream` (SSE with `Last-Event-ID`)
- **Tasks & Recovery:** `POST .../tasks/[taskId]/diagnose` (Advisory AI Failure Analyst), `POST .../tasks/[taskId]/recover`
- **Approvals, Workers, Integrations & Audit:** `GET .../approvals`, `POST .../approvals/[approvalId]/decision`, `GET|POST|PATCH .../executors`, `GET|POST|PATCH|DELETE .../integrations`, `GET .../audit`

### Internal Rust Axum Service Endpoints (`backend/src/routes/mod.rs`)
- `GET /api/v1/health`
- `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/validate` (7-field TS-aligned canonical DAG validation)
- `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/activate` (transactional activation + root task unlock)
- `POST /api/v1/executor/tasks/claim` (`private.claim_next_ready_task` with `FOR UPDATE SKIP LOCKED`)
- `GET /api/v1/workspaces/{workspace_id}/audit` (`OWNER|ADMIN|OPERATOR|AUDITOR` RBAC)
- Plus background Tokio workers: transactional `run_lease_reaper` (`FOR UPDATE SKIP LOCKED` + `INV-003`/`INV-004`/`INV-005`/`INV-009`) and `run_outbox_relay`.

---

## Database Schema (`supabase/migrations/`)

Five ordered SQL migrations provision **32 public tables** (100% RLS enabled) plus private helper functions and database triggers:
1. [`0001_relay_core_schema.sql`](./supabase/migrations/0001_relay_core_schema.sql) — 23 core & infrastructure tables (`workspaces`, `memberships`, `workflows`, `tasks`, `dependencies`, `executors`, `capabilities`, `assignments`, `execution_attempts`, `execution_results`, `verification_records`, `approvals`, `integrations`, `audit_logs`, `notifications`, `outbox_events`, etc.), `workflows_ai_human_plan_approval_chk` (`DEC-002`), partial unique active-lease index, append-only `audit_logs` mutation trigger, and 7 built-in capabilities.
2. [`0002_relay_rls_and_rpcs.sql`](./supabase/migrations/0002_relay_rls_and_rpcs.sql) — Private-schema RLS membership helpers, `public.bootstrap_user_workspace`, and atomic `private.claim_next_ready_task` (`FOR UPDATE SKIP LOCKED`).
3. [`0003_relay_fk_indexes.sql`](./supabase/migrations/0003_relay_fk_indexes.sql) — Covering foreign-key indexes for low-latency tenant queries.
4. [`0004_solana_and_orchestration.sql`](./supabase/migrations/0004_solana_and_orchestration.sql) — 9 RLS tables (`user_wallets`, `wallet_auth_challenges`, `executor_signing_authorities`, `executor_signer_secrets`, `workflow_onchain_records`, `workflow_executor_permissions`, `execution_attestations`, `chain_transactions`, `chain_indexer_cursors`) + write-only `public.store_integration_credential` RPC.
5. [`0005_security_rls_hardening.sql`](./supabase/migrations/0005_security_rls_hardening.sql) — Composite `(workspace_id, <pk>)` tenant-isolation FKs (`INV-008`), DB immutability triggers (`INV-005` completed tasks, `DEC-002` `AI_ASSISTED` lock, SIWS challenge immutability, `user_profiles` status/MFA guard), hardened `memberships`/`executors`/`audit_logs`/`notifications` RLS, `public.revoke_integration_credentials` RPC, and hardened `private.claim_next_ready_task` (executor trust, health, capability & concurrency verification).

---

## How to Run Locally

### 1. Prerequisites
- **Required for Web/PWA:** Node.js `22+` and `npm`
- **Required for live auth/database:** A Supabase PostgreSQL 17 project with migrations `0001`–`0005` applied
- **Optional (for Rust backend):** Rust `1.89+` (`cargo`) or Docker
- **Optional (for multi-service local run):** Vercel CLI (`npm i -g vercel`)
- **Optional (for Solana Devnet/Localnet deployment & tests):** Solana CLI `2.1.0` + Anchor CLI `0.31.1` (Linux / macOS / WSL2)

### 2. Configure Environment Variables
Copy [`.env.example`](./.env.example) to `.env.local` (never commit `.env.local` or `.env.vercel*`):

```bash
cp .env.example .env.local
```

| Variable | Scope / Vercel Visibility | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (`config`) | Yes (auth/DB) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public (`config`) | Yes (auth/DB) | Supabase publishable/anon key (protected by RLS) |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | Public (`config`) | Optional | Target Solana cluster (`devnet` or `mainnet-beta`) |
| `NEXT_PUBLIC_RELAY_SOLANA_PROGRAM_ID` | Public (`config`) | Optional | Deployed `relay-coordination` Solana Program ID |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only (`secret`) | Yes (server ops) | Server-side admin operations |
| `DATABASE_URL` | Server-only (`secret`) | Yes (`backend`) | PostgreSQL connection string for Rust SQLx |
| `SUPABASE_JWT_SECRET` | Server-only (`secret`) | Yes (`backend`) | HS256 JWT secret (`>= 32` bytes) verified in Axum |
| `RELAY_ENVELOPE_MASTER_KEY` | Server-only (`secret`) | Yes (`/integrations`) | Exact 32-byte hex key (64 hex chars) for AES-256-GCM envelopes |
| `RELAY_WEB_ORIGIN` | Server-only (`secret`) | Optional | Allowed CORS origin for Rust backend (defaults to `https://$VERCEL_URL` / `http://localhost:3000`) |
| `RELAY_SIWS_DOMAIN` | Server-only (`secret`) | Optional | Canonical domain bound into SIWS wallet auth challenges |
| `SOLANA_DEVNET_RPC_URL` / `SOLANA_MAINNET_RPC_URL` | Server-only (`secret`) | Optional | Server RPC endpoints for blockhashes & `getSignatureStatuses` finality checks |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Server-only (`secret`) | Optional | Live AI Planner & Failure Analyst (deterministic fallback when unset) |
| `BACKEND_URL` | **Auto-injected by Vercel** | **Do NOT set manually** | Private internal URL of `backend` injected into `app` at runtime by Vercel Services |

### 3. Run the Next.js Web App & PWA
```bash
npm install
npm run dev
```
Open:
- Landing page: [`http://localhost:3000`](http://localhost:3000)
- Interactive sandbox tour (works without signing in): [`http://localhost:3000/demo`](http://localhost:3000/demo)
- Sign up / Login: [`http://localhost:3000/signup`](http://localhost:3000/signup) · [`http://localhost:3000/login`](http://localhost:3000/login)
- Runtime health check: [`http://localhost:3000/api/v1/health`](http://localhost:3000/api/v1/health)

### 4. Run All Services Together Locally (`vercel dev`)
To run both the Next.js `app` and the containerized Rust `backend` together with `BACKEND_URL` injected automatically:
```bash
vercel dev
```
Visit `http://localhost:3000/api/v1/health` — the `backend` object reports `{ "bound": true, "reachable": true, "service": "relay-backend" }`.

### 5. Run the Rust Axum Backend Standalone (Optional)
Using Cargo:
```bash
cd backend
DATABASE_URL="postgresql://..." SUPABASE_JWT_SECRET="at-least-32-character-secret-..." cargo run
```
Or using Docker:
```bash
docker build -t relay-backend ./backend
docker run -p 8080:8080 \
  -e DATABASE_URL="postgresql://..." \
  -e SUPABASE_JWT_SECRET="at-least-32-character-secret-..." \
  relay-backend
```

---

## Deploying to Vercel (Multi-Service Project)

This repository includes a schema-verified root [`vercel.json`](./vercel.json) and lean [`.vercelignore`](./.vercelignore) configured for **Vercel Services**:
- **`app`** (`root: "."`, `framework: "nextjs"`): Receives all public traffic (`/(.*)`) including all 20 Next.js `/api/v1/*` routes, and declares a caller-side service binding to `backend` (`env: "BACKEND_URL"`).
- **`backend`** (`root: "backend"`, `entrypoint: "Dockerfile"`): Built via Buildah using [`backend/Dockerfile`](./backend/Dockerfile) (`rust:1-slim-bookworm` with cached crate layer → non-root `debian:bookworm-slim` runtime as `USER relay`), kept **strictly internal** with zero public route exposure, and reachable privately from `app` Route Handlers via `process.env.BACKEND_URL`.

### Vercel Deployment Checklist
1. Import `https://github.com/HarryMofoka/Relay` in Vercel.
2. Add the environment variables from the table above in **Project Settings → Environment Variables**:
   - Set `NEXT_PUBLIC_*` variables as **`config` (non-secret)** (Vercel rejects `visibility: secret` on public-prefixed vars).
   - Set all server-only keys as **`secret`**.
   - **Do NOT** manually set `BACKEND_URL` — Vercel Services injects it automatically.
3. Deploy — Vercel builds `app` and containerizes `backend` concurrently. Verify `/api/v1/health` (`200 OK` when healthy, `503` if bound backend is down) and `/demo`.

---

## Testing, Verification & CI/CD

### Run Local Automated Checks
```bash
npm test          # Runs Vitest (11 suites, 41 unit/invariant/security/SDK tests)
npm run typecheck # TypeScript strict check (tsc --noEmit)
npm run lint      # ESLint 9 + Next.js React Compiler checks
npm run build     # Production Next.js 16 Turbopack build
```

### Verified Test Suites (`41/41` Passing)
- `src/lib/__tests__/canonical.test.ts` (`5`) — RFC 8785 UTF-16 code-unit canonical JSON, shared TS↔Rust golden hash vector, edge deduplication, lossless UUID↔16B seed roundtrips
- `src/lib/__tests__/envelope.test.ts` (`4`) — Tenant-bound AES-256-GCM encryption, cross-workspace tamper rejection, GCM tag-truncation rejection, short-secret masking
- `src/lib/__tests__/logger.test.ts` (`3`) — Secret redaction (`Bearer`, `AIza`, DSNs), depth capping, circular reference safety
- `src/lib/security/__tests__/ssrf.test.ts` (`4`) — 128-bit IPv6 (IPv4-mapped, NAT64, 6to4, Teredo), trailing-dot FQDNs, private ranges, DNS validation
- `src/lib/engine/__tests__/engine.test.ts` (`9`) — Kahn's DAG cycle detection, `DEC-002`, `INV-003`, `INV-005`, strict `INV-009`, fail-closed independent verification (prototype, metadata-only, bad regex, unknown operator), draft-only AI planner
- `src/lib/engine/__tests__/orchestrator.test.ts` (`3`) — DAG unlocking, healthy backup selection, non-idempotent safety
- `src/lib/ai/__tests__/failure-analyst.test.ts` (`3`) — Advisory-only enforcement, `INV-009` timeout guard, non-retryable SSRF/policy errors
- `src/lib/solana/__tests__/coordination.test.ts` (`4`) — Anchor discriminators, PDA determinism, fixed-byte length checks, `< 1,232B` tx size, zero-ID & zero-pubkey guards, full failure-recovery & adversarial contract rules
- `src/lib/solana/__tests__/siws.test.ts` (`1`) — Native Ed25519 SIWS signature verification
- `src/lib/backend/__tests__/client.test.ts` (`3`) — Vercel Services `BACKEND_URL` runtime binding client
- `src/lib/api/__tests__/client-error.test.ts` (`2`) — Standardized `/api/v1` nested error envelope parsing

### CI/CD Pipeline ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml))
GitHub Actions runs three independent jobs on every push/PR to `main`:
- **`web-pwa`** (Node 22): `npm ci`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
- **`rust-backend`** (Rust stable): `cargo test`, `cargo clippy -- -D warnings`
- **`solana-program`** (Rust stable): `cargo check --all-targets`

---

## Repository Structure

```text
Relay/
├── vercel.json                      # Vercel Multi-Service config (public Next.js `app` + internal container `backend`)
├── .vercelignore                    # Excludes media/docs/programs from Vercel uploads while keeping `backend/`
├── relay-demo.mp4                   # Narrated 2m44s 1080p product demo & UI walkthrough video
├── screenshots/                     # 14 HD desktop (1920x1080) & mobile PWA (390x844) screenshots
├── package.json                     # Next.js 16 web/PWA dependencies & scripts
├── .env.example                     # Safe environment variable template (never commit .env.local)
├── public/
│   ├── sw.js                        # Safe PWA Service Worker v2 (NetworkOnly /api/* & /auth/*)
│   ├── manifest.webmanifest         # Installable PWA manifest + PNG & maskable icons
│   └── icon-*.png                   # Crisp 192px, 512px, maskable-512px & apple-touch-icon PNGs
├── src/
│   ├── proxy.ts                     # Next.js 16 Supabase SSR session refresh & fail-closed route guard
│   ├── app/                         # Landing, /demo, auth flows, 9 authenticated PWA screens, /offline & 20 /api/v1 routes
│   ├── components/                  # Edge-to-edge AppShell, custom Liquid-Glass RangeSlider, auth & landing UI
│   └── lib/                         # ai, api, backend, canonical, crypto, engine, pwa, security, solana, supabase
├── backend/                         # Rust Axum + Tokio + SQLx modular monolith & background workers
│   ├── Dockerfile                   # Cached multi-stage rust:1-slim-bookworm -> non-root debian:bookworm-slim
│   ├── .dockerignore
│   ├── Cargo.toml
│   └── src/                         # main.rs, auth, canonical, engine, routes, workers
├── programs/
│   └── relay-coordination/          # Solana Anchor 0.31.1 Rust coordination program + validator test suite
├── supabase/
│   └── migrations/                  # 0001_relay_core_schema .. 0005_security_rls_hardening (32 tables)
├── docs/                            # 35 product, architecture, security, QA & design specifications
└── .github/workflows/ci.yml         # Automated CI for web-pwa, rust-backend, and solana-program
```

---

## Complete Documentation Index (`35` Specs)

| Category | Documents |
| :--- | :--- |
| **Product (`docs/product/`)** | [`PROJECT_CONTEXT.md`](./docs/product/PROJECT_CONTEXT.md) · [`PRODUCT_REQUIREMENTS.md`](./docs/product/PRODUCT_REQUIREMENTS.md) · [`USE_CASES.md`](./docs/product/USE_CASES.md) · [`USER_FLOWS.md`](./docs/product/USER_FLOWS.md) · [`PRODUCT_STRATEGY.md`](./docs/product/PRODUCT_STRATEGY.md) |
| **Architecture (`docs/architecture/`)** | [`SYSTEM_ARCHITECTURE.md`](./docs/architecture/SYSTEM_ARCHITECTURE.md) · [`WORKFLOW_ENGINE.md`](./docs/architecture/WORKFLOW_ENGINE.md) · [`AI_ORCHESTRATION.md`](./docs/architecture/AI_ORCHESTRATION.md) · [`DATA_FLOW.md`](./docs/architecture/DATA_FLOW.md) · [`DATABASE_SCHEMA.md`](./docs/architecture/DATABASE_SCHEMA.md) · [`API_CONTRACTS.md`](./docs/architecture/API_CONTRACTS.md) · [`PWA_ARCHITECTURE.md`](./docs/architecture/PWA_ARCHITECTURE.md) · [`SMART_CONTRACT_SPEC.md`](./docs/architecture/SMART_CONTRACT_SPEC.md) · [`CANONICAL_HASHING_SPEC.md`](./docs/architecture/CANONICAL_HASHING_SPEC.md) · [`EXISTING_ARCHITECTURE_AUDIT.md`](./docs/architecture/EXISTING_ARCHITECTURE_AUDIT.md) · [`INTEGRATION_ROADMAP.md`](./docs/architecture/INTEGRATION_ROADMAP.md) |
| **Security (`docs/security/`)** | [`SECURITY_THREAT_MODEL.md`](./docs/security/SECURITY_THREAT_MODEL.md) · [`FAILURE_MODES_AND_MITIGATIONS.md`](./docs/security/FAILURE_MODES_AND_MITIGATIONS.md) · [`PRIVACY_AND_DATA_GOVERNANCE.md`](./docs/security/PRIVACY_AND_DATA_GOVERNANCE.md) |
| **Engineering & QA (`docs/engineering/`)** | [`DEVELOPMENT_ROADMAP.md`](./docs/engineering/DEVELOPMENT_ROADMAP.md) · [`TESTING_STRATEGY.md`](./docs/engineering/TESTING_STRATEGY.md) · [`TEST_CASES.md`](./docs/engineering/TEST_CASES.md) · [`OBSERVABILITY_AND_OPERATIONS.md`](./docs/engineering/OBSERVABILITY_AND_OPERATIONS.md) · [`PERFORMANCE_AND_SCALABILITY.md`](./docs/engineering/PERFORMANCE_AND_SCALABILITY.md) · [`DEPLOYMENT_AND_INFRASTRUCTURE.md`](./docs/engineering/DEPLOYMENT_AND_INFRASTRUCTURE.md) · [`DOCUMENTATION_GOVERNANCE.md`](./docs/engineering/DOCUMENTATION_GOVERNANCE.md) |
| **Design, Decisions & Governance** | [`DESIGN_SYSTEM.md`](./docs/design/DESIGN_SYSTEM.md) · [`UX_REQUIREMENTS.md`](./docs/design/UX_REQUIREMENTS.md) · [`DECISIONS_LOG.md`](./docs/decisions/DECISIONS_LOG.md) · [`CURRENT_STATE.md`](./docs/status/CURRENT_STATE.md) · [`TASK_SPECIFICATION_TEMPLATE.md`](./docs/tasks/TASK_SPECIFICATION_TEMPLATE.md) · [`AGENTS.md`](./AGENTS.md) · [`.ai/AI_RULES.md`](./.ai/AI_RULES.md) · [`CHANGELOG.md`](./CHANGELOG.md) |

---

## License

See [`LICENSE`](./LICENSE).
