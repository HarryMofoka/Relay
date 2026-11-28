# AGENTS.md — RELAY Repository Guide for Autonomous Coding Agents

> **Read First (`CONFIRMED`):** Every AI coding agent operating in this repository MUST read this file and [`.ai/AI_RULES.md`](./.ai/AI_RULES.md) before inspecting, proposing, or editing any code or documentation.

---

## 1. What RELAY Is

**RELAY** (*"Work that keeps moving"*) is a fault-tolerant **Digital Workflow Execution Protocol** delivered initially as a responsive Website + Progressive Web App (PWA), coordinating human participants, external applications/APIs, and bounded AI agents—with selective Solana Rust smart-contract support strictly where verifiable commitments or conditional escrow are justified.

**Central Engineering Premise:** *A workflow should not collapse simply because one of its components fails.*

---

## 2. Mandatory Reading Order Before Any Task

1. **`AGENTS.md`** (this file)
2. **[`.ai/AI_RULES.md`](./.ai/AI_RULES.md)** — Mandatory 12-step agent workflow, anti-hallucination rules, evidence labels, and escalation rules.
3. **[`docs/status/CURRENT_STATE.md`](./docs/status/CURRENT_STATE.md)** — Verified factual state of what is implemented vs. unbuilt.
4. **[`docs/decisions/DECISIONS_LOG.md`](./docs/decisions/DECISIONS_LOG.md)** — Confirmed principles vs. `UNRESOLVED` stack decisions (do **not** make unapproved irreversible stack choices!).
5. Domain-relevant specifications from the map below, followed by inspecting actual repository source files.

---

## 3. Authoritative Documentation Map

| Domain | Key Documents |
| :--- | :--- |
| **Product & UX Flows** | [`PROJECT_CONTEXT.md`](./docs/product/PROJECT_CONTEXT.md), [`PRODUCT_REQUIREMENTS.md`](./docs/product/PRODUCT_REQUIREMENTS.md), [`USE_CASES.md`](./docs/product/USE_CASES.md), [`USER_FLOWS.md`](./docs/product/USER_FLOWS.md), [`PRODUCT_STRATEGY.md`](./docs/product/PRODUCT_STRATEGY.md) |
| **Core Architecture** | [`SYSTEM_ARCHITECTURE.md`](./docs/architecture/SYSTEM_ARCHITECTURE.md), [`WORKFLOW_ENGINE.md`](./docs/architecture/WORKFLOW_ENGINE.md), [`AI_ORCHESTRATION.md`](./docs/architecture/AI_ORCHESTRATION.md), [`DATA_FLOW.md`](./docs/architecture/DATA_FLOW.md) |
| **Data, API, PWA & Solana** | [`DATABASE_SCHEMA.md`](./docs/architecture/DATABASE_SCHEMA.md), [`API_CONTRACTS.md`](./docs/architecture/API_CONTRACTS.md), [`PWA_ARCHITECTURE.md`](./docs/architecture/PWA_ARCHITECTURE.md), [`SMART_CONTRACT_SPEC.md`](./docs/architecture/SMART_CONTRACT_SPEC.md) |
| **Security & Reliability** | [`SECURITY_THREAT_MODEL.md`](./docs/security/SECURITY_THREAT_MODEL.md), [`FAILURE_MODES_AND_MITIGATIONS.md`](./docs/security/FAILURE_MODES_AND_MITIGATIONS.md), [`PRIVACY_AND_DATA_GOVERNANCE.md`](./docs/security/PRIVACY_AND_DATA_GOVERNANCE.md) |
| **Engineering & QA** | [`DEVELOPMENT_ROADMAP.md`](./docs/engineering/DEVELOPMENT_ROADMAP.md), [`TESTING_STRATEGY.md`](./docs/engineering/TESTING_STRATEGY.md), [`TEST_CASES.md`](./docs/engineering/TEST_CASES.md), [`OBSERVABILITY_AND_OPERATIONS.md`](./docs/engineering/OBSERVABILITY_AND_OPERATIONS.md), [`PERFORMANCE_AND_SCALABILITY.md`](./docs/engineering/PERFORMANCE_AND_SCALABILITY.md), [`DEPLOYMENT_AND_INFRASTRUCTURE.md`](./docs/engineering/DEPLOYMENT_AND_INFRASTRUCTURE.md), [`DOCUMENTATION_GOVERNANCE.md`](./docs/engineering/DOCUMENTATION_GOVERNANCE.md) |
| **Design & Tasks** | [`DESIGN_SYSTEM.md`](./docs/design/DESIGN_SYSTEM.md), [`UX_REQUIREMENTS.md`](./docs/design/UX_REQUIREMENTS.md), [`TASK_SPECIFICATION_TEMPLATE.md`](./docs/tasks/TASK_SPECIFICATION_TEMPLATE.md) |

---

## 4. Non-Negotiable Protocol Invariants

Never violate or weaken any of the following during implementation or testing:

- **No silent AI execution (`DEC-002`):** AI proposes `DRAFT` plans only; explicit human approval is required to activate AI-generated workflows.
- **Independent verification (`REQ-AI-005`):** Never treat executor self-reports or AI confidence scores as verification proof.
- **Preserve completed work (`INV-005`):** Downstream failure/recovery must never erase or re-run previously `COMPLETED` verified tasks.
- **Safe side-effect retries (`INV-009`):** Never auto-retry `NON_IDEMPOTENT_EXTERNAL` tasks after ambiguous timeouts.
- **Strict tenant & secret isolation (`INV-008`):** Enforce `workspace_id` authorization server-side; never expose raw integration secrets to browsers, logs, AI agents, or Solana.
- **Zero PII on-chain (`REQ-BC-003`):** Solana stores only hashes, authorities, escrow balances, and compact status enums.
- **Honest PWA offline state (`DEC-015`):** Offline supports cached non-sensitive summaries and local drafts only—never offline approvals, claims, or fake server confirmation.
- **Zero fabricated evidence:** Never invent APIs, package versions, program IDs, or passing test results.

---

## 5. Task Completion Checklist

Before concluding any substantial coding task, confirm:
1. Approved task specification created from `docs/tasks/TASK_SPECIFICATION_TEMPLATE.md`.
2. Code conforms to approved `DEC-*` choices and security invariants.
3. Relevant tests actually executed and reported verbatim.
4. Affected docs, `docs/engineering/TEST_CASES.md` (actual results), `CHANGELOG.md`, and `docs/status/CURRENT_STATE.md` updated in the same change.
