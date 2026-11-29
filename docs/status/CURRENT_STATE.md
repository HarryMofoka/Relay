# RELAY — Current Project State

> **Document Status:** `CONFIRMED` (Directly Verified Against Repository Contents)  
> **Last Verified:** 2026-11-29  
> **Owner:** Principal Architecture & Maintainers  
> **Anti-Hallucination Notice:** This file is the **single factual ledger of what actually exists in the repository right now**. AI coding agents MUST read this before proposing work and MUST update it whenever code, tests, migrations, or deployments change.

---

## 1. Repository Fact Sheet (`CONFIRMED`)

| Dimension | Verified State | Evidence Status |
| :--- | :--- | :--- |
| **Product & Architecture Documentation Foundation** | 32 structured Markdown documents across `docs/`, `.ai/`, and repository root; Phase 0–2 stack decisions (`DEC-004`–`DEC-009`, `DEC-011`–`DEC-013`) promoted to `CONFIRMED` | `IMPLEMENTED` |
| **Version Control (`.git`)** | Initialized locally on branch `main` with granular feature commits (remote GitHub URL not yet attached) | `CONFIRMED` |
| **Database Schema, RLS & RPCs** | 23 PostgreSQL 17 tables, partial unique active-lease index (`assignments_active_task_uidx`), `DEC-002` AI approval DB CHECK constraint, append-only `audit_logs` mutation guard trigger, performance-optimized RLS policies (`(select auth.uid())`), `public.bootstrap_user_workspace`, `private.claim_next_ready_task` (`FOR UPDATE SKIP LOCKED`), and 7 built-in system capabilities applied to live Supabase project `RELAY` (`rdzowsdeznimkcyxtnmx`, `eu-west-1`) and versioned in `supabase/migrations/0001`–`0003` | `IMPLEMENTED` & `TESTED` (Live Migrations + Security/Performance Advisors) |
| **Workflow Engine Core & AI Planner** | TypeScript engine core (`src/lib/engine/*`, `src/lib/ai/planner.ts`, `src/lib/security/ssrf.ts`, `src/lib/crypto/envelope.ts`, `src/lib/logger.ts`) implementing Kahn's `O(V+E)` cycle validator, state-machine invariants (`DEC-002`, `INV-003`, `INV-005`, `INV-009`), independent verification gates (`REQ-AI-005`), SSRF webhook filter, AES-256-GCM envelope encryption, secret-redacting JSON logger, and draft-only AI planner (Gemini adapter + local deterministic fallback) | `IMPLEMENTED` & `TESTED` (`14/14` Vitest tests passing) |
| **Rust Modular Monolith Backend (`backend/`)** | Rust (`Axum` + `Tokio` + `sqlx`) crate scaffolded (`backend/Cargo.toml`, `src/main.rs`, `engine`, `auth`, `routes`, `workers` lease reaper & outbox relay, `Dockerfile`) mirroring protocol invariants | `IMPLEMENTED` / `UNTESTED` Locally (`rustc`/`cargo`, MSVC, and Docker not installed on this Windows host; verified via GitHub Actions CI once pushed) |
| **Live `/api/v1` SSR BFF & Supabase Auth** | `@supabase/ssr` browser/server clients (`getUser()` server verification), Next.js 16 session refresh & route guard (`src/proxy.ts`), `/auth/callback`, and 14 live RLS-backed `/api/v1/*` route handlers with `Cache-Control: no-store` and `X-Correlation-ID` | `IMPLEMENTED` & `TESTED` (TypeScript, ESLint & Production `next build` exit 0) |
| **Public Site, Auth Flows & Full-Screen Authenticated PWA** | Next.js 16.4.6 + React 19 + Tailwind CSS v4 + GSAP in Cinematic Obsidian & Liquid-Glass Monochrome (zero standalone center cards, zero blockchain UI jargon): public landing (`/`), split-screen `/signup` & `/login` wired to Supabase Auth, safe Service Worker (`public/sw.js`), `manifest.webmanifest`, IndexedDB workspace-scoped offline store (`src/lib/pwa/offline-store.ts`), `/offline`, full-screen mobile/desktop `AppShell`, `/dashboard`, `/workflows/new`, `/workflows/[id]`, `/approvals`, `/executors`, `/integrations`, `/audit`, `/notifications`, and `/settings` | `IMPLEMENTED` & `TESTED` (`typecheck`, `lint`, `next build` exit 0; 0 jargon hits across 12 app `.tsx` files) |
| **Solana Custom Rust Program (Phase 4)** | Conceptual specification completed in `SMART_CONTRACT_SPEC.md`; zero Solana crates, Program IDs, or Devnet/Mainnet deployments exist (`DEC-010` remains `UNRESOLVED`) | `NOT IMPLEMENTED` |
| **CI/CD & Infrastructure-as-Code** | GitHub Actions workflow `.github/workflows/ci.yml` (Node 22 test/typecheck/lint/build + Rust `cargo test`/`clippy`) and `backend/Dockerfile` | `IMPLEMENTED` (Not yet run on GitHub remote) |
| **Automated / Manual Test Execution** | `14` automated Vitest unit/security tests passing (`3/3` suites: `envelope.test.ts`, `logger.test.ts`, `engine.test.ts`); `tsc --noEmit`, `eslint .`, and `next build` passing (`exit 0`); live browser E2E, Playwright, Rust `cargo test`, and Phase 4 Solana tests not yet run | `TESTED` (Unit Core + Build) / `NOT RUN` (Full E2E, Rust Local, Phase 4) |

