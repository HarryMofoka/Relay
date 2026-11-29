# RELAY

**Work that keeps moving.**

RELAY is a fault-tolerant **Digital Workflow Execution Protocol** delivered as a full-screen Website and installable Progressive Web App (PWA). It coordinates **human participants, AI agents, external applications, and business APIs** inside one resilient workspace — engineered around the premise that **a workflow should not collapse simply because one of its components fails**.

> **Verified Repository Status (`2026-11-29`):**  
> **Next.js 16 Full-Screen PWA & 20 `/api/v1` Endpoints:** `IMPLEMENTED & TESTED` · **Supabase PostgreSQL 17 Schema (`32` RLS tables, migrations `0001`–`0004`):** `LIVE & VERIFIED` · **Rust Axum Backend (`backend/`):** `IMPLEMENTED (CI / Docker)` · **Solana Anchor Coordination Program (`programs/relay-coordination/`):** `IMPLEMENTED (TS SDK + Vitest Verified, Anchor Validator in CI)` · **Automated Vitest Suite:** **`32/32` PASSING (`9/9` suites)** · **Vercel Multi-Service Deploy (`vercel.json`):** `CONFIGURED`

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
| **`INV-005` — Preserve Completed Work** | Downstream failure or recovery never erases or re-runs previously verified `COMPLETED` tasks. | State machine blocks transitions out of `COMPLETED`; recovery only creates a fresh attempt for the halted step while locking upstream outputs. |
| **`DEC-002` — No Silent AI Execution** | AI proposes `DRAFT` workflows only; explicit human approval is required before activation. | Enforced at both the TypeScript/Rust state machine **and** PostgreSQL `CHECK` constraint (`workflows_ai_human_plan_approval_chk`). |
| **`REQ-AI-005` — Independent Verification** | Executor self-reports and AI confidence scores are never accepted as proof of completion. | Every submission passes independent schema, business rule, artifact SHA-256, and/or human approval gates (`src/lib/engine/verifier.ts`) before unlocking downstream steps. |
| **`INV-009` — Duplicate-Safe Side Effects** | `NON_IDEMPOTENT_EXTERNAL` tasks (e.g. vendor payouts) never auto-retry after ambiguous timeouts. | Engine pauses safely (`WAITING_APPROVAL` / `RECOVERING`) and requires explicit operator confirmation before retrying or reassigning. |
| **`INV-003` — Fencing Tokens & Leases** | Stale/zombie workers cannot overwrite state after a lease expires. | Partial unique active-lease index (`assignments_active_task_uidx`) + monotonic fencing tokens reject late writes. |
| **`INV-008` — Tenant & Secret Isolation** | Strict `workspace_id` isolation; raw API keys never reach browsers, logs, AI agents, or Solana. | PostgreSQL Row-Level Security (RLS) on all 32 tables, per-workspace AES-256-GCM envelope encryption (`store_integration_credential` RPC), SSRF HTTPS outbound guard, and secret-redacting JSON logger. |
| **`REQ-BC-003` — Zero PII On-Chain** | Ordinary workflows run 100% off-chain; opt-in Solana stores hashes, permissions, and compact status enums only. | Canonical RFC 8785 + domain-separated SHA-256 commitments (`RELAY:{WORKFLOW,TASK,RESULT,EVIDENCE}:V1`) keep all payloads and PII off-chain. |
| **`DEC-015` — Honest PWA Offline Mode** | Offline mode never fakes server confirmation or allows stale approvals/launches. | Service Worker excludes `/api/*` and `/auth/*` (`NetworkOnly`); IndexedDB caches read-only summaries and local unconfirmed drafts only, with full logout purge. |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Browser & Installable PWA (Obsidian + Liquid-Glass)"]
        UI["Next.js 16 React 19 UI + GSAP + Custom RangeSlider"]
        SW["Service Worker (public/sw.js)\nApp-shell cache · NetworkOnly /api & /auth"]
        IDB["IndexedDB (offline-store.ts)\nRead-only summaries & local drafts"]
        Wallet["Opt-In Browser Signing Key\nSIWS Ed25519 (No forced wallet)"]
    end

    subgraph Vercel["Vercel Multi-Service Project (vercel.json)"]
        App["Service: app (Public: /(.*))\nNext.js 16 App Router + 20 /api/v1 BFF Routes\nDAG Orchestrator · Verifier · AI Planner · AI Failure Analyst · SSE"]
        Backend["Service: backend (Internal Container)\nRust Axum 0.8 + Tokio + SQLx\nLease Reaper · Transactional Outbox Relay · SKIP LOCKED Claim"]
    end

    subgraph Data["Persistence & Auth (Supabase PostgreSQL 17)"]
        Auth["Supabase Auth (SSR Cookies + JWT)"]
        DB["32 Public Tables + 100% RLS\nVaulted AES-256-GCM Credentials · Append-Only Audit Log"]
    end

    subgraph External["External Executors & Optional Verifiability"]
        AI["AI Providers (Gemini / OpenAI / Anthropic)\nDraft-Only Planner & Advisory Failure Analyst"]
        Hooks["External HTTPS Webhooks / APIs\nSSRF-Filtered · Per-Task Capability Scope"]
        Solana["Opt-In Solana Anchor Program\nRe1ayCoord111111111111111111111111111111111\nWorkflowAccount · ExecutorPermission · ExecutionAttestation"]
    end

    UI <-->|"HTTPS + SSE /api/v1/*"| App
    UI <--> SW
    UI <--> IDB
    Wallet -.->|"Opt-in Signed Tx / SIWS"| App
    App -->|"Private Vercel Binding (BACKEND_URL)"| Backend
    App <--> Auth
    App <--> DB
    Backend <--> DB
    App -->|"Draft / Diagnose"| AI
    App -->|"SSRF-Checked HTTPS"| Hooks
    App -.->|"Unsigned Anchor Tx / Projections"| Solana
