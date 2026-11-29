# RELAY — Architecture & Product Decisions Log

> **Document Status:** Living Authoritative Log (`CONFIRMED` Governance Process)  
> **Last Updated:** 2026-11-29  
> **Owner:** Principal Software Architect & Product Lead  
> **Governance Rule:** AI coding agents may propose options, but **only authorized human decision-makers** may promote an `UNRESOLVED` or `PROPOSED` decision to `CONFIRMED`. Never delete superseded decisions; mark them `DEPRECATED`.

---

## Decision Status Summary

| ID | Decision Title | Status | Blocking Phase |
| :--- | :--- | :--- | :--- |
| `DEC-001` | Product Identity, Digital-First Scope & Core Fault-Tolerance Mission | `CONFIRMED` | All |
| `DEC-002` | Strict Separation of AI Planning vs. Execution (Mandatory Human Plan Approval) | `CONFIRMED` | Phase 2 |
| `DEC-003` | Off-Chain Execution First & Selective Solana Usage | `CONFIRMED` | Phase 1 / 4 |
| `DEC-004` | Initial Backend Architecture Style: Modular Monolith + Background Workers | `CONFIRMED` | Phase 0 / 1 |
| `DEC-005` | Primary Relational Database Engine: Supabase PostgreSQL 17 | `CONFIRMED` | Phase 0 / 1 |
| `DEC-006` | Frontend Web & PWA Framework: Next.js 16 + React 19 + TypeScript + Tailwind v4 + GSAP | `CONFIRMED` | Phase 0 / 2 |
| `DEC-007` | Backend Language & Runtime: Rust (`Axum` + `Tokio`) + Next.js SSR BFF | `CONFIRMED` | Phase 0 / 1 |
| `DEC-008` | Authentication Provider & Session Architecture: Supabase Auth (`@supabase/ssr`) | `CONFIRMED` | Phase 0 / 1 |
| `DEC-009` | Job Queue & Event Infrastructure: PostgreSQL Transactional Outbox (`SKIP LOCKED`) | `CONFIRMED` | Phase 0 / 1 |
| `DEC-010` | Solana Program Framework: Anchor (Rust) Coordination Program (`v1`) | `CONFIRMED` | Stage 2–4 |
| `DEC-011` | AI Model Provider: Provider-Agnostic Adapter (Gemini/OpenAI/Anthropic + Local Fallback) | `CONFIRMED` | Phase 2 / 3 |
| `DEC-012` | File / Object Storage & Cloud Hosting: Supabase Storage & Managed Cloud | `CONFIRMED` | Phase 0 / 1 |
| `DEC-013` | Secrets Management & Envelope Encryption: AES-256-GCM Envelope (KMS-Upgradeable) | `CONFIRMED` | Phase 0 / 1 |
| `DEC-014` | Execution Reliability Semantics (Leases, Fencing Tokens, Idempotency) | `CONFIRMED` | Phase 1 |
| `DEC-015` | Conservative Offline PWA Scope & Honesty Boundary | `CONFIRMED` | Phase 2 |
| `DEC-016` | POPIA/GDPR Erasure Compatibility with Immutable Audit Logs | `CONFIRMED` | Phase 1 / 3 |

---

## Confirmed Decisions (`CONFIRMED`)

### `DEC-001` — Product Identity, Digital-First Scope & Core Mission
- **Status:** `CONFIRMED` (2026-11-28)
- **Decision:** RELAY (*"Work that keeps moving"*) is a fault-tolerant Digital Workflow Execution Platform launched initially as a responsive Website + PWA targeting digital workflows (people, APIs, apps, AI agents). Physical-world workflows are explicitly deferred out of MVP.

### `DEC-002` — Planning vs. Execution Separation & Mandatory Human Approval Gate
- **Status:** `CONFIRMED` (2026-11-28)
- **Decision:** The AI Planner outputs structured proposals in `DRAFT` state only and holds zero authority to activate workflows, bypass validation, or execute tasks. Every AI-generated workflow requires explicit authenticated human review and approval before entering `ACTIVE`. Enforced at both API authorization and database `CHECK` constraint levels.

### `DEC-003` — Off-Chain Execution First & Selective Solana Usage
- **Status:** `CONFIRMED` (2026-11-28)
- **Decision:** Ordinary workflow orchestration, scheduling, execution, onboarding, and sensitive payloads remain 100% off-chain with zero forced wallet connection. Solana (custom Rust program, Devnet first) is strictly opt-in in Phase 4 for verifiable commitments/escrow with **zero PII or secrets on-chain**.

### `DEC-004` — Modular Monolith + Stateless Background Workers
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** Modular Monolith with strict domain module boundaries sharing a single ACID PostgreSQL database for atomic state-machine transitions, leases, idempotency keys, and transactional outbox publishing.

### `DEC-005` — Primary Relational Database Engine: Supabase PostgreSQL
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **Supabase PostgreSQL (v17)** leveraging ACID transactions, `SELECT ... FOR UPDATE SKIP LOCKED`, partial unique indexes for active leases, `JSONB`, and database-enforced Row-Level Security (RLS) on every exposed table.

