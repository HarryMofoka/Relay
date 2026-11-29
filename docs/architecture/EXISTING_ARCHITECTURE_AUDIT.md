# RELAY — Existing Architecture Audit & Integration Analysis

> **Document Status:** `CONFIRMED` (Directly Verified Against Repository Source Code & Live Migrations)  
> **Audit Date:** 2026-11-29  
> **Scope:** Full-stack inspection of existing frontend, PWA layer, Next.js SSR BFF API routes, Supabase PostgreSQL 17 schema, Rust Axum scaffold, AI planner, security primitives, and alignment against the approved Solana coordination smart-contract specification.  
> **Strict Audit Rule:** Read-only architectural assessment. Zero application code, database schema, or smart contract files were modified during this audit.

---

## 1. Existing Technology Stack

All versions below are directly verified from `package.json`, `backend/Cargo.toml`, `tsconfig.json`, and `supabase/migrations/`.

| Layer | Technology & Verified Version | Notes |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js `16.4.6` (App Router, Turbopack), React `19.3.1`, React DOM `19.3.1` | Server + Client Components; Next.js 16 `src/proxy.ts` middleware convention |
| **Language & Strictness** | TypeScript `5.8.0` (`strict: true`, path alias `@/*` → `./src/*`) | Zero `any` violations; passes `tsc --noEmit` |
| **Styling & Motion** | Tailwind CSS `4.3.5` (`@tailwindcss/postcss`), GSAP `3.15.1`, `@gsap/react` `2.1.2`, `lucide-react` `1.83.0` | Cinematic Obsidian (`#000000`) & Liquid-Glass Monochrome aesthetic; full-screen edge-to-edge layouts |
| **Validation & Unit Testing** | Zod `4.6.7`, Vitest `5.1.2`, ESLint `9.0.0` (`eslint-config-next` `16.4.6`) | `14/14` Vitest tests passing across 3 suites; `typecheck`, `lint`, `next build` exit 0 |
| **Authentication & Database Client** | `@supabase/ssr` `0.12.7`, `@supabase/supabase-js` `2.119.2` | `HttpOnly` cookie session refresh via `src/proxy.ts`; server verification via `supabase.auth.getUser()` |
| **Database** | Supabase PostgreSQL `17` (Live project `RELAY`, ref `rdzowsdeznimkcyxtnmx`, `eu-west-1`) | 23 public tables, 100% RLS enabled, `private` schema helpers, `FOR UPDATE SKIP LOCKED` RPC |
| **Rust Backend Scaffold** | Rust Edition `2021`: `axum 0.8`, `tokio 1`, `sqlx 0.8`, `jsonwebtoken 9`, `sha2 0.10`, `serde 1`, `tracing 0.1` | Scaffolded in `backend/`; **not compiled or tested locally** (`rustc`/`cargo`, MSVC, Docker absent on Windows host) |
| **PWA Runtime** | Hand-authored Service Worker (`public/sw.js`), Web App Manifest (`public/manifest.webmanifest`), IndexedDB (`src/lib/pwa/offline-store.ts`) | Safe `NetworkOnly` policy for `/api/*`, `/auth/*`, and third-party origins |
| **Solana / Wallet Stack** | **None installed** | Zero `@solana/*` packages, zero Anchor/Solana Rust crates, zero wallet adapters, zero deployed Program IDs |
| **Package Manager & Node** | `npm` (`package-lock.json`), `@types/node` `22.0.0` | CI configured in `.github/workflows/ci.yml` (Node 22 + Rust stable) |

### Environment Variables Inspected (`.env.example`)
- **Browser-exposed (`NEXT_PUBLIC_*`):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (configured locally in gitignored `.env.local`).
- **Server-only (configured in template, optional/unconfigured locally):** `RELAY_BACKEND_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `SUPABASE_JWT_SECRET`, `RELAY_ENVELOPE_MASTER_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`.
- **Missing for Solana integration:** `SOLANA_RPC_PRIMARY_URL`, `SOLANA_RPC_FALLBACK_URL`, `SOLANA_CLUSTER` (`devnet`/`mainnet-beta`), `NEXT_PUBLIC_SOLANA_CLUSTER`, `RELAY_SOLANA_PROGRAM_ID`, `NEXT_PUBLIC_RELAY_SOLANA_PROGRAM_ID`, and KMS/HSM signer key reference (never raw private keys in `.env` for production).

---

## 2. Existing Project Structure

```text
Relay/
├── .ai/AI_RULES.md                      # Mandatory agent workflow & anti-hallucination rules
├── AGENTS.md                            # Non-negotiable protocol invariants (DEC-002, INV-005, INV-008, INV-009)
├── .github/workflows/ci.yml             # Node 22 (test/typecheck/lint/build) + Rust (test/clippy) CI
├── public/
│   ├── icon.svg                         # Brand vector icon
│   ├── manifest.webmanifest             # PWA manifest (start_url: /dashboard?source=pwa, standalone)
│   └── sw.js                            # Safe Service Worker (app shell + NetworkOnly API/Auth + logout purge)
├── supabase/migrations/
│   ├── 0001_relay_core_schema.sql       # 23 tables, DEC-002 CHECK, active-lease UID, immutable audit trigger
│   ├── 0002_relay_rls_and_rpcs.sql      # RLS policies, bootstrap_user_workspace, claim_next_ready_task, 7 capabilities
│   └── 0003_relay_fk_indexes.sql        # Covering FK indexes from Supabase advisor audit
├── backend/                             # Rust Axum modular monolith scaffold (UNTESTED locally on Windows)
│   ├── Cargo.toml, Dockerfile
│   └── src/
│       ├── main.rs                      # PgPool, Lease Reaper + Outbox Relay background tasks, Axum server
│       ├── auth/mod.rs                  # HS256 JWT extractor + public.memberships RBAC check
│       ├── engine/mod.rs                # Kahn's DAG check, state-machine guards, INV-009 timeout guard
│       ├── routes/mod.rs                # 5 endpoints: /health, /validate, /activate, /executor/tasks/claim, /audit
│       └── workers/mod.rs               # Lease Reaper loop (10s) + Outbox Relay loop (5s)
├── src/
│   ├── proxy.ts                         # Next.js 16 session refresh & auth route protection
│   ├── app/
│   │   ├── layout.tsx, globals.css      # Root PwaProvider, fonts, liquid-glass utilities
│   │   ├── page.tsx                     # Public landing page (CinematicHero + 4 diagrams + FAQ + MasterFooter)
│   │   ├── signup/page.tsx, login/page.tsx, auth/callback/route.ts, offline/page.tsx
│   │   ├── (app)/                       # Authenticated full-screen PWA route group (wrapped by AppShell)
│   │   │   ├── layout.tsx               # Server auth gate (getAuthenticatedSession -> redirect /login)
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── workflows/new/page.tsx
│   │   │   ├── workflows/[id]/page.tsx
│   │   │   ├── approvals/page.tsx
│   │   │   ├── executors/page.tsx
│   │   │   ├── integrations/page.tsx
│   │   │   ├── audit/page.tsx
│   │   │   ├── notifications/page.tsx
│   │   │   └── settings/page.tsx
│   │   └── api/v1/                      # 14 live Next.js App Router BFF endpoints backed by Supabase RLS
│   ├── components/
│   │   ├── app/AppShell.tsx             # Desktop frosted rail, mobile top/bottom bars, workspace context, badges
│   │   ├── PwaRegistrar.tsx             # SW registration, online status (useSyncExternalStore), install prompt
│   │   ├── SignupFlow.tsx, LoginFlow.tsx, AuthBackdrop.tsx
│   │   └── CinematicHero.tsx, FluidWorkflowDiagram.tsx, LiveRecoveryDiagram.tsx,
│   │       SafetyFlowDiagrams.tsx, MinimalFaqAndCta.tsx, MasterFooter.tsx
│   └── lib/
│       ├── ai/planner.ts                # Gemini 2.5 Flash structured JSON adapter + deterministic fallback
│       ├── api/http.ts                  # Standard JSON/error envelopes, X-Correlation-ID, Cache-Control: no-store
│       ├── crypto/envelope.ts           # AES-256-GCM envelope encryption (DEK/IV/AAD) + masked hints
│       ├── engine/                      # types.ts, validator.ts, state-machine.ts, verifier.ts + engine.test.ts
│       ├── pwa/offline-store.ts         # Workspace-scoped IndexedDB summaries & local drafts + clearAll
│       ├── security/ssrf.ts             # HTTPS + RFC1918/loopback/metadata IP SSRF guard
│       └── supabase/                    # client.ts, server.ts, database.types.ts (generated from live DB)
└── docs/                                # 32+ specification documents across product, architecture, security, design
```

---

## 3. Existing Frontend Page Inventory

All pages preserve the **Cinematic Obsidian (`#000000`) & Liquid-Glass Monochrome** aesthetic, mobile-first touch ergonomics, and full-screen edge-to-edge layout (zero standalone center cards).

