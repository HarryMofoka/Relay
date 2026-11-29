# Changelog

All notable changes to the RELAY documentation foundation, specifications, architecture decisions, and future application code will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project intends to adhere to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) once application releases begin.

---

## [Unreleased]

### Fixed & Hardened — Full Audit Remediation Waves 1–3 (`2026-11-29`)
- **Security Primitives & Proxy (`ebe9657`):** Upgraded `src/lib/security/ssrf.ts` with a full 128-bit IPv6 parser (blocking IPv4-mapped, NAT64, 6to4, Teredo, multicast, and trailing-dot FQDNs) plus async DNS-resolving `assertPublicWebhookDestination`; hardened `src/lib/crypto/envelope.ts` with explicit 16-byte GCM `authTagLength`, strict IV/tag/algorithm checks, and key buffer zeroization; hardened `src/lib/logger.ts` with fail-closed depth capping, circular guards, and expanded secret redaction; made `src/proxy.ts` fail closed (`503`) on protected routes when Supabase config is absent.
- **Engine, Verifier, Orchestrator & AI (`45bdd26`):** Made `src/lib/engine/verifier.ts` fail closed on prototype-chain lookups, runner-metadata-only outputs, invalid regexes, and unknown rule operators; aligned `src/lib/engine/state-machine.ts` to strict `INV-009` blocking all auto-retries on `NON_IDEMPOTENT_EXTERNAL`; hardened `src/lib/engine/orchestrator.ts` (explicit capability binding, fail-closed `NO_VERIFIED_EXECUTOR`, DNS-resolved SSRF + `redirect: "manual"`, `x-goog-api-key` header, real `MANAGED_SANDBOX` structured outputs, atomic `READY` task claims, mid-run `PAUSED`/`CANCELLED` checks, parallel sibling progress, logical-run `Idempotency-Key`, real Gate 6 requirements, and active signing authority projection); tightened Zod/ambiguous-timeout handling in `planner.ts` and `failure-analyst.ts`.
- **Workflow, Recovery, Control, Approval & SSE APIs (`b5e785c`):** Enforced strict RBAC, optimistic version locks, `DEC-002` approval resets on draft edits, `INV-005` protection on aborts, atomic approval claiming + expiry/role verification, SSE head-cursor initialization + `Last-Event-ID` resume + stream cleanup, and workflow-scoped verification record queries across all 10 orchestration endpoints.
- **SIWS, Chain, Integrations, Executors, Audit & Notifications (`8e797d7`):** Bound SIWS challenges to canonical server domain + cluster + user ID with atomic single-use consumption; verified Solana RPC `getSignatureStatuses` and wallet ownership in `/chain` while blocking `localnet` in production; enforced fail-closed envelope encryption + credential revocation on `/integrations`; blocked `REVOKED -> VERIFIED` resurrection and revoked active leases/permissions on `/executors`; tightened `/audit` RBAC and `ILIKE` escaping.
- **Live Supabase Migration `0005` (`db9733a`):** Applied `supabase/migrations/0005_security_rls_hardening.sql` to live Supabase `RELAY` (`rdzowsdeznimkcyxtnmx`) with zero-drop idempotent DDL adding composite `(workspace_id, <pk>)` tenant foreign keys, `INV-005` / `DEC-002` / SIWS / profile DB triggers, hardened RLS policies, `public.revoke_integration_credentials`, upgraded seeded sandbox executor, hardened `private.claim_next_ready_task`, verified `0` Security Advisor errors, and regenerated `database.types.ts`.
- **Frontend API Contracts, PWA Hygiene & Security Headers (`0f2ccbb`, `90e38eb`):** Added `extractApiError` across all authenticated pages, fixed SSE debouncing & timestamps (`ev.occurred_at`), mobile workspace switching, real PNG/maskable PWA icons, deadlock-free IndexedDB handle tracking & full local draft persistence, `sw.js` `v2` logout cache hygiene, user-gated SW reload, security headers in `next.config.ts`, and plain-language `/demo` copy.
- **Canonical TS↔Rust Parity, Rust Backend & Anchor Guards (`3c6a2de`):** Replaced locale-dependent `.localeCompare()` with RFC 8785 UTF-16 code-unit sorting + edge deduplication in TS and Rust with a shared cross-language golden hash vector; hardened `backend/` (`SUPABASE_JWT_SECRET >= 32B`, strict HS256 `aud`/`nbf`/`role`, CORS headers, 7-field DAG validation, transactional activation + root unlock, transactional `FOR UPDATE SKIP LOCKED` Lease Reaper); added `ZeroWorkflowIdNotAllowed` and `InvalidExecutorPubkey` guards in Anchor & TS SDK.
- **Vercel Packaging, Dockerfile & Health (`d120188`):** Added `.vercelignore` and `backend/.dockerignore`, Buildah-safe dependency caching + non-root `USER relay` in `backend/Dockerfile`, updated `.env.example`, and returned HTTP `503` (`degraded`) from `/api/v1/health` when a bound internal backend is unreachable.
- **Regression Tests & Verification:** Expanded automated Vitest suite to `11/11` files / `41/41` passing tests with `tsc --noEmit`, `eslint .`, and `next build` all passing (`exit 0`).

