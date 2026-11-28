# RELAY — Workflow Engine & Execution Model

> **Document Status:** `PROPOSED` (Core Engine Architecture, State Machines & Reliability Guarantees) | `CONFIRMED` (Preserve Completed Work, No Unverified Advancement, Honest External Side-Effect Limits)  
> **Last Updated:** 2026-11-28  
> **Owner:** Distributed Systems & Principal Architecture  
> **Traceability:** Governs [`USE_CASES.md`](../product/USE_CASES.md) (`UC-003`–`UC-017`), [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md), [`FAILURE_MODES_AND_MITIGATIONS.md`](../security/FAILURE_MODES_AND_MITIGATIONS.md), and [`TEST_CASES.md`](../engineering/TEST_CASES.md).

---

## 1. Conceptual Workflow Model (`PROPOSED`)

A **Workflow** is a durable, workspace-owned execution instance governed by an immutable versioned definition snapshot once activated.

| Attribute | Description |
| :--- | :--- |
| `workflow_id` | Globally unique identifier (e.g., UUIDv7 / ULID for time-ordered indexing). |
| `workspace_id` | Authoritative tenant owner (`NOT NULL`); enforced on every query and transition. |
| `owner_user_id` | Authenticated creator/owner accountable for the workflow. |
| `name` & `description` | Human-readable title and summary. |
| `objective` | Plain-language desired outcome (used by operators and optionally by AI planner). |
| `definition_version` | Monotonically increasing revision number; locked upon transition to `ACTIVE`. |
| `status` | Current authoritative Workflow State (`Section 5`). |
| `tasks` | Ordered/indexed collection of Task definitions belonging to this workflow. |
| `dependency_graph` | Directed acyclic edges (`upstream_task_id -> downstream_task_id`, edge type, optional condition expression). |
| `execution_config` | Global concurrency cap, overall workflow deadline, AI budget ceiling, failure mode (`CONTINUE_INDEPENDENT_BRANCHES` default vs. `FAIL_FAST`). |
| `permission_policy` | Allowed human roles/users, authorized executors/agents, and approval authority rules. |
| `verification_policy` | Workflow-level default verification requirements (schema, deterministic assertions, human sign-off). |
| `recovery_policy` | Global retry budget, automatic reassignment rules, fallback preferences, and escalation contacts. |
| `cancellation_policy` | Grace period for in-flight tasks, compensation hooks, and optional on-chain escrow unwind rule. |
| `blockchain_config` | Optional (`P1`) opt-in Solana commitment / escrow metadata (`NONE` by default). |
| `timestamps & completion` | `created_at`, `updated_at`, `activated_at`, `completed_at`, `cancelled_at`, final outcome summary. |

---

## 2. Conceptual Task Model (`PROPOSED`)

A **Task** is the atomic schedulable and verifiable unit of execution inside a workflow.

| Attribute | Description |
| :--- | :--- |
| `task_id` | Globally unique identifier scoped to `workflow_id`. |
| `workflow_id` | Parent workflow reference. |
| `task_key` | Stable human-readable slug unique within the workflow (e.g., `fetch_market_data`). |
| `description` | Clear execution specification and acceptance intent. |
| `capability_ref` | Required `capability_id` + semver constraint (e.g., `pdf_report_generator@^1.0.0`). |
| `executor_requirements` | Allowed executor types (`HUMAN`, `APP_SERVICE`, `AI_AGENT`), trust tier, pinned executor ID (optional), and resource/token limits. |
| `assigned_executor_id` | Currently leased executor (nullable when `PENDING`/`READY`). |
| `input_schema` & `input_mapping` | JSON Schema for inputs + deterministic expressions binding static parameters and verified upstream task outputs. |
| `output_schema` | Strict JSON Schema that submitted outputs must satisfy. |
| `side_effect_class` | Mandatory classification: `NONE` (pure computation), `IDEMPOTENT_EXTERNAL` (safe retry with idempotency key), or `NON_IDEMPOTENT_EXTERNAL` (unsafe blind retry; requires reconciliation or human confirmation). |
| `dependencies` | Upstream task references + completion requirement (`ALL_COMPLETED` default, or conditional predicate). |
| `priority` | Scheduling weight (`LOW`, `NORMAL`, `HIGH`, `CRITICAL`) within workspace fairness bounds. |
| `deadline_at` & `lease_duration_sec` | Absolute task deadline and per-attempt heartbeat lease window. |
| `retry_policy` | `max_attempts`, initial backoff, backoff multiplier, max backoff, jitter mode, retryable error codes, auto-reassign toggle. |
| `verification_requirements` | Ordered verification gates (schema check, deterministic assertions, external confirmation, independent verifier, human approval). |
| `permissions` | Explicit least-privilege scopes & integration bindings permitted for this specific task only. |
| `execution_attempts` | Append-only history of attempts (`attempt_number`, `fencing_token`, executor, status, error, duration, usage). |
| `current_status` | Authoritative Task State (`Section 6`). |
| `version` | Optimistic concurrency counter incremented on every state transition. |

