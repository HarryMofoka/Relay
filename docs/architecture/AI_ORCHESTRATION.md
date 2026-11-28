# RELAY — AI & Agent Orchestration Specification

> **Document Status:** `CONFIRMED` (AI Never Execution Authority, Mandatory Human Plan Approval, Least Privilege, No Confidence-As-Proof) | `PROPOSED` (Planner Schema, Agent Protocol & Guardrails)  
> **Last Updated:** 2026-11-28  
> **Owner:** AI Systems & Security Architecture  
> **Traceability:** Supports [`UC-002`](../product/USE_CASES.md), [`UC-016`](../product/USE_CASES.md), [`SECURITY_THREAT_MODEL.md`](../security/SECURITY_THREAT_MODEL.md), and [`FAILURE_MODES_AND_MITIGATIONS.md`](../security/FAILURE_MODES_AND_MITIGATIONS.md).

---

## 1. Fundamental Architectural Boundary (`CONFIRMED`)

**AI in RELAY is a supporting intelligence and bounded execution layer—never the authority responsible for enforcing the execution protocol.**

Specifically:
1. **Planning vs. Execution Separation (`DEC-002`):** The AI Planner only emits *proposals* in `DRAFT` state. It has zero database write authority to activate workflows, bypass validations, skip approvals, or mutate permissions.
2. **Deterministic Authority:** The Workflow Engine (deterministic code + relational transactions) owns state transitions, dependency resolution, lease enforcement, and authorization.
3. **Untrusted by Default:** Every LLM response and AI agent output is treated as untrusted external data until validated by schema rules and independent verification gates.

---

## 2. AI Planner Specification (`PROPOSED`)

### 2.1 End-to-End 10-Step Planning Pipeline

1. **Objective Ingestion:** Receives authenticated user's objective, workspace ID, optional constraints (deadline, budget, human approval preferences), and optional user-provided reference context.
2. **Intent Extraction:** Identifies the concrete target deliverables, domain constraints, and irreversible external actions implied by the objective.
3. **Gap & Ambiguity Detection:** Checks whether mandatory parameters are missing (e.g., target system, approver identity, output format). If missing, emits a structured `NEEDS_CLARIFICATION` payload containing targeted questions instead of hallucinating assumptions.
4. **Candidate Task Decomposition:** Breaks the objective into atomic, independently verifiable tasks rather than monolithic opaque agent loops.
5. **Dependency Graph Construction:** Connects tasks into a valid DAG (sequential, parallel, fan-out, fan-in) minimizing unnecessary serial bottlenecks.
6. **Capability Matching:** Selects capabilities exclusively from a read-only catalog snapshot of capabilities authorized for the user's workspace. If a needed capability does not exist, emits an explicit `UNRESOLVED_CAPABILITY` placeholder with suggested executor type (`HUMAN` or custom integration).
7. **Input/Output Contract Definition:** Specifies structured JSON Schemas and deterministic output-to-input data mappings between connected tasks.
8. **Verification Condition Proposal:** Proposes concrete verification gates per task (JSON Schema, deterministic assertions, external checks, and **mandatory human approval gates** before any `NON_IDEMPOTENT_EXTERNAL` task).
9. **Risk & Resource Estimation:** Flags high-risk operations (external side effects, PII exposure, cost-sensitive loops) and estimates timeout, retry suitability, and token budget ranges.
10. **Structured Proposal Emission:** Emits a JSON document adhering strictly to `WorkflowProposalSchemaV1`.

### 2.2 Strict Planner Validation Pipeline (`PROPOSED`)

Before any AI-generated proposal is saved or shown as valid in the UI:
1. **JSON Schema Validation:** Rejects any extra/malformed fields or invalid types.
2. **DAG Validation:** Verifies zero cycles and valid task references.
3. **Capability Registry Cross-Check:** Verifies every referenced `capability_id@version` actually exists and is authorized for the workspace (preventing hallucinated capabilities).
4. **Safety Policy Check:** Automatically warns or injects a recommended human approval gate before tasks carrying `side_effect_class = NON_IDEMPOTENT_EXTERNAL`.
5. **Bounded Repair Loop:** If the LLM produces malformed output, RELAY performs at most 1–2 automated repair prompts passing exact deterministic validation errors; if still invalid, returns cleanly to the user with an option to refine or switch to Manual Builder (`UC-003`).

### 2.3 Provider Strategy (`UNRESOLVED` — `DEC-011`)
RELAY should wrap all LLM calls behind an internal **Provider-Agnostic AI Adapter** supporting strict JSON Schema structured outputs, per-request timeouts, token accounting, prompt versioning, and fallback model routing—without hard-coding business logic to a single AI vendor.