### Added — Vercel Multi-Service Deployment Configuration (`2026-11-29`)
- Added root `vercel.json` configuring Vercel Services with public Next.js `app` (`/(.*)`) and internal containerized Rust Axum `backend` (`backend/Dockerfile`), connected privately via a caller-side service binding (`BACKEND_URL`).
- Added runtime-only internal binding client (`src/lib/backend/client.ts` + `src/lib/backend/__tests__/client.test.ts`), runtime health probe (`GET /api/v1/health`), and `VERCEL_URL` CORS origin fallback in `backend/src/routes/mod.rs`.

### Added — Submission Media Assets: 14 HD UI Screenshots & Narrated Product Demo Video (`2026-11-29`)
- Captured 14 crisp HD UI screenshots in `screenshots/` (`01-landing-hero.png` through `13-offline-pwa-fallback.png` at `1920x1080`, plus `14-mobile-pwa-demo.png` at `390x844` mobile PWA viewport) covering the landing hero, fluid diagrams, live recovery reroute, safety architecture, split auth flows, live execution failure + AI Recovery Advisor, recovered completion, Workflow Studio with custom Liquid-Glass `RangeSlider`s, Human Approvals, Team & AI Agent Governance, Read-Only Activity & Verifiable Proofs, and Honest Offline PWA fallback.
- Produced and visually verified the narrated 1080p pitch & walkthrough video at project root [`relay-demo.mp4`](./relay-demo.mp4) (`00:02:43.90` / `163.90s`, `1920x1080` 30fps H.264 `yuv420p` + `44.1kHz` stereo AAC broadcast-normalized narration & subtle ambient bed, `28.63 MB`).

### Added — Public Interactive Product Tour `/demo` (`2026-11-29`)
- Added public full-screen interactive sandbox tour `/demo` (`src/app/demo/page.tsx`) showcasing RELAY's 5-step failure-aware execution console + AI Recovery Advisor, custom-made Liquid-Glass `RangeSlider` studio controls, Human Approvals workspace, Team & AI Agent governance, and Read-Only Activity & Verifiable Proof timeline without exposing or bypassing Supabase authentication on protected workspace routes.

### Added — Stage 8: Live SSE Console Updates, AI Recovery Advisor UI & Opt-In Signing Keys (`2026-11-29`)
- Wired `src/app/(app)/workflows/[id]/page.tsx` to live SSE `/events/stream` updates, integrated the advisory AI Recovery Advisor (`POST .../diagnose`) inside the Task Inspector Recovery tab, and surfaced Verifiable Mode version/sync badges.
- Added lightweight zero-bloat opt-in browser signing key connector (`src/lib/solana/browser-wallet.ts`) and SIWS verification flow inside `src/app/(app)/settings/page.tsx` (`/api/v1/auth/wallet`).

### Added — Stage 7: Advisory AI Failure Analyst & Recovery Diagnostics (`2026-11-29`)
- Implemented `src/lib/ai/failure-analyst.ts` (advisory-only Gemini + deterministic rule-backed failure analyzer enforcing `INV-009` on one-time external timeouts and recommending verified backup executors), `POST /api/v1/workspaces/[id]/tasks/[id]/diagnose`, and `src/lib/ai/__tests__/failure-analyst.test.ts`.

### Added — Stage 6: Real DAG Execution Orchestrator, Executor Adapters & SSE Stream (`2026-11-29`)
- Implemented `src/lib/engine/orchestrator.ts` with pure DAG dependency unlocking (`computeUnlockedTaskIds`), verified/healthy backup executor selection (`selectCompatibleExecutor`), real SSRF-checked HTTPS webhook & Gemini/structured adapters (`dispatchTaskToAdapter`), independent verification (`REQ-AI-005`), and Solana `execution_attestations` projection recording.
- Replaced inline simulated step loops in `/activate`, `/approvals/[id]/decision`, and `/tasks/[id]/recover` with `advanceWorkflowExecution`, so recovery retries and reassignments genuinely run fresh attempts through replacement executors while preserving completed upstream steps (`INV-005`).
- Added live Server-Sent Events endpoint `GET /api/v1/workspaces/[id]/workflows/[id]/events/stream` with `Last-Event-ID` cursor resume and `src/lib/engine/__tests__/orchestrator.test.ts`.