---

## 3. Capability Model (`PROPOSED`)

RELAY strictly separates **what needs to happen (Task)** from **what an executor is able and authorized to perform (Capability)**.

- *Example Task:* "Generate a Q3 executive PDF report from the verified research dataset."
- *Example Capability:* `document.generate_pdf@1.2.0` — "Generate a PDF artifact from validated structured JSON matching `ReportPayloadV1`."

### Capability Governance Rules
1. **Versioned Registration:** Capabilities follow Semantic Versioning (`MAJOR.MINOR.PATCH`). Breaking input/output schema changes require a new `MAJOR` version so active or reusable workflows never break silently.
2. **Discovery & Compatibility Matching:** During planning and scheduling, RELAY matches a task's required capability ID, semver range, input/output JSON Schema compatibility, side-effect compatibility, and workspace authorization.
3. **Registration != Trust (`CONFIRMED` Principle):** Registering an executor with a capability declaration only asserts *claimed ability*. Before an executor can claim production tasks, it must satisfy workspace **trust and authorization policies** (e.g., workspace admin approval, sandbox test pass, verified ownership, explicit integration allowlist).
4. **Execution Constraints:** Each capability declares maximum runtime bounds, max payload sizes, supported idempotency mechanism, and required permission scopes.
5. **Availability & Health:** The Executor Registry tracks live heartbeats, recent error rates, and circuit-breaker states (`HEALTHY`, `DEGRADED`, `UNAVAILABLE`, `REVOKED`) so the scheduler avoids routing tasks to unhealthy executors.

---

## 4. Dependency Engine (`PROPOSED`)

### Supported Graph Patterns
| Pattern | Mechanics | MVP Tier |
| :--- | :--- | :--- |
| **Sequential (`A -> B`)** | `B` transitions `PENDING -> READY` only after `A` reaches `COMPLETED`. | `P0-MVP` |
| **Parallel / Fan-Out (`A -> {B, C, D}`)** | Completion of `A` simultaneously marks `B`, `C`, and `D` as `READY` up to workspace concurrency limits. | `P0-MVP` |
| **Fan-In / Join (`{B, C, D} -> E`)** | `E` transitions `PENDING -> READY` only when all required upstream dependencies are `COMPLETED`. | `P0-MVP` |
| **Conditional Branches** | Edges carry deterministic predicates evaluated strictly against verified upstream JSON outputs (no arbitrary `eval`); untaken branches transition to `CANCELLED` (or `SKIPPED` terminal marker mapped to `CANCELLED` with reason `CONDITION_NOT_MET`) so downstream joins can resolve cleanly. | `P1-Post-MVP` |
| **Reusable Task Templates** | Parameterized task definitions referenced by copy-on-instantiate so editing a template never mutates running workflows. | `P1-Post-MVP` |
| **Nested / Sub-Workflows** | A parent task invokes a child workflow asynchronously as a specialized capability with explicit depth limit (max nesting depth e.g. 5) to prevent recursive fork bombs. | `P2-Scale` |