| Route & File | Purpose | Information Displayed | User Actions | Data Required & State Changes | Loading / Empty / Error / Offline States |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`/`**<br/>`src/app/page.tsx` | Public marketing & interactive mental-model landing page | Hero video backdrop, 4 interactive GSAP/SVG diagrams (`FluidWorkflowDiagram`, `LiveRecoveryDiagram`, `SafetyFlowDiagrams`), FAQ, footer | Trigger interactive recovery scenarios, toggle safety diagrams, navigate to `/signup` or `/login` | Static marketing content + CloudFront ambient MP4 (`CinematicHero.tsx:9`) | `prefers-reduced-motion` guard; zero backend calls |
| **`/signup`**<br/>`src/app/signup/page.tsx` + `SignupFlow.tsx` | Full-screen 3-step account creation & workspace onboarding (frosted glass left, video right) | Step progress (`01–03`), password strength meter, starter workflow preview | Email/password signup, Google/Microsoft OAuth, name workspace & team size, toggle human approval default, launch with starter draft or blank workspace | Calls Supabase `auth.signUp`/`signInWithOAuth`, `POST /api/v1/workspaces`, optional `POST /api/v1/workspaces/[id]/workflows` (`sandbox: true`) | Busy spinners, email confirmation screen (Step 4), inline `role="alert"` errors |
| **`/login`**<br/>`src/app/login/page.tsx` + `LoginFlow.tsx` | Reversed full-screen sign-in (video left, frosted glass right) | Continuity status card, password/magic-link switcher | Password sign-in, OTP Magic Link email, Google OAuth | Calls Supabase `signInWithPassword` / `signInWithOtp` / `signInWithOAuth` -> redirects `/dashboard` | Generic anti-enumeration auth error, magic-link confirmation view |
| **`/dashboard`**<br/>`src/app/(app)/dashboard/page.tsx` | Primary operations home | Priority Attention Banner (pending approvals + recovering flows), workflow status filters (`ALL/ACTIVE/RECOVERING/DRAFT/COMPLETED`), progress bars, workspace pulse metrics, local device drafts | Filter workflows, open workflow console, 1-click Guided Sandbox launch, open local draft, manual refresh | `GET /api/v1/workspaces/[id]/workflows`, `POST .../workflows` + `POST .../activate`, IndexedDB summary caching | Loading spinner, guided empty state, offline cached read-only mode with last-synced timestamp |
| **`/workflows/new`**<br/>`src/app/(app)/workflows/new/page.tsx` | Dual-mode AI Planner & Manual Workflow Studio | AI vs. Manual mode switch, objective prompt, clarifying questions, editable step & dependency list, live client pre-flight safety check, stage-by-stage preview | Draft plan with AI, answer clarifications, add/edit/reorder/delete steps & dependencies, Save on Device (IndexedDB), Save Draft, Approve Plan & Launch (`DEC-002` checkbox) | `POST .../workflows/plan`, `POST .../workflows`, `POST .../workflows/[id]/activate`, IndexedDB local drafts (`?draft=`) | `Suspense` boundary, live validation issue list, offline local-only save fallback, launch disabled offline |
| **`/workflows/[id]`**<br/>`src/app/(app)/workflows/[id]/page.tsx` | Full-screen workflow execution console & recovery inspector | Workflow status/progress bar, desktop Flow Graph + mobile Stage List toggle, `Highlight Blocked` impact analyzer (`computeDownstreamImpact`), execution timeline, 4-tab Task Inspector (Overview, Outputs, Checks, Recovery) | Approve & Launch, Pause/Resume/Cancel, click steps, simulate worker stall/API timeout (Resilience Drill), execute Operator Recovery (`RETRY_SAME`, `REASSIGN_EXECUTOR`, `MANUAL_OVERRIDE`, `OPERATOR_ABORT`) with mandatory `INV-009` checkbox | `GET .../workflows/[id]`, `POST .../activate`, `POST .../control`, `POST .../tasks/[taskId]/recover` | Loading/not-found fallback, mobile full-screen inspector sheet, inline cancel confirmation, `COMPLETED` immutability lock |
| **`/approvals`**<br/>`src/app/(app)/approvals/page.tsx` | Focused human-in-the-loop decision workspace | Filter tabs (`Pending/Decided/All`), approval queue list, workflow context, deadline/escalation text, side-effect warning panels, step JSON output | Select approval, enter rationale, `Approve & Continue` or `Reject & Halt` (mandatory rationale on reject), inspect parent workflow | `GET .../approvals`, `POST .../approvals/[approvalId]/decision` + refreshes `AppShell` badges | Empty queue CTA, explicit offline guard disabling both decision buttons (`DEC-015`), recorded decision receipt |
| **`/executors`**<br/>`src/app/(app)/executors/page.tsx` | Team, AI Agent & App Service governance directory | Type filters (`All/AI Agents/People/App Services`), registered workers with trust/health badges, transport modes, capabilities, concurrency limit | Register new worker (with SSRF-filtered HTTPS URL & capability chips), Admin `Approve / Suspend / Revoke` trust transitions | `GET/POST/PATCH .../executors` | Empty guidance, inline SSRF/validation errors. **Audit Note:** Line `533` uses native HTML `<input type="range">` (`Max Concurrent Steps`) — flagged for custom slider replacement |
| **`/integrations`**<br/>`src/app/(app)/integrations/page.tsx` | Connected external apps & credential management | Connected apps with masked hints (`...xxxx`), auth types, base URLs, health check timestamp/latency, provider presets | Connect new app (write-only credential input), `Test Connection`, `Disconnect` with `409 ACTIVE_WORKFLOWS_DEPENDENT` confirmation guard | `GET/POST/PATCH .../integrations` | Role check (`Admin Role Required`), inline active-workflow disconnect warning, error/success banners |
| **`/audit`**<br/>`src/app/(app)/audit/page.tsx` | Permanent read-only workspace activity log | Category filter chips, search filter, chronological entries, right/mobile state diff inspector (`Before Change` vs. `Recorded Snapshot`) | Filter/search entries, inspect snapshot diff, client-side `Export JSON` download (zero edit/delete controls) | `GET .../audit?action=` | Loading/empty states, mobile full-screen detail sheet |
| **`/notifications`**<br/>`src/app/(app)/notifications/page.tsx` | Operational alert inbox | Severity/unread filters (`All/Unread/Critical/Attention/Updates`), unread indicators, privacy-safe summaries | `Mark read`, `Mark all read`, deep-link navigation to `/approvals` or `/workflows/[id]` | `GET/PATCH /api/v1/notifications` + refreshes `AppShell` badges | Loading/empty inbox states, offline disabled mutations |
| **`/settings`**<br/>`src/app/(app)/settings/page.tsx` | Account, Workspace, Privacy & PWA Device Storage console | Profile/session security, workspace list & role badges, POPIA/GDPR summary, online/standalone PWA indicators, cached summaries & local drafts count | Switch workspace, create new isolated workspace, Install RELAY App, Reload SW update, Clear Local Device Data, Sign Out & Purge Device | `POST /api/v1/workspaces`, `clearAllRelayLocalData()`, `supabase.auth.signOut()` | **Bug Found:** `settings/page.tsx:96` sends `{ workspaceName, displayName }` instead of `{ name, type, display_name }` expected by `/api/v1/workspaces` (causes `422`) |
| **`/offline`**<br/>`src/app/offline/page.tsx` | Dedicated PWA offline fallback view | Connection interrupted notice, read-only IndexedDB cached workflow summaries | Try reconnecting, open cached dashboard | `readCachedWorkflowSummaries()` (IndexedDB only) | Honest offline boundary notice (`DEC-015`) |