### Added — Stage 5: Live DB Migration `0004`, Security Hardening, SIWS & Solana Tx APIs (`2026-11-29`)
- Applied `supabase/migrations/0004_solana_and_orchestration.sql` to live Supabase PostgreSQL 17 project `RELAY` (`rdzowsdeznimkcyxtnmx`): added 9 RLS-protected tables (`user_wallets`, `wallet_auth_challenges`, `executor_signing_authorities`, `executor_signer_secrets`, `workflow_onchain_records`, `workflow_executor_permissions`, `execution_attestations`, `chain_transactions`, `chain_indexer_cursors`) + write-only `public.store_integration_credential` RPC, and regenerated `src/lib/supabase/database.types.ts`.
- Implemented Ed25519 SIWS signature verification (`src/lib/solana/siws.ts` + `src/lib/solana/__tests__/siws.test.ts`) and `/api/v1/auth/wallet` (single-use challenge + link/unlink).
- Implemented `PUT /api/v1/workspaces/[id]/workflows/[id]/definition` (draft versioning & re-hashing) and `POST /api/v1/workspaces/[id]/workflows/[id]/chain` (unsigned Anchor tx builder + confirmation tracking).
- Fixed `/integrations` to persist AES-256-GCM envelopes via `store_integration_credential` and perform real timed SSRF-checked HTTPS probes; hardened Rust `backend/` JWT secret startup check and CORS origin allowlist.

### Added — Stage 4: Solana Coordination SDK, Borsh Instruction Builders & Contract Test Suite (`2026-11-29`)
- Installed `@solana/web3.js` and implemented `src/lib/solana/coordination.ts` with canonical PDA derivation (`deriveWorkflowPda`, `deriveExecutorPermissionPda`, `deriveExecutionAttestationPda`), exact Anchor 0.31 8-byte discriminators, Borsh `TransactionInstruction` builders for all 6 instructions, off-chain → on-chain status projection, and deterministic `RelayContractSimulator`.
- Added executable Vitest suite `src/lib/solana/__tests__/coordination.test.ts` (verifying packet sizes `< 1,232` bytes, PDA determinism, happy-path recovery reassignment, and all adversarial contract checks) plus Anchor validator integration suite `programs/relay-coordination/tests/relay-coordination.spec.ts` and Solana CI job in `.github/workflows/ci.yml`.

### Added — Stage 3: Anchor Solana Program Instructions (`2026-11-29`)
- Implemented all 6 approved Anchor instructions in `programs/relay-coordination/src/instructions/` (`create_workflow`, `update_workflow_definition`, `authorize_executor`, `set_executor_active`, `set_workflow_status`, `record_execution`) and `src/lib.rs` enforcing canonical PDA seeds, owner checks, retained/reactivatable executor permissions, strict status transition matrix, `definition_version` matching, and immutable per-attempt attestations.

### Added — Stage 2: Anchor Solana Program Foundation (`2026-11-29`)
- Scaffolded `programs/relay-coordination/` Anchor Rust crate (`Anchor.toml`, `Cargo.toml`, `state.rs`, `errors.rs`, `events.rs`) defining exact approved `WorkflowAccount` (110B), `ExecutorPermission` (90B), `ExecutionAttestation` (186B), `WorkflowStatus`, `ExecutionOutcome`, canonical PDA seed constants, custom `RelayError` variants, and structured events.

### Added — Stage 1: Canonical Domain-Separated Hashing, Custom Liquid-Glass Sliders & Spec Alignment (`2026-11-29`)
- Promoted `DEC-010` (`Anchor` Rust) to `CONFIRMED` in `docs/decisions/DECISIONS_LOG.md`, aligned `docs/architecture/SMART_CONTRACT_SPEC.md` with the approved Section 4 v1 coordination model, and added `docs/architecture/CANONICAL_HASHING_SPEC.md`.
- Implemented unified RFC 8785 canonical JSON + domain-separated SHA-256 (`RELAY:WORKFLOW:V1`, `RELAY:TASK:V1`, `RELAY:RESULT:V1`, `RELAY:EVIDENCE:V1`) in both TypeScript (`src/lib/canonical/hash.ts`) and Rust (`backend/src/canonical/mod.rs`), wired into `validator.ts`, `verifier.ts`, and `backend/src/engine/mod.rs`, with 5 new Vitest tests (`src/lib/__tests__/canonical.test.ts`).
- Created custom-made Liquid-Glass `RangeSlider` (`src/components/ui/RangeSlider.tsx` — pointer/touch drag, keyboard navigation, ARIA `role="slider"`, zero native `<input type="range">`), replaced the native slider on `/executors`, and added custom step attempt & lease timeout sliders on `/workflows/new`.
- Fixed `/settings` workspace creation payload (`src/app/(app)/settings/page.tsx`) to match `POST /api/v1/workspaces` (`{ name, type, display_name }`).

### Added — Existing Architecture Audit & Solana/Backend Integration Roadmap (`2026-11-29`)
- Added `docs/architecture/EXISTING_ARCHITECTURE_AUDIT.md` documenting the verified tech stack, repository tree, 13-page frontend inventory, custom slider audit, live vs. simulated/mocked execution paths, data models, frontend-to-backend/on-chain integration map, 7 architectural conflicts against the approved Solana specification (`C-1`–`C-7`), security review, and 7 owner decisions (`OD-1`–`OD-7`).
- Added `docs/architecture/INTEGRATION_ROADMAP.md` detailing the 8-stage dependency-ordered integration plan tailored to the existing Next.js 16 + Supabase PostgreSQL 17 + Rust Axum codebase and Solana coordination program.