### Static & Pre-Flight Validation (`DRAFT` -> `VALIDATING` -> `READY`)
A workflow **cannot enter `READY` or `ACTIVE`** unless the deterministic validator proves ALL of the following:
1. **Acyclicity Check:** Kahn's topological sort algorithm (O(V + E)) confirms zero cycles; if `visited_count < task_count`, validation fails reporting the exact cyclic subgraph.
2. **Referential Integrity:** Every dependency edge references existing `task_id`s within the same workflow; zero orphan or missing targets.
3. **Graph Bounds:** Task count, edge count, and depth sit within workspace safety limits (e.g., proposed MVP cap: 200 tasks/workflow).
4. **Data Contract Compatibility:** Upstream output schemas satisfy downstream mapped input requirements.
5. **Capability & Permission Feasibility:** Every referenced capability exists, is not deprecated/revoked, and the activating user holds permission to authorize its bound integrations/executors.
6. **Human Approval Gate Present (when AI-planned):** Workflow plan carries an explicit authenticated human approval stamp (`DEC-002`).

### Dependency Failure & Timeout Semantics
- If upstream task `A` enters `PERMANENT_FAILURE`, `EXPIRED` (unrecoverable), or `CANCELLED`, all downstream tasks depending exclusively on `A` remain blocked (cannot become `READY`) and are marked with dependency block diagnostics; independent parallel branches continue executing unless workflow `failure_mode = FAIL_FAST`.
- If a workflow-level deadline expires, all remaining non-terminal tasks enter cancellation/expiration cleanly and the workflow transitions to `FAILED` (`WORKFLOW_DEADLINE_EXCEEDED`).

---

## 5. Workflow State Machine (`PROPOSED`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> VALIDATING: submit_for_validation
    DRAFT --> CANCELLED: cancel_draft
    VALIDATING --> READY: validation_passed
    VALIDATING --> DRAFT: validation_failed
    READY --> ACTIVE: activate
    READY --> DRAFT: reopen_for_edit
    READY --> CANCELLED: cancel_ready
    ACTIVE --> PAUSED: pause
    ACTIVE --> RECOVERING: recoverable_task_block
    ACTIVE --> COMPLETED: all_required_tasks_completed
    ACTIVE --> FAILED: unrecoverable_failure_or_deadline
    ACTIVE --> CANCELLING: request_cancel
    PAUSED --> ACTIVE: resume
    PAUSED --> CANCELLING: request_cancel
    RECOVERING --> ACTIVE: recovery_succeeded
    RECOVERING --> PAUSED: operator_pause
    RECOVERING --> FAILED: recovery_exhausted_or_aborted
    RECOVERING --> CANCELLING: request_cancel
    CANCELLING --> CANCELLED: unwind_and_leases_settled
    COMPLETED --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