### Shared UI, Navigation & State Management Audit
- **Layout & Navigation:** `src/app/(app)/layout.tsx` validates the user server-side (`getAuthenticatedSession()`) and mounts `AppShell.tsx`, which provides a React Context (`useWorkspace()`) holding `user`, `workspaces`, `activeWorkspace`, `setActiveWorkspaceId`, `refreshBadges`, `pendingApprovalsCount`, and `unreadNotificationsCount`. No Redux/Zustand store exists; state is lightweight React Context + component-local hooks + IndexedDB (`offline-store.ts`).
- **PWA State:** `PwaRegistrar.tsx` (`usePwa()`) registers `/sw.js`, tracks `navigator.onLine` via `useSyncExternalStore`, exposes `beforeinstallprompt` (`canInstall`/`promptInstall`), and handles controlled Service Worker updates (`SKIP_WAITING`).
- **Slider Audit (Explicit User Requirement — All Sliders Must Be Custom-Made):**
  - Inspected every `.tsx` and `.css` file in `src/`.
  - Found **1 existing native slider**: `src/app/(app)/executors/page.tsx:533` (`<input id="ex-conc" type="range" min={1} max={25} ... className="w-full accent-white" />`).
  - Found **1 custom switch**: `src/components/SignupFlow.tsx:579–603` (`role="switch"`).
  - **Requirement Logged:** Replace the native `<input type="range">` on `/executors` and standardize ALL future numeric range inputs (lease duration, retry budget, max concurrency, timeout thresholds, priority) on a shared custom-made Liquid-Glass `<RangeSlider />` component (pointer/touch drag track + custom thumb + keyboard `ArrowLeft`/`ArrowRight`/`Home`/`End` + WCAG `role="slider"` ARIA attributes; zero native browser range chrome).

---

## 4. Existing Functionality & Data Flow (What Works vs. What Is Simulated)

### Currently Working End-to-End Against Live Supabase PostgreSQL 17
1. **Authentication & Tenant Isolation:** Signup, login, magic link, OAuth callback, `HttpOnly` cookie refresh (`src/proxy.ts`), server `getUser()` guard, and RLS-enforced workspace membership (`public.memberships` + `private.is_workspace_member`).
2. **Workspace Bootstrapping:** `public.bootstrap_user_workspace` atomically creates `user_profiles`, `workspaces`, `OWNER` membership, 4 default verified executors (Human Approval Desk, 2 AI Agents, Deterministic Rules Runner), and an immutable `audit_logs` record.
3. **Workflow Authoring & Validation:** AI planner (`POST .../workflows/plan` using Gemini 2.5 Flash or deterministic local fallback) generates editable `DRAFT` proposals (`canAutoActivate: false`). `POST .../workflows` runs Kahn's cycle check, persists `workflows`, `tasks`, `dependencies`, `workflow_events`, and `audit_logs`.
4. **Human Approvals Persistence:** `GET .../approvals` and `POST .../approvals/[id]/decision` validate approver role (`OWNER/ADMIN/OPERATOR/APPROVER`), enforce mandatory reject rationale, record `verification_records` (Gate 6), and emit `workflow_events`, `notifications`, and immutable `audit_logs`.
5. **Executor Governance & SSRF Guard:** `GET/POST/PATCH .../executors` persists workers, enforces `validateOutboundWebhookUrl` (blocking plain HTTP, localhost, RFC1918, cloud metadata IPs), and enforces admin trust updates (`PENDING_APPROVAL` → `VERIFIED`/`SUSPENDED`/`REVOKED`).
6. **Integration Disconnect Guard:** `PATCH .../integrations` counts live `ACTIVE`/`RECOVERING` workflows and returns `409 ACTIVE_WORKFLOWS_DEPENDENT` unless `forceConfirm: true`.
7. **Audit Timeline & Alert Inbox:** Live read-only `audit_logs` protected by PostgreSQL `BEFORE UPDATE OR DELETE` trigger (`private.prevent_audit_mutation`) and live `notifications` inbox with read-state syncing.
8. **Honest PWA Offline Mode:** App shell boots offline via `/sw.js`, caches non-sensitive summaries & local drafts in IndexedDB, blocks offline approvals/launches, and wipes local data on sign-out.

### Currently Mocked, Simulated, or Incomplete (`GAPS`)
1. **Synchronous Simulated Task Execution (`activate/route.ts:119–250` & `decision/route.ts:93–116`):** Activating a workflow or approving a human checkpoint currently loops over automated steps inside the HTTP handler and writes synthetic outputs (`{ summary: "... processed cleanly", records_checked: 14 }` / `{ status: "dispatched_cleanly" }`) rather than marking Stage-1 tasks `READY` for an asynchronous worker pool (`private.claim_next_ready_task`) to dispatch to real AI agents or external HTTP APIs.
2. **Simulated Task Recovery (`recover/route.ts:70–106`):** Submitting a recovery strategy currently marks the task directly `COMPLETED` with synthetic `{ recovered_via: strategy }` instead of returning it to `READY` (for `RETRY_SAME` / `REASSIGN_EXECUTOR`) and executing a real replacement attempt + independent verification.
3. **Hardcoded Integration Health Check & Unpersisted Secret Envelope (`integrations/route.ts:97–103, 151`):**
   - `test_connection` sets `status = 'ACTIVE'` and returns hardcoded `latency_ms: 42` without performing an outbound HTTPS request.
   - `POST /integrations` invokes `encryptSecretEnvelope(...)` in memory when `RELAY_ENVELOPE_MASTER_KEY` is set, but discards the returned `EncryptedEnvelope` instead of inserting it into `public.credentials_metadata` (because `credentials_metadata` intentionally has zero authenticated-role RLS policies and requires a server-side service-role client or dedicated RPC).
4. **No Live Async Execution Engine / Worker Runtime Running:** `backend/` Rust crate is scaffolded (`5` routes + Lease Reaper + Outbox Relay), not yet wired as the runtime behind Next.js, not yet compiled locally, and its `run_outbox_relay` (`backend/src/workers/mod.rs:68–88`) currently flips `outbox_events.status = 'PUBLISHED'` without dispatching jobs to executor adapters or Solana relayers.
5. **No Draft Definition Update Route (`PUT .../workflows/[id]/definition`):** Once saved, a `DRAFT` workflow cannot yet be edited in place to bump `definition_version` and recompute `definition_hash`.
6. **No Real-Time Streaming (SSE / Supabase Realtime):** Execution status updates currently require manual refresh or post-action reload rather than live push updates.
7. **Broken `/settings` Workspace Creation Payload:** `src/app/(app)/settings/page.tsx:96` sends `{ workspaceName, displayName }` instead of `{ name, type, display_name }`.
8. **Zero Solana Smart Contract, Wallet, Signer Management, or Chain Indexing:** No Solana program, no canonical domain-separated hashing (`RELAY:WORKFLOW:V1` etc.), no on-chain tables/columns, no wallet adapter, and no reconciliation worker.

---

## 5. Existing Data Models

