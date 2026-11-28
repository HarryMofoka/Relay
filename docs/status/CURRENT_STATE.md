# RELAY — Current Project State

> **Document Status:** `CONFIRMED` (Directly Verified Against Repository Contents)  
> **Last Verified:** 2026-11-28  
> **Owner:** Principal Architecture & Maintainers  
> **Anti-Hallucination Notice:** This file is the **single factual ledger of what actually exists in the repository right now**. AI coding agents MUST read this before proposing work and MUST update it whenever code, tests, migrations, or deployments change.

---

## 1. Repository Fact Sheet (`CONFIRMED`)

| Dimension | Verified State | Evidence Status |
| :--- | :--- | :--- |
| **Product & Architecture Documentation Foundation** | 32 structured Markdown documents established across `docs/`, `.ai/`, and repository root | `IMPLEMENTED` (Docs Only) |
| **Version Control (`.git`)** | Not initialized in workspace during discovery | `CONFIRMED` |
| **Backend Control Plane & Workflow Engine** | No source files exist | `NOT IMPLEMENTED` |
| **Database Schema & Migrations** | Logical schema specified in `DATABASE_SCHEMA.md`; zero migrations or DB instances exist | `NOT IMPLEMENTED` |
| **Web Application & PWA Client** | Next.js 16 + Tailwind v4 + GSAP public landing site, interactive dashboard preview, Failure Recovery DAG Simulator, Architecture Journey, Developer SDK Showcase, FAQ, Master Footer, and `manifest.webmanifest` built in `src/`; authenticated app views & Service Worker not yet built | `IMPLEMENTED` (Public Landing + Interactive Previews) / `NOT IMPLEMENTED` (Authenticated App & SW) |
| **AI Planner & Agent Orchestrator** | Specifications completed; zero LLM adapters or agent runtimes exist | `NOT IMPLEMENTED` |
| **Solana Custom Rust Program** | Conceptual spec completed; zero Rust crates, Program IDs, or Devnet/Mainnet deployments exist | `NOT IMPLEMENTED` |
| **CI/CD & Infrastructure-as-Code** | Pipeline and environment topology specified; zero workflows or IaC files exist | `NOT IMPLEMENTED` |
| **Automated / Manual Test Execution** | 83 test cases cataloged in `TEST_CASES.md`; `0` executed, `0` automated | `NOT RUN` |

---

## 2. Implemented Capabilities vs. Planned Capabilities

### Currently Present (`IMPLEMENTED` — Documentation Only)
- Product vision, requirements (`REQ-*`), 20 use cases (`UC-001`–`UC-020`), user journeys, and business strategy (`docs/product/*`).
- System architecture, workflow engine state machines, AI orchestration, logical DB schema, proposed API contracts, PWA architecture, data flow, and Solana program spec (`docs/architecture/*`).
- Threat model (`70` threats), failure modes register (`64` failure modes), and POPIA/GDPR privacy governance (`docs/security/*`).
- Testing strategy, 83 test cases, observability, performance targets, deployment architecture, phased roadmap, and documentation governance (`docs/engineering/*`).
- Semantic design system and 14-screen UX/accessibility specification (`docs/design/*`).
- Decisions log (`DEC-001`–`DEC-016`), AI rules, `AGENTS.md`, task specification template, `CHANGELOG.md`, and `README.md`.

### Not Yet Built (`PROPOSED` / `UNRESOLVED`)
- Every runtime application component across Phases 0–5 in [`DEVELOPMENT_ROADMAP.md`](../engineering/DEVELOPMENT_ROADMAP.md).

---

## 3. Immediate Blocking Actions Before Writing Application Code

Before Phase 1 implementation may begin, project owners must:
1. Review and approve/resolve the Phase 0 technical decisions in [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md):
   - `DEC-004` (Confirm Modular Monolith)
   - `DEC-005` (Database Engine — PostgreSQL recommended)
   - `DEC-006` (Frontend Web/PWA Framework)
   - `DEC-007` (Backend Runtime/Language)
   - `DEC-008` (Authentication Provider/Strategy)
   - `DEC-009` (Transactional Outbox / Queue)
   - `DEC-011` (LLM Provider Adapter)
   - `DEC-012` (Cloud Hosting & Object Storage)
   - `DEC-013` (Secrets / KMS Provider)
2. Initialize Git version control with secret-scanning hooks and branch protection.
3. Prepare a formal Phase 0 bootstrap task specification using [`TASK_SPECIFICATION_TEMPLATE.md`](../tasks/TASK_SPECIFICATION_TEMPLATE.md).

---

## 4. Known Unresolved Gaps & Risks Requiring Attention

- Visual brand palette, typography licensing, and logo assets remain `UNRESOLVED` in [`DESIGN_SYSTEM.md`](../design/DESIGN_SYSTEM.md).
- Formal legal review of POPIA Information Officer registration, Data Processing Agreements, and Terms of Service is required prior to external customer onboarding.
- Solana program framework (`DEC-010`) remains `UNRESOLVED` (intentionally non-blocking until Phase 4).