### Updated — Factual Ledger & Test Catalog Sync (`2026-11-29`)
- Updated `docs/status/CURRENT_STATE.md` and `docs/engineering/TEST_CASES.md` with verified Phase 0–2 implementation status, `14/14` passing Vitest unit/security tests, full production `next build` route verification, and zero banned jargon hits across all 12 authenticated/offline `.tsx` files.

### Added — Full-Screen `/settings` Workspace, Privacy & PWA Storage Console (`2026-11-29`)
- Implemented edge-to-edge full-screen `/settings` (`src/app/(app)/settings/page.tsx`) with profile/session security info, isolated workspace creation & switcher, POPIA/GDPR data governance summary, live PWA install & standalone status, iOS Safari install guide, honest offline capability boundaries (`DEC-015`), and shared-device `Clear Local Device Data` purge control.

### Added — Full-Screen `/notifications` Alert Inbox (`2026-11-29`)
- Implemented edge-to-edge full-screen `/notifications` (`src/app/(app)/notifications/page.tsx`) with severity & unread filters, privacy-safe summary cards, individual mark-read and Mark All Read controls synced with `AppShell` badge counts, and direct workflow/approval deep links.

### Added — Full-Screen `/audit` Read-Only Activity Log (`2026-11-29`)
- Implemented edge-to-edge full-screen `/audit` (`src/app/(app)/audit/page.tsx`) with category/text filters, chronological timeline, before/after state snapshot inspector (with mobile full-screen sheet), client-side JSON export, and strictly zero edit or delete controls.

### Added — Full-Screen `/integrations` Console & Disconnect Guard (`2026-11-29`)
- Implemented edge-to-edge full-screen `/integrations` (`src/app/(app)/integrations/page.tsx`) with masked write-only credential registration, quick provider presets, live Test Connection health check, SSRF HTTPS enforcement, and active-workflow Disconnect Guard (`409 ACTIVE_WORKFLOWS_DEPENDENT` confirmation step).

### Added — Full-Screen `/executors` Team & AI Agent Governance (`2026-11-29`)
- Implemented edge-to-edge full-screen `/executors` (`src/app/(app)/executors/page.tsx`) with filterable worker directory (People, AI Agents, App Services), capability-scoped registration with SSRF HTTPS endpoint enforcement, and admin Approve / Suspend / Revoke trust governance controls.

### Added — Full-Screen `/approvals` Decision Workspace (`2026-11-29`)
- Implemented edge-to-edge full-screen `/approvals` (`src/app/(app)/approvals/page.tsx`) with split queue/review layout, parent workflow deep links, downstream side-effect impact summary, deadline display, visually separated Approve & Reject actions, mandatory rationale validation on reject, and strict offline disablement (`DEC-015`).

### Added — Full-Screen `/workflows/[id]` Execution Console & Recovery Inspector (`2026-11-29`)
- Implemented edge-to-edge full-screen `/workflows/[id]` (`src/app/(app)/workflows/[id]/page.tsx`) featuring desktop Flow Graph stage columns and mobile-first Stage List toggle, live downstream impact highlighting (`computeDownstreamImpact` preserving completed upstream work per `INV-005`), 4-tab Task Inspector drawer (Overview, Outputs, Quality Checks, Attempts & Recovery), live Resilience Drill failure simulator, and operator recovery controls with mandatory one-time action confirmation (`INV-009`).

### Added — Full-Screen `/workflows/new` Dual-Mode Builder & Approval Gate (`2026-11-29`)
- Implemented edge-to-edge full-screen `/workflows/new` (`src/app/(app)/workflows/new/page.tsx`) with AI Planner & Manual Builder mode switch, clarifying questions flow, interactive step & dependency editor, live client-side pre-flight cycle/safety validation, execution stage preview, honest local device draft saving (`IndexedDB`), and explicit human review + launch gate (`DEC-002`).

### Added — Full-Screen `/dashboard` Operations Overview (`2026-11-29`)
- Implemented edge-to-edge full-screen `/dashboard` (`src/app/(app)/dashboard/page.tsx`) with strict UX priority hierarchy: top Attention Banner (pending approvals & recovering flows), 1-click Guided Sandbox Example launcher, filterable workflows feed, workspace pulse metrics, automatic IndexedDB read-only summary caching for offline mode, and local device drafts section.