```

---

## Failure-Aware Recovery Flow

This sequence illustrates RELAY's defining scenario: a 5-step invoice & vendor payout workflow where Steps 1–3 succeed, Step 4 stalls because its AI agent goes offline, and Step 5 is a duplicate-sensitive one-time payout.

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

---

## Workflow & Task Lifecycle State Machines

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

## Opt-In Solana Anchor Coordination Model

Ordinary workflows run **100% off-chain** with zero wallet friction. When cross-organization verifiability is enabled, RELAY anchors cryptographic commitments to the Anchor 0.31 Rust program (`programs/relay-coordination/`, Program ID: `Re1ayCoord111111111111111111111111111111111`).

```mermaid
erDiagram
    WORKFLOW_ACCOUNT {
        bytes16 workflow_id "PDA seed: [workflow, owner, workflow_id]"
        pubkey owner "Workspace / user authority"
        bytes32 definition_hash "SHA-256(RELAY:WORKFLOW:V1 || canonical_json)"
        u32 definition_version "Incremented on draft updates"
        enum status "Draft | Active | Paused | Completed | Cancelled"
        i64 created_at "Unix timestamp"
        i64 updated_at "Unix timestamp"
    }

    EXECUTOR_PERMISSION {
        pubkey workflow "Parent WorkflowAccount PDA"
        pubkey executor "Authorized worker signing key"
        bool active "Revocable & reactivatable (retained history)"
        i64 authorized_at "Unix timestamp"
        i64 updated_at "Unix timestamp"
    }

    EXECUTION_ATTESTATION {
        pubkey workflow "Parent WorkflowAccount PDA"
        bytes16 task_id "PDA seed: [attestation, workflow, task_id, attempt_u32_le]"
        u32 attempt "Monotonic per-task attempt number (immutable)"
        u32 definition_version "Must match WorkflowAccount.definition_version"
        pubkey executor "Signer who executed attempt"
        enum outcome "Success | Failure"
        bytes32 result_hash "SHA-256(RELAY:RESULT:V1 || canonical_json)"
        bytes32 evidence_hash "SHA-256(RELAY:EVIDENCE:V1 || canonical_json)"
        i64 recorded_at "Unix timestamp"
    }

    WORKFLOW_ACCOUNT ||--o{ EXECUTOR_PERMISSION : "authorizes"
    WORKFLOW_ACCOUNT ||--o{ EXECUTION_ATTESTATION : "records immutable attempts"
```

### Canonical Domain-Separated Hashing (`src/lib/canonical/hash.ts` & `backend/src/canonical/mod.rs`)
Both TypeScript and Rust serialize objects using **RFC 8785 canonical JSON** and compute domain-separated SHA-256 digests:
- `RELAY:WORKFLOW:V1` — Workflow definition manifest commitment
- `RELAY:TASK:V1` — Individual task specification commitment
- `RELAY:RESULT:V1` — Verified task output commitment
- `RELAY:EVIDENCE:V1` — Verification evidence & proof bundle commitment

### Anchor Program Instructions (`programs/relay-coordination/src/instructions/`)
1. `create_workflow` — Initializes `WorkflowAccount` PDA (`Draft`, `definition_version = 1`).
2. `update_workflow_definition` — Updates `definition_hash` & increments `definition_version` (Draft only).
3. `authorize_executor` — Creates `ExecutorPermission` PDA (`active = true`) for an approved worker pubkey.
4. `set_executor_active` — Toggles `active` (`false` to revoke, `true` to reactivate) while preserving historical attestations.
5. `set_workflow_status` — Enforces the strict 5-state transition matrix (`Draft` → `Active` ⇄ `Paused` → `Completed` / `Cancelled`).
6. `record_execution` — Records an immutable per-attempt `ExecutionAttestation` PDA after checking active workflow status, active executor permission, and matching `definition_version`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Web App & PWA** | Next.js `16.4.6` (App Router, Turbopack), React `19.3.1`, TypeScript `5.8`, Tailwind CSS `4.3`, GSAP `3.15`, `lucide-react`, `zod` `4.6` |
| **Database & Auth** | Supabase PostgreSQL 17 (`32` public tables, 100% RLS), `@supabase/supabase-js`, `@supabase/ssr` |
| **Rust Engine Service** | Rust (`edition = 2021`), Axum `0.8`, Tokio `1`, SQLx `0.8` (Rustls Postgres), `jsonwebtoken`, `tower-http`, `tracing` |
| **Solana Coordination** | Anchor `0.31` Rust program (`programs/relay-coordination/`), `@solana/web3.js` `3.2.1`, native Node Ed25519 SIWS verifier |
| **Testing & Quality** | Vitest `5.1.2` (`9` suites, `32` tests), ESLint `9`, TypeScript strict checking, GitHub Actions CI |
| **Deployment** | Vercel Multi-Service Project (`vercel.json` — Next.js `app` + containerized Rust `backend` via `backend/Dockerfile`) |

---

## Application Surfaces & API Reference

### Frontend Routes (`src/app/`)
| Route | Access | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Cinematic Obsidian & Liquid-Glass landing page with interactive flow & recovery diagrams |
| `/demo` | Public | Full-screen interactive product tour (execution recovery, custom sliders, approvals, governance, verifiable proofs) |
| `/signup` | Public | Full-screen split 3-step onboarding (frosted glass left, video backdrop right) + Supabase workspace bootstrap |
| `/login` | Public | Reversed full-screen split sign-in (password, magic link, OAuth) |
| `/offline` | Public | Honest offline fallback displaying IndexedDB cached summaries with authoritative actions locked (`DEC-015`) |
| `/dashboard` | Authenticated | Operations overview: Attention Banner, 1-click Guided Sandbox launcher, workflow feed, offline summary sync |
| `/workflows/new` | Authenticated | Dual-mode AI Planner & Manual Studio with custom Liquid-Glass `RangeSlider`s, cycle validator & human approval gate |
| `/workflows/[id]` | Authenticated | Live SSE execution console, Flow Graph / Stage List toggle, downstream impact highlight, 4-tab Inspector & AI Recovery Advisor |
| `/approvals` | Authenticated | Split approval queue/review workspace with downstream impact preview and mandatory reject rationale |
| `/executors` | Authenticated | Team, AI Agent & API worker directory with capability scopes, SSRF HTTPS checks, custom concurrency slider & trust controls |
| `/integrations` | Authenticated | Write-only AES-256-GCM credential vault, real timed SSRF-checked HTTPS probes & active-workflow Disconnect Guard |
| `/audit` | Authenticated | Read-only chronological activity & verifiable proof log with before/after snapshot inspector and JSON export |
| `/notifications` | Authenticated | Severity-filtered alert inbox synced with AppShell badges |
| `/settings` | Authenticated | Workspace switcher/creator, POPIA/GDPR privacy summary, opt-in Solana SIWS signing key manager, PWA install & local cache purge |

### Next.js `/api/v1` Endpoints (`20` routes in `src/app/api/v1/`)
- **Health & Auth:** `GET /api/v1/health`, `GET /api/v1/auth/me`, `GET|POST|DELETE /api/v1/auth/wallet` (SIWS Ed25519)
- **Workspaces & Alerts:** `GET|POST /api/v1/workspaces`, `GET|PATCH /api/v1/notifications`
- **Workflows:** `GET|POST /api/v1/workspaces/[id]/workflows`, `POST .../workflows/plan`, `GET .../workflows/[wfId]`, `PUT .../workflows/[wfId]/definition`, `POST .../workflows/[wfId]/activate`, `POST .../workflows/[wfId]/control`, `POST .../workflows/[wfId]/chain`, `GET .../workflows/[wfId]/events/stream` (SSE with `Last-Event-ID`)
- **Tasks & Recovery:** `POST .../tasks/[taskId]/diagnose` (Advisory AI Failure Analyst), `POST .../tasks/[taskId]/recover`
- **Approvals, Workers, Integrations & Audit:** `GET .../approvals`, `POST .../approvals/[approvalId]/decision`, `GET|POST|PATCH .../executors`, `GET|POST|PATCH|DELETE .../integrations`, `GET .../audit`

### Internal Rust Axum Service Endpoints (`backend/src/routes/mod.rs`)
- `GET /api/v1/health`
- `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/validate`
- `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/activate`
- `POST /api/v1/executor/tasks/claim` (`private.claim_next_ready_task` with `FOR UPDATE SKIP LOCKED`)
- `GET /api/v1/workspaces/{workspace_id}/audit`
- Plus background Tokio workers: `run_lease_reaper` and `run_outbox_relay`.

---

## Repository Structure

```text
Relay/
├── vercel.json                      # Vercel Multi-Service config (public Next.js `app` + internal container `backend`)
├── relay-demo.mp4                   # Narrated 2m44s 1080p product demo & UI walkthrough video
├── screenshots/                     # 14 HD desktop (1920x1080) & mobile PWA (390x844) screenshots
├── package.json                     # Next.js 16 web/PWA dependencies & scripts
├── .env.example                     # Safe environment variable template (never commit .env.local)
├── public/
│   ├── sw.js                        # Safe PWA Service Worker (NetworkOnly /api/* & /auth/*)
│   └── manifest.webmanifest         # Installable PWA manifest (start_url: /dashboard?source=pwa)
├── src/
│   ├── proxy.ts                     # Next.js 16 Supabase SSR session refresh & route guard
│   ├── app/
│   │   ├── page.tsx                 # Public landing page
│   │   ├── demo/page.tsx            # Public interactive full-screen product tour
│   │   ├── (auth)/                  # /login, /signup, /auth/callback
│   │   ├── (app)/                   # Authenticated full-screen PWA workspaces (9 screens)
│   │   ├── offline/page.tsx         # Honest offline fallback
│   │   └── api/v1/                  # 20 live RLS-backed REST & SSE Route Handlers
│   ├── components/
│   │   ├── app/AppShell.tsx         # Edge-to-edge desktop sidebar + mobile bottom tab bar shell
│   │   └── ui/RangeSlider.tsx       # Custom Liquid-Glass slider (zero native <input type="range">)
│   └── lib/
│       ├── ai/                      # Draft-only planner.ts & advisory failure-analyst.ts
│       ├── backend/                 # Vercel Service Binding client (BACKEND_URL)
│       ├── canonical/               # RFC 8785 canonical JSON + domain-separated SHA-256
│       ├── crypto/                  # Per-workspace AES-256-GCM envelope encryption
│       ├── engine/                  # Kahn validator, state machine, verifier & DAG orchestrator
│       ├── pwa/                     # IndexedDB offline summary/draft store
│       ├── security/                # SSRF HTTPS outbound guard
│       ├── solana/                  # Anchor SDK, Borsh tx builders, SIWS Ed25519 & browser wallet
│       └── supabase/                # Browser/server SSR clients & generated database.types.ts
├── backend/                         # Rust Axum + Tokio + SQLx modular monolith & workers
│   ├── Dockerfile                   # Multi-stage rust:1-slim-bookworm -> debian:bookworm-slim container
│   ├── Cargo.toml
│   └── src/                         # main.rs, auth, canonical, engine, routes, workers
├── programs/
│   └── relay-coordination/          # Solana Anchor 0.31 Rust coordination program + validator test suite
├── supabase/
│   └── migrations/                  # 0001_relay_core_schema .. 0004_solana_and_orchestration (32 tables)
├── docs/                            # 35 product, architecture, security, QA & design specifications
└── .github/workflows/ci.yml         # Automated CI for web-pwa, rust-backend, and solana-program
```

---

## Database Schema (`supabase/migrations/`)

Four ordered SQL migrations provision **32 public tables** (100% RLS enabled) plus private helper functions:
1. [`0001_relay_core_schema.sql`](./supabase/migrations/0001_relay_core_schema.sql) — 23 core & infrastructure tables (`workspaces`, `memberships`, `workflows`, `tasks`, `dependencies`, `executors`, `capabilities`, `assignments`, `task_attempts`, `verifications`, `approvals`, `integrations`, `audit_logs`, `notifications`, `outbox_events`, etc.), `workflows_ai_human_plan_approval_chk` (`DEC-002`), partial unique active-lease index, append-only `audit_logs` mutation trigger, and 7 built-in capabilities.
2. [`0002_relay_rls_and_rpcs.sql`](./supabase/migrations/0002_relay_rls_and_rpcs.sql) — Private-schema RLS membership helpers, `public.bootstrap_user_workspace`, and atomic `private.claim_next_ready_task` (`FOR UPDATE SKIP LOCKED`).
3. [`0003_relay_fk_indexes.sql`](./supabase/migrations/0003_relay_fk_indexes.sql) — Covering foreign-key indexes for low-latency tenant queries.
4. [`0004_solana_and_orchestration.sql`](./supabase/migrations/0004_solana_and_orchestration.sql) — 9 RLS tables (`user_wallets`, `wallet_auth_challenges`, `executor_signing_authorities`, `executor_signer_secrets`, `workflow_onchain_records`, `workflow_executor_permissions`, `execution_attestations`, `chain_transactions`, `chain_indexer_cursors`) + write-only `public.store_integration_credential` RPC.

---

## How to Run Locally

### 1. Prerequisites
- **Required for Web/PWA:** Node.js `22+` and `npm`
- **Required for live auth/database:** A Supabase PostgreSQL 17 project with migrations `0001`–`0004` applied
- **Optional (for Rust backend):** Rust `1.89+` (`cargo`) or Docker
- **Optional (for multi-service local run):** Vercel CLI (`npm i -g vercel`)
- **Optional (for Solana contract tests):** Solana CLI + Anchor CLI `0.31` (Linux / macOS / WSL2)

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` (never commit `.env.local`):

```bash
cp .env.example .env.local
```

| Variable | Scope | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Browser + Server) | Yes (for auth/DB) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public (Browser + Server) | Yes (for auth/DB) | Supabase publishable/anon key (protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Yes (server ops) | Server-side admin operations |
| `DATABASE_URL` | Server-only (`backend`) | Yes (for Rust backend) | PostgreSQL connection string for SQLx |
| `SUPABASE_JWT_SECRET` | Server-only (`backend`) | Yes (for Rust backend) | Verifies Supabase JWTs in Axum |
| `RELAY_ENVELOPE_MASTER_KEY` | Server-only | Yes (for `/integrations`) | 32-byte hex key (64 hex chars) for AES-256-GCM credential envelopes |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Server-only | Optional | Live AI Planner & Failure Analyst (falls back cleanly to deterministic built-in planner/analyst when unset) |
| `RELAY_WEB_ORIGIN` | Server-only (`backend`) | Optional | Allowed CORS origin for Rust backend (falls back to `https://$VERCEL_URL` or `http://localhost:3000`) |
| `BACKEND_URL` | **Auto-injected by Vercel** | **Do NOT set manually** | Private internal URL of `backend` injected into `app` at runtime by Vercel Services |

### 3. Run the Next.js Web App & PWA
```bash
npm install
npm run dev
```
Open:
- Landing page: [`http://localhost:3000`](http://localhost:3000)
- Interactive sandbox tour (works even without signing in): [`http://localhost:3000/demo`](http://localhost:3000/demo)
- Sign up / Login: [`http://localhost:3000/signup`](http://localhost:3000/signup) · [`http://localhost:3000/login`](http://localhost:3000/login)
- Runtime health check: [`http://localhost:3000/api/v1/health`](http://localhost:3000/api/v1/health)

### 4. Run All Services Together Locally (`vercel dev`)
To run both the Next.js `app` and the containerized Rust `backend` together with the private `BACKEND_URL` binding injected automatically:
```bash
vercel dev
```
Then visit `http://localhost:3000/api/v1/health` — the `backend` field will report `{ "bound": true, "reachable": true, "service": "relay-backend" }`.

### 5. Run the Rust Axum Backend Standalone (Optional)
Using Cargo:
```bash
cd backend
DATABASE_URL="postgresql://..." SUPABASE_JWT_SECRET="..." cargo run
```
Or using Docker:
```bash
docker build -t relay-backend ./backend
docker run -p 8080:8080 \
  -e DATABASE_URL="postgresql://..." \
  -e SUPABASE_JWT_SECRET="..." \
  relay-backend
```

### 6. Build & Test the Solana Anchor Program (Linux / macOS / WSL2)
```bash
cd programs/relay-coordination
anchor build
anchor test
```

---

## Deploying to Vercel (Multi-Service Project)

This repository includes a schema-verified root [`vercel.json`](./vercel.json) configured for **Vercel Services**:
- **`app`** (`root: "."`, `framework: "nextjs"`): Receives all public traffic (`/(.*)`) including all 20 Next.js `/api/v1/*` routes, and declares a caller-side service binding to `backend` (`env: "BACKEND_URL"`).
- **`backend`** (`root: "backend"`, `entrypoint: "Dockerfile"`): Built via Buildah using [`backend/Dockerfile`](./backend/Dockerfile) (`rust:1-slim-bookworm` → `debian:bookworm-slim`), kept **strictly internal** with zero public route exposure, and reachable privately from `app` Route Handlers via `process.env.BACKEND_URL`.

### Vercel Deployment Checklist
1. Import `https://github.com/HarryMofoka/Relay` in Vercel.
2. Add the server & public environment variables from the table above in **Project Settings → Environment Variables** (do **not** manually set `BACKEND_URL` — Vercel injects it automatically).
3. Deploy — Vercel builds `app` and containerizes `backend` concurrently, then verify `/api/v1/health` and `/demo`.

---

## Testing & Verification

### Run Local Automated Checks
```bash
npm test         # Runs Vitest (9 suites, 32 unit/invariant/SDK tests)
npm run typecheck # TypeScript strict check (tsc --noEmit)
npm run lint     # ESLint 9 + Next.js React Compiler checks
npm run build    # Production Next.js 16 Turbopack build
```

### Verified Test Suites (`32/32` Passing)
- `src/lib/__tests__/canonical.test.ts` (`5`) — RFC 8785 canonical JSON, domain-separated SHA-256, lossless UUID↔16-byte seed roundtrips
- `src/lib/__tests__/envelope.test.ts` (`3`) — Tenant-bound AES-256-GCM encryption & cross-workspace tamper rejection
- `src/lib/__tests__/logger.test.ts` (`2`) — Structured JSON secret redaction
- `src/lib/engine/__tests__/engine.test.ts` (`9`) — Kahn's DAG cycle detection, `DEC-002`, `INV-003`, `INV-005`, `INV-009`, independent verification, SSRF guard
- `src/lib/engine/__tests__/orchestrator.test.ts` (`3`) — DAG unlocking, healthy backup selection, non-idempotent safety
- `src/lib/ai/__tests__/failure-analyst.test.ts` (`2`) — Advisory-only enforcement & `INV-009` timeout guard
- `src/lib/solana/__tests__/coordination.test.ts` (`4`) — Anchor discriminators, PDA determinism, `< 1,232B` tx size, full failure-recovery & adversarial contract rules
- `src/lib/solana/__tests__/siws.test.ts` (`1`) — Native Ed25519 SIWS signature verification
- `src/lib/backend/__tests__/client.test.ts` (`3`) — Vercel Services `BACKEND_URL` runtime binding client

### CI/CD Pipeline ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml))
GitHub Actions runs three independent jobs on every push/PR:
- **`web-pwa`** (Node 22): `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`
- **`rust-backend`** (Rust stable): `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`
- **`solana-program`** (Solana + Anchor 0.31): `anchor build` + `anchor test`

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
