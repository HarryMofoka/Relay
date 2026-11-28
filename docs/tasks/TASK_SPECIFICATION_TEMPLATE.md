# Task Specification Template

> **Usage Rule (`CONFIRMED`):** Human engineers and autonomous AI coding agents MUST complete this specification before implementing any substantial feature, schema change, state-machine change, security control, or architectural modification. Small documentation typos or trivial isolated fixes may omit optional sections with justification.

---

## 1. Task Metadata

- **Task ID / Ticket:** `TASK-XXXX`
- **Title:** `<Concise imperative summary>`
- **Author (Human or AI Agent):** `<Name / Agent Role>`
- **Target Phase / Priority:** `<Phase 0–5 | P0-MVP / P1-Post-MVP / P2-Scale>`
- **Status:** `DRAFT` | `AWAITING_APPROVAL` | `APPROVED` | `IN_PROGRESS` | `VERIFIED` | `DONE`
- **Related IDs:**
  - Requirements: `REQ-...`
  - Use Cases: `UC-...`
  - Decisions: `DEC-...`
  - Threats Mitigated: `THR-...`
  - Failure Modes Addressed: `FM-...`
  - Test Cases Covered: `TC-...`

---

## 2. Objective & Strict Scope Boundaries

### Problem Statement & Goal
*Describe precisely what user/system outcome this task accomplishes and why it is needed now.*

### In Scope (Approved Deliverables)
- [ ] Deliverable 1
- [ ] Deliverable 2

### Explicitly Out of Scope (Non-Goals)
- Do NOT implement `<out-of-scope item>`
- Do NOT introduce unapproved dependencies or architectural changes

---

## 3. Prerequisite Verification

- [ ] Read `AGENTS.md`, `.ai/AI_RULES.md`, and `docs/status/CURRENT_STATE.md`.
- [ ] Verified all blocking decisions in `docs/decisions/DECISIONS_LOG.md` are `CONFIRMED` (list any `UNRESOLVED` blockers here: `NONE`).
- [ ] Inspected actual existing source files affected by this task (list paths):
  - `<path/to/file>`

---

## 4. Technical Design Summary

### Affected Modules / Files
- `<module / directory>`: `<summary of change>`

### State Machine & Concurrency Impact
- Does this touch Workflow/Task states, leases, fencing tokens, or idempotency keys? (`YES` / `NO`)
- Locking & transaction boundaries: `<describe exact ACID boundary & lock order>`
- Side-effect safety (`NONE` / `IDEMPOTENT_EXTERNAL` / `NON_IDEMPOTENT_EXTERNAL`): `<details>`

### Database & API Impact
- Schema migrations required (must follow Expand-and-Contract): `<details or NONE>`
- API endpoints added/changed (matching `API_CONTRACTS.md`): `<details or NONE>`

---

## 5. Security, Privacy & Failure Mode Checklist

- [ ] Tenant isolation (`workspace_id`) enforced server-side on every query/stream (`INV-008`).
- [ ] Server-side authorization & input schema validation enforced (zero client trust).
- [ ] No secrets, tokens, or raw PII logged, returned to client, sent to AI, or placed on-chain.
- [ ] Outbound URLs enforce HTTPS + SSRF private-IP checks (if applicable).
- [ ] AI outputs treated as untrusted data; human approval gate preserved (`DEC-002`).
- [ ] Offline/PWA changes clearly distinguish provisional local state from confirmed server state (`DEC-015`).
- [ ] Failure handling classifies retryable vs. non-retryable cleanly without blind retries on ambiguous non-idempotent writes (`INV-009`).

---

## 6. Verification & Testing Plan

List exact tests to write/update and commands to execute:
- **Unit Tests:** `<scope>`
- **Integration / DB / API Tests:** `<scope>`
- **Security / Negative Tests:** `<scope>`
- **PWA / Accessibility / Solana Tests (if applicable):** `<scope>`
- **Mapped Catalog Test Cases (`TEST_CASES.md`):** `TC-...`

---

## 7. Documentation Updates Required in Same PR

- [ ] `docs/status/CURRENT_STATE.md` updated with verified state.
- [ ] `docs/engineering/TEST_CASES.md` updated with **actual executed results only**.
- [ ] Affected architecture/schema/API/security docs updated.
- [ ] `CHANGELOG.md` updated (if user-facing or milestone change).

---

## 8. Rollback Plan

*Describe how this change can be safely reverted without corrupting active workflows or database state.*

---

## 9. Approval & Execution Record

- **Approved By:** `<Human Owner>` | **Date:** `<YYYY-MM-DD>`
- **Actual Test Execution Output Summary:** *(Fill ONLY after running real tests; never fabricate.)*
