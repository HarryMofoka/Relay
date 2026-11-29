# RELAY — Current Project State

> **Document Status:** `CONFIRMED` (Directly Verified Against Repository Contents)  
> **Last Verified:** 2026-11-29  
> **Owner:** Principal Architecture & Maintainers  
> **Anti-Hallucination Notice:** This file is the **single factual ledger of what actually exists in the repository right now**. AI coding agents MUST read this before proposing work and MUST update it whenever code, tests, migrations, or deployments change.

---

## 1. Repository Fact Sheet (`CONFIRMED`)

| Dimension | Verified State | Evidence Status |
| :--- | :--- | :--- |
| **Product & Architecture Documentation Foundation** | 32 structured Markdown documents established across `docs/`, `.ai/`, and repository root | `IMPLEMENTED` (Docs Only) |
| **Version Control (`.git`)** | Initialized locally on branch `main` (remote not yet configured) | `CONFIRMED` |
| **Backend Control Plane & Workflow Engine** | TypeScript engine core (`src/lib/engine/*`, `src/lib/ai/planner.ts`, `src/lib/security/ssrf.ts`) `IMPLEMENTED` & `TESTED` (`14` Vitest tests passing); Rust (`Axum` + `Tokio` + `sqlx`) modular monolith crate (`backend/`) `IMPLEMENTED` (`UNTESTED` locally — `rustc`/`cargo` not installed on this Windows machine) | `IMPLEMENTED` & `TESTED` (TS Core) / `UNTESTED` (Rust Crate Locally) |
| **Database Schema & Migrations** | 23 PostgreSQL 17 tables, partial unique active-lease index, `DEC-002` AI approval DB constraint, immutable `audit_logs` trigger, performance-optimized RLS policies, `SKIP LOCKED` task claim RPC, and 7 system capabilities applied to live Supabase project `RELAY` (`rdzowsdeznimkcyxtnmx`, `eu-west-1`) & versioned in `supabase/migrations/` | `IMPLEMENTED` & `TESTED` (Live Migrations + Advisors) |
| **Web Application & PWA Client** | Next.js 16.4.6 + Tailwind CSS v4 + GSAP public landing site (`/`) + full-screen Sign Up & 3-step onboarding flow (`/signup`) + reversed full-screen Sign In page (`/login`) in Cinematic Obsidian & Liquid-Glass Monochrome (`CinematicHero`, `FluidWorkflowDiagram`, `LiveRecoveryDiagram`, `SafetyFlowDiagrams`, `MinimalFaqAndCta`, monochrome `MasterFooter`, `AuthBackdrop`, `SignupFlow`, `LoginFlow`), `manifest.webmanifest`, and `icon.svg` — verified via `typecheck`, `lint`, and `build` (`exit 0`); backend auth/API integration & Service Worker not yet built | `IMPLEMENTED` (Landing, Diagrams & Auth UI Flows) / `NOT IMPLEMENTED` (Backend Auth, Authenticated App & SW) |
| **AI Planner & Agent Orchestrator** | Specifications completed; zero LLM adapters or agent runtimes exist | `NOT IMPLEMENTED` |
| **Solana Custom Rust Program** | Conceptual spec completed; zero Rust crates, Program IDs, or Devnet/Mainnet deployments exist | `NOT IMPLEMENTED` |
| **CI/CD & Infrastructure-as-Code** | GitHub Actions workflow `.github/workflows/ci.yml` (Node 22 test/typecheck/lint/build + Rust `cargo test`/`clippy`) and `backend/Dockerfile` added | `IMPLEMENTED` (CI + Containerfile) |
| **Automated / Manual Test Execution** | 83 cataloged test cases in `TEST_CASES.md`; Vitest runner installed (`5` automated unit/security tests passing for redacted logging & AES-256-GCM envelope encryption) | `TESTED` (Phase 0 Security Primitives) / `NOT RUN` (Remaining Phase 1–4 Catalog) |