```

### Workflow Transition & Authorization Matrix (`PROPOSED`)

| From State | To State | Trigger | Required Authority | Guard Conditions |
| :--- | :--- | :--- | :--- | :--- |
| `DRAFT` | `VALIDATING` | User/API submits validation | `workflow:edit` (Human or API User; never raw AI) | Definition non-empty |
| `VALIDATING` | `READY` | Deterministic Validator | System Engine | DAG acyclic, schemas & permissions valid |
| `VALIDATING` | `DRAFT` | Validation failure | System Engine | Structured validation errors attached |
| `READY` | `ACTIVE` | Explicit activation | `workflow:activate` (Authenticated Human / Authorized API Key; **never AI planner**) | Human approval recorded if AI-generated |
| `ACTIVE` | `PAUSED` | Pause command or policy | `workflow:operate` or System Policy | Suspends new scheduling; in-flight leases finish or pause |
| `PAUSED` | `ACTIVE` | Resume command | `workflow:operate` | Required integrations healthy |
| `ACTIVE` | `RECOVERING` | Critical/blocking task failure | System Recovery Service | At least one blocking task in recovery |
| `RECOVERING` | `ACTIVE` | Recovery resolved | System Recovery Service or `workflow:operate` | Blocked task verified/re-queued |
| `ACTIVE` | `COMPLETED` | Final task verified | System Engine | All required tasks `COMPLETED` (non-taken conditional branches cleanly settled) |
| `ACTIVE` / `RECOVERING` | `FAILED` | Unrecoverable failure / deadline | System Engine | Retry/recovery exhausted or `FAIL_FAST` triggered |
| `ACTIVE` / `PAUSED` / `RECOVERING` | `CANCELLING` | Cancel request | `workflow:cancel` | Reason recorded; no new task dispatches allowed |
| `CANCELLING` | `CANCELLED` | In-flight drain complete | System Engine | Pending tasks cancelled; active leases revoked/expired; escrow/compensation settled |

> **State Invariant (`CONFIRMED`):** Arbitrary status patching (e.g., `PATCH /workflows/{id} { "status": "COMPLETED" }`) is **strictly forbidden**. Every transition executes through a single transactional state-machine service checking preconditions, permissions, and optimistic `version`.

---

## 6. Task State Machine (`PROPOSED`)

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> READY: all_dependencies_completed
    PENDING --> CANCELLED: workflow_cancelling_or_branch_skipped
    READY --> ASSIGNED: scheduler_or_claim_lease
    READY --> CANCELLED: workflow_cancelling
    ASSIGNED --> ACCEPTED: executor_ack
    ASSIGNED --> EXPIRED: accept_timeout
    ASSIGNED --> CANCELLED: lease_revoked_on_cancel
    ACCEPTED --> RUNNING: execution_started
    ACCEPTED --> EXPIRED: start_lease_timeout
    ACCEPTED --> CANCELLED: lease_revoked_on_cancel
    RUNNING --> SUBMITTED: result_submitted_valid_token
    RUNNING --> RETRYABLE_FAILURE: transient_error_safe_to_retry
    RUNNING --> PERMANENT_FAILURE: non_retryable_or_unsafe_side_effect
    RUNNING --> EXPIRED: heartbeat_or_deadline_expired
    RUNNING --> CANCELLED: cancel_ack_or_revoked
    SUBMITTED --> VERIFYING: start_verification
    VERIFYING --> VERIFIED: all_gates_passed
    VERIFYING --> RETRYABLE_FAILURE: verification_failed_retryable
    VERIFYING --> PERMANENT_FAILURE: verification_failed_terminal
    VERIFYING --> DISPUTED: verifier_conflict_or_dispute
    VERIFIED --> COMPLETED: artifacts_committed_and_dependents_unlocked
    RETRYABLE_FAILURE --> READY: backoff_elapsed_or_reassign
    RETRYABLE_FAILURE --> PERMANENT_FAILURE: retry_budget_exhausted
    RETRYABLE_FAILURE --> CANCELLED: workflow_cancelling
    EXPIRED --> READY: recovery_requeue_if_safe
    EXPIRED --> PERMANENT_FAILURE: unsafe_side_effect_or_budget_exhausted
    EXPIRED --> CANCELLED: workflow_cancelling
    DISPUTED --> VERIFIED: dispute_resolved_accept
    DISPUTED --> READY: dispute_resolved_rework
    DISPUTED --> PERMANENT_FAILURE: dispute_resolved_fail
    DISPUTED --> CANCELLED: workflow_cancelling
    PERMANENT_FAILURE --> READY: manual_operator_retry_with_override
    COMPLETED --> [*]
    CANCELLED --> [*]
```

### Key State Definitions
- **`VERIFIED` vs. `COMPLETED`:** `VERIFIED` confirms all verification gates (including human approval) passed; `COMPLETED` confirms post-verification finalization succeeded (output artifacts finalized, downstream dependency evaluation queued, optional on-chain milestone queued). Keeping these distinct prevents partial-finalization corruption after crashes.
- **`DISPUTED`:** Entered when independent verifiers conflict, a participant contests a rejection, or an optional escrow dispute is raised (`P1`). Blocks downstream tasks until resolved by an authorized operator or resolution policy.
- **Terminal States:** `COMPLETED` and `CANCELLED` are strictly terminal (never transition outward). `PERMANENT_FAILURE` is terminal for automated execution, permitting only an audited manual operator recovery action (`workflow:operate`) if the workflow itself is not terminal.

---