### 5.1 Core PostgreSQL Tables (23 Live Tables in `supabase/migrations/0001_relay_core_schema.sql`)
- **Identity & Tenancy:** `user_profiles`, `organisations`, `workspaces`, `memberships` (7 roles: `OWNER`, `ADMIN`, `OPERATOR`, `MEMBER`, `APPROVER`, `AUDITOR`, `VIEWER`).
- **Registry & AI Guardrails:** `capabilities` (7 built-in seeded capabilities), `executors`, `agent_registrations` (token/cost/iteration caps).
- **Workflow Engine:** `workflows` (already includes `definition_version integer default 1`, `manifest_sha256 text`, `blockchain_config jsonb default '{"mode":"NONE"}'`, `version bigint`, `workflows_ai_human_plan_approval_chk`), `tasks` (`task_key`, `fencing_token`, `attempt_count`, `max_attempts`, `side_effect_class`, `lease_duration_sec`, `last_output`, `version`), `dependencies` (`upstream_task_id`, `downstream_task_id`, `dependency_type`).
- **Execution, Verification & Recovery:** `assignments` (partial unique index `assignments_active_task_uidx` enforcing at most 1 active lease per task), `execution_attempts` (unique `(task_id, attempt_number)` and `(task_id, fencing_token)`, `outbound_idempotency_key`), `execution_results` (`payload_json`, `artifact_refs`, `payload_sha256`), `verification_records`, `approvals`, `recovery_operations`.
- **Observability, Integrations & Infrastructure:** `workflow_events` (monotonic `sequence_num`), `notifications`, `integrations`, `credentials_metadata` (locked to server/service role), `audit_logs` (immutable trigger), `idempotency_keys`, `outbox_events`.

### 5.2 TypeScript Domain Interfaces (`src/lib/engine/types.ts` + Page Types)
- `WorkflowStatus` (10 states), `TaskStatus` (14 states), `SideEffectClass` (`NONE | IDEMPOTENT_EXTERNAL | NON_IDEMPOTENT_EXTERNAL`), `AuthoringMode` (`MANUAL | AI_ASSISTED`), `ExecutorType` (`HUMAN | APP_SERVICE | AI_AGENT`), `TrustStatus`, `WorkspaceRole`, `FailureCategory`, `RecoveryStrategy`, `TaskDraft`, `DependencyDraft`, `ValidationReport`, `VerificationRequirements`.
- **Missing Shared Contract Fields for Full Backend + Solana Integration:**
  - Workflow representation lacks typed `onchain_account_address` (`WorkflowAccount` PDA), `onchain_owner_pubkey`, `onchain_definition_hash`, `onchain_status`, `onchain_sync_status`, `last_finalized_slot`.
  - Executor representation lacks `solana_pubkey`, `signing_authority_mode` (`USER_WALLET | BACKEND_KMS_DELEGATED | NONE`), and per-workflow `ExecutorPermission` PDA / active state (`authorized_at`, `revoked_at`).
  - Execution attempt / verification representation lacks `task_id_hash`, `result_hash`, `evidence_hash`, `onchain_attestation_pda`, `tx_signature`, and `commitment_status` (`PENDING | CONFIRMED | FINALIZED | FAILED`).

---

## 6. Frontend-to-Backend & On-Chain Integration Map

| # | Existing Page / Component | Current Data Source | Target Authoritative Data | Backend Operation Required | On-Chain vs. Off-Chain | Actor Type | Success & Failure States |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `SignupFlow` / `LoginFlow` | Supabase Auth + `POST /api/v1/workspaces` | Same + optional linked Solana wallet pubkey in profile | `POST /api/v1/workspaces` (fix `/settings` payload mismatch) | **Off-Chain** | Human | `201` workspace bootstrapped; `401`/`422` inline error |
| 2 | `/dashboard` | `GET .../workflows` + IndexedDB cache | Same + live `onchain_sync_status` badge & SSE progress stream | `GET .../workflows`, `GET .../events/stream` (SSE) | **Off-Chain** (reads indexed chain projection) | Human / System | Live synced list or honest offline read-only cache |
| 3 | `/workflows/new` (AI Plan) | `POST .../workflows/plan` (Gemini + fallback) | Structured draft proposal + recommended workspace executors & risk flags | `POST .../workflows/plan` (provider-agnostic + executor matching) | **Off-Chain Only** (`DEC-002`) | AI Planner (draft-only) | `PROPOSAL_READY` or `NEEDS_CLARIFICATION`; never auto-activates |
| 4 | `/workflows/new` (Save Draft / Edit Draft) | `POST .../workflows` | Saved workflow with canonical `RELAY:WORKFLOW:V1` `definition_hash` & `definition_version` | `POST .../workflows`, new `PUT .../workflows/[id]/definition` | **Off-Chain** first; **Opt-In On-Chain** `create_workflow` / `update_workflow_definition` | Human (owner wallet signs if verifiable mode enabled) | `201`/`200` + `Draft` PDA confirmed/finalized; `422` cycle/schema errors; tx drop/rejection preserves off-chain draft |
| 5 | `/workflows/new` & `/workflows/[id]` (Approve & Launch) | `POST .../activate` (currently simulates step runs!) | Transitions `DRAFT/READY -> ACTIVE`, marks Stage-1 tasks `READY`, enqueues outbox jobs | `POST .../workflows/[id]/activate` (real scheduler enqueue, remove inline simulation) | **Off-Chain** + **Opt-In On-Chain** `set_workflow_status(Active)` | Human (`owner` signs on-chain transition) | Tasks queued for real workers; `403`/`409` if unapproved or version conflict; chain drift flagged if tx unconfirmed |
| 6 | `/workflows/[id]` (Pause / Resume / Cancel) | `POST .../control` | Atomically updates workflow state, stops new claims on pause, preserves `COMPLETED` tasks on cancel | `POST .../workflows/[id]/control` | **Off-Chain** + **Opt-In On-Chain** `set_workflow_status(Paused\|Active\|Cancelled)` | Human (`owner`/operator) | Completed tasks preserved (`INV-005`); `409` on invalid transition |
| 7 | `/workflows/[id]` (Step Execution & Monitoring) | `GET .../workflows/[id]` (poll/manual refresh) | Live attempt leases, real outputs, independent verification records, on-chain `ExecutionAttestation` PDA & explorer link | Async Worker Dispatch (`claim` -> `accept` -> `heartbeat` -> `submit` -> `verify`), SSE stream, Chain Attestor | **Off-Chain** execution & verification; **Opt-In On-Chain** `record_execution` (`Success`/`Failure`) | AI Agent / App Service / Human | `ExecutionAttestation` PDA immutable per `(workflow, task_id_hash, attempt)`; stale `fencing_token` rejected `409` |
| 8 | `/workflows/[id]` (Failure Analysis & Recovery) | `POST .../tasks/[taskId]/recover` (currently marks `COMPLETED` immediately!) | AI failure diagnosis + safe retry/reassignment (`READY`), compensation, or manual override + `INV-009` check | `POST .../tasks/[taskId]/recover` + `POST .../tasks/[taskId]/diagnose` (AI helper) | **Off-Chain** recovery orchestration; replacement attempt records a **new** `ExecutionAttestation(attempt + 1)` on-chain | Human Operator (+ optional AI advisor) | Completed upstream steps untouched; `422 SIDE_EFFECT_ACK_REQUIRED` if `INV-009` unchecked; new executor must have active `ExecutorPermission` on-chain |
| 9 | `/approvals` | `GET .../approvals`, `POST .../decision` (currently simulates downstream steps!) | Records Gate 6 verification, unlocks downstream tasks into `READY` queue cleanly (no inline simulation) | `POST .../approvals/[id]/decision` | **Off-Chain** decision + **Opt-In On-Chain** `record_execution` (human approver wallet or delegated signer) | Human (`APPROVER`/`OWNER`) | Offline buttons disabled (`DEC-015`); `403` unauthorized role; `422` empty reject rationale; `409` already decided |
| 10 | `/executors` | `GET/POST/PATCH .../executors` (native range slider on line 533!) | Workspace workers + optional bound `solana_pubkey` & per-workflow `ExecutorPermission` status + **custom slider** | `GET/POST/PATCH .../executors` + new `POST/PATCH .../workflows/[id]/permissions` | Workspace directory **Off-Chain**; per-workflow activation/revocation **On-Chain** (`authorize_executor`, `set_executor_active`) | Human Owner/Admin | SSRF URLs blocked `422`; revoked on-chain permission accounts retained & reactivatable (`set_executor_active(true)`) |
| 11 | `/integrations` | `GET/POST/PATCH .../integrations` (hardcoded `42ms`, ciphertext not persisted) | Real persisted encrypted envelope in `credentials_metadata` + real outbound HTTPS health probe | Service-role/RPC persistence to `credentials_metadata` + real SSRF-checked HTTPS probe | **Strictly Off-Chain** (`INV-008`, zero secrets on-chain) | Human Admin / Backend | `409 ACTIVE_WORKFLOWS_DEPENDENT` disconnect guard; real latency/HTTP error returned |
| 12 | `/audit` | `GET .../audit` | Unified read-only timeline linking off-chain `audit_logs` with finalized on-chain tx signatures & PDA links | `GET .../audit` (enriched with `onchain_attestations`/`chain_transactions`) | **Off-Chain** read projection of both DB & indexed chain events | Human / Auditor | Strictly read-only (zero update/delete); JSON export includes tx hashes |
| 13 | `/notifications` | `GET/PATCH /api/v1/notifications` | Live in-app alerts (including chain confirmation failures & divergence alerts) + optional Web Push | `GET/PATCH /api/v1/notifications` + Outbox alert worker | **Off-Chain** | System / Human | Privacy-safe summaries only; unread badges synced |
| 14 | `/settings` | Workspace list + PWA storage controls | Same + **Wallet Connection & Signing Preferences** (opt-in) + fixed `POST /api/v1/workspaces` payload | `POST /api/v1/workspaces`, `POST /api/v1/auth/wallet/link` (signed SIWS nonce challenge) | **Off-Chain** session + **Wallet Signature Proof** (no on-chain tx needed to link) | Human | Verified wallet ownership via signed challenge; sign-out purges IndexedDB + disconnects wallet |