### Added — Phase 2B: Safe PWA Service Worker, IndexedDB Store, `/offline` & Full-Screen AppShell (`2026-11-29`)
- Implemented `public/sw.js` (app-shell precache, strict `NetworkOnly` exclusion for `/api/*` and `/auth/*`, manual `SKIP_WAITING` update prompt, and `PURGE_USER_CACHE` logout hygiene) and updated `public/manifest.webmanifest` (`start_url: "/dashboard?source=pwa"`).
- Implemented `src/lib/pwa/offline-store.ts` (workspace-scoped IndexedDB read-only summaries & local unconfirmed drafts with graceful `QuotaExceededError` handling and full logout purge), `src/components/PwaRegistrar.tsx`, and full-screen `/offline` page.
- Implemented edge-to-edge full-screen `src/components/app/AppShell.tsx` and `src/app/(app)/layout.tsx` (desktop frosted rail sidebar + mobile sticky top bar & fixed bottom tab bar with `>= 44x44px` touch targets + offline/update banners + zero standalone center cards).

### Added — Phase 2A: Supabase Auth SSR, Proxy Middleware & Live `/api/v1` Endpoints (`2026-11-29`)
- Implemented `@supabase/ssr` browser/server clients (`src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`), Next.js 16 session refresh & protected route proxy (`src/proxy.ts`), and `/auth/callback` code exchange handler.
- Implemented live RLS-backed `/api/v1` routes matching `API_CONTRACTS.md` with standard error envelopes, `X-Correlation-ID`, and `Cache-Control: no-store`: `/auth/me`, `/workspaces`, `/workflows`, `/workflows/plan`, `/workflows/[id]`, `/workflows/[id]/activate`, `/workflows/[id]/control`, `/tasks/[id]/recover`, `/approvals`, `/approvals/[id]/decision`, `/executors`, `/integrations`, `/audit`, and `/notifications`.
- Wired `/signup` (`SignupFlow.tsx`) and `/login` (`LoginFlow.tsx`) directly to live Supabase Auth (`signUp`, `signInWithPassword`, `signInWithOtp`, `signInWithOAuth`, `bootstrap_user_workspace` RPC).

### Added — Phase 1C: Rust (Axum + Tokio + SQLx) Modular Monolith Backend & CI (`2026-11-29`)
- Implemented `backend/` Rust crate (`Cargo.toml`, `src/main.rs`, `src/engine/mod.rs`, `src/auth/mod.rs`, `src/routes/mod.rs`, `src/workers/mod.rs`, `Dockerfile`) mirroring RELAY's Kahn's cycle validator, `DEC-002`/`INV-003`/`INV-005`/`INV-009` state-machine invariants, Supabase JWT + `public.memberships` RBAC guard, `SKIP LOCKED` task claim route, Lease Reaper, and Transactional Outbox Relay.
- Added `.github/workflows/ci.yml` for automated Web/PWA and Rust CI gates. (Rust binary is marked `UNTESTED` locally because `rustc`/`cargo` is not installed on this Windows host.)

### Added — Phase 1B: Supabase PostgreSQL 17 Schema, RLS Policies & Atomic SKIP LOCKED RPCs (`2026-11-29`)
- Provisioned dedicated Supabase PostgreSQL 17 project **`RELAY`** (`rdzowsdeznimkcyxtnmx`, `eu-west-1`).
- Authored and applied `supabase/migrations/0001_relay_core_schema.sql`, `0002_relay_rls_and_rpcs.sql`, and `0003_relay_fk_indexes.sql`: 23 core & infrastructure tables, `workflows_ai_human_plan_approval_chk` (`DEC-002`), partial unique active-lease index (`assignments_active_task_uidx`), append-only `audit_logs` mutation guard trigger, private-schema RLS membership helpers using `(select auth.uid())`, `public.bootstrap_user_workspace`, `private.claim_next_ready_task` (`FOR UPDATE SKIP LOCKED`), and 7 built-in system capabilities.
- Verified with Supabase `get_advisors` (`security` & `performance`, zero `ERROR`s) and generated `src/lib/supabase/database.types.ts`.