---

## 3. AI Execution Agents (`PROPOSED` — `P1-Post-MVP` Core Autonomy)

AI Agents participate in RELAY as first-class **Executors** (`executor_type = AI_AGENT`), adhering to the same lease, fencing token, idempotency, and verification contracts as human or HTTP executors, plus AI-specific runtime guardrails:

| Lifecycle Dimension | Specification (`PROPOSED`) |
| :--- | :--- |
| **Registration & Identity** | Registered inside a workspace (or curated trusted catalog) with a unique `executor_id`, owner metadata, runtime transport (pull worker / HTTPS webhook / managed sandbox), and immutable cryptographic credentials. |
| **Authentication** | Short-lived, task-scoped JWT or mTLS/signed credential bound strictly to `(workspace_id, executor_id, task_id, attempt_id)`. |
| **Capability Declarations** | Explicit versioned capabilities specifying input/output JSON Schema, side-effect class, supported deterministic tools, and max token/runtime profile. |
| **Task Claiming & Execution** | Claims only authorized `READY` tasks matching declared capabilities; receives bounded input JSON + explicit constraint instructions (not raw database dumps). |
| **Context Passing** | Context is strictly minimized: only outputs from declared upstream dependencies plus task-specific parameters are passed; unrelated workspace workflows and secrets are excluded. |
| **Output Submission** | Submits structured JSON payload and/or pre-signed artifact references echoing `attempt_id`, `fencing_token`, and `Idempotency-Key`. |
| **Timeouts & Resource Limits** | Hard limits enforced by the orchestrator: wall-clock lease timeout, max LLM turns/iterations (e.g., default 10), max input/output tokens, max USD cost per attempt, and max outbound tool calls. |
| **Health & Versioning** | Tracks agent version hash (model + prompt + tool manifest version), heartbeat health, verification pass rate, and latency; upgrading an agent creates a new version so audit logs remain reproducible. |
| **Instant Revocation** | Workspace admin or automated policy breach detector can set agent status to `REVOKED`, immediately rejecting active tokens, blocking new claims, and cancelling in-flight leases. |

---

## 4. Agent Isolation and Least-Privilege Permissions (`CONFIRMED` Principle / `PROPOSED` Controls)

AI agents **must never** inherit broad user permissions or hold direct access to a workspace's raw OAuth refresh tokens or API keys.

### Enforcement Architecture
1. **Explicit Per-Task Permission Grants:** Permissions are granted per task execution, not globally to the agent identity. An agent drafting a report gets read access to `T2` output only—never write access to the CMS publishing integration used by `T5`.
2. **Credential Mediation (Zero Secret Exposure):** When an AI agent needs to invoke an external tool (e.g., search a knowledge base or read a ticket), the agent calls a **RELAY-mediated tool proxy**. The proxy validates the tool against the task's **Tool Allowlist**, checks argument schemas, injects KMS-decrypted credentials server-side, enforces SSRF/egress rules, logs the tool call, and returns a sanitized result. The AI agent never sees the raw API secret.
3. **Short-Lived Scoped Tokens:** Task execution tokens expire automatically at `lease_expires_at` and are scoped to a single `attempt_id`.
4. **Resource Boundaries:** Strict per-task caps on memory/file size, network egress domains, token count, and dollar spend.
5. **Mandatory Human Approval for Sensitive Operations:** Any tool or task classified as `NON_IDEMPOTENT_EXTERNAL`, financial, destructive, or privilege-changing requires either a preceding Human Approval Gate (`UC-010`) or explicit pre-approved deterministic guardrails.

```mermaid
flowchart LR
    AGENT["AI Execution Agent (Untrusted Reasoning Sandbox)"] -- "1. Scoped Tool Request (attempt_token + args)" --> PROXY["RELAY Tool & Policy Proxy"]
    PROXY --> ALLOW{"2. Tool in Task Allowlist, Schema Valid & Budget OK?"}
    ALLOW -- "No" --> BLOCK["Block Call + Security Audit + Halt Attempt"]
    ALLOW -- "Yes" --> KMS["3. Fetch KMS-Encrypted Scoped Credential"]
    KMS --> SSRF["4. SSRF & Egress Check"]
    SSRF --> EXT["5. External API / Resource"]
    EXT -- "6. Sanitized Bounded Response" --> PROXY
    PROXY -- "7. Data-Tagged Tool Output" --> AGENT
```

---

## 5. AI Failure Scenarios & Defenses (`PROPOSED`)

