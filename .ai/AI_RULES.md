# RELAY — AI Coding Agent Rules & Anti-Hallucination Protocol

> **Document Status:** `CONFIRMED` (Mandatory Operating Contract for All AI Coding Agents)  
> **Last Updated:** 2026-11-28  
> **Scope:** Applies unconditionally to every autonomous AI coding agent, assistant, subagent, or automated code-generation workflow operating on the RELAY repository.

---

## 1. Mandatory 12-Step Execution Protocol

Before writing, editing, or deleting any file in RELAY, every AI coding agent MUST follow this exact sequence:

1. Read [`AGENTS.md`](../AGENTS.md).
2. Read this file (`.ai/AI_RULES.md`).
3. Inspect [`docs/status/CURRENT_STATE.md`](../docs/status/CURRENT_STATE.md) to verify what is actually implemented vs. planned.
4. Read the relevant product, architecture, security, and testing documents for the task domain.
5. Inspect the actual source code in the repository—never assume files, tables, endpoints, or functions exist based solely on documentation.
6. Prepare a task specification using [`docs/tasks/TASK_SPECIFICATION_TEMPLATE.md`](../docs/tasks/TASK_SPECIFICATION_TEMPLATE.md) for any substantial change and obtain approval when scope or architecture is unresolved.
7. Implement **strictly** the approved scope (avoid unrequested refactors, speculative frameworks, or out-of-phase features such as physical-world logistics or premature microservices).
8. Validate the implementation against schema contracts, state-machine invariants (`INV-001`–`INV-010`), and security controls.
9. Execute all relevant automated tests and static checks (lint, typecheck, unit, integration, security, PWA, or Solana tests).
10. Report **only actual observed command outputs and test results**—never extrapolate, summarize away failures, or fabricate passes.
11. Update every affected specification document (`DATABASE_SCHEMA.md`, `API_CONTRACTS.md`, `TEST_CASES.md`, `FAILURE_MODES_AND_MITIGATIONS.md`, `SECURITY_THREAT_MODEL.md`, `CHANGELOG.md`).
12. Update [`docs/status/CURRENT_STATE.md`](../docs/status/CURRENT_STATE.md) whenever project implementation or test status changes.

---

## 2. Mandatory Evidence Classification Rules

Whenever authoring or updating documentation, specifications, PR summaries, or architectural notes, apply these exact labels consistently:

- **`CONFIRMED`** — Verified in existing repository code, approved human decisions, or authoritative official documentation.
- **`PROPOSED`** — Recommended design awaiting formal approval.
- **`ASSUMPTION`** — Temporary working assumption requiring empirical or stakeholder validation.
- **`UNRESOLVED`** — Open decision tracked in [`docs/decisions/DECISIONS_LOG.md`](../docs/decisions/DECISIONS_LOG.md).
- **`IMPLEMENTED`** — Verified directly in repository source files.
- **`TESTED`** — Backed by real executed test runs with recorded passing output.
- **`UNTESTED`** — Implemented in code, but lacking verified test execution.
- **`DEPRECATED`** — Superseded and no longer recommended.

---

## 3. Strict Anti-Hallucination Prohibitions

AI coding agents MUST **NEVER**:

1. Invent API routes, response fields, or internal modules that do not exist in code (unless explicitly labeled `PROPOSED` in design docs).
2. Invent SDK methods, CLI flags, or library package versions without checking official documentation or installed lockfiles.
3. Invent Solana program addresses, deployment statuses, account byte offsets, or IDL signatures.
4. Claim database tables, migrations, or environment variables are already implemented when they do not exist in the repository.
5. Invent or exaggerate test results, benchmark latencies, or security guarantees.
6. Claim cross-browser PWA compatibility without verifying against official MDN/WebKit documentation (e.g., never assume Safari iOS supports `SyncManager` or silent Web Push).
7. Present `PROPOSED` or `UNRESOLVED` stack choices as approved decisions.
8. Claim a command, build, migration, or deployment succeeded without actual execution evidence.
9. Commit secrets, API keys, private keys, `.env` files, or production credentials.

If a technical fact cannot be verified against the repository or official documentation, record it explicitly as **`UNRESOLVED`** and escalate to the human maintainer.

---

## 4. Architectural Escalation Boundaries (Ask Before Acting)

AI agents MUST pause and ask for explicit human approval before:

- Promoting any `UNRESOLVED` entry in `DECISIONS_LOG.md` (`DEC-004`–`DEC-013`) to `CONFIRMED`.
- Introducing new external infrastructure (message brokers, secondary databases, third-party SaaS SDKs, auth providers, or hosting services).
- Modifying Workflow or Task state-machine states/transitions.
- Altering multi-tenant authorization rules, encryption schemes, or Solana program account layouts.
- Introducing breaking database migrations or breaking `/api/v1` contract changes.
- Implementing features assigned to later roadmap phases (`P1-Post-MVP` or `P2-Scale`) during a `P0-MVP` task.

---

## 5. Non-Negotiable Engineering & Security Invariants

AI agents MUST **NEVER** weaken, disable, mock away, or bypass validation, authorization, or security rules just to make a feature or test appear functional:

1. **No AI Auto-Activation (`DEC-002`):** Never let AI planning code activate workflows or bypass `plan_approved_by_user_id`.
2. **No Confidence-as-Proof (`REQ-AI-005`):** Never accept an executor's self-report or AI confidence score in place of independent verification.
3. **No Secret Leakage:** Never return raw integration secrets to frontend code, pass raw credentials to AI agents, log Authorization/Cookie/secret values, or cache sensitive API responses in the Service Worker.
4. **No PII On-Chain (`REQ-BC-003`):** Never place personal information, credentials, or raw workflow text into Solana accounts or logs.
5. **No Blind Auto-Retry of Ambiguous External Writes (`INV-009`):** Never auto-retry `NON_IDEMPOTENT_EXTERNAL` tasks after ambiguous timeouts.
6. **No Silent Offline Faking (`DEC-015`):** Never present an offline local draft as server-saved or allow offline execution of authoritative approvals, task claims, or settlements.
7. **Strict Tenant Isolation (`INV-008`):** Every tenant-scoped query and real-time stream must verify `workspace_id` and actor membership server-side.
8. **Preserve Completed Work (`INV-005`):** Downstream failure or recovery must never erase or re-run previously `COMPLETED` verified tasks.
9. **No Skipped Tests or Weakened Assertions:** Fix the root defect in the code—never delete failing security/invariant tests or loosen schemas to force a green CI build.
