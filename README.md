# RELAY

**Work that keeps moving.**

RELAY is a fault-tolerant **Digital Workflow Execution Protocol** delivered initially as a responsive Website and Progressive Web App (PWA). It coordinates human participants, applications, APIs, external services, and bounded AI agents to complete complex digital outcomes—engineered around the assumption that failures **will** happen, and designed to keep completed work intact while making failures observable, verifiable, and recoverable.

> **Current Repository Status (`CONFIRMED` — 2026-11-29):**  
> **Documentation Foundation (`32` specs): `COMPLETE` | Public Landing Website (Next.js 16): `IMPLEMENTED` | Backend, Database, Auth & Solana Runtime: `NOT STARTED`**  
> The public RELAY marketing website and interactive workflow previews live in `src/` (run locally with `npm install && npm run dev`). Backend, database migrations, authentication, and Solana runtime remain unbuilt until Phase 0 stack decisions (`DEC-004`, `DEC-005`, `DEC-007`–`DEC-013`) are approved in [`docs/decisions/DECISIONS_LOG.md`](./docs/decisions/DECISIONS_LOG.md). See [`docs/status/CURRENT_STATE.md`](./docs/status/CURRENT_STATE.md).

### Running the Public Landing Site Locally
```bash
npm install
npm run dev      # Development server at http://localhost:3000
npm run typecheck && npm run lint && npm run build
```

---

## Core Principles (`CONFIRMED`)

- **A workflow should not collapse simply because one of its components fails.** Previously verified tasks stay intact while affected tasks retry, reassign, or escalate cleanly.
- **Strong separation of planning and execution (`DEC-002`):** AI can help plan workflows, but never activates or executes them without explicit authenticated human approval.
- **Independent verification (`REQ-AI-005`):** Executor self-reports and AI confidence scores are never accepted as proof of completion.
- **Least-privilege isolation:** AI agents never receive raw user integration credentials; all external tool calls are mediated through explicit per-task allowlists.
- **Off-chain first, selective Solana (`DEC-003`):** Ordinary workflows run 100% off-chain with zero forced wallet setup. Solana (custom Rust program, Devnet first) is strictly opt-in for verifiable commitments, conditional escrow, and settlement—with **zero PII or secrets on-chain**.
- **Honest PWA & distributed guarantees (`DEC-014`, `DEC-015`):** Offline drafts are never presented as server-confirmed, and ambiguous non-idempotent external writes are never blindly auto-retried.

---

## Documentation Index

### Product (`docs/product/`)
- [`PROJECT_CONTEXT.md`](./docs/product/PROJECT_CONTEXT.md) — Identity, vision, problem space, non-goals, 15 principles, personas, glossary, evidence legend.
- [`PRODUCT_REQUIREMENTS.md`](./docs/product/PRODUCT_REQUIREMENTS.md) — Prioritized requirements (`P0-MVP`, `P1-Post-MVP`, `P2-Scale`) across functional, AI, PWA, security, Solana, and NFRs.
- [`USE_CASES.md`](./docs/product/USE_CASES.md) — Full specifications for `UC-001` through `UC-020`.
- [`USER_FLOWS.md`](./docs/product/USER_FLOWS.md) — End-to-end UX journeys & Mermaid diagrams (public site, auth, onboarding, dashboard, creation, execution, failure recovery, approvals, mobile/PWA).
- [`PRODUCT_STRATEGY.md`](./docs/product/PRODUCT_STRATEGY.md) — Market positioning, monetization models, cost drivers, abuse economics, and non-MVP physical-world extension points.

### Technical Architecture (`docs/architecture/`)
- [`SYSTEM_ARCHITECTURE.md`](./docs/architecture/SYSTEM_ARCHITECTURE.md) — Modular monolith trade-offs, 18 logical components, 5 trust boundaries, operational sequences.
- [`WORKFLOW_ENGINE.md`](./docs/architecture/WORKFLOW_ENGINE.md) — Workflow/Task/Capability models, DAG validation, explicit state machines, execution leases, fencing tokens, idempotency, retries, compensation.
- [`AI_ORCHESTRATION.md`](./docs/architecture/AI_ORCHESTRATION.md) — AI Planner pipeline, AI Execution Agents, Credential/Tool Proxy isolation, AI failure defenses, 6-gate independent verification.
- [`DATA_FLOW.md`](./docs/architecture/DATA_FLOW.md) — End-to-end data flows, secret redaction boundaries, PWA sync flow, and sensitivity matrix.
- [`DATABASE_SCHEMA.md`](./docs/architecture/DATABASE_SCHEMA.md) — Engine-neutral logical schema for 22 core entities + 4 transactional tables (`DEC-005` unresolved).
- [`API_CONTRACTS.md`](./docs/architecture/API_CONTRACTS.md) — Proposed `/api/v1` REST & SSE specifications with idempotency, concurrency, errors, and rate limits.
- [`PWA_ARCHITECTURE.md`](./docs/architecture/PWA_ARCHITECTURE.md) — Cross-browser PWA compatibility (Chrome, Firefox, Safari/iOS), safe Service Worker caching, offline/sync protocol, Web Push limits, PWA security.
- [`SMART_CONTRACT_SPEC.md`](./docs/architecture/SMART_CONTRACT_SPEC.md) — Selective Solana Rust program design, PDAs, instructions, 13 security risks, and off-chain/on-chain reconciliation.