---

## 2. Implemented Capabilities vs. Planned Capabilities

### Currently Present (`IMPLEMENTED`)
- **Public Marketing & Auth UI Web Application (`src/`, `public/`):** Minimalist cinematic Next.js 16 landing experience (`/` with `CinematicHero` + 4 fluid animated SVG diagrams + `MinimalFaqAndCta` + monochrome `MasterFooter`) plus full-screen split-panel `/signup` (frosted glass left, open video backdrop right, 3-step low-friction onboarding with live flow preview) and reversed `/login` (open video backdrop left, frosted glass right, SSO/Passkey/Password/Magic Link) in pure Obsidian & Liquid-Glass with plain everyday workflow language. Verified with `npm run typecheck`, `npm run lint`, and `npm run build` (`exit 0`).
- **Documentation Foundation (`docs/`, `.ai/`, root):**
  - Product vision, requirements (`REQ-*`), 20 use cases (`UC-001`–`UC-020`), user journeys, and business strategy (`docs/product/*`).
  - System architecture, workflow engine state machines, AI orchestration, logical DB schema, proposed API contracts, PWA architecture, data flow, and Solana program spec (`docs/architecture/*`).
  - Threat model (`70` threats), failure modes register (`64` failure modes), and POPIA/GDPR privacy governance (`docs/security/*`).
  - Testing strategy, 83 test cases, observability, performance targets, deployment architecture, phased roadmap, and documentation governance (`docs/engineering/*`).
  - Public visual design identity + semantic console design system and 14-screen UX/accessibility specification (`docs/design/*`).
  - Decisions log (`DEC-001`–`DEC-016`), AI rules, `AGENTS.md`, task specification template, `CHANGELOG.md`, and `README.md`.

### Not Yet Built (`PROPOSED` / `UNRESOLVED`)
- Backend control plane, database migrations, authentication, AI orchestrator, authenticated PWA workspace views/Service Worker, CI/CD pipelines, and selective Solana program across Phases 0–5 in [`DEVELOPMENT_ROADMAP.md`](../engineering/DEVELOPMENT_ROADMAP.md).

---

## 3. Immediate Blocking Actions Before Writing Backend / Runtime Application Code

Before Phase 1 backend implementation may begin, project owners must:
1. Review and approve/resolve the remaining Phase 0 technical decisions in [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md) (`DEC-006` Frontend Web/PWA is already `CONFIRMED`):
   - `DEC-004` (Confirm Modular Monolith)
   - `DEC-005` (Database Engine — PostgreSQL recommended)
   - `DEC-007` (Backend Runtime/Language)
   - `DEC-008` (Authentication Provider/Strategy)
   - `DEC-009` (Transactional Outbox / Queue)
   - `DEC-011` (LLM Provider Adapter)
   - `DEC-012` (Cloud Hosting & Object Storage)
   - `DEC-013` (Secrets / KMS Provider)
2. Attach remote Git origin (GitHub) with secret-scanning hooks and branch protection (local `main` branch is already initialized).
3. Prepare a formal Phase 1 task specification using [`TASK_SPECIFICATION_TEMPLATE.md`](../tasks/TASK_SPECIFICATION_TEMPLATE.md).

---

## 4. Known Unresolved Gaps & Risks Requiring Attention

- Authenticated console dual-theme tokens remain `PROPOSED` in [`DESIGN_SYSTEM.md`](../design/DESIGN_SYSTEM.md) (public website Cinematic Obsidian & Liquid-Glass palette, `Inter`/`Instrument Serif`/`Barlow`/`Dirtyline`/`JetBrains Mono` typography, and `public/icon.svg` mark are `CONFIRMED`).
- Formal legal review of POPIA Information Officer registration, Data Processing Agreements, and Terms of Service is required prior to external customer onboarding.
- Solana program framework (`DEC-010`) remains `UNRESOLVED` (intentionally non-blocking until Phase 4).
