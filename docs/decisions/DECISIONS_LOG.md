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
| `DEC-004` | Initial Backend Architecture Style: Modular Monolith + Background Workers | `PROPOSED` | Phase 0 / 1 |
| `DEC-005` | Primary Relational Database Engine Selection | `UNRESOLVED` | Phase 0 / 1 |
| `DEC-006` | Frontend Web & PWA Framework Selection (Next.js + React + TypeScript + Tailwind CSS + GSAP) | `CONFIRMED` | Phase 0 / 2 |
| `DEC-007` | Backend Language & Runtime Selection | `UNRESOLVED` | Phase 0 / 1 |
| `DEC-008` | Authentication Provider & Session Architecture | `UNRESOLVED` | Phase 0 / 1 |
| `DEC-009` | Job Queue & Event Infrastructure Strategy | `UNRESOLVED` | Phase 0 / 1 |
| `DEC-010` | Solana Program Framework (Anchor vs. Native Rust) | `UNRESOLVED` | Phase 4 |
| `DEC-011` | AI Model Provider & Structured-Output Strategy | `UNRESOLVED` | Phase 2 / 3 |
| `DEC-012` | File / Object Storage & Cloud Hosting Region Strategy | `UNRESOLVED` | Phase 0 / 1 |
| `DEC-013` | Secrets Management & KMS Envelope Encryption Provider | `UNRESOLVED` | Phase 0 / 1 |
| `DEC-014` | Execution Reliability Semantics (Leases, Fencing Tokens, Idempotency) | `PROPOSED` | Phase 1 |
| `DEC-015` | Conservative Offline PWA Scope & Honesty Boundary | `PROPOSED` | Phase 2 |
| `DEC-016` | POPIA/GDPR Erasure Compatibility with Immutable Audit Logs | `PROPOSED` | Phase 1 / 3 |

---

## Confirmed Foundational Decisions (`CONFIRMED`)

### `DEC-001` — Product Identity, Digital-First Scope & Core Mission
- **Status:** `CONFIRMED` (2026-11-28)
- **Decision:** RELAY (*"Work that keeps moving"*) is a fault-tolerant Digital Workflow Execution Protocol launched initially as a responsive Website + PWA targeting digital workflows (people, APIs, apps, AI agents). Physical-world workflows are explicitly deferred out of MVP.
- **Rationale:** Establishes clear focus on execution reliability and partial-failure recovery rather than generic project management, chatbots, or premature physical logistics.

### `DEC-002` — Planning vs. Execution Separation & Mandatory Human Approval Gate
- **Status:** `CONFIRMED` (2026-11-28)
- **Decision:** The AI Planner outputs structured proposals in `DRAFT` state only and holds zero authority to activate workflows, bypass validation, or execute tasks. Every AI-generated workflow requires explicit authenticated human review and approval before entering `ACTIVE`.
- **Rationale:** Mitigates hallucinated steps, indirect prompt injection, and unsafe external side effects. Enforced at both API authorization and database `CHECK` constraint levels.

### `DEC-003` — Off-Chain Execution First & Selective Solana Usage
- **Status:** `CONFIRMED` (2026-11-28)
- **Decision:** Ordinary workflow orchestration, scheduling, execution, onboarding, and sensitive payloads remain 100% off-chain with zero forced wallet connection. Solana (custom Rust program, Devnet first) is used strictly for opt-in cryptographic workflow/verification commitments, conditional escrow, settlement, and verifiable audit references, with **zero PII or secrets on-chain**.
- **Rationale:** Avoids latency, fee friction, privacy violations, and poor UX while preserving genuine cryptographic trust where cross-party settlement or verifiable commitments are justified.

---

## Proposed Architectural Patterns Awaiting Sign-Off (`PROPOSED`)

### `DEC-004` — Modular Monolith + Stateless Background Workers (Initial Architecture)
- **Status:** `PROPOSED` (Awaiting Engineering Sign-Off before Phase 0)
- **Options Considered:** (A) Modular Monolith (API Server + Worker Runtime sharing one ACID DB), (B) Microservices per logical domain.
- **Recommendation:** **Option A (Modular Monolith)** with strict internal module boundaries.
- **Trade-Offs:** Guarantees atomic ACID transactions across state machine, leases, idempotency, and outbox without distributed saga overhead; trades independent per-module deployability initially (easily extracted later only when telemetry justifies it).