---

## 7. Proposed Backend Architecture (Integrating with Existing Codebase)

To preserve existing work and avoid maintaining two drifting control planes:

1. **Clear Role Split Between Next.js BFF and Rust Modular Monolith (`backend/`):**
   - **Next.js App Router (`/api/v1/*`)** serves as the **thin authenticated SSR BFF** handling cookie-based Supabase sessions (`@supabase/ssr`), browser CSRF/CORS hygiene, SSR page loading, and proxying authoritative orchestration/execution/chain commands to the Rust service (with graceful read queries via RLS).
   - **Rust (`Axum` + `Tokio` + `sqlx`) Modular Monolith (`backend/`)** becomes the **single authoritative execution engine & Solana coordinator** running stateless workers against Supabase PostgreSQL 17:
     - `modules/canonical`: Shared RFC 8785 canonical JSON serializer + domain-separated SHA-256 commitment library (`RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`).
     - `modules/orchestrator`: Workflow definition versioning (`PUT /definition`), DAG unlocking (evaluating upstream completion after verification), pause/resume/cancel guards, recovery planner.
     - `modules/scheduler`: `private.claim_next_ready_task` (`FOR UPDATE SKIP LOCKED`), bounded leases, monotonic `fencing_token`, heartbeat renewal, Lease Reaper.
     - `modules/adapters`: Real executor adapters — (a) **AI Agent Runner** (bounded iterations, token/cost caps from `agent_registrations`, tool allowlist proxy), (b) **HTTP/Integration Runner** (decrypts `credentials_metadata` server-side via `envelope.ts`/Rust AES-256-GCM, attaches `Idempotency-Key`, enforces SSRF + circuit breaker), (c) **Human Interactive Queue** (creates `approvals` + `notifications`).
     - `modules/verifier`: Independent multi-gate verification worker (`SCHEMA`, `DETERMINISTIC_RULE`, `ARTIFACT_INTEGRITY`, `EXTERNAL_CHECK`, `HUMAN_APPROVAL`) computing canonical `result_hash` & `evidence_hash`.
     - `modules/solana`: Transaction builder (unsigned tx construction for human wallet signing + KMS-delegated signing for backend-managed executors), RPC pool with fallback & slot freshness checks, Commitment Watcher (`confirmed` vs. `finalized`), and Event Indexer / State Reconciler.
2. **Eliminate Dual-Hashing Drift:** Extract canonical serialization test vectors (golden JSON fixtures) tested identically in both Vitest (`src/lib/engine/`) and Rust (`cargo test` in `backend/`) so TypeScript and Rust produce **bit-for-bit identical 32-byte hashes**.
3. **Eliminate Simulated Execution Paths:** Replace inline mock task completion loops in `activate/route.ts`, `decision/route.ts`, and `recover/route.ts` with transactional state transitions into `READY` + `outbox_events` rows consumed by the real execution workers.

---

## 8. Proposed Solana Integration & Conflict Analysis

### 8.1 Alignment with Approved Solana Specification (Section 4)

The approved Solana program provides **verifiable workflow commitments, per-workflow executor permissions, and immutable execution attestations** — without putting task payloads, AI prompts, credentials, or PII on-chain.

| Account PDA | Seeds | Size Estimate (Anchor: 8B disc + fields) | Mutability & Retention |
| :--- | :--- | :--- | :--- |
| **`WorkflowAccount`** | `["workflow", owner, workflow_id]` (`workflow_id: [u8; 16]`) | `8 + 32 + 16 + 32 + 4 + 1 + 8 + 8 + 1 = 110 bytes` | Mutable (`definition_hash`, `definition_version`, `status`, `updated_at`); owned by `owner` |
| **`ExecutorPermission`** | `["executor", workflow, executor]` | `8 + 32 + 32 + 1 + 8 + 8 + 1 = 90 bytes` | Mutable (`is_active`, `authorized_at`, `revoked_at`); **retained on revoke and reactivatable** |
| **`ExecutionAttestation`** | `["attestation", workflow, task_id_hash, attempt_le]` (`attempt: u32`) | `8 + 32 + 32 + 4 + 32 + 4 + 32 + 32 + 1 + 8 + 1 = 186 bytes` | **Strictly immutable after creation** (PDA collision naturally prevents duplicate `(workflow, task_id_hash, attempt)`) |

### 8.2 Domain-Separated Canonical Commitments (Shared Off-Chain Specification)
To guarantee deterministic hashes across TypeScript, Rust backend, and verification tools:
- **Canonicalization:** RFC 8785 (JCS — JSON Canonicalization Scheme: UTF-8, lexicographically sorted object keys, no whitespace, canonical number serialization) over explicit versioned payload structs.
- **Hash Formula:** `SHA-256( ASCII_DOMAIN_PREFIX || 0x00 || canonical_utf8_bytes )`
  - `RELAY:WORKFLOW:V1` → `WorkflowAccount.definition_hash`: hashes `{ workflow_id, definition_version, tasks: [sorted by task_key with capability_slug, executor_type, side_effect_class, verification_requirements], dependencies: [sorted edges] }` (excludes mutable runtime statuses and PII!).
  - `RELAY:TASK:V1` → `ExecutionAttestation.task_id_hash`: hashes `{ workflow_id, task_id }` (using stable PostgreSQL `tasks.task_id` UUID bytes so task identity never collides across workflows or breaks on title renames).
  - `RELAY:RESULT:V1` → `ExecutionAttestation.result_hash`: hashes canonical `execution_results.payload_json` + sorted `artifact_refs` digests.
  - `RELAY:EVIDENCE:V1` → `ExecutionAttestation.evidence_hash`: hashes canonical bundle of independent `verification_records` (gate names, outcomes, timestamps, verifier types — zero PII/secrets).

### 8.3 Instruction-to-UI Mapping