## 7. Execution Guarantees & Distributed Reliability (`PROPOSED` — `DEC-014`)

> **Honest Distributed Systems Boundary (`CONFIRMED`):** It is mathematically impossible to guarantee true **exactly-once execution** across arbitrary external HTTP services, third-party SaaS APIs, or human actions without distributed two-phase commit support from every external party (which almost none support). RELAY **must never claim true exactly-once external execution**.

Instead, RELAY implements **At-Least-Once Delivery + Effectively-Once Processing** within its own control plane and provides explicit safety primitives for external side effects:

### 7.1 Delivery & Processing Semantics
- **At-Most-Once Execution:** Used explicitly for `NON_IDEMPOTENT_EXTERNAL` tasks where duplicate execution is worse than failing and alerting a human (e.g., sending a one-time regulatory filing or non-idempotent bank payout). If a lease expires mid-call with ambiguous outcome, RELAY transitions to `PERMANENT_FAILURE` (`AMBIGUOUS_SIDE_EFFECT`) rather than auto-retrying.
- **At-Least-Once Execution:** Used for `NONE` (pure computation) and `IDEMPOTENT_EXTERNAL` tasks; the outbox/queue guarantees retry on worker crash or transient failure.
- **Effectively-Once Processing (RELAY Internal State):** Enforced inside RELAY's database using transactional **Idempotency Keys** + **Fencing Tokens** + **Optimistic Locking**, ensuring duplicate messages or retries apply at most one authoritative state transition.

### 7.2 Concrete Concurrency & Consistency Mechanisms

| Mechanism | How RELAY Implements It (`PROPOSED`) | Failure Prevented |
| :--- | :--- | :--- |
| **Transactional Outbox** | State transition and job/event insertion occur in the **same DB transaction**. A relay worker publishes committed outbox rows asynchronously. | Lost tasks or phantom events when process crashes between DB write and queue publish. |
| **Atomic Task Claiming** | Scheduler claims `READY` tasks via relational row lock (`SELECT ... FOR UPDATE SKIP LOCKED`) and sets `assigned_executor_id` + `lease_expires_at`. | Duplicate simultaneous claims by competing workers/executors (`THR-WF-003`). |
| **Execution Leases & Heartbeats** | Every attempt has a finite lease (e.g., 30s–300s). Long-running executors send periodic heartbeats renewing `lease_expires_at` up to `deadline_at`. | Zombie tasks stuck forever after an executor/agent crashes silently. |
| **Monotonic Fencing Tokens** | Each attempt increments `task.fencing_token` (bigint: 1, 2, 3...). Every heartbeat, progress update, and result submission must echo the exact active `fencing_token`. | Split-brain late/delayed callbacks from a paused or zombie Attempt #1 overwriting Attempt #2's state. |
| **Optimistic Locking (`version`)** | Every workflow/task update executes `WHERE id = $1 AND version = $2` and increments `version`. Mismatches abort and retry or return `409 Conflict`. | Lost updates under concurrent API/worker mutations. |
| **Idempotency Keys** | Client API mutations require `Idempotency-Key` stored transactionally with request payload hash + cached response. Outbound executor calls pass deterministic `relay_idempotency_key = hash(workflow_id, task_id, logical_run)`. | Duplicate workflow creations, duplicate approvals, duplicate webhook/callback processing (`UC-014`). |
| **Out-of-Order & Delayed Callbacks** | Callbacks referencing a superseded `fencing_token` or a task already in `COMPLETED`/`CANCELLED` are rejected cleanly (`409 Conflict`) and recorded in audit telemetry for orphan side-effect awareness. | State regression or silent corruption from late network packets. |
| **Crash Recovery (Server/Worker)** | All workers are strictly stateless. On restart, the Lease Reaper and Outbox Relay reconstruct all pending work purely from the relational database (`UC-017`). | Lost execution context across deployments or container crashes. |

---

## 8. Retry and Recovery Policies (`PROPOSED`)

### 8.1 Error Classification Matrix