---

## 2. Implemented Capabilities vs. Planned Capabilities

### Currently Present (`IMPLEMENTED`)
- **Database & Security Foundation (`supabase/migrations/`, `src/lib/supabase/database.types.ts`):** Live Supabase PostgreSQL 17 project `RELAY` (`rdzowsdeznimkcyxtnmx`) with 23 RLS-protected tables, `DEC-002` human plan approval check, active-lease uniqueness, immutable `audit_logs`, and `SKIP LOCKED` atomic claim RPC.
- **Deterministic Engine, Security & AI Planner (`src/lib/`):** Kahn's DAG cycle validator, workflow/task state machines, downstream impact preservation (`INV-005`), non-idempotent ambiguous timeout retry block (`INV-009`), independent verification gates (`REQ-AI-005`), SSRF URL guard, AES-256-GCM envelope encryption, secret-redacting logger, and draft-only AI workflow planner.
- **Live SSR API & Auth (`src/proxy.ts`, `src/app/api/v1/**`, `src/app/auth/callback/`):** 14 RLS-backed endpoints covering auth profile, workspace bootstrap/switching, workflow planning/creation/activation/control, task recovery, approval decisions, executor governance, integration management with active-workflow disconnect guard, read-only audit log, and operational alerts.
- **Full-Screen Mobile-Friendly PWA (`src/app/(app)/**`, `public/sw.js`, `public/manifest.webmanifest`):** Edge-to-edge Obsidian & Liquid-Glass workspace shell with mobile bottom tab bar, honest offline mode (`/offline`, IndexedDB summaries & local drafts, offline approval/launch guards), and every core operational screen (`/dashboard`, `/workflows/new`, `/workflows/[id]`, `/approvals`, `/executors`, `/integrations`, `/audit`, `/notifications`, `/settings`).
- **Rust Modular Monolith Scaffold (`backend/`):** Axum + Tokio + SQLx service, engine mirrors, lease reaper, outbox relay, Dockerfile, and GitHub CI workflow (uncompiled locally on Windows).

### Remaining Planned Work (`PROPOSED` / `UNRESOLVED`)
- **Automated Integration & Browser E2E Suite:** Playwright E2E flows across live Supabase sessions, concurrent 50-worker claim stress tests, and Rust `cargo test` execution in Linux/CI.
- **Phase 3 Advanced Operations:** Real-time SSE event streaming fan-out, real outbound webhook/integration HTTP worker runners, Web Push VAPID notifications, and KMS envelope key rotation.
- **Phase 4 Selective Solana Layer (`DEC-010 UNRESOLVED`):** Custom Rust Solana commitment & conditional escrow program (intentionally deferred until core off-chain platform validation is complete).

---

## 3. Known Unresolved Gaps & Next Actions

1. Attach remote Git origin (GitHub) so `.github/workflows/ci.yml` executes both Node 22 and Rust `cargo test` / `clippy` gates automatically on push.
2. Configure production secrets (`RELAY_ENVELOPE_MASTER_KEY`, optional `GEMINI_API_KEY`, Supabase service-role key for the Rust worker service) in the target hosting environment — never commit `.env.local` to Git.
3. Add Playwright E2E and API integration tests covering the remaining `NOT RUN` cases in [`TEST_CASES.md`](../engineering/TEST_CASES.md).
4. Complete formal legal review of POPIA Information Officer registration, Data Processing Agreements, and Terms of Service prior to external customer onboarding.
5. Resolve `DEC-010` (Solana Rust framework) only when entering Phase 4.