| On-Chain Instruction | Required Signer | Existing RELAY UI / Backend Trigger | Validation Rules |
| :--- | :--- | :--- | :--- |
| `create_workflow` | `owner` (User Wallet) | `/workflows/new` → **Save Draft** or **Approve & Launch** (when Verifiable Mode enabled) | Derives `WorkflowAccount` PDA (`Draft`), sets `definition_version = 1`, stores `definition_hash` |
| `update_workflow_definition` | `owner` (User Wallet) | `/workflows/new` or future Draft Editor → **Save Changes** (`PUT /definition`) | Allowed only when `status == Draft` (or `Paused` if approved — see Conflict 3); strictly increments `definition_version` (`+1`), updates `definition_hash` |
| `authorize_executor` | `owner` (User Wallet) | `/executors` or `/workflows/[id]` → **Authorize Worker for Workflow** | Initializes `ExecutorPermission` PDA (`is_active = true`, `authorized_at = now`, `revoked_at = 0`) |
| `set_executor_active` | `owner` (User Wallet) | `/executors` → **Suspend / Revoke / Re-Approve** for workflow | Toggles `is_active`; sets `revoked_at = now` on deactivate, updates `authorized_at = now` and `revoked_at = 0` on reactivate; account retained |
| `set_workflow_status` | `owner` (User Wallet) | `/workflows/[id]` → **Approve & Launch**, **Pause**, **Resume**, **Cancel**; auto-prompted on final step completion | Enforces valid transitions: `Draft -> Active|Cancelled`, `Active -> Paused|Completed|Cancelled`, `Paused -> Active|Cancelled`; `Completed` & `Cancelled` strictly terminal |
| `record_execution` | `executor` (Authorized Signing Key: Human Wallet OR Delegated Backend KMS Signer) | Backend Verifier Worker (after off-chain execution + verification) OR Human Approver in `/approvals` | Requires `workflow.status == Active`, `executor_permission.is_active == true`, `executor_permission.workflow == workflow.key()`, `definition_version == workflow.definition_version`, `attempt >= 1`, unique PDA (`init`, never `init_if_needed`) |

### 8.4 Additional Smart Contract Instructions Worth Adding (Evaluated Against Existing Product)
1. **`propose_workflow_owner` + `accept_workflow_owner` (Two-Step Ownership Transfer — Strongly Recommended):** Existing RELAY is a multi-member workspace platform (`OWNER`, `ADMIN`, `OPERATOR`). If a human owner rotates a hardware wallet or leaves the team, an immutable single `owner: Pubkey` would permanently brick permission management and workflow status transitions.
2. **NO Escrow / Vault Instructions in v1:** Keep SPL escrow out of the v1 coordination contract to minimize attack surface and match Section 4 strictly.

### 8.5 Genuine Conflicts Discovered Against Existing Codebase & Docs

