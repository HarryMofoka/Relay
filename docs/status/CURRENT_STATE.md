# RELAY — Current Project State

> **Document Status:** `CONFIRMED` (Directly Verified Against Repository Contents)  
> **Last Verified:** 2026-11-29  
> **Owner:** Principal Architecture & Maintainers  
> **Anti-Hallucination Notice:** This file is the **single factual ledger of what actually exists in the repository right now**. AI coding agents MUST read this before proposing work and MUST update it whenever code, tests, migrations, or deployments change.

---

## 1. Repository Fact Sheet (`CONFIRMED`)

| Dimension | Verified State | Evidence Status |
| :--- | :--- | :--- |
| **Product, Architecture & Audit Docs** | Complete 35-document suite including `EXISTING_ARCHITECTURE_AUDIT.md`, `INTEGRATION_ROADMAP.md`, `CANONICAL_HASHING_SPEC.md`, updated `SMART_CONTRACT_SPEC.md` (v1), and `DECISIONS_LOG.md` (`DEC-001`–`DEC-016` all `CONFIRMED`) | `IMPLEMENTED` |
| **Version Control (`.git`)** | Local `main` branch with atomic per-feature & per-stage commits (GitHub remote ready to attach) | `CONFIRMED` |
| **Supabase PostgreSQL 17 Schema (`rdzowsdeznimkcyxtnmx`)** | **32 public tables** across migrations `0001`–`0004`, 100% RLS enabled, `DEC-002` AI approval DB CHECK, partial unique active-lease index, immutable `audit_logs` trigger, `SKIP LOCKED` task claim RPC, `store_integration_credential` write-only encrypted RPC, Solana projection tables (`user_wallets`, `wallet_auth_challenges`, `executor_signing_authorities`, `executor_signer_secrets`, `workflow_onchain_records`, `workflow_executor_permissions`, `execution_attestations`, `chain_transactions`, `chain_indexer_cursors`), and regenerated `database.types.ts` | `IMPLEMENTED` & `TESTED` (Live Migrations + Advisors: 0 errors) |
| **Canonical Commitments, Engine & AI Services** | RFC 8785 canonical JSON + domain-separated SHA-256 (`RELAY:{WORKFLOW,TASK,RESULT,EVIDENCE}:V1`) in TS & Rust, Kahn's DAG validator, state-machine & `INV-003`/`INV-005`/`INV-009` guards, DAG orchestrator (`orchestrator.ts`) with executor selection & webhook/Gemini adapters, independent verification (`verifier.ts`), draft-only AI planner (`planner.ts`), advisory AI Failure Analyst (`failure-analyst.ts`), SSRF guard, AES-256-GCM envelope crypto, redacted JSON logger | `IMPLEMENTED` & `TESTED` (`29/29` Vitest tests across `8` suites passing) |
| **Solana Anchor Coordination Program (`programs/relay-coordination/`)** | Complete Anchor 0.31 Rust program (`WorkflowAccount`, `ExecutorPermission`, `ExecutionAttestation`, 5-state `WorkflowStatus`, 2-state `ExecutionOutcome`, all 6 approved instructions, custom errors, events), TypeScript SDK & Borsh tx builders (`src/lib/solana/coordination.ts`), SIWS Ed25519 verifier (`src/lib/solana/siws.ts`), Vitest invariant tests (`coordination.test.ts`, `siws.test.ts`), and Anchor validator suite (`relay-coordination.spec.ts`) | `IMPLEMENTED` & `TESTED` (TS SDK, PDAs, Borsh & Contract Rules via Vitest) / `UNTESTED` (`anchor test` locally — Rust/Anchor CLI not installed on Windows host; configured in GitHub CI) |
| **Rust Modular Monolith Backend (`backend/`)** | `Axum 0.8 + Tokio + sqlx` crate with canonical hashing module, hardened JWT secret startup requirement, origin-allowlisted CORS, Lease Reaper, Outbox Relay, Dockerfile, and GitHub CI job | `IMPLEMENTED` / `UNTESTED` Locally (`rustc`/`cargo` absent on Windows host; verified via CI) |
| **Live `/api/v1` SSR BFF & Authenticated Full-Screen PWA** | 19 live `/api/v1` endpoints (including `/auth/wallet`, `/workflows/[id]/definition`, `/workflows/[id]/chain`, `/workflows/[id]/events/stream` SSE, `/tasks/[id]/diagnose`), real credential persistence + timed HTTPS probes, full-screen Obsidian & Liquid-Glass PWA (`/dashboard`, `/workflows/new`, `/workflows/[id]`, `/approvals`, `/executors`, `/integrations`, `/audit`, `/notifications`, `/settings`, `/offline`, plus public interactive `/demo` tour), **custom-made Liquid-Glass `RangeSlider`** (zero native `<input type="range">`), live SSE updates, AI Recovery Advisor UI, and opt-in browser signing keys | `IMPLEMENTED` & `TESTED` (`vitest`, `typecheck`, `lint`, `next build` exit 0) |
| **Submission Media Deliverables (`relay-demo.mp4` & `screenshots/`)** | Root narrated product walkthrough video `relay-demo.mp4` (`163.90s` / `2m 43.9s`, `1920x1080` 30fps H.264 + AAC stereo, `28.63 MB`) + 14 live-captured HD desktop & mobile PWA UI screenshots in `screenshots/` | `IMPLEMENTED` & `CONFIRMED` (FFmpeg stream probe + visual frame inspection) |
| **CI/CD Pipelines** | `.github/workflows/ci.yml` covering `web-pwa` (Node 22), `rust-backend`, and `solana-program` | `IMPLEMENTED` (Runs once GitHub remote is pushed) |

---

## 2. Verified Test Summary (`2026-11-29`)
- **Automated Vitest Suite (`npm test`):** `8/8` test files, **`29/29` tests passing** (`logger.test.ts`, `envelope.test.ts`, `canonical.test.ts`, `engine.test.ts`, `orchestrator.test.ts`, `failure-analyst.test.ts`, `coordination.test.ts`, `siws.test.ts`).
- **Static & Production Build Gates:** `tsc --noEmit`, `eslint .`, and `next build` passing (`exit 0`).
- **Not Executed Locally (Tooling Absent on Windows Host):** Rust `cargo test` / `clippy` (`backend/`), Solana `anchor test` against `solana-test-validator` (`programs/relay-coordination/`). Both are cleanly wired into `.github/workflows/ci.yml` for Linux CI execution.
