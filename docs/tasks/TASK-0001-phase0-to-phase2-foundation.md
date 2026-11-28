# Task Specification — `TASK-0001`: Phased Implementation of RELAY Core (Phases 0–2)

> **Status:** `APPROVED` (Approved by human owner on 2026-11-29)  
> **Target Phases:** Phase 0 (Bootstrap) → Phase 1 (Deterministic Engine + Supabase Schema + Rust Axum Backend) → Phase 2 (Supabase Auth, PWA Shell, Full-Screen Mobile-First App Surfaces)  
> **Commit Discipline:** Every feature is implemented, verified, and committed cleanly in its own dedicated Git commit on `main`.

---

## 1. Metadata & Traceability
- **Decisions Confirmed:** `DEC-004`, `DEC-005`, `DEC-006`, `DEC-007`, `DEC-008`, `DEC-009`, `DEC-011`, `DEC-012`, `DEC-013`, `DEC-014`, `DEC-015`, `DEC-016`
- **Core Invariants Enforced:** `INV-001` through `INV-009`
- **Use Cases Covered:** `UC-001`–`UC-020` (P0-MVP core)
- **UX Constraint:** Full-screen edge-to-edge layouts in the Cinematic Obsidian & Liquid-Glass Monochrome aesthetic (zero standalone centered cards), mobile-first responsive with `>= 44x44px` touch targets, and honest installable PWA.

## 2. Sequenced Feature Commits
1. **Phase 0 Bootstrap:** Confirmed `DEC-*`, pinned `@supabase/supabase-js` + `@supabase/ssr` + `zod` + `vitest`, secret-redacting structured logger (`src/lib/logger.ts`), AES-256-GCM envelope encryption (`src/lib/crypto/envelope.ts`), and passing Vitest unit suite.
2. **Supabase PostgreSQL Schema & RLS:** Complete PostgreSQL 17 migration covering core entities, partial unique active-lease index, database `CHECK` constraint enforcing `DEC-002`, `SKIP LOCKED` atomic claim function, and performance-optimized RLS policies verified via Supabase `get_advisors`.
3. **Deterministic Workflow Engine Core & Invariant Tests:** Iterative Kahn's cycle detector, strict Workflow & Task state machines, lease/fencing token guards, 6-gate verifier, `NON_IDEMPOTENT_EXTERNAL` safe-pause guard, backoff/jitter retry planner, SSRF URL validator, and provider-agnostic AI planner adapter — backed by real automated Vitest tests covering `INV-001`–`INV-009`.
4. **Rust (`Axum` + `Tokio`) Modular Monolith Backend (`backend/`):** Complete Rust workspace implementing the identical engine modules, Supabase JWT auth verifier, `/api/v1` router, `sqlx` Postgres repository, outbox/lease reaper workers, Dockerfile, and Rust unit tests.
5. **Supabase Auth (`@supabase/ssr`), Workspaces & `/api/v1` Integration:** Next.js middleware, server/browser Supabase clients, workspace/RBAC helpers, `/api/v1` routes, and live wired `/signup` + `/login` + `/auth/callback`.
6. **PWA Infrastructure:** Safe Service Worker (`public/sw.js` — zero sensitive API caching), `/offline` route, IndexedDB workspace-scoped read-only summaries & local drafts (`src/lib/pwa/offline-store.ts`), `online`/`visibilitychange` reconciler, update-available banner, logout cache purge, and full-screen responsive App Shell (desktop sidebar + mobile bottom tab bar).
7. **Full-Screen App Surfaces (1 commit each):**
   - `/dashboard` (Priority attention bar, active workflows, health strip, guided Sandbox Example Workflow)
   - `/workflows/new` (Dual-mode AI Planner + Manual Builder with pre-flight risk summary & `Approve Plan & Activate` gate)
   - `/workflows/[id]` (Full-screen interactive Graph Canvas + Mobile `StageTimelineList` + Slide-over Task Inspector + Recovery controls + live updates)
   - `/approvals` (Distraction-free full-screen split Approval Decision workspace with offline guard & mandatory reject rationale)
   - `/executors` & `/integrations` (Full-screen governance, SSRF-checked webhooks, masked credential hints, Test Connection & safe Disconnect guard)
   - `/audit`, `/notifications`, & `/settings` (Read-only filterable Audit Log, Notification Inbox, active sessions/RBAC/PWA storage management)

## 3. Non-Negotiable Security & Anti-Hallucination Controls
- Never log raw credentials, JWTs, cookies, or `encrypted_payload`.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` or `RELAY_ENVELOPE_MASTER_KEY` to browsers.
- Never claim `cargo test` passed locally when `rustc`/`cargo` is absent on the host; mark Rust backend tests honestly as `UNTESTED` locally while running full Vitest + TypeScript + ESLint + Next.js production builds and Supabase advisors.