### Added — Phase 1A: Deterministic Workflow Engine Core, Verifier, SSRF Guard & AI Planner (`2026-11-29`)
- Implemented `src/lib/engine/validator.ts` (iterative Kahn's O(V+E) cycle detector, topological stage grouping, unresolved capability checks, canonical SHA-256 manifest hashing).
- Implemented `src/lib/engine/state-machine.ts` (authoritative Workflow & Task transition matrices, `DEC-002` AI activation prohibition, `INV-003` fencing-token guard, `INV-005` immutable completed tasks + downstream impact analyzer, `INV-009` non-idempotent ambiguous-timeout safe-pause guard, full-jitter exponential backoff).
- Implemented `src/lib/engine/verifier.ts` (independent schema, business rule, artifact SHA-256, and human approval checks refusing AI confidence-only self-reports), `src/lib/security/ssrf.ts` (HTTPS-only + private/metadata IP blocker), and `src/lib/ai/planner.ts` (provider-agnostic draft-only AI planner with deterministic local fallback).
- Verified with `14` passing Vitest unit & invariant tests (`src/lib/engine/__tests__/engine.test.ts` + security suite).

### Added — Phase 0 Bootstrap: Confirmed Stack Decisions, Redacted Logger, Envelope Encryption & Vitest (`2026-11-29`)
- Promoted approved Phase 0–2 decisions (`DEC-004`, `DEC-005`, `DEC-007`–`DEC-009`, `DEC-011`–`DEC-016`) to `CONFIRMED` in `docs/decisions/DECISIONS_LOG.md` and added formal task spec `docs/tasks/TASK-0001-phase0-to-phase2-foundation.md`.
- Installed pinned `@supabase/supabase-js`, `@supabase/ssr`, `zod`, and `vitest` (`0` vulnerabilities) and added `.env.example` + `vitest.config.ts`.
- Implemented structured JSON secret-redacting logger (`src/lib/logger.ts`) and tenant-bound AES-256-GCM envelope encryption (`src/lib/crypto/envelope.ts`) backed by 5 passing Vitest security/unit tests (`src/lib/__tests__/*`).

### Fixed — Pixel-Exact DOM-Measured SVG Connectors Across All Diagrams (`2026-11-29`)
- Replaced hardcoded `viewBox` SVG connector coordinates with live `getBoundingClientRect` + `ResizeObserver` 1:1 CSS-pixel geometry and edge port anchor dots in `FluidWorkflowDiagram.tsx`, `LiveRecoveryDiagram.tsx`, and `SafetyFlowDiagrams.tsx` (with clean stacked vertical connectors on mobile viewports).
- Fixed exact rail-to-dot center alignment (`12px`) in the 6-layer quality funnel and replaced the negative-margin connector overlay in `SignupFlow.tsx` with edge-locked inline flex SVG connectors.

### Added — Full-Screen Liquid-Glass Sign Up (Onboarding) & Reversed Sign In Pages (`2026-11-29`)
- **`src/components/AuthBackdrop.tsx`**: Extracted shared full-viewport CloudFront atmospheric video backdrop (`scale-[1.08]`, `1.25x` playback rate, GSAP `requestAnimationFrame` mouse parallax).
- **`/signup` (`src/app/signup/page.tsx` + `src/components/SignupFlow.tsx`)**: Full-screen split layout with the frosted liquid-glass panel on the **left** and the open cinematic video backdrop + dynamic mini flow preview on the **right**, featuring a 3-step low-friction onboarding flow (1-click Google/Microsoft or 2-field email/password with `?email=` pre-fill → auto-suggested workspace name + 1-tap team size → 1-tap starter flow template + pre-enabled human approval toggle → workspace-ready preview).
- **`/login` (`src/app/login/page.tsx` + `src/components/LoginFlow.tsx`)**: Reversed full-screen split layout with the open cinematic video backdrop on the **left** and the frosted liquid-glass Sign In panel on the **right** (Google / Passkey SSO, Password + Magic Link switcher, honest UI preview feedback).
- Wired landing header (`LOG IN` → `/login`, `START FREE` → `/signup`), hero CTA, and pre-footer email CTA (`/signup?email=...`), verified zero jargon hits and `typecheck` / `lint` / `build` (`exit 0`).

### Changed — Cinematic Liquid-Glass Redesign & Fluid SVG Workflow Diagrams (`2026-11-29`)
- Redesigned the entire RELAY landing experience into the Cinematic Obsidian & Liquid-Glass aesthetic (`Instrument Serif`, `Barlow`, `Inter`, `Dirtyline`, `JetBrains Mono`, exact `.liquid-glass` specular border utility) while migrating only RELAY's plain-language writing content and removing dense text sections:
  - **`src/components/CinematicHero.tsx`**: Full-viewport fixed CloudFront video (`scale-[1.08]`, `1.25x` playback speed) with GSAP `requestAnimationFrame` mouse parallax, fixed `.liquid-glass` header (`RELAY™`, 4 nav links, `START FREE`), centered `Inter` 2-line hero headline, white glow CTA pill, and `Lock` security statement.
  - **`src/components/FluidWorkflowDiagram.tsx`**: Interactive 3-lane SVG Bezier coordination diagram (AI Agent + interactive Human Legal Sign-Off + Business API) with traveling light orbs.
  - **`src/components/LiveRecoveryDiagram.tsx`**: Minimalist 5-step SVG recovery circuit with a live curved bypass arc rerouting into Backup Agent B on stall and a Safe Pause gate blocking duplicate one-time API retries.
  - **`src/components/SafetyFlowDiagrams.tsx`**: Side-by-side Zero-Leak Credential Bridge SVG diagram and GSAP scroll-scrubbed 6-layer quality funnel, plus 4 monochrome kinetic counters.
  - **`src/components/MinimalFaqAndCta.tsx`**: Concise liquid-glass FAQ accordion and early-access CTA card.
  - **`src/components/MasterFooter.tsx`**: Preserved the exact footer layout and parallax watermark structure while recoloring exclusively to Obsidian & Liquid Silver monochrome.
- Removed 9 superseded ember-theme components, verified zero blockchain/jargon hits across `src/` & `public/`, verified `npm run typecheck`, `npm run lint`, and `npm run build` (`exit 0`), and updated `DESIGN_SYSTEM.md`, `DECISIONS_LOG.md`, and `CURRENT_STATE.md`.

### Changed — Plain-Language Landing Copy & Zero Blockchain Terminology (`2026-11-29`)
- Audited all 10 React landing sections and standalone `relay-hero.html` from a non-blockchain user perspective and replaced all crypto-sounding or protocol-heavy terms (`contracts`, `tokens`, `epoch`, `vault`, `pool`, `proof`, `signed`, `checksum`, `tamper-evident`, `append-only`, `DAG`, `ACID`, `idempotent`, `fencing`, `leases`, `off-chain`, `wallet`, `crypto.randomUUID()`) with clear everyday workflow language (`SDK & Docs`, `Stale-Result Protection`, `attempt #1/#2`, `Encrypted API Key Manager`, `Team, Agents & Tools`, `Six Independent Checks`, `APPROVED`, `ALL CHECKS OK`, `ONE-TIME WRITE`, `Duplicate-Safe`, `step-by-step workflow`).
- Documented the public site plain-language copy standard in `docs/design/DESIGN_SYSTEM.md` and re-verified `npm run typecheck`, `npm run lint`, and `npm run build` (`exit 0`).

### Changed & Added — Obsidian & Molten Solar Ember Landing Redesign + Git Initialization (`2026-11-29`)
- Initialized local Git repository on `main` (baseline commit `ee5c56e`).
- Converted standalone `relay-hero.html` into React (`src/components/SolarHero.tsx` + proportional `894×541` CSS stage in `src/app/globals.css`), preserving the CloudFront molten solar-ring glow plate, 4-second loop video (`0.8s` fade-in on first frame, reduced-motion guard), `~1.9s` Web Animations entrance, ember-glass mobile dropdown, and interactive walkthrough/login modal.
- Unified all 10 landing-page sections under the Obsidian (`#000000`) + Molten Solar Ember (`#FF9646`, `#DC6E28`, `#FAD53E`) + `Anta` / `Plus Jakarta Sans` / `JetBrains Mono` visual system with zero blockchain, Web3, wallet, or crypto marketing framing:
  - Added interactive `WorkspacePreviewSection` (`#preview`) with live sidebar tabs and clickable `Legal Compliance Sign-Off` approval flow.
  - Restyled and refined `LogoMarqueeStrip`, `BentoSection` (removed unverified compliance badge in favor of verified architectural guarantees), `FailureRecoverySimulator`, `ArchitectureJourney`, `CoreCapabilitiesSection`, `DeveloperShowcaseSection`, `FaqAndCtaSection`, and `MasterFooter`.
  - Updated `public/icon.svg` (white four-point sparkle cut-out emblem on obsidian) and `public/manifest.webmanifest`; removed obsolete `src/components/HeroSection.tsx`.
- Verified `npm run typecheck`, `npm run lint`, and `npm run build` (`exit 0`), and updated `DESIGN_SYSTEM.md`, `DECISIONS_LOG.md` (`DEC-006`), `CURRENT_STATE.md`, and `README.md`.

### Added — Next.js Public Landing Web Application (`2026-11-28`)
- Scaffolded Next.js 16.4.6 (App Router, React 19, TypeScript) with Tailwind CSS v4, `gsap` (`ScrollTrigger`, `@gsap/react`), `lucide-react`, and Google Fonts (`Plus Jakarta Sans`, `Playfair Display`, `JetBrains Mono`).
- Built faithful landing page sections from the approved RELAY design (`HeroSection` with interactive embedded dashboard mockup, `BentoSection` with spotlight glow & interactive bundle/proof previews, `CoreCapabilitiesSection` with GSAP counters, and Kresna-style `MasterFooter` with GSAP watermark parallax & newsletter signup).
- Added new creative interactive sections: `LogoMarqueeStrip`, live 5-node `FailureRecoverySimulator` (Step 3 crash hot-swap + Step 5 non-idempotent timeout guard + live telemetry stream), scroll-scrubbed 4-stage `ArchitectureJourney`, tabbed `DeveloperShowcaseSection`, and `FaqAndCtaSection`.
- Added PWA starter manifest (`public/manifest.webmanifest`) and SVG icon (`public/icon.svg`), and updated `DEC-006` (`CONFIRMED`) and `docs/status/CURRENT_STATE.md`.

### Added — Documentation Foundation (`2026-11-28`)
- **Product Documentation (`docs/product/`):**
  - `PROJECT_CONTEXT.md` — Product identity, vision, 12-problem statement, explicit non-goals, 15 principles, target personas, glossary, and evidence classification standard.
  - `PRODUCT_REQUIREMENTS.md` — Functional, non-functional, AI, PWA, security, and Solana requirements prioritized into `P0-MVP`, `P1-Post-MVP`, and `P2-Scale`.
  - `USE_CASES.md` — Complete specifications for `UC-001` through `UC-020` with actors, preconditions, flows, failure scenarios, security considerations, and acceptance criteria.
  - `USER_FLOWS.md` — End-to-end UX journeys with Mermaid diagrams across landing, authentication, wallet-free onboarding, dashboard, AI/manual creation, execution, 5-task failure recovery, human approval, and mobile/PWA offline lifecycle.
  - `PRODUCT_STRATEGY.md` — Positioning, monetization options, unit cost drivers, abuse economics, and cleanly bounded future physical-world extension points.
- **Architecture Specifications (`docs/architecture/`):**
  - `SYSTEM_ARCHITECTURE.md` — Modular monolith trade-off analysis, 18 logical components, 5 trust boundaries, and core operational sequence diagrams.
  - `WORKFLOW_ENGINE.md` — Conceptual Workflow/Task/Capability models, DAG dependency rules, Workflow & Task state machines, effectively-once internal guarantees (leases, fencing tokens, idempotency, transactional outbox), retry policies, and rollback vs. compensation.
  - `AI_ORCHESTRATION.md` — 10-step AI Planner pipeline, least-privilege AI Execution Agents, Tool & Credential Proxy isolation, 13 AI failure defenses, and 6-gate independent verification.
  - `DATA_FLOW.md` — Cross-boundary data flow, secret isolation, PWA sync flow, and sensitivity matrix.
  - `DATABASE_SCHEMA.md` — Engine-neutral logical schema covering all 22 core entities + 4 transactional supporting tables (`UNRESOLVED` DB engine `DEC-005`).
  - `API_CONTRACTS.md` — Proposed `/api/v1` endpoint catalog with auth, RBAC, schemas, idempotency, optimistic concurrency, error envelopes, and rate limits.
  - `PWA_ARCHITECTURE.md` — Verified cross-browser PWA matrix (Chrome, Firefox, Safari/iOS), responsive views, safe Service Worker caching, honest offline boundary, sync reconciliation, Web Push limits, and PWA security.
  - `SMART_CONTRACT_SPEC.md` — Selective Solana Rust program architecture, PDA lifecycle, 13 security mitigations, transaction/compute constraints, and off-chain/on-chain finality reconciliation.
- **Security, Reliability & Privacy (`docs/security/`):**
  - `SECURITY_THREAT_MODEL.md` — 70 threats analyzed across 9 domains (Auth, Authz, Workflow Manipulation, Executors, AI, Web/PWA, Infrastructure, Solana, Abuse).
  - `FAILURE_MODES_AND_MITIGATIONS.md` — 64 structured failure modes across 7 domains separating Prevention, Detection, Mitigation, and Recovery (with explicit limits on automatic recovery).
  - `PRIVACY_AND_DATA_GOVERNANCE.md` — 4-tier data classification, POPIA (South Africa) & GDPR mapping, retention schedule, zero-PII on-chain invariant, and pseudonymized immutable audit compatibility (`DEC-016`).
- **Engineering, QA & Operations (`docs/engineering/`):**
  - `TESTING_STRATEGY.md` — 17 testing levels, property-based & adversarial testing methodology, and 10 formal protocol invariants (`INV-001`–`INV-010`).
  - `TEST_CASES.md` — 83 detailed test cases across 10 domains (accurately marked `NOT EXECUTED` / `NOT RUN`).
  - `OBSERVABILITY_AND_OPERATIONS.md` — Redacted JSON structured logging, OpenTelemetry tracing, 11 core metrics, alerting matrix, and runbook standards.
  - `PERFORMANCE_AND_SCALABILITY.md` — Proposed latency/throughput targets, bottleneck mitigations, and measured scaling triggers.
  - `DEPLOYMENT_AND_INFRASTRUCTURE.md` — 5-environment topology, CI/CD gates, Expand-and-Contract DB migrations, PWA cache headers, backups/PITR, rollback, and Solana Localnet/Devnet/Mainnet progression.
  - `DEVELOPMENT_ROADMAP.md` — Phased delivery roadmap (Phase 0 through Phase 5) with clear exit gates.
  - `DOCUMENTATION_GOVERNANCE.md` — Ownership, mandatory update triggers, decision approval, source verification, and consistency audits.
- **Design & Governance (`docs/design/`, `docs/decisions/`, `docs/status/`, `docs/tasks/`, `.ai/`, root):**
  - `DESIGN_SYSTEM.md`, `UX_REQUIREMENTS.md`, `DECISIONS_LOG.md` (`DEC-001`–`DEC-016`), `CURRENT_STATE.md`, `TASK_SPECIFICATION_TEMPLATE.md`, `.ai/AI_RULES.md`, `AGENTS.md`, `README.md`.

### Notes
- **No application source code, database migrations, or Solana programs were created in this milestone.** Repository status is verified in `docs/status/CURRENT_STATE.md`.