| Error Category | Examples | Default Automatic Retry? | Action |
| :--- | :--- | :--- | :--- |
| **Transient Infrastructure** | HTTP 502/503/504, DNS blip, connection reset before write, worker OOM/crash | **Yes** (if `side_effect_class != NON_IDEMPOTENT_EXTERNAL`) | Exponential backoff + jitter |
| **Rate Limit** | HTTP 429 (`Retry-After`) | **Yes** (respect `Retry-After`) | Deferred retry; throttle connector bucket |
| **Ambiguous Network Timeout** | Timeout *after* sending request to `NON_IDEMPOTENT_EXTERNAL` endpoint | **NO** (`CONFIRMED` safety rule) | Mark `PERMANENT_FAILURE` (`AMBIGUOUS_SIDE_EFFECT`); alert operator |
| **Deterministic Validation / Client Error** | HTTP 400/422, invalid input mapping, bad capability version | **No** (same input will fail again) | Mark `PERMANENT_FAILURE`; surface diagnostics |
| **Auth / Permission Error** | HTTP 401/403, expired OAuth token, revoked agent | **No** | Pause/fail task; alert admin to re-authorize (`UC-020`) |
| **AI Verification Failure** | Malformed JSON, failed deterministic assertion | **Bounded** (e.g., max 2 attempts with error feedback, only for `NONE` side effect) | Retry with structured error feedback or reassign to alternate/human executor |
| **Security / Policy Violation** | Disallowed AI tool call, SSRF attempt, signature mismatch | **NEVER** | Immediate `PERMANENT_FAILURE` + high-severity security alert |

### 8.2 Backoff, Jitter, Retry Budgets & Dead-Letter Handling
- **Formula:** `delay = min(max_backoff, base_delay * (multiplier ^ (attempt - 1)))` with **Full Jitter** (`random(0, delay)`) to prevent thundering-herd retry storms during upstream outages.
- **Retry Budgets:** Both per-task (`max_attempts`, e.g., default `3`, max `10`) and per-workspace rolling retry budget (e.g., max 20% of tasks retrying simultaneously per integration) prevent cascading queue exhaustion.
- **Dead-Letter Handling:** Exhausted or unrecoverable outbox/task jobs are moved to a queryable dead-letter state (`PERMANENT_FAILURE` + `dead_letter_reason`) surfaced directly in the Operator Dashboard—never silently dropped.
- **Alternative Executor Reassignment (`P1` automated / `P0` manual):** If Executor A fails due to unavailability or repeated errors, Recovery Service excludes Executor A for that task and assigns Executor B if B holds the required capability, workspace authorization, and healthy circuit-breaker status.
- **Why Blind Retries on External Side Effects Are Dangerous (`CONFIRMED`):** If Task 4 charges a customer card or emails 500 partners and times out while waiting for the HTTP 200 response, blindly retrying can double-charge the customer or spam partners. RELAY therefore makes `side_effect_class` mandatory on every capability and task.

---

## 9. Compensation and Rollback (`PROPOSED`)

RELAY strictly distinguishes **Database Rollback** from **Business Compensation**:

| Concept | Scope | Feasibility |
| :--- | :--- | :--- |
| **Transactional Rollback** | Internal RELAY database mutations within a single ACID transaction. | Guaranteed atomic; used for every internal state transition. |
| **Business Compensation (Saga Pattern)** | Already-completed external side effects (e.g., published document, sent notification, charged account, created CRM record). | **Best-effort forward action**; not every real-world or external API operation is reversible! |

### Compensation Rules (`PROPOSED`)
1. **Never assume reversibility:** Each capability explicitly declares whether a `compensating_capability_ref` exists (e.g., `cms.unpublish_document` compensates `cms.publish_document`; `email.send` declares `COMPENSATION_IMPOSSIBLE`).
2. **Preserve verified work by default:** Failed downstream tasks do **not** automatically trigger compensation of healthy upstream work; compensation runs only on explicit workflow cancellation policy or explicit operator-triggered compensation plan (`P1`).
3. **Compensations are first-class tasks:** Any compensating action runs through the same lease, idempotency, verification, and audit machinery—if a compensation itself fails, it escalates to an operator with complete visibility rather than failing silently.
