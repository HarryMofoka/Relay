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
| **Backend Control Plane & Workflow Engine** | No source files exist | `NOT IMPLEMENTED` |
| **Database Schema & Migrations** | Logical schema specified in `DATABASE_SCHEMA.md`; zero migrations or DB instances exist | `NOT IMPLEMENTED` |
| **Web Application & PWA Client** | Next.js 16.4.6 + Tailwind CSS v4 + Web Animations API + GSAP public landing site in unified Obsidian & Molten Solar Ember theme (`SolarHero`, `LogoMarqueeStrip`, `WorkspacePreviewSection`, `BentoSection`, `FailureRecoverySimulator`, `ArchitectureJourney`, `CoreCapabilitiesSection`, `DeveloperShowcaseSection`, `FaqAndCtaSection`, `MasterFooter`), `manifest.webmanifest`, `icon.svg`, and standalone `relay-hero.html` — verified via `typecheck`, `lint`, and `build` (`exit 0`); authenticated app views & Service Worker not yet built | `IMPLEMENTED` (Public Landing + Interactive Previews) / `NOT IMPLEMENTED` (Authenticated App & SW) |
| **AI Planner & Agent Orchestrator** | Specifications completed; zero LLM adapters or agent runtimes exist | `NOT IMPLEMENTED` |
| **Solana Custom Rust Program** | Conceptual spec completed; zero Rust crates, Program IDs, or Devnet/Mainnet deployments exist | `NOT IMPLEMENTED` |
| **CI/CD & Infrastructure-as-Code** | Pipeline and environment topology specified; zero workflows or IaC files exist | `NOT IMPLEMENTED` |
| **Automated / Manual Test Execution** | 83 test cases cataloged in `TEST_CASES.md`; `0` executed, `0` automated | `NOT RUN` |

---

## 2. Implemented Capabilities vs. Planned Capabilities

### Currently Present (`IMPLEMENTED`)
- **Public Marketing Web Application (`src/`, `public/`, `relay-hero.html`):** Complete 10-section Next.js 16 landing experience (`SolarHero` converted from `relay-hero.html` + interactive Control Plane preview, Bento capability grid, live 5-node Failure Recovery Simulator, scroll-scrubbed How It Works journey, kinetic metrics, Developer API & SDK showcase, FAQ, CTA, and Master Footer) in the Obsidian & Molten Solar Ember visual system using plain everyday workflow language (zero blockchain or crypto-sounding terminology). Verified with `npm run typecheck`, `npm run lint`, and `npm run build` (`exit 0`).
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

- Authenticated console dual-theme tokens remain `PROPOSED` in [`DESIGN_SYSTEM.md`](../design/DESIGN_SYSTEM.md) (public website Obsidian & Molten Solar Ember palette, `Anta`/`Plus Jakarta Sans`/`JetBrains Mono` typography, and `public/icon.svg` mark are `CONFIRMED`).
- Formal legal review of POPIA Information Officer registration, Data Processing Agreements, and Terms of Service is required prior to external customer onboarding.
- Solana program framework (`DEC-010`) remains `UNRESOLVED` (intentionally non-blocking until Phase 4).