### `DEC-014` — At-Least-Once + Effectively-Once Internal Processing with Fencing Tokens
- **Status:** `PROPOSED`
- **Decision Proposal:** Use relational transactional outbox, `SELECT ... FOR UPDATE SKIP LOCKED` atomic claims, bounded execution leases, monotonically increasing `fencing_token`s, optimistic locking, mandatory `Idempotency-Key`s, and explicit `side_effect_class` (`NONE` / `IDEMPOTENT_EXTERNAL` / `NON_IDEMPOTENT_EXTERNAL`). Strictly forbid automatic retries after ambiguous timeouts on `NON_IDEMPOTENT_EXTERNAL` tasks.
- **Trade-Offs:** Honestly acknowledges impossibility of true exactly-once across arbitrary external APIs while guaranteeing strong internal consistency and preventing duplicate irreversible writes.

### `DEC-015` — Narrow, Honest Offline PWA Scope
- **Status:** `PROPOSED`
- **Decision Proposal:** Offline support covers app-shell boot, read-only viewing of previously synced non-sensitive summaries, and local workflow draft authoring in IndexedDB. Authoritative mutations (workflow activation, task claiming, human approvals, credential updates, Solana settlements) require live server connectivity. Sync triggers on `online` and foreground resume (`visibilitychange`) rather than relying on `SyncManager` (unsupported in Safari/Firefox).
- **Trade-Offs:** Eliminates dangerous split-brain approvals and Safari incompatibility at the cost of requiring connectivity for authoritative governance actions.

### `DEC-016` — Pseudonymized Indirect Actor IDs + Crypto-Shredding for Audit Compatibility
- **Status:** `PROPOSED`
- **Decision Proposal:** Store opaque `actor_id` references (never duplicated raw email/name) in append-only `audit_logs`. Fulfill POPIA Sections 14 & 24 / GDPR Article 17 deletion requests by irreversibly scrubbing `users` PII and destroying user-specific encryption keys while keeping audit trails intact under POPIA Section 14(1)/(6) proof exceptions.
- **Trade-Offs:** Preserves tamper-evident compliance trails and legal accountability while complying with irreversible de-identification requirements.

---

## Unresolved Technical Stack Decisions (`UNRESOLVED` — Blocking Implementation)

### `DEC-005` — Primary Relational Database Engine
- **Status:** `UNRESOLVED` (Blocks Phase 0/1)
- **Options:**
  1. **PostgreSQL (`Recommended`):** Mature ACID transactions, `SELECT ... FOR UPDATE SKIP LOCKED`, partial unique indexes, `JSONB`, Row-Level Security (RLS), `CREATE INDEX CONCURRENTLY`, broad managed hosting (including South Africa / EU regions).
  2. **MySQL 8+:** Solid ACID and `SKIP LOCKED`, but lacks partial unique indexes (needed for active-lease uniqueness) and native RLS.
- **Decision Needed:** Approve PostgreSQL (and managed hosting target) prior to authoring migrations.

### `DEC-006` — Frontend Web & PWA Framework
- **Status:** `CONFIRMED` (2026-11-29 — Approved by user requests to build the RELAY Next.js app with GSAP animations and convert `relay-hero.html` into the unified obsidian & molten-ember React landing experience)
- **Decision:** **Next.js 16 (App Router, React 19, TypeScript) + Tailwind CSS v4 + Web Animations API + GSAP (`gsap` + `@gsap/react` + `ScrollTrigger`)** using `Anta`, `Plus Jakarta Sans`, and `JetBrains Mono` typography and the Obsidian (`#000000`) + Molten Solar Ember (`#FF9646`, `#DC6E28`, `#FAD53E`) visual system with a strictly non-blockchain enterprise presentation.
- **Note:** Future authenticated app/PWA Service Worker caching will remain strictly isolated from private API/RSC payloads per [`PWA_ARCHITECTURE.md`](../architecture/PWA_ARCHITECTURE.md).