### Security, Reliability & Privacy (`docs/security/`)
- [`SECURITY_THREAT_MODEL.md`](./docs/security/SECURITY_THREAT_MODEL.md) — 70 threats across Authentication, Authorization, Workflow Manipulation, Executors, AI, Web/PWA, Infrastructure, Solana, and Abuse Prevention.
- [`FAILURE_MODES_AND_MITIGATIONS.md`](./docs/security/FAILURE_MODES_AND_MITIGATIONS.md) — 64 structured failure modes separating Prevention, Detection, Impact Limitation, and Recovery.
- [`PRIVACY_AND_DATA_GOVERNANCE.md`](./docs/security/PRIVACY_AND_DATA_GOVERNANCE.md) — Data classification, South African POPIA & GDPR mapping, retention/deletion schedules, zero-PII on-chain, and immutable audit compatibility.

### Engineering, QA & Operations (`docs/engineering/`)
- [`DEVELOPMENT_ROADMAP.md`](./docs/engineering/DEVELOPMENT_ROADMAP.md) — Phased implementation sequence (Phase 0 to Phase 5) and exit gates.
- [`TESTING_STRATEGY.md`](./docs/engineering/TESTING_STRATEGY.md) — 17 testing levels, property-based & chaos testing, and 10 core protocol invariants (`INV-001`–`INV-010`).
- [`TEST_CASES.md`](./docs/engineering/TEST_CASES.md) — 83 detailed executable test cases across 10 domains (currently `NOT RUN`).
- [`OBSERVABILITY_AND_OPERATIONS.md`](./docs/engineering/OBSERVABILITY_AND_OPERATIONS.md) — Redacted JSON logs, tracing, 11 operational metrics, alerts, and runbooks.
- [`PERFORMANCE_AND_SCALABILITY.md`](./docs/engineering/PERFORMANCE_AND_SCALABILITY.md) — Proposed latency/throughput targets, bottlenecks, and measured scaling triggers.
- [`DEPLOYMENT_AND_INFRASTRUCTURE.md`](./docs/engineering/DEPLOYMENT_AND_INFRASTRUCTURE.md) — Environments, CI/CD gates, zero-downtime migrations, backups/DR, rollback, Solana clusters.
- [`DOCUMENTATION_GOVERNANCE.md`](./docs/engineering/DOCUMENTATION_GOVERNANCE.md) — Ownership, update triggers, decision reviews, and anti-hallucination verification rules.

### Design & Governance
- [`docs/design/DESIGN_SYSTEM.md`](./docs/design/DESIGN_SYSTEM.md) & [`docs/design/UX_REQUIREMENTS.md`](./docs/design/UX_REQUIREMENTS.md) — Semantic design tokens, 14 screen specs, WCAG 2.1 AA accessibility baseline.
- [`docs/decisions/DECISIONS_LOG.md`](./docs/decisions/DECISIONS_LOG.md) — Confirmed, proposed, and unresolved architecture decisions (`DEC-001`–`DEC-016`).
- [`docs/status/CURRENT_STATE.md`](./docs/status/CURRENT_STATE.md) — Live verified repository inventory.
- [`docs/tasks/TASK_SPECIFICATION_TEMPLATE.md`](./docs/tasks/TASK_SPECIFICATION_TEMPLATE.md) — Pre-implementation specification template.
- [`AGENTS.md`](./AGENTS.md) & [`.ai/AI_RULES.md`](./.ai/AI_RULES.md) — Mandatory operating rules for autonomous AI coding agents.
- [`CHANGELOG.md`](./CHANGELOG.md) — Versioned documentation and release history.

---

## Starting Development (For Human Contributors & AI Agents)

1. Read [`AGENTS.md`](./AGENTS.md), [`.ai/AI_RULES.md`](./.ai/AI_RULES.md), and [`docs/status/CURRENT_STATE.md`](./docs/status/CURRENT_STATE.md).
2. Resolve and approve Phase 0 technical decisions (`DEC-004`–`DEC-013`) in [`docs/decisions/DECISIONS_LOG.md`](./docs/decisions/DECISIONS_LOG.md).
3. Draft a task spec using [`docs/tasks/TASK_SPECIFICATION_TEMPLATE.md`](./docs/tasks/TASK_SPECIFICATION_TEMPLATE.md) before writing application code.
