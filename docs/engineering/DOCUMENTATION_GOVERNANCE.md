# RELAY — Documentation Governance

> **Document Status:** `CONFIRMED` (Governance Policy & Anti-Hallucination Standards)  
> **Last Updated:** 2026-11-28  
> **Owner:** Principal Architecture & Engineering Leadership  
> **Applies To:** All human contributors and autonomous AI coding agents working on the RELAY repository.

---

## 1. Purpose & Source-of-Truth Guarantee

RELAY's documentation is not passive shelfware—it is the **authoritative engineering contract** guiding product behavior, architecture, security invariants, testing, and AI agent execution. Stale or fabricated documentation is treated as a **production-grade defect**.

### Cardinal Anti-Hallucination Rule (`CONFIRMED`)
**Documentation must NEVER claim that planned, proposed, or partially written functionality is already implemented, tested, or deployed.**

Every claim in every document must accurately carry its evidence status (`CONFIRMED`, `PROPOSED`, `ASSUMPTION`, `UNRESOLVED`, `IMPLEMENTED`, `TESTED`, `UNTESTED`, `DEPRECATED`).

---

## 2. Documentation Ownership Matrix

| Directory / File | Primary Owner | Required Reviewers for Substantive Changes |
| :--- | :--- | :--- |
| `docs/product/*` | Product Lead | Principal Architect |
| `docs/architecture/*` | Principal Software Architect | Domain Engineer (Backend / Frontend / AI / Solana) + Security |
| `docs/security/*` | Security / Cybersecurity Lead | Principal Architect + SRE / Legal (for Privacy) |
| `docs/engineering/*` | Engineering Manager / QA / SRE Lead | Principal Architect |
| `docs/design/*` | Product Designer / Frontend Lead | Accessibility Reviewer + Product |
| `docs/decisions/DECISIONS_LOG.md` | Principal Architect & Product Lead | Relevant Domain Owners |
| `docs/status/CURRENT_STATE.md` | Release / Active Feature Owner | Automated PR Verification |
| `docs/tasks/*`, `.ai/AI_RULES.md`, `AGENTS.md` | Principal Architect | Engineering Leadership |
| `README.md`, `CHANGELOG.md` | Repository Maintainers | PR Reviewer |

---

## 3. Mandatory Update Triggers

A pull request or engineering task is **incomplete and must not be merged** if it performs any of the following without updating the corresponding documentation in the same PR:

| Code / Product Change | Mandatory Documentation Updates |
| :--- | :--- |
| Approving or reversing a technology/architecture choice | [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md) + affected architecture docs (promote `UNRESOLVED`/`PROPOSED` -> `CONFIRMED`) |
| Adding or modifying a workflow/task state or transition | [`WORKFLOW_ENGINE.md`](../architecture/WORKFLOW_ENGINE.md), [`TEST_CASES.md`](./TEST_CASES.md), [`SECURITY_THREAT_MODEL.md`](../security/SECURITY_THREAT_MODEL.md) |
| Adding or altering database tables, indexes, or constraints | [`DATABASE_SCHEMA.md`](../architecture/DATABASE_SCHEMA.md) |
| Adding, changing, or deprecating any API endpoint | [`API_CONTRACTS.md`](../architecture/API_CONTRACTS.md) |
| Implementing a planned feature or running test suites | [`CURRENT_STATE.md`](../status/CURRENT_STATE.md), [`TEST_CASES.md`](./TEST_CASES.md) (actual results only), [`CHANGELOG.md`](../../CHANGELOG.md) |
| Adding a new AI capability, integration, or Solana instruction | [`AI_ORCHESTRATION.md`](../architecture/AI_ORCHESTRATION.md) / [`SMART_CONTRACT_SPEC.md`](../architecture/SMART_CONTRACT_SPEC.md), [`SECURITY_THREAT_MODEL.md`](../security/SECURITY_THREAT_MODEL.md), [`FAILURE_MODES_AND_MITIGATIONS.md`](../security/FAILURE_MODES_AND_MITIGATIONS.md) |
| Discovering a new production incident or failure mode | [`FAILURE_MODES_AND_MITIGATIONS.md`](../security/FAILURE_MODES_AND_MITIGATIONS.md) + new regression case in [`TEST_CASES.md`](./TEST_CASES.md) |

---

## 4. Decision Approval & Versioning Workflow

1. **Proposal:** Author records a new `DEC-XXX` entry in [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md) with status `PROPOSED` or `UNRESOLVED`, detailing context, evaluated options, trade-offs, and recommendation.
2. **Review & Sign-Off:** Designated owners review security, reliability, and cost implications. AI coding agents **cannot** unilaterally promote `UNRESOLVED` architectural decisions to `CONFIRMED`; human approval is required.
3. **Superseding Decisions:** Never silently delete past decisions. Mark the old entry `DEPRECATED` (or `SUPERSEDED BY DEC-YYY`) and record the new decision chronologically so future engineers understand *why* history changed.
4. **Change History:** All notable documentation milestones, schema revisions, and releases are logged chronologically in [`CHANGELOG.md`](../../CHANGELOG.md) following Keep a Changelog conventions.

---

## 5. Technical Source Verification Standard (`CONFIRMED`)

When documenting or updating platform-dependent specifications:
- Verify technical limits, browser APIs, cryptographic primitives, and blockchain mechanics against **primary official documentation** (e.g., official Solana documentation/SIMDs, official Rust/Anchor docs, MDN Web Docs, W3C/WHATWG specs, Apple WebKit documentation, OWASP ASVS, POPIA/GDPR statutory texts).
- Never extrapolate unsupported browser capabilities (e.g., assuming Safari iOS supports `SyncManager`) or invent SDK method signatures, package versions, or program IDs.
- If a technical detail cannot be verified from code or authoritative documentation, explicitly mark it **`UNRESOLVED`** rather than guessing.

---

## 6. Periodic Consistency Audit Checklist

Before each phase milestone (and during major documentation updates), maintainers must verify:
1. **State Machine Parity:** Workflow and Task state enums match identically across `WORKFLOW_ENGINE.md`, `DATABASE_SCHEMA.md`, `API_CONTRACTS.md`, `FAILURE_MODES_AND_MITIGATIONS.md`, and `TEST_CASES.md`.
2. **Evidence Label Honesty:** Zero `IMPLEMENTED` or `TESTED` claims exist for unbuilt code; `CURRENT_STATE.md` reflects actual repository files verbatim.
3. **Link Integrity:** All relative Markdown links resolve to existing files in the repository.
4. **Security Invariant Parity:** Core invariants (`DEC-002` human plan approval, zero secrets to AI, zero PII on-chain, no blind auto-retry on ambiguous non-idempotent writes, honest offline PWA boundaries) remain uncontradicted across all documents.
5. **Decision Alignment:** Every `UNRESOLVED` technical stack item cited in architecture docs is tracked with a matching `DEC-XXX` entry in `DECISIONS_LOG.md`.