### `DEC-007` — Backend Runtime & Programming Language
- **Status:** `UNRESOLVED` (Blocks Phase 0/1)
- **Options:**
  1. **TypeScript (Node.js / Fastify or NestJS) (`Recommended for fastest MVP velocity`):** Shares Zod/JSON-Schema types directly with frontend PWA, mature AI SDKs and Solana JS/TS clients; requires discipline on CPU-heavy parsing & memory limits.
  2. **Rust (Axum / Tokio):** High throughput, low memory, shares Rust language/tooling with Solana program; slower early product iteration and smaller SaaS OAuth ecosystem.
  3. **Go:** Excellent worker concurrency and simple binary deploys; separate type definitions from TypeScript frontend.
- **Decision Needed:** Approve primary backend language/framework.

### `DEC-008` — Authentication Strategy & Identity Provider
- **Status:** `UNRESOLVED` (Blocks Phase 0/1)
- **Options:**
  1. **Self-Hosted Session Auth (Argon2id + Passkeys/WebAuthn + OIDC Social + `HttpOnly` DB Sessions) (`Recommended for full control & zero vendor lock-in`):** Clean server-side session revocation, full POPIA data control, straightforward cookie/CSRF posture.
  2. **Managed Auth Provider (Auth0 / Clerk / Supabase Auth):** Faster MFA/SSO setup, but introduces external subprocessor dependency, per-MAU pricing, and token/session synchronization considerations.
- **Decision Needed:** Choose managed vs. self-hosted auth and supported initial login methods (Email+Password, Magic Link, Passkeys, OAuth).

### `DEC-009` — Job Queue & Event Infrastructure
- **Status:** `UNRESOLVED` (Blocks Phase 0/1)
- **Options:**
  1. **Relational Transactional Outbox / DB-Backed Queue (e.g., PostgreSQL `SKIP LOCKED` / Graphile Worker / pg-boss) (`Recommended for MVP`):** Zero extra broker ops, exact transactional atomicity with workflow state, supports hundreds of tasks/sec.
  2. **Redis + BullMQ (fed by DB Outbox):** Lower dispatch latency for massive burst traffic; adds Redis HA operational surface early.
- **Decision Needed:** Approve DB-backed queue for Phase 1–2 with documented evolution trigger (`PERFORMANCE_AND_SCALABILITY.md`).

### `DEC-010` — Solana Program Development Framework
- **Status:** `UNRESOLVED` (Blocks Phase 4 only — does NOT block MVP!)
- **Options:**
  1. **Anchor (Rust) (`Recommended for auditability & safety macros`):** Built-in 8-byte discriminators, declarative signer/owner/PDA/mint checks, IDL tooling; slightly larger CU/binary footprint.
  2. **Native Rust (`solana-program` / `pinocchio`):** Minimal binary and compute overhead; higher manual validation boilerplate and audit scrutiny.
- **Decision Needed:** Approve framework prior to Phase 4 Solana implementation.

### `DEC-011` — AI Model Provider & Hosting Strategy
- **Status:** `UNRESOLVED` (Blocks Phase 2 AI Planning)
- **Options:** Provider-agnostic adapter supporting structured JSON outputs across primary + fallback enterprise APIs (e.g., Gemini / OpenAI / Anthropic) with zero-data-retention / no-training DPA terms.
- **Decision Needed:** Select initial primary + fallback LLM providers and confirm enterprise privacy/DPA agreements.

### `DEC-012` — Cloud Hosting, Object Storage & Data Residency
- **Status:** `UNRESOLVED` (Blocks Phase 0/1)
- **Options:** AWS (`af-south-1` Cape Town / `eu-west-1`), GCP, Cloudflare R2 + container host, or managed PaaS with S3-compatible storage.
- **Decision Needed:** Select initial hosting region (considering South African POPIA + global latency) and S3-compatible object storage provider.

### `DEC-013` — Secrets Manager & KMS Provider
- **Status:** `UNRESOLVED` (Blocks Phase 0/1)
- **Options:** Cloud KMS (AWS KMS / GCP Cloud KMS) with envelope encryption, or HashiCorp Vault / Infisical.
- **Decision Needed:** Select KMS provider aligned with `DEC-012` hosting choice.