### `DEC-006` — Frontend Web & PWA Framework
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **Next.js 16 (App Router, React 19, TypeScript) + Tailwind CSS v4 + GSAP (`gsap` + `@gsap/react` + `ScrollTrigger`)** in the full-screen Cinematic Obsidian (`#000000`) & Liquid-Glass Monochrome design system (`Inter`, `Barlow`, `Instrument Serif`, `Dirtyline`, `JetBrains Mono`) with zero standalone center cards and mobile-first PWA ergonomics.

### `DEC-007` — Backend Runtime & Programming Language
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **Rust (`Axum` + `Tokio` + `sqlx`)** modular monolith backend in `backend/` paired with Next.js App Router `/api/v1` SSR BFF proxy/adapter layer for immediate browser/PWA integration and full TypeScript Vitest invariant verification.

### `DEC-008` — Authentication Strategy & Identity Provider
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **Supabase Auth (`@supabase/ssr`)** with `HttpOnly` cookie session management in Next.js middleware, server-side `getUser()` validation, and JWT verification in the Rust Axum backend. Authorization derives strictly from server-side `memberships` (never client-editable `user_metadata`).

### `DEC-009` — Job Queue & Event Infrastructure
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **PostgreSQL Transactional Outbox & DB-Backed Queue (`SELECT ... FOR UPDATE SKIP LOCKED`)** inside Supabase PostgreSQL so state transitions and dispatch jobs commit atomically.

### `DEC-011` — AI Model Provider & Structured-Output Strategy
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **Provider-Agnostic AI Adapter** supporting Google Gemini, OpenAI, and Anthropic structured JSON outputs with an automatic deterministic local planner fallback when no paid provider key is configured, ensuring zero-friction local/staging development while honoring `DEC-002` (draft-only proposals).

### `DEC-012` — File / Object Storage & Cloud Hosting Strategy
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **Supabase Storage** (private workspace-scoped buckets with RLS and signed upload/download URLs) paired with managed Supabase Postgres hosting.

### `DEC-013` — Secrets Management & Envelope Encryption
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** **AES-256-GCM Envelope Encryption** (per-secret random DEK + unique 96-bit IV + authenticated tag + key version metadata, KMS-upgradeable) storing only ciphertext and masked hints (`...xxxx`) in `credentials_metadata`.

### `DEC-014` — Execution Reliability Semantics (Leases, Fencing Tokens, Idempotency)
- **Status:** `CONFIRMED` (2026-11-29 — Approved for Phase 1 implementation)
- **Decision:** Relational transactional outbox, `SELECT ... FOR UPDATE SKIP LOCKED` atomic task claims, bounded leases, monotonically increasing `fencing_token`s, optimistic locking (`version`), mandatory `Idempotency-Key`s, and explicit `side_effect_class` (`NONE` / `IDEMPOTENT_EXTERNAL` / `NON_IDEMPOTENT_EXTERNAL`) strictly blocking automatic retry on ambiguous non-idempotent timeouts (`INV-009`).

### `DEC-015` — Narrow, Honest Offline PWA Scope
- **Status:** `CONFIRMED` (2026-11-29 — Approved for Phase 2 PWA implementation)
- **Decision:** Offline support covers app-shell boot, read-only viewing of previously synced non-sensitive summaries, and local workflow draft authoring in IndexedDB. Authoritative mutations (workflow activation, task claiming, human approvals, credential updates) strictly require live server connectivity. Sync triggers on `online`, `visibilitychange`, and explicit user click.

### `DEC-016` — Pseudonymized Indirect Actor IDs for Immutable Audit Compatibility
- **Status:** `CONFIRMED` (2026-11-29 — Approved for Phase 1 schema)
- **Decision:** Store opaque `actor_id` UUIDs (never duplicated raw email/name) in append-only `audit_logs`, enabling POPIA/GDPR PII scrubbing on `users` without deleting compliance audit records.

---

### `DEC-010` — Solana Program Framework & Approved v1 Coordination Model
- **Status:** `CONFIRMED` (2026-11-29 — Approved by project owner)
- **Decision:** Use **Anchor (Rust)** under `programs/relay-coordination/` implementing the v1 verifiable coordination & permission protocol (`WorkflowAccount`, `ExecutorPermission`, `ExecutionAttestation`, 5-state `WorkflowStatus`, 2-state `ExecutionOutcome`, domain-separated SHA-256 `RELAY:{WORKFLOW,TASK,RESULT,EVIDENCE}:V1`, and 6 instructions: `create_workflow`, `update_workflow_definition`, `authorize_executor`, `set_executor_active`, `set_workflow_status`, `record_execution`). Kept strictly opt-in ("Verifiable Mode") per `DEC-003`. SPL escrow vaults (`TaskEscrowRecord`/`EscrowVault`) remain deferred to a separate `v2` program.