| # | Conflict Area | Existing Repo State | Approved Solana Spec (Section 4) | Recommended Resolution |
| :--- | :--- | :--- | :--- | :--- |
| **C-1** | **Superseding `SMART_CONTRACT_SPEC.md`** | `docs/architecture/SMART_CONTRACT_SPEC.md` specifies `ProtocolConfig`, `WorkflowCommitment`, `TaskEscrowRecord`, `EscrowVault` (SPL escrow + disputes). | Specifies `WorkflowAccount`, `ExecutorPermission`, `ExecutionAttestation` + 6 coordination instructions (no escrow vaults). | Adopt Section 4 as the authoritative **v1 Coordination Program**; mark escrow sections in `SMART_CONTRACT_SPEC.md` as deferred `v2` extension. |
| **C-2** | **Workflow Status Enum Mismatch (10 vs. 5)** | PostgreSQL/TS/Rust uses 10 states: `DRAFT`, `VALIDATING`, `READY`, `ACTIVE`, `PAUSED`, `RECOVERING`, `COMPLETED`, `FAILED`, `CANCELLING`, `CANCELLED`. | On-chain `WorkflowStatus` has 5 states: `Draft`, `Active`, `Paused`, `Completed`, `Cancelled`. | Map `DRAFT/VALIDATING/READY → Draft`; `ACTIVE/RECOVERING/CANCELLING → Active` (keep `Active` during recovery so replacement executors can submit `record_execution`!); `PAUSED → Paused`; `COMPLETED → Completed`. **Needs Decision:** map terminal `FAILED` to `Cancelled` on-chain, OR add a 6th `Failed` enum variant so failure vs. cancellation stays distinguishable on-chain? |
| **C-3** | **Dual Incompatible Hashing Logic** | `validator.ts` hashes raw `JSON.stringify`; Rust `backend/src/engine/mod.rs` hashes `topological_order` joined by `|`; `verifier.ts` hashes uncanonicalized JSON. | Requires deterministic canonical serialization + domain-separated SHA-256 (`RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`). | Replace both TS and Rust hashers with a single RFC 8785 JCS + domain-prefix module verified by shared golden test vectors. |
| **C-4** | **Single `owner: Pubkey` vs. Multi-Admin Workspaces** | Workspaces allow `OWNER`, `ADMIN`, and `OPERATOR` users (`memberships`) to control workflows and executors. | On-chain `WorkflowAccount` enforces a single `owner: Pubkey` signer for status and executor permissions. | Support two explicit owner signer patterns: (a) individual user wallet (`owner = user_wallet`), or (b) workspace Squads multisig / org authority pubkey; enforce UI gating so non-owner workspace members see "Requires workflow owner wallet signature". |
| **C-5** | **AI / API Executor Signing Authority** | `executors` table has zero Solana keys; AI agents and external APIs cannot hold user browser wallets. | Every on-chain `record_execution` requires an `executor` Solana signer with active `ExecutorPermission`. | Introduce `executor_signing_authorities` table binding an off-chain `executor_id` to a backend KMS/HSM-managed Ed25519 keypair (or external worker's own public key). The workflow `owner` explicitly authorizes that executor's public key on-chain via `authorize_executor` — giving explicit cryptographic delegation without sharing the owner's key. |
| **C-6** | **Plain-Language UX vs. Wallet Prompts** | Strict prior user rule: zero confusing blockchain terminology in general UI (`ZERO_JARGON_HITS`). | Wallet signing required where on-chain commitments/permissions are used. | Keep standard workflows 100% off-chain with zero wallet friction (`DEC-003`). Gate wallet connection & on-chain actions behind opt-in **"Verifiable Mode"** in `/settings` and `/workflows/new` using clean everyday terms (*Connected Wallet*, *Verifiable Record*, *Authorized Signing Key*). |
| **C-7** | **`DEC-010` Unresolved & Local Windows Toolchain Gap** | `DECISIONS_LOG.md` marks `DEC-010` (Anchor vs. Native Rust) `UNRESOLVED`; local Windows host lacks `rustc`, `cargo`, `solana-cli`, `anchor-cli`, and Docker. | Assumes Solana/Anchor or Rust contract development & local validator tests. | Formally approve `DEC-010` = **Anchor (Rust)** and establish build/test environment (WSL2 Linux + Rust/Solana/Anchor CLI + GitHub Actions CI) before Stage 2. |

---

## 9. AI & Executor Integration Architecture

- **AI Planner (`src/lib/ai/planner.ts` → Backend AI Service):**
  - Remains strictly **draft-only** (`DEC-002`): converts natural-language objectives into candidate tasks, dependencies, verification rules, and recommended compatible workspace executors (`executors` filtered by `trust_status = 'VERIFIED'`, `health_status = 'HEALTHY'`, and matching `capability_slug`).
  - Add **AI Failure Analyst** (`POST .../tasks/[taskId]/diagnose`): reads redacted attempt diagnostics, verification errors, and `side_effect_class` to recommend a recovery strategy (`RETRY_SAME`, `REASSIGN_EXECUTOR`, `MANUAL_OVERRIDE`, `COMPENSATE`, `OPERATOR_ABORT`) — strictly advisory, zero authority to bypass `INV-009` or human approvals.
- **Executor Categories & Dispatch Adapters:**
  1. **Human Executors (`UI_INTERACTIVE`):** Task creates `approvals` / human action item in `/approvals` and alerts via `/notifications`. If Verifiable Mode is active, human submits approval off-chain and optionally signs `record_execution` via connected wallet.
  2. **AI Agent Executors (`MANAGED_SANDBOX`):** Dispatched by Rust worker enforcing `agent_registrations` caps (`max_iterations`, `max_tokens_per_attempt`, `max_cost_microusd_per_attempt`, `allowed_tools`). Output MUST pass independent verification (`REQ-AI-005`; confidence scores ignored) before task completion or on-chain attestation.
  3. **External App / API Executors (`HTTP_WEBHOOK` / `PULL_WORKER`):** Dispatched with decrypted workspace-isolated credentials from `credentials_metadata`, deterministic `Idempotency-Key` (`execution_attempts.outbound_idempotency_key`), SSRF re-validation on resolved DNS IP (defending DNS rebinding), timeout caps, and per-integration circuit breaker (`CLOSED/OPEN/HALF_OPEN`).

---

## 10. Failure Recovery Architecture

The architecture strictly enforces **five distinct lifecycle boundaries** (never conflating them):

1. **Task Submitted (`ASSIGNED` → `RUNNING` → `SUBMITTED`):** Executor claimed task with active lease (`assignments_active_task_uidx`) and unique monotonic `fencing_token`.
2. **Task Executed (`execution_attempts`):** Attempt finishes or times out; stale zombie submissions with mismatched `fencing_token` are rejected `409 STALE_FENCING_TOKEN` (`INV-003`).
3. **Executor Reports Result (`execution_results`):** Raw payload & artifact SHA-256 digests saved; **NOT YET VERIFIED**.
4. **Independent Verification (`verification_records` → `VERIFIED` → `COMPLETED`):** Schema, deterministic rules, artifact integrity, external status check, and/or human approval independently evaluate the result. Only after passing all required gates does the task transition to terminal `COMPLETED` and unlock downstream tasks (`INV-005`).
5. **On-Chain Attestation (`ExecutionAttestation` PDA):** Recorded strictly **after** verification outcome is known (`Success` when verified, `Failure` when attempt permanently/verifiably failed). **Crucial honesty guarantee:** an on-chain `ExecutionAttestation` proves *which authorized signing key submitted which `result_hash` and `evidence_hash` for `(workflow, task_id_hash, attempt)`* — it does **not** independently guarantee the ground truth of an external off-chain API call.

### Failure-Aware Preservation & Safe Recovery Rules
- **Preservation (`INV-005`):** Previously `COMPLETED` tasks remain immutable in both PostgreSQL (`assertTaskTransition` guard) and Solana (immutable `ExecutionAttestation` PDAs). Failure at Task 4 leaves Tasks 1–3 intact (`attempt_count = 1`) and only blocks downstream dependents (Task 5).
- **Side-Effect Safety (`INV-009`):**
  - `NONE` / `IDEMPOTENT_EXTERNAL`: Eligible for automatic full-jitter exponential backoff (`RETRY_SAME`) or automatic `REASSIGN_EXECUTOR` to another healthy verified worker carrying the same `capability_slug` (and active `ExecutorPermission` on-chain if Verifiable Mode is enabled), always reusing `outbound_idempotency_key` for idempotent external calls.
  - `NON_IDEMPOTENT_EXTERNAL`: Ambiguous timeout/crash immediately halts auto-retry (`PERMANENT_FAILURE`, `AMBIGUOUS_SIDE_EFFECT`), alerts operator, and requires explicit reconciliation + human `acknowledgeSideEffectRisk: true` before retry, reassignment, compensation, or override.
- **On-Chain Attempt Monotonicity:** Each recovery execution increments `attempt` (`u32`), deriving a fresh `ExecutionAttestation` PDA `["attestation", workflow, task_id_hash, attempt_le]`. Historical failed attempts remain permanently preserved alongside the later succeeding replacement attempt.

---

## 11. Security & Reliability Review

| Risk Domain | Current Gap / Threat | Required Mitigation |
| :--- | :--- | :--- |
| **Authentication & RBAC** | `backend/src/auth/mod.rs:77–83` hardcodes HS256 JWT validation with `validate_aud = false` and fallback placeholder secret; modern Supabase projects may use asymmetric JWKS (ES256/RS256). | Remove dev placeholder fallback (panic on missing secret/JWKS in prod), verify `iss`/`aud`/`exp` via Supabase JWKS (`/.well-known/jwks.json`) or validated HS256, and continue authoritative `public.memberships` lookup. |
| **CORS Policy (`backend/`)** | `backend/src/routes/mod.rs:35` uses `CorsLayer::permissive()`. | Restrict CORS strictly to configured `RELAY_WEB_ORIGIN` allowlist; disallow wildcard origins with credentials. |
| **Secret Storage Gap** | `integrations/route.ts:97–103` encrypts secret in memory without storing ciphertext in `credentials_metadata`. | Persist `EncryptedEnvelope` into `credentials_metadata` exclusively via server-side service role / KMS-backed Rust service; zero client RLS policies preserved. |
| **DNS Rebinding SSRF** | `src/lib/security/ssrf.ts` validates hostname strings & literal IPs at save time, but does not validate resolved DNS A/AAAA IPs right before outbound HTTP dial. | Resolve DNS at dispatch time inside the Rust HTTP runner and reject connections whose resolved IP enters private/link-local/metadata CIDRs. |
| **Wallet Ownership Spoofing** | No wallet-to-user binding exists yet. | Implement Sign-In With Solana (SIWS) nonce challenge (`nonce` single-use, 5-min TTL, domain-bound) verified with Ed25519 before associating a `solana_pubkey` to a user profile. |
| **Private Key Handling** | Risk of developer placing raw Solana keypairs in `.env` or frontend. | Never store private keys or seed phrases in frontend code, git, browser storage, or logs. User-owned actions sign client-side in wallet; backend delegated executor signers must use KMS/HSM (e.g., AWS KMS / GCP Cloud KMS / Turnkey / Vault Transit) in production, with ephemeral Devnet test keys strictly gitignored. |
| **Replay & Duplicate Execution** | `idempotency_keys` table exists in PostgreSQL (`0001_relay_core_schema.sql:482`) but is not yet enforced by `/api/v1/*` routes! | Enforce `Idempotency-Key` middleware on all mutating `/api/v1` endpoints; enforce unique `(workflow, task_id_hash, attempt)` PDA derivation on Solana (`init`, never `init_if_needed`). |
| **Malicious / Revoked Executor** | Off-chain revocation could race with an in-flight on-chain attestation. | Revoking an executor updates DB (`REVOKED`), revokes active leases, AND triggers `set_executor_active(false)` on-chain; `record_execution` checks `executor_permission.is_active == true` atomically. |
| **RPC Failures & Chain/DB Drift** | Single RPC endpoint outage, dropped tx after `last_valid_block_height`, or unfinalized `processed` fork. | Primary + fallback RPC rotation, slot-height health check, tx lifecycle table (`PENDING_SIGNATURE -> SUBMITTED -> CONFIRMED -> FINALIZED | EXPIRED | FAILED`), never treat `processed` as final, and periodic **Chain Reconciler** comparing DB state against finalized on-chain PDAs (on-chain PDA is authoritative for on-chain fields). |
| **Approval Bypass & RLS Scope** | `0002_relay_rls_and_rpcs.sql:180–182` permits `MEMBER` role to `UPDATE public.tasks` directly via Supabase client if someone obtained the publishable key + JWT. | Tighten direct RLS write policies once Rust backend is authoritative, or route sensitive state-machine updates (`tasks.status`, `workflows.status`, `verification_records`) exclusively through server/service-role API or validated Postgres RPCs so no browser client can directly set `status = 'COMPLETED'`! |

---

## 12. Missing Components & Dependencies

### Missing Application & Backend Components
1. **Solana Smart Contract Crate (`programs/relay-coordination/`):** Anchor workspace (`Anchor.toml`, `programs/relay-coordination/src/{lib.rs, state.rs, errors.rs, events.rs, instructions/*}`) + comprehensive Mocha/Bankrun/LiteSVM positive & negative tests.
2. **Database Migration `0004_solana_and_orchestration.sql`:** New columns/tables for `user_wallets`, `executor_signing_authorities`, `workflow_onchain_records`, `workflow_executor_permissions`, `execution_attestations`, `chain_transactions`, and `chain_indexer_cursors`.
3. **Shared Canonical Hashing Package/Module:** RFC 8785 JCS + domain-separated SHA-256 (`RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`) with cross-language golden vectors.
4. **Real Rust Orchestration & Adapter Workers:** DAG unlocker, AI Agent sandbox runner, HTTPS Integration runner (with `credentials_metadata` decryption + real health check), Outbox dispatcher, SSE event broker, and Solana Indexer/Reconciler.
5. **Missing API Endpoints (Minimal & Necessary Only):**
   - `PUT /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/definition` (edit `DRAFT` steps, bump `definition_version`)
   - `GET /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/events/stream` (SSE live updates with `Last-Event-ID`)
   - `POST /api/v1/workspaces/[workspaceId]/tasks/[taskId]/diagnose` (AI failure analysis)
   - `POST /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/permissions` & `PATCH` (per-workflow executor on-chain permission sync)
   - `POST /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/chain/prepare-tx` & `confirm-tx` (builds unsigned Solana tx for owner wallet signing + tracks confirmation to `finalized`)
   - `POST /api/v1/auth/wallet/challenge` & `verify` (SIWS wallet linking)
6. **Custom-Made UI Sliders (`src/components/ui/RangeSlider.tsx`):** Replace native `<input type="range">` in `src/app/(app)/executors/page.tsx:533` and use for all numeric range controls across the app.
7. **Fixes to Existing Small Bugs:**
   - Align `src/app/(app)/settings/page.tsx:96` payload (`{ name, type, display_name }`) with `POST /api/v1/workspaces`.
   - Tighten RLS direct-update permissions on `tasks`/`workflows`/`verification_records` once backend API routes own all state mutations.

### Missing External Packages & Tooling (Not Yet Installed)
- **Tooling (Host / CI / WSL2):** `rustc`/`cargo`, Solana CLI (`agave-install`), Anchor CLI (`avm` / `anchor-cli`).
- **Rust Backend Crates (`backend/Cargo.toml`):** `solana-sdk` / `solana-client` (or JSON-RPC + `ed25519-dalek` / `borsh`), `reqwest` (outbound webhooks & LLM adapters), `aes-gcm` (decrypting `credentials_metadata` in Rust matching `envelope.ts`), `serde_jcs` (RFC 8785 canonical JSON).
- **Frontend Packages (`package.json`, only when entering Wallet Integration stage):** `@solana/web3.js` (or `@solana/kit`), `@solana/wallet-adapter-base`, `@solana/wallet-adapter-react`, `@solana/wallet-adapter-wallets`, `bs58`, `canonicalize` (RFC 8785 JCS).

---

## 13. Recommended Implementation Stages (Summary)

Because RELAY already has a complete Next.js 16 + Supabase PostgreSQL 17 foundation, the recommended sequence adapts the standard 8-stage plan to build cleanly onto what already works without breaking live pages:

- **Stage 1 — Architecture Alignment & Pre-Flight Fixes:** Resolve open decisions (`DEC-010`, `Failed` status mapping, ownership transfer, `task_id_hash` input), unify RFC 8785 + domain-separated SHA-256 across TS & Rust, fix `/settings` workspace payload bug, and replace all native sliders with custom-made Liquid-Glass `<RangeSlider />`.
- **Stage 2 — Solana Smart Contract Foundation:** Scaffold Anchor program (`programs/relay-coordination`), `WorkflowAccount`, `ExecutorPermission`, `ExecutionAttestation`, enums, canonical PDA seeds, custom errors, and structured events.
- **Stage 3 — Solana Smart Contract Instructions:** Implement `create_workflow`, `update_workflow_definition`, `authorize_executor`, `set_executor_active`, `set_workflow_status`, `record_execution` (plus approved `propose_owner`/`accept_owner`).
- **Stage 4 — Smart Contract Testing:** Exhaustive positive & negative tests (PDA substitution, unauthorized signers, revoked/reactivated executor permissions, duplicate attempt collisions, invalid status jumps, `definition_version` mismatch).
- **Stage 5 — Database Migration & Backend Core Hardening:** Apply `0004_solana_and_orchestration.sql`, harden Rust JWT/JWKS + CORS + `credentials_metadata` persistence + `Idempotency-Key` middleware, add `PUT /definition`, and implement Solana tx builder + Commitment Watcher + Indexer/Reconciler.
- **Stage 6 — Real Asynchronous Execution Engine:** Replace synchronous simulations in `/activate`, `/decision`, and `/recover` with real `READY` scheduling, outbox dispatch, AI Agent runner, SSRF-hardened HTTP Integration runner, independent Verification Worker, and SSE event streaming.
- **Stage 7 — AI Failure Analysis & Failure-Aware Recovery:** Wire AI executor recommendation, AI failure diagnosis (`POST .../diagnose`), automated safe retries (`NONE`/`IDEMPOTENT_EXTERNAL`), backup executor reassignment with on-chain permission validation, and immutable `ExecutionAttestation(attempt)` recording.
- **Stage 8 — Incremental Frontend & Opt-In Wallet Integration:** Connect live SSE streams, add opt-in Wallet linking in `/settings` (SIWS), add opt-in "Verifiable Mode" toggles & transaction signing states in `/workflows/new`, `/workflows/[id]`, `/executors`, and `/approvals`, and verify E2E with Playwright.

*(Full dependency graph, entry/exit criteria, and deliverables are detailed in [`INTEGRATION_ROADMAP.md`](./INTEGRATION_ROADMAP.md).)*

---

## 14. Outstanding Architectural Decisions (Require Owner Sign-Off Before Implementation)

| ID | Question / Conflict | Options | Recommendation |
| :--- | :--- | :--- | :--- |
| **OD-1 (`DEC-010`)** | **Solana Program Framework & Dev Environment** | **A:** Anchor (Rust) in `programs/relay-coordination` built via WSL2/Linux + CI.<br/>**B:** Native `solana-program` / `pinocchio`. | **Option A (Anchor)** — matches Section 4 account/enum model directly, generates IDL for Rust & TS clients, and reduces account-validation error risk. |
| **OD-2** | **On-Chain Mapping for Off-Chain `FAILED` Workflows** | **A:** Map terminal off-chain `FAILED` to `WorkflowStatus::Cancelled` on-chain.<br/>**B:** Add a 6th `Failed` variant to on-chain `WorkflowStatus`. | **Option B (add `Failed`)** if external auditors must distinguish unrecoverable failure from deliberate cancellation; otherwise **Option A** to keep Section 4's exact 5-variant enum untouched. |
| **OD-3** | **Two-Step Workflow Owner Transfer** | **A:** Keep `WorkflowAccount.owner` immutable (exact 6 instructions).<br/>**B:** Add `propose_workflow_owner` + `accept_workflow_owner` (8 instructions). | **Option B** — prevents permanent lockout if a workspace owner rotates a hardware wallet or departs an organization. |
| **OD-4** | **`update_workflow_definition` Permitted States** | **A:** Only while `WorkflowStatus::Draft`.<br/>**B:** Allowed in `Draft` and `Paused` (for structural recovery edits). | **Option A (`Draft` only)** for v1 simplicity and clean auditability; any active workflow structural change creates a new workflow or uses recovery reassignment. |
| **OD-5** | **Canonical `task_id_hash` Preimage** | **A:** `SHA256("RELAY:TASK:V1" \|\| 0x00 \|\| workflow_id_uuid_16 \|\| task_id_uuid_16)`<br/>**B:** `SHA256("RELAY:TASK:V1" \|\| 0x00 \|\| canonical_json({workflow_id, task_key}))` | **Option A** — immutable UUID-based identity prevents hash drift if a user renames a task key before activation. |
| **OD-6** | **Backend Delegated Executor Signer Custody** | **A:** Local encrypted keyfile for Devnet + Cloud KMS/HSM (AWS/GCP/Turnkey) for Mainnet.<br/>**B:** Require every executor to run its own external signing service. | **Option A** for managed AI agents & built-in HTTP runners, plus support for **Option B** (external pull workers bringing their own Solana pubkey). |
| **OD-7** | **Opt-In vs. Mandatory On-Chain Mode** | **A:** Opt-in "Verifiable Mode" per workflow (`DEC-003` — zero wallet friction for standard teams).<br/>**B:** Require wallet connection for all workflows. | **Option A** — preserves existing zero-friction `/signup` onboarding and plain-language UX while giving full Solana guarantees whenever enabled. |