All thirteen mandatory AI failure modes and their architectural defenses:

| # | Failure Scenario | Root Risk | RELAY Defense & Recovery |
| :--- | :--- | :--- | :--- |
| 1 | **Hallucinated instructions** | Planner invents impossible steps or fake parameters. | Deterministic pre-flight validator + mandatory human review/approval before activation. |
| 2 | **Invalid structured output** | Agent emits prose instead of JSON or omits required fields. | Strict JSON Schema validation in Verification Service; bounded retry with schema error feedback; never unlock downstream tasks. |
| 3 | **Prompt injection (direct/indirect)** | External content hijacks agent instructions to exfiltrate data or trigger actions. | Structural data/instruction separation, default-deny tool allowlist, zero credential exposure, human approval before external writes, immediate halt on policy violation (`THR-AI-001`). |
| 4 | **Malicious documents** | Uploaded PDF/HTML contains hidden prompt injections or parser exploits. | Sandboxed text extraction, MIME/size validation, untrusted data delimiters, output schema validation. |
| 5 | **Malicious API responses** | Compromised third-party API injects instructions or oversized payloads. | Response size limits, strict schema parsing before passing to LLM context, egress allowlists. |
| 6 | **Incorrect capability selection** | Planner maps task to wrong tool/executor. | Capability metadata descriptions + compatibility validation + explicit human review highlighting selected executor & side effects. |
| 7 | **Unsafe tool calls** | Agent attempts destructive DELETE, arbitrary URL fetch, or unauthorized write. | Server-side Tool Proxy enforces explicit per-task allowlist, argument schemas, and SSRF protection; blocks & alerts immediately. |
| 8 | **Agent loops** | Agent repeatedly invokes tools or retries identical failures without progress. | Hard max-iteration cap, loop/duplicate-call detector, lease deadline, and hard token budget termination. |
| 9 | **Excessive token consumption** | Context blow-up or adversarial input spikes inference bill. | Hard per-attempt, per-workflow, and per-workspace token/cost ceilings enforced before every LLM call (`FM-AI-007`). |
| 10 | **Agent unavailability** | External agent process crashes or LLM provider suffers 503 outage. | Heartbeat/lease timeout triggers Lease Reaper -> fallback model/alternate executor reassignment or human escalation. |
| 11 | **Conflicting agent outputs** | Two agents (or execution agent + verifier agent) produce contradictory results. | Task transitions to `DISPUTED`; escalates to authorized human reviewer with side-by-side evidence (`UC-010`). |
| 12 | **Repeated execution** | Agent retries a side-effecting tool call multiple times inside one attempt. | Tool Proxy tracks per-call idempotency keys and blocks duplicate non-idempotent tool invocations within an attempt. |
| 13 | **Incorrect verification claims** | Agent asserts "Task completed successfully with 99% confidence" despite broken output. | Agent self-assessments and confidence scores are **ignored as verification proof** (`REQ-AI-005`); independent verification always executes. |

---

## 6. Independent Verification Architecture (`CONFIRMED` Principle / `PROPOSED` Design)

**Rule (`CONFIRMED`):** RELAY never treats the producing AI agent's own output or self-reported confidence score as proof of correctness.

Verification gates execute in ascending order of cost (cheap deterministic checks fail fast before invoking humans or secondary verifiers):

| Gate Order | Verification Method | Guarantees Provided | MVP Tier |
| :--- | :--- | :--- | :--- |
| **Gate 1** | **JSON Schema Validation** | Structural type safety, required fields, format/enum/bound compliance. | `P0-MVP` |
| **Gate 2** | **Deterministic Business Rules** | Explicit rule checks (e.g., totals sum accurately, required citations/URLs match allowlist, non-empty artifact SHA-256, regex/range assertions). | `P0-MVP` |
| **Gate 3** | **Automated Tests / Sandboxed Checks** | For code/data tasks, executing deterministic test suites or linters in isolated sandboxes. | `P1-Post-MVP` |
| **Gate 4** | **External System Confirmation** | Querying authoritative external API state (e.g., verifying a target record ID exists with expected attributes). | `P1-Post-MVP` |
| **Gate 5** | **Independent Verification Agent (Optional)** | A separate verifier model/prompt with read-only access checking semantic alignment against acceptance criteria; **cannot override failed Gates 1–4**, and disagreements escalate to Gate 6. | `P1-Post-MVP` |
| **Gate 6** | **Human Approval Gate (`UC-010`)** | Authorized human reviews evidence and signs off; mandatory for high-risk or irreversible milestones. | `P0-MVP` |
