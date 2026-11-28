# RELAY — Failure Modes & Mitigations Register

> **Document Status:** `PROPOSED` (Operational Resilience & Failure Engineering Register) | `CONFIRMED` (Core Principle: Assume Failures Happen; Honest Limits on Automatic Recovery)  
> **Last Updated:** 2026-11-28  
> **Owner:** Distributed Systems, SRE & Principal Architecture  
> **Core Engineering Principle:** Every entry explicitly separates **Prevention** (stop it happening), **Detection** (observe it fast), **Mitigation** (contain blast radius/impact), and **Recovery** (restore forward progress—or explicitly document when automatic recovery is **impossible** and human action is mandatory).

---

## Register Field Guide (14 Mandatory Fields per Failure Mode)

1. **ID** | 2. **Description** | 3. **Trigger** | 4. **Root Cause** | 5. **Affected Components** | 6. **User Impact** | 7. **Technical Impact** | 8. **Severity** | 9. **Detection** | 10. **Prevention** | 11. **Mitigation (Impact Limitation)** | 12. **Recovery** | 13. **Required Test Cases** | 14. **Remaining Risk**

---

## 1. Workflow Failures (`FM-WF-001` to `FM-WF-009`)

### `FM-WF-001` — Workflow stuck indefinitely
- **Description:** An `ACTIVE` workflow stops making progress with no tasks running and no terminal state reached.
- **Trigger:** Lost outbox event, unhandled edge condition, orphaned `READY` task, or forgotten approval without deadline.
- **Root Cause:** Missing periodic sweep, non-transactional event publish, or unbounded timeout.
- **Affected Components:** Workflow Engine, Scheduler, Outbox Relay, Approvals.
- **User Impact:** Business process stalls silently past SLA without clear reason.
- **Technical Impact:** Zombie workflows accumulate open resources and stale leases.
- **Severity:** `HIGH`
- **Detection:** Stuck-workflow watchdog metric (`active_workflow_idle_seconds > threshold`) + operator dashboard "Stalled" alert.
- **Prevention:** Transactional outbox; mandatory deadlines on leases & approvals; exhaustive state-machine tests.
- **Mitigation:** Surface exact blocking task & wait reason prominently in UI.
- **Recovery:** Watchdog reconciles orphaned `READY` tasks and expired leases automatically; if blocked on human/external dependency, alerts operator for manual intervention (`UC-009`).
- **Required Test Cases:** `TC-REL-002`, `TC-REL-003`, `TC-VER-007`.
- **Remaining Risk:** Legitimately long-running manual steps if user sets an excessively distant deadline.

### `FM-WF-002` — Invalid workflow definition
- **Description:** Workflow contains malformed task schemas, invalid input mappings, or unsupported capability versions.
- **Trigger:** Manual API authoring error or faulty AI planner output.
- **Root Cause:** Schema mismatch or unvalidated definition mutation.
- **Affected Components:** Workflow Management Service, Deterministic Validator, AI Planner.
- **User Impact:** Workflow fails immediately or unpredictably mid-run.
- **Technical Impact:** Runtime serialization/deserialization crashes.
- **Severity:** `MEDIUM`
- **Detection:** Pre-flight validator failure (`VALIDATING -> DRAFT`) returning structured field errors.
- **Prevention:** Strict JSON Schema + data-mapping validation gate before `READY`.
- **Mitigation:** Block activation completely; never allow invalid graph into `ACTIVE`.
- **Recovery:** User corrects highlighted fields in `DRAFT` or regenerates plan.
- **Required Test Cases:** `TC-WFC-003`, `TC-WFC-006`, `TC-WFC-007`.
- **Remaining Risk:** Semantically valid JSON schema that still reflects wrong business intent.

### `FM-WF-003` — Cyclic dependencies
- **Description:** Task graph contains a cycle (`A -> B -> A` or self-loop `A -> A`).
- **Trigger:** User or AI planner links downstream output back to an upstream dependency.
- **Root Cause:** Missing topological validation.
- **Affected Components:** Dependency Engine, Validator.
- **User Impact:** Tasks wait on each other forever; workflow can never finish.
- **Technical Impact:** Infinite loop if naive graph traversal used.
- **Severity:** `HIGH`
- **Detection:** Iterative Kahn's topological sort detects `visited < total_tasks` during `VALIDATING`.
- **Prevention:** DB check constraint `upstream_task_id <> downstream_task_id` + mandatory full DAG acyclicity check prior to `READY`.
- **Mitigation:** Return exact cycle node list (`WORKFLOW_CYCLE_DETECTED`) and keep workflow in `DRAFT`.
- **Recovery:** User breaks cycle in builder and re-validates.
- **Required Test Cases:** `TC-WFC-004`, randomized graph property tests.
- **Remaining Risk:** Indirect cycles across *separate* workflows triggered via external webhooks (mitigated via workflow depth/rate caps).

### `FM-WF-004` — Missing dependencies
- **Description:** Dependency edge references a non-existent or deleted `task_id`, or required upstream capability is unresolved.
- **Trigger:** Partial task deletion in builder or hallucinated AI task reference.
- **Root Cause:** Missing referential integrity validation.
- **Affected Components:** Workflow Management, Database, Dependency Engine.
- **User Impact:** Downstream task can never become `READY`.
- **Technical Impact:** Orphaned edge rows or null-reference exceptions.
- **Severity:** `MEDIUM`
- **Detection:** Foreign key constraint rejection + `VALIDATING` referential check.
- **Prevention:** Relational FK constraints (`dependencies.upstream_task_id -> tasks.task_id`) + atomic `PUT /definition` replacement.
- **Mitigation:** Keep workflow in `DRAFT` with clear missing-link diagnostics.
- **Recovery:** Re-link dependency or remove broken edge in `DRAFT`.
- **Required Test Cases:** `TC-WFC-003`, `TC-WFC-005`.
- **Remaining Risk:** Minimal once FK constraints and validator are enforced.

### `FM-WF-005` — Incorrect dependency evaluation
- **Description:** Downstream task starts before all upstream dependencies finish, or fails to unlock after all dependencies complete (especially on conditional fan-in joins).
- **Trigger:** Bug in join logic or concurrent completion of two parallel parents.
- **Root Cause:** Non-atomic read of sibling statuses without locking the downstream task row.
- **Affected Components:** Workflow Execution Engine, Dependency Engine.
- **User Impact:** Premature execution with missing data, or stalled fan-in join.
- **Technical Impact:** Data corruption or deadlocked workflow.
- **Severity:** `CRITICAL`
- **Detection:** Invariant check (`downstream.started_at < upstream.completed_at`) + stuck-workflow watchdog.
- **Prevention:** Lock downstream task row inside DB transaction when evaluating `ALL(upstream.status IN ('COMPLETED', 'SKIPPED_CONDITION'))`.
- **Mitigation:** Downstream input resolver rejects missing verified upstream outputs before dispatch.
- **Recovery:** Re-run stuck-join reconciliation sweep; if premature run occurred, mark failed/compensate and re-execute cleanly.
- **Required Test Cases:** `TC-WFE-003`, `TC-WFE-004`, `TC-WFE-005`, concurrent fan-in race tests.
- **Remaining Risk:** Complex user-authored conditional expressions yielding unexpected false joins (mitigated via visual branch preview).

### `FM-WF-006` — Concurrent state transitions
- **Description:** Two concurrent actions (e.g., Operator clicks Pause while Worker marks final task Completed) race on the workflow row.
- **Trigger:** Simultaneous user API request and background worker transition.
- **Root Cause:** Missing row locking / optimistic concurrency control.
- **Affected Components:** Workflow Engine, Database.
- **User Impact:** Confusing status flips or lost cancel/pause requests.
- **Technical Impact:** Illegal hybrid state or lost update.
- **Severity:** `HIGH`
- **Detection:** Optimistic lock conflict metrics (`409 VERSION_CONFLICT`).
- **Prevention:** Mandatory `version` column check + deterministic DB transaction row locking (`workflow` then `task`).
- **Mitigation:** Losing caller receives clean `409` and refreshes authoritative state.
- **Recovery:** Automated worker retries transition evaluation against fresh state; user sees latest state immediately.
- **Required Test Cases:** Parallel state-transition race test suite (`TESTING_STRATEGY.md` Section 5).
- **Remaining Risk:** Minimal inside single relational database.

### `FM-WF-007` — Partial workflow completion
- **Description:** Tasks 1–3 succeed, but Task 4 fails permanently, leaving workflow partially executed.
- **Trigger:** Unrecoverable downstream failure, exhausted retries, or approval rejection.
- **Root Cause:** Inherent reality of multi-step distributed work.
- **Affected Components:** Workflow Engine, Recovery Service.
- **User Impact:** Outcome incomplete, yet early verified artifacts still have value.
- **Technical Impact:** Requires preserving completed work without corrupting overall terminal status.
- **Severity:** `MEDIUM`
- **Detection:** Workflow enters `RECOVERING` or `FAILED` while retaining `completed_task_count > 0`.
- **Prevention:** Cannot be fully prevented externally; reduced via pre-flight checks & fallback executors.
- **Mitigation:** **Strictly preserve Tasks 1–3 `COMPLETED` outputs (`CONFIRMED` core principle)**; allow independent sibling branches to complete unless `FAIL_FAST`.
- **Recovery:** Operator fixes issue (e.g., refreshes expired token or reassigns Task 4) and resumes from Task 4 without re-running Tasks 1–3 (`UC-009`), or exports completed artifacts and cancels/compensates.
- **Required Test Cases:** `TC-REC-004`, `TC-REC-007`.
- **Remaining Risk:** Upstream external side effects may still require manual business cleanup if downstream is permanently abandoned.

### `FM-WF-008` — Workflow state corruption
- **Description:** Workflow status disagrees with aggregate task states (e.g., workflow `COMPLETED` while a required task is `RUNNING` or `FAILED`).
- **Trigger:** Partial non-transactional update, buggy migration, or direct manual DB edit.
- **Root Cause:** Bypassing state-machine service or lacking ACID transaction boundaries.
- **Affected Components:** Workflow Engine, Database.
- **User Impact:** False confidence of completion or unmanageable UI state.
- **Technical Impact:** Broken downstream audit and settlement integrity.
- **Severity:** `CRITICAL`
- **Detection:** Scheduled State-Invariant Auditor checking workflow/task consistency rules across active & recently finished workflows.
- **Prevention:** Single atomic DB transaction updating task + evaluating workflow terminal transition; strict DB constraints; forbid ad-hoc production DB writes.
- **Mitigation:** Immediately flag affected workflow as `NEEDS_OPERATOR_AUDIT` and block automated settlement.
- **Recovery:** **Cannot be safely auto-guessed** — requires engineering/operator inspection of immutable `workflow_events` & `audit_logs` to repair deterministically.
- **Required Test Cases:** State invariant property tests across randomized execution traces.
- **Remaining Risk:** Operator error during emergency manual DB repair.

### `FM-WF-009` — Cancellation during active execution
- **Description:** User cancels a workflow while tasks are actively running against external APIs or AI agents.
- **Trigger:** `POST /workflows/{id}/cancel` (`UC-011`).
- **Root Cause:** Asynchronous external executors cannot always be halted instantaneously.
- **Affected Components:** Workflow Engine, Executors, Integration Connectors, Solana Adapter (`P1`).
- **User Impact:** Uncertainty over what already happened vs. what was stopped.
- **Technical Impact:** Late callbacks or orphaned external side effects.
- **Severity:** `MEDIUM`
- **Detection:** `CANCELLING` drain tracker + rejected late-submission logs (`TASK_CANCELLED`).
- **Prevention:** Explicit two-phase `CANCELLING -> CANCELLED` state immediately halting all `PENDING`/`READY` tasks and sending cancel signals on heartbeat/webhook.
- **Mitigation:** Revoke active leases, reject late result submissions cleanly (`409`), surface explicit list of tasks that were in-flight at cancel time.
- **Recovery:** Run configured compensating actions (`P1`) or surface manual cleanup checklist; unwind eligible unverified Solana escrow (`P1`).
- **Required Test Cases:** `TC-WFE-009`, cancel-during-running race test.
- **Remaining Risk:** External non-reversible side effects already committed milliseconds before cancel arrived (**cannot be automatically undone**).

---

## 2. Task Failures (`FM-TASK-001` to `FM-TASK-009`)

### `FM-TASK-001` — Task never assigned
- **Description:** A `READY` task remains unassigned indefinitely.
- **Trigger:** No healthy/verified executor supports the required capability, or all matching executors are at max concurrency / revoked.
- **Root Cause:** Executor pool depletion or missing capability binding.
- **Affected Components:** Task Scheduler, Executor Registry.
- **User Impact:** Workflow stalls waiting for an executor.
- **Technical Impact:** Growing `READY` queue age.
- **Severity:** `HIGH`
- **Detection:** Alert when `now() - task.ready_at > assignment_sla_threshold`.
- **Prevention:** Pre-flight validation verifies at least one active matching capability/executor exists before activation.
- **Mitigation:** Surface clear status `"Waiting for available executor for capability X"` in UI.
- **Recovery:** Automatically assigns once executor recovers/scales, or prompts operator to manually assign an alternative/human executor.
- **Required Test Cases:** `TC-ASG-005`, `TC-ASG-006`.
- **Remaining Risk:** Zero human/external capacity exists in workspace until admin provisions one.

### `FM-TASK-002` — Executor disappears silently
- **Description:** Human closes laptop or remote agent process is killed without reporting failure.
- **Trigger:** Crash, power loss, user abandonment, or silent network drop.
- **Root Cause:** Lack of explicit failure signal from dead participant.
- **Affected Components:** Lease Reaper, Assignments, Recovery Service.
- **User Impact:** Task appears "running" while nothing is actually happening.
- **Technical Impact:** Held lock/lease blocks workflow progress.
- **Severity:** `HIGH`
- **Detection:** Lease Reaper detects `lease_expires_at < now()` (missed heartbeats).
- **Prevention:** Mandatory bounded `lease_duration_sec` on every assignment; zero infinite leases.
- **Mitigation:** Revoke lease, increment `fencing_token` so ghost executor cannot corrupt future attempts.
- **Recovery:** If safe (`NONE`/`IDEMPOTENT_EXTERNAL`), automatically requeue/reassign (`UC-009`); if `NON_IDEMPOTENT_EXTERNAL`, escalate to human review (`FM-TASK-008`).
- **Required Test Cases:** `TC-ASG-007`, `TC-REL-002`, `TC-REC-003`.
- **Remaining Risk:** Delay equal to `lease_duration_sec` before disappearance is detected.

### `FM-TASK-003` — Executor becomes unavailable
- **Description:** Executor endpoint returns 503/connection refused or health check fails continuously.
- **Trigger:** External service deployment crash, outage, or network partition.
- **Root Cause:** Upstream executor downtime.
- **Affected Components:** Executor Registry, Scheduler, Recovery Service.
- **User Impact:** Task dispatch fails.
- **Technical Impact:** Repeated failed dispatches waste worker cycles.
- **Severity:** `HIGH`
- **Detection:** Executor health probe & consecutive failure threshold trips circuit breaker (`UNAVAILABLE`).
- **Prevention:** Support multiple executors per capability where redundancy matters.
- **Mitigation:** Circuit breaker immediately stops routing new tasks to the unavailable executor.
- **Recovery:** Reassign to healthy alternate executor (`P1`) or retry with exponential backoff + jitter once half-open probe succeeds.
- **Required Test Cases:** `TC-ASG-005`, `TC-REC-002`, `TC-REC-003`.
- **Remaining Risk:** Single-executor dependency cannot recover until that executor returns or human substitutes.

### `FM-TASK-004` — Task runs beyond its deadline
- **Description:** Executor keeps sending heartbeats, but total elapsed time breaches `task.deadline_at`.
- **Trigger:** Slow external job, stalled human, or inefficient agent run.
- **Root Cause:** Processing exceeds business SLA.
- **Affected Components:** Lease Reaper, Workflow Engine.
- **User Impact:** Workflow misses promised delivery time.
- **Technical Impact:** Resource hold beyond acceptable window.
- **Severity:** `MEDIUM`
- **Detection:** Deadline sweeper compares `now() > task.deadline_at` independently of heartbeat renewals.
- **Prevention:** Heartbeats are capped at `min(now + lease_duration, task.deadline_at)`.
- **Mitigation:** Transition task to `EXPIRED`, signal cancellation on next heartbeat, prevent late result acceptance.
- **Recovery:** Route to recovery/escalation policy or fail task cleanly.
- **Required Test Cases:** `TC-ASG-007`, deadline expiry test.
- **Remaining Risk:** Work already in progress on external system may finish after deadline unnoticed.

### `FM-TASK-005` — Duplicate execution
- **Description:** Same task executes twice concurrently or sequentially after retry.
- **Trigger:** Network timeout, duplicate dispatch, or client retry.
- **Root Cause:** At-least-once delivery encountering non-deduplicated target.
- **Affected Components:** Scheduler, Executors, API Idempotency Layer.
- **User Impact:** Duplicate external actions or conflicting results.
- **Technical Impact:** Double side effects or wasted compute.
- **Severity:** `CRITICAL`
- **Detection:** Duplicate `Idempotency-Key` hits, stale `fencing_token` rejections, attempt count > 1 telemetry.
- **Prevention:** Atomic `SKIP LOCKED` claims, partial unique active-lease index, deterministic `outbound_idempotency_key`, mandatory `side_effect_class`.
- **Mitigation:** Reject late duplicate submissions (`409`); block automatic retry on ambiguous non-idempotent tasks.
- **Recovery:** Run compensating action or notify operator to reconcile external system manually.
- **Required Test Cases:** `TC-ASG-003`, `TC-ASG-004`, `TC-REL-001`.
- **Remaining Risk:** External APIs lacking idempotency support cannot be mathematically protected against timeout-induced duplication (**honest boundary**).

### `FM-TASK-006` — Invalid task output
- **Description:** Executor returns syntactically malformed JSON, wrong types, or business-rule violations.
- **Trigger:** Buggy executor, schema drift, or AI hallucination.
- **Root Cause:** Unchecked producer output.
- **Affected Components:** Verification Service, Downstream Tasks.
- **User Impact:** Task does not complete on first attempt.
- **Technical Impact:** Would crash downstream tasks if allowed through.
- **Severity:** `HIGH`
- **Detection:** Independent JSON Schema & deterministic assertion gates fail in `VERIFYING`.
- **Prevention:** Publish versioned output schemas to executors; strict structured outputs for AI.
- **Mitigation:** Block downstream unlock completely; preserve exact diagnostic error list.
- **Recovery:** Bounded retry with schema feedback (if `NONE` side effect) or reassign/escalate to human (`UC-007`, `UC-009`).
- **Required Test Cases:** `TC-VER-002`, `TC-VER-004`, `TC-AI-002`.
- **Remaining Risk:** Structurally valid output with subtle factual errors not covered by deterministic rules.

### `FM-TASK-007` — Incomplete output
- **Description:** Executor submits metadata claiming completion, but referenced object-storage artifact is missing, 0 bytes, or fails SHA-256 verification.
- **Trigger:** Interrupted file upload or partial write prior to submission.
- **Root Cause:** Client submitted completion before finalizing storage upload.
- **Affected Components:** Verification Service, Object Storage.
- **User Impact:** Broken artifact downstream.
- **Technical Impact:** Checksum mismatch or missing object (`404`).
- **Severity:** `HIGH`
- **Detection:** Verification Service performs `HEAD` + checksum verification on every declared `artifact_ref` before passing `VERIFYING`.
- **Prevention:** Enforce required fields + non-empty artifact checks in verification gates.
- **Mitigation:** Fail verification immediately (`ARTIFACT_INTEGRITY_FAILED`) before unlocking downstream tasks.
- **Recovery:** Retry upload/execution cleanly via `RETRYABLE_FAILURE`.
- **Required Test Cases:** `TC-VER-003`.
- **Remaining Risk:** Truncated content that was hashed *after* truncation by a buggy executor (caught by content/schema rules).

### `FM-TASK-008` — Task fails after external side effects
- **Description:** Executor successfully charges a card, publishes a post, or sends an email, then crashes or times out before returning `200` to RELAY.
- **Trigger:** Network cut right after external write commits.
- **Root Cause:** Absence of atomic distributed transactions between RELAY and external systems.
- **Affected Components:** Integration Connectors, Recovery Service, Operator UI.
- **User Impact:** Real-world action occurred, yet task is marked failed/unknown.
- **Technical Impact:** Blind retry would duplicate the irreversible external action!
- **Severity:** `CRITICAL`
- **Detection:** Lease expiry / timeout on task with `side_effect_class = NON_IDEMPOTENT_EXTERNAL`.
- **Prevention:** Prefer idempotent external APIs (`Idempotency-Key` headers) wherever supported; keep external-write tasks small and isolated right after human approval.
- **Mitigation:** **Strictly disable automatic blind retry (`CONFIRMED` safety invariant)**; transition to `PERMANENT_FAILURE` (`AMBIGUOUS_SIDE_EFFECT`).
- **Recovery:** If provider exposes a read/reconcile endpoint (`Gate 4`), query external state to confirm whether write succeeded (`P1`); otherwise **automatic recovery is impossible** — alert operator to verify externally and explicitly choose *Mark Confirmed*, *Compensate*, or *Acknowledge Risk & Retry*.
- **Required Test Cases:** `TC-REL-007`, `TC-REC-005`.
- **Remaining Risk:** Requires human verification when external service offers neither idempotency nor queryable transaction logs.

### `FM-TASK-009` — Task becomes impossible to recover
- **Description:** Retries exhausted, no alternate executor exists, external target deleted, or human approver rejected terminally.
- **Trigger:** Deterministic failure, budget exhaustion, or permanent external error (`404`/`410`).
- **Root Cause:** Underlying goal cannot be satisfied with current inputs/resources.
- **Affected Components:** Recovery Service, Workflow Engine, Notifications.
- **User Impact:** Workflow cannot finish automatically.
- **Technical Impact:** Affected branch halts permanently.
- **Severity:** `HIGH`
- **Detection:** Transition to `PERMANENT_FAILURE` + `RecoveryOperation(FAILED)`.
- **Prevention:** Pre-flight checks and flexible fallback policies reduce frequency.
- **Mitigation:** **Preserve all completed upstream & sibling work**; clearly document exact blocking root cause and affected downstream nodes.
- **Recovery:** **No automatic recovery possible.** Notify workflow owner/operator (`UC-019`) with clear manual actions: edit/override input in manual recovery, export partial outputs, run compensating actions, or cancel workflow.
- **Required Test Cases:** `TC-REL-008`, `TC-REC-005`, `TC-REC-006`.
- **Remaining Risk:** Permanent business failure requiring manual out-of-band resolution.

---

## 3. Integration Failures (`FM-INT-001` to `FM-INT-008`)

### `FM-INT-001` — External API unavailable
- **Description:** Connected SaaS/HTTP API returns 502/503/504 or refuses TCP connections.
- **Trigger:** Third-party outage or maintenance window.
- **Root Cause:** External dependency downtime.
- **Affected Components:** Integration Connectors, Circuit Breakers, Recovery Service.
- **User Impact:** Dependent tasks delayed.
- **Technical Impact:** Worker threads/sockets could block if timeouts missing.
- **Severity:** `HIGH`
- **Detection:** Outbound HTTP error telemetry + integration health status flips to `DEGRADED`/`OPEN`.
- **Prevention:** Strict connect + read timeouts; per-integration circuit breakers; bulkheaded worker pools.
- **Mitigation:** Isolate outage strictly to affected integration; healthy workflows remain unaffected.
- **Recovery:** Exponential backoff + jitter retry for safe tasks; fallback provider if configured (`P1`); operator notification if prolonged.
- **Required Test Cases:** `TC-REC-001`, `TC-REC-002`, external 503 circuit-breaker test.
- **Remaining Risk:** Extended vendor outage exceeding workflow deadline.

### `FM-INT-002` — External API rate limit reached
- **Description:** Upstream service responds with HTTP `429 Too Many Requests`.
- **Trigger:** High parallel fan-out across tasks sharing one external API credential.
- **Root Cause:** Exceeding vendor quota.
- **Affected Components:** Integration Connectors, Scheduler.
- **User Impact:** Slower throughput on affected tasks.
- **Technical Impact:** Naive immediate retries worsen throttling and risk vendor ban.
- **Severity:** `MEDIUM`
- **Detection:** `EXT_RATE_LIMITED` counter and `Retry-After` header parsing.
- **Prevention:** Per-integration outbound rate-limit token bucket configured on connector.
- **Mitigation:** Immediately honor `Retry-After` header + jitter; pause new dispatches against that integration credential temporarily.
- **Recovery:** Automatically resume deferred tasks after cooldown window.
- **Required Test Cases:** Mock `429` + `Retry-After` backoff compliance test.
- **Remaining Risk:** Shared vendor limits consumed externally outside RELAY.

### `FM-INT-003` — Integration authentication token expires / revoked
- **Description:** External OAuth access/refresh token expires or API key is revoked (`401`/`403`).
- **Trigger:** Token TTL elapsed, user changed password at SaaS vendor, or admin rotated key externally.
- **Root Cause:** Credential lifecycle drift.
- **Affected Components:** Credential Proxy, Integration Connectors, Notifications.
- **User Impact:** Tasks fail until integration is re-authorized.
- **Technical Impact:** Auto-retrying invalid credentials wastes retries and may lock vendor accounts.
- **Severity:** `HIGH`
- **Detection:** `EXT_AUTH_EXPIRED` mapping on HTTP 401/403 (after single OAuth refresh attempt if refresh token exists).
- **Prevention:** Proactive background OAuth token refresh before expiry; token expiry monitoring.
- **Mitigation:** Mark integration `AUTH_EXPIRED`; **stop automatic retries immediately**; pause dependent workflows cleanly.
- **Recovery:** Alert workspace admin with direct deep link to re-authorize integration (`UC-020`), then resume paused tasks. (**Automatic recovery impossible once refresh token is revoked.**)
- **Required Test Cases:** Expired OAuth token no-retry-loop & re-auth resume test.
- **Remaining Risk:** Delayed admin response causing workflow deadline breach.

### `FM-INT-004` — External API response schema changes (drift)
- **Description:** Third-party vendor silently renames/removes JSON fields or alters response format.
- **Trigger:** Unannounced external API breaking change.
- **Root Cause:** External schema drift.
- **Affected Components:** Integration Connectors, Verification Service.
- **User Impact:** Task fails verification rather than corrupting downstream steps.
- **Technical Impact:** Deserialization / JSON Schema validation errors.
- **Severity:** `HIGH`
- **Detection:** `EXT_SCHEMA_DRIFT` error spike in Verification Service.
- **Prevention:** Pin external API versions via headers/paths; contract tests against staging mocks.
- **Mitigation:** Block corrupted output at Verification Gate 1; surface exact schema diff diagnostics.
- **Recovery:** **Automatic recovery impossible** — developer updates connector/capability adapter version and resumes task.
- **Required Test Cases:** `TC-VER-004`, schema-drift contract test.
- **Remaining Risk:** Undocumented semantic meaning changes inside identically typed fields.

### `FM-INT-005` — Inbound webhook arrives late
- **Description:** External asynchronous callback arrives after the task lease or deadline already expired (or after reassignment succeeded).
- **Trigger:** External provider queue backlog or network delay.
- **Root Cause:** Asynchronous transport jitter.
- **Affected Components:** Webhook Ingress, Workflow Engine.
- **User Impact:** None if already recovered cleanly; operator informed if late side effect occurred.
- **Technical Impact:** Must not overwrite newer attempt or terminal state.
- **Severity:** `MEDIUM`
- **Detection:** `fencing_token` / state check flags late webhook in audit telemetry.
- **Prevention:** Reasonable deadline budgets matching external SLA.
- **Mitigation:** Reject mutation cleanly (`409` / `200 ignored-stale` per provider semantics so provider doesn't retry forever) without corrupting current task state.
- **Recovery:** Log orphan callback event for operator audit visibility.
- **Required Test Cases:** `TC-REL-004`.
- **Remaining Risk:** Duplicate external state if replacement attempt also wrote externally.

### `FM-INT-006` — Inbound webhook arrives twice (or N times)
- **Description:** External webhook provider retries delivery after slow ACK, sending identical event multiple times.
- **Trigger:** Provider at-least-once webhook delivery.
- **Root Cause:** Normal distributed webhook behavior.
- **Affected Components:** Webhook Ingress, Idempotency Store.
- **User Impact:** Zero if handled cleanly.
- **Technical Impact:** Duplicate processing if not deduplicated.
- **Severity:** `HIGH`
- **Detection:** Transactional deduplication hit on `(integration_id, provider_event_id)`.
- **Prevention:** Mandatory transactional idempotency check using provider event ID + fast async enqueue (`202 Accepted`).
- **Mitigation:** Return cached `200 OK` immediately on duplicate delivery.
- **Recovery:** Self-handled transparently.
- **Required Test Cases:** `TC-REL-001`.
- **Remaining Risk:** Providers omitting unique event IDs (mitigated via deterministic hash of canonical signed payload + timestamp).

### `FM-INT-007` — Inbound webhooks arrive out of order
- **Description:** `completed` webhook arrives before `started` webhook, or an older status update arrives after a newer terminal event.
- **Trigger:** Concurrent provider workers or network rerouting.
- **Root Cause:** Unordered internet packet/webhook delivery.
- **Affected Components:** Webhook Ingress, Task State Machine.
- **User Impact:** None if state machine rejects regressions.
- **Technical Impact:** Naive state overwrite could regress `COMPLETED` back to `RUNNING`.
- **Severity:** `HIGH`
- **Detection:** State machine rejects backward transitions; sequence/timestamp comparison logs out-of-order receipt.
- **Prevention:** Strict monotonic state machine (never regress terminal states) + event timestamp/sequence checks.
- **Mitigation:** Safely ignore obsolete out-of-order status notifications while auditing receipt.
- **Recovery:** Reconcile authoritative state via provider GET endpoint if ambiguity exists.
- **Required Test Cases:** `TC-REL-005`.
- **Remaining Risk:** Missing intermediate progress telemetry (acceptable; terminal state stays accurate).

### `FM-INT-008` — External service returns malformed / oversized data
- **Description:** External API returns HTML 500 error page instead of JSON, invalid UTF-8, or a 500 MB stream.
- **Trigger:** Reverse proxy crash at external vendor or hostile endpoint.
- **Root Cause:** Unchecked response streaming/parsing.
- **Affected Components:** Integration Connectors, Worker Memory.
- **User Impact:** Task fails cleanly with normalized error.
- **Technical Impact:** OOM crash or parser panic if unbounded.
- **Severity:** `HIGH`
- **Detection:** Bounded stream reader aborts at byte limit (`EXT_RESPONSE_TOO_LARGE`) or `Content-Type` / JSON parse error.
- **Prevention:** Hard response byte ceiling (e.g., 5 MB for JSON APIs, streamed directly to object storage for large files), strict parser timeouts.
- **Mitigation:** Truncate redacted error snippet; never crash worker process.
- **Recovery:** Classify transient 5xx HTML proxy page as `RETRYABLE_FAILURE`; persistent malformed 200 response as `PERMANENT_FAILURE`.
- **Required Test Cases:** Oversized & malformed HTML-on-200 external response tests.
- **Remaining Risk:** Minimal once streaming size caps are enforced.

---

## 4. AI Failures (`FM-AI-001` to `FM-AI-010`)

### `FM-AI-001` — Planner creates invalid dependencies
- **Description:** AI planner emits cyclic edges, missing task IDs, or broken data mappings.
- **Trigger:** Probabilistic LLM planning error.
- **Root Cause:** LLMs do not guarantee formal graph invariants.
- **Affected Components:** AI Planning Service, Deterministic Validator.
- **User Impact:** Delay during plan generation.
- **Technical Impact:** Invalid proposal rejected before reaching engine.
- **Severity:** `MEDIUM`
- **Detection:** Deterministic DAG & schema validator catches error immediately.
- **Prevention:** Strict structured JSON output schema + explicit DAG constraints in system prompt.
- **Mitigation:** Proposal stays strictly in `DRAFT`; never activated.
- **Recovery:** Bounded automated repair prompt (max 2 retries feeding exact cycle/mapping errors); fallback to user editing in Manual Builder (`UC-003`).
- **Required Test Cases:** `TC-WFC-007`, `TC-AI-002`.
- **Remaining Risk:** Suboptimal but acyclic task ordering (caught during mandatory human review).

### `FM-AI-002` — AI invents unavailable capabilities
- **Description:** Planner hallucinates a capability slug like `stripe.auto_refund@9.0` that does not exist in the workspace registry.
- **Trigger:** LLM hallucination beyond provided catalog.
- **Root Cause:** Probabilistic token generation.
- **Affected Components:** AI Planning Service, Capability Registry.
- **User Impact:** Proposed task cannot execute automatically until resolved.
- **Technical Impact:** Scheduler lookup failure if unvalidated.
- **Severity:** `MEDIUM`
- **Detection:** Registry cross-check rejects unregistered `capability_id`.
- **Prevention:** Pass exact authorized capability enum/catalog to planner; validate every referenced ID deterministically.
- **Mitigation:** Convert hallucinated step into explicit `UNRESOLVED_CAPABILITY` badge in review UI; block workflow activation until user resolves or assigns to `HUMAN`.
- **Recovery:** Repair prompt or manual capability binding by user.
- **Required Test Cases:** `TC-WFC-005`, `TC-AI-005`.
- **Remaining Risk:** Planner picks a real capability that is poorly suited to the task (caught by human plan approval).

### `FM-AI-003` — AI generates an unsafe workflow
- **Description:** Planner proposes unreviewed destructive writes, broad external emails, or omits human approval gates on high-risk actions.
- **Trigger:** Ambiguous user objective or indirect prompt injection in attached notes.
- **Root Cause:** Lack of deterministic safety awareness in LLM.
- **Affected Components:** AI Planner, Workflow Management.
- **User Impact:** High risk of unintended real-world harm if executed blindly.
- **Technical Impact:** Unchecked external side effects.
- **Severity:** `CRITICAL`
- **Detection:** Policy analyzer flags `NON_IDEMPOTENT_EXTERNAL` tasks lacking preceding human approval.
- **Prevention:** **Hard architectural rule (`DEC-002`):** AI never activates workflows; mandatory human review with highlighted side-effect & permission summary; auto-recommend approval gates before external writes.
- **Mitigation:** DB constraint blocks activation without `plan_approved_by_user_id`.
- **Recovery:** User edits or rejects proposal prior to activation (`TC-WFC-008`).
- **Required Test Cases:** `TC-WFC-007`, `TC-WFC-008`.
- **Remaining Risk:** Human user explicitly approving an unsafe workflow despite clear warnings.

### `FM-AI-004` — AI returns invalid structured output
- **Description:** Planner or AI agent returns markdown prose, truncated JSON, or missing required keys.
- **Trigger:** Model temperature drift, output `max_tokens` truncation, or provider quirk.
- **Root Cause:** Non-deterministic text generation.
- **Affected Components:** AI Adapter, Verification Service.
- **User Impact:** Step retried or escalated.
- **Technical Impact:** JSON parse / schema validation failure.
- **Severity:** `MEDIUM`
- **Detection:** Strict JSON parser + JSON Schema Gate 1 fails.
- **Prevention:** Use provider structured-output / JSON-Schema constrained decoding where supported (`DEC-011`).
- **Mitigation:** Never advance downstream tasks on invalid output.
- **Recovery:** Bounded retry with schema-error feedback (for `NONE` side-effect tasks) or fallback model/human reassignment.
- **Required Test Cases:** `TC-AI-001`, `TC-AI-002`.
- **Remaining Risk:** Persistent failure on tasks whose expected output exceeds model context/output limits.

### `FM-AI-005` — Agent ignores task constraints
- **Description:** AI agent exceeds length/format limits, uses disallowed language, or attempts unauthorized tool calls.
- **Trigger:** Weak prompt adherence or prompt injection.
- **Root Cause:** Stochastic model behavior / adversarial input.
- **Affected Components:** Agent Orchestrator, Tool Proxy, Verification Service.
- **User Impact:** Unusable or policy-violating output.
- **Technical Impact:** Security policy violation or verification rejection.
- **Severity:** `HIGH`
- **Detection:** Tool Proxy blocks disallowed calls immediately; Verification Gates 1–2 catch constraint violations.
- **Prevention:** Server-side default-deny tool allowlists; deterministic rule checks (regex, word count, domain allowlists).
- **Mitigation:** Immediate halt on `AGENT_POLICY_VIOLATION` with zero auto-retry.
- **Recovery:** Reassign to alternate model/human executor or escalate to operator.
- **Required Test Cases:** `TC-AI-003`, `TC-AI-004`.
- **Remaining Risk:** Soft stylistic constraints that cannot be checked deterministically (requires human review).

### `FM-AI-006` — Agent produces factually incorrect results
- **Description:** Output satisfies JSON Schema perfectly, yet contains hallucinated numbers, fake citations, or wrong logic.
- **Trigger:** LLM hallucination or stale training knowledge.
- **Root Cause:** Fundamental limitation of generative models.
- **Affected Components:** Verification Service, Downstream Tasks.
- **User Impact:** Erroneous business deliverables if undetected.
- **Technical Impact:** Downstream poisoning despite valid schema.
- **Severity:** `HIGH`
- **Detection:** Deterministic cross-checks (sum checks, citation existence against upstream inputs), automated tests, external API confirmation, independent verifier, or human approval.
- **Prevention:** Ground prompts strictly in verified upstream inputs; forbid open-ended fabrication where factual precision is required.
- **Mitigation:** Require Human Approval Gate before publishing or financial decisions.
- **Recovery:** Human rejection loops task back for rework/reassignment or fails cleanly.
- **Required Test Cases:** `TC-VER-005`, `TC-VER-006`.
- **Remaining Risk:** Subtle factual inaccuracies missed by both automated checks and human reviewers (**cannot be 100% eliminated automatically**).

### `FM-AI-007` — Agent exceeds its budget
- **Description:** Agent hits `max_tokens_per_attempt`, `max_cost_microusd_per_attempt`, or workspace monthly AI cap mid-execution.
- **Trigger:** Large context accumulation, verbose reasoning, or repeated tool calls.
- **Root Cause:** Unbounded token consumption.
- **Affected Components:** AI Adapter, Agent Orchestrator, Billing Metering.
- **User Impact:** Task halts cleanly rather than incurring surprise bills.
- **Technical Impact:** Attempt terminated cleanly with `AGENT_BUDGET_EXCEEDED`.
- **Severity:** `MEDIUM`
- **Detection:** Real-time pre-call and post-call token accounting middleware.
- **Prevention:** Enforce per-call `max_tokens`, context window compaction, and hard three-tier spend caps.
- **Mitigation:** Hard-stop execution; preserve all prior completed workflow tasks.
- **Recovery:** **No blind auto-retry** (retrying burns more budget). Notify operator to increase cap, narrow input, or reassign to a human/cheaper executor.
- **Required Test Cases:** `TC-AI-008`.
- **Remaining Risk:** Minor variance on the final in-flight API call before cutoff.

### `FM-AI-008` — Agent becomes unavailable
- **Description:** External AI agent server or upstream LLM API returns 503/429/timeout.
- **Trigger:** Model provider outage or third-party agent crash.
- **Root Cause:** External inference dependency failure.
- **Affected Components:** AI Adapter, Agent Orchestrator, Lease Reaper.
- **User Impact:** Execution delayed.
- **Technical Impact:** Task lease expires or call times out.
- **Severity:** `HIGH`
- **Detection:** Provider HTTP 5xx/timeout metrics + Lease Reaper expiry.
- **Prevention:** Provider-agnostic adapter supporting configured fallback models/providers (`DEC-011`).
- **Mitigation:** Circuit breaker avoids hammering downed provider; completed upstream tasks untouched.
- **Recovery:** Exponential backoff retry, automatic failover to fallback model/alternate executor (`P1`), or manual Builder/Human fallback.
- **Required Test Cases:** `TC-AI-006`, `TC-REC-003`.
- **Remaining Risk:** Simultaneous outage across all configured LLM providers.

### `FM-AI-009` — Two agents disagree
- **Description:** Execution agent produces output X, but independent verification agent (or parallel consensus agent) rejects or contradicts X.
- **Trigger:** Ambiguous specification, borderline quality, or hallucination by either agent.
- **Root Cause:** Non-deterministic semantic judgment.
- **Affected Components:** Verification Service, Approvals.
- **User Impact:** Workflow pauses briefly for authoritative human tie-breaker.
- **Technical Impact:** Cannot automatically determine ground truth.
- **Severity:** `MEDIUM`
- **Detection:** Verification Service detects conflicting outcomes across verification gates.
- **Prevention:** Prefer deterministic verification rules wherever possible over LLM-as-judge.
- **Mitigation:** Transition task to `DISPUTED`; block downstream unlock.
- **Recovery:** **Automatic resolution intentionally avoided** — present both outputs and rationales side-by-side to an authorized human reviewer (`UC-010`) to accept, rework, or reject.
- **Required Test Cases:** `TC-AI-009`.
- **Remaining Risk:** Increased human review workload if criteria are vaguely authored.

### `FM-AI-010` — AI verification produces false confidence
- **Description:** An AI model reports `confidence: 0.99` or "Looks completely accurate!" on a broken/incorrect output.
- **Trigger:** Over-reliance on LLM self-evaluation or sycophancy.
- **Root Cause:** Poor calibration of LLM self-reported confidence.
- **Affected Components:** Verification Service.
- **User Impact:** Defective output slips downstream if trusted.
- **Technical Impact:** Silent quality failure.
- **Severity:** `HIGH`
- **Detection:** Periodic calibration audits comparing independent human review outcomes against automated verification outcomes.
- **Prevention:** **Hard rule (`REQ-AI-005`):** AI confidence scores are strictly informational and **never** accepted as verification proof; mandatory Gate 1–2 deterministic checks always execute first, and Gate 6 human approval gates critical actions.
- **Mitigation:** Never allow an independent AI verifier to override failed deterministic checks.
- **Recovery:** If discovered post-completion, audit trail identifies affected workflows for corrective follow-up.
- **Required Test Cases:** `TC-VER-005`, verify failed schema with `confidence: 1.0` still fails verification.
- **Remaining Risk:** Humans trusting displayed informational confidence scores too easily (mitigated by hiding raw percentages in favor of concrete checklist pass/fail badges).

---

## 5. Backend Failures (`FM-BE-001` to `FM-BE-009`)

### `FM-BE-001` — Database unavailable
- **Description:** Primary relational database crashes, undergoes failover, or refuses connections.
- **Trigger:** Infrastructure outage, disk full, connection pool exhaustion, or network partition.
- **Root Cause:** Central persistence outage.
- **Affected Components:** API Server, All Workers, Workflow Engine.
- **User Impact:** Control-plane mutations fail (`503`); PWA falls back to offline read-only summaries & local drafts.
- **Technical Impact:** Execution pauses safely (no split-brain mutations allowed).
- **Severity:** `CRITICAL`
- **Detection:** Health/readiness probe failure, DB error rate spike, infrastructure monitor alarms.
- **Prevention:** Managed HA database with automated failover, connection pooler, disk autoscale/alerts, query timeouts.
- **Mitigation:** Fail closed (`503 Service Unavailable` with `Retry-After`) — never fabricate success or accept unpersisted state changes.
- **Recovery:** Automatic reconnection with exponential backoff; once DB returns, Lease Reaper & Outbox Relay resume all active workflows from exact last committed transaction (`UC-017`).
- **Required Test Cases:** DB disconnect resilience test verifying zero partial commits and clean resumption.
- **Remaining Risk:** Unreplicated catastrophic storage destruction (mitigated via Point-In-Time Recovery backups in separate zone).

### `FM-BE-002` — Queue / Outbox unavailable or lagging
- **Description:** Outbox relay stalls or external queue (if adopted in `P2`) becomes unreachable.
- **Trigger:** Relay worker crash, lock contention, or broker outage.
- **Root Cause:** Consumer halt or backlog saturation.
- **Affected Components:** Outbox Relay, Task Scheduler, Notification Service.
- **User Impact:** Delayed task dispatches and delayed notifications (persisted state remains intact).
- **Technical Impact:** Growing `outbox_events` pending lag.
- **Severity:** `HIGH`
- **Detection:** `outbox_oldest_pending_age_seconds` & queue depth alerts.
- **Prevention:** Transactional outbox guarantees events are never lost even if external broker dies; horizontal stateless relay replicas with `SKIP LOCKED`.
- **Mitigation:** Core API state mutations continue committing safely to DB; backpressure sheds low-priority work.
- **Recovery:** Restart/scale relay workers; outbox drains idempotently in order.
- **Required Test Cases:** Pause relay worker -> create/activate workflows -> resume relay -> verify 100% completion.
- **Remaining Risk:** Burst processing lag right after prolonged backlog recovery.

### `FM-BE-003` — Worker crashes mid-execution
- **Description:** Background worker process receives `SIGKILL`, OOMKills, or host reboots while executing a verification, integration call, or recovery step.
- **Trigger:** Memory spike, spot-instance preemption, or unhandled crash.
- **Root Cause:** Volatile process failure.
- **Affected Components:** Background Workers, Assignments, Outbox.
- **User Impact:** Brief execution delay while work is recovered.
- **Technical Impact:** In-memory context lost; active DB lease/lock left dangling until expiry.
- **Severity:** `HIGH`
- **Detection:** Process exit/OOM telemetry + Lease Reaper detecting expired lease/outbox lock.
- **Prevention:** Stateless worker design; strict memory caps; graceful `SIGTERM` drain on deployments.
- **Mitigation:** Bounded short outbox visibility timeouts & task leases contain stall duration.
- **Recovery:** Another worker reclaims expired outbox/task atomically and resumes safely (respecting `side_effect_class` for external writes — `FM-TASK-008`).
- **Required Test Cases:** `TC-REL-002`.
- **Remaining Risk:** Ambiguous external side effect if worker died milliseconds after sending a non-idempotent HTTP POST (`FM-TASK-008`).

### `FM-BE-004` — Server restarts during execution
- **Description:** Rolling deployment or unexpected API/worker restart occurs while workflows are active and SSE streams are open.
- **Trigger:** CI/CD release, infra patch, or crash recovery.
- **Root Cause:** Normal cloud runtime lifecycle.
- **Affected Components:** API Servers, Workers, Live SSE Clients.
- **User Impact:** Brief SSE reconnect; zero lost workflow progress.
- **Technical Impact:** In-flight HTTP requests may abort with connection reset.
- **Severity:** `MEDIUM`
- **Detection:** Deployment lifecycle logs & HTTP 502/reconnect metrics.
- **Prevention:** Graceful shutdown (`SIGTERM`: stop accepting new requests, drain active short HTTP calls, release idle leases cleanly); client `Idempotency-Key` + SSE `Last-Event-ID`.
- **Mitigation:** Zero critical state held solely in process memory (`UC-017`).
- **Recovery:** Clients reconnect transparently; workers pick up from durable relational DB.
- **Required Test Cases:** `TC-REL-003`.
- **Remaining Risk:** In-flight non-idempotent client POST aborted mid-response (resolved cleanly via client retry with same `Idempotency-Key`).

### `FM-BE-005` — Event delivery fails
- **Description:** Downstream webhook, email notification, or internal event subscriber fails to receive a domain event.
- **Trigger:** Provider downtime, transient network error, or subscriber bug.
- **Root Cause:** Unreliable network delivery.
- **Affected Components:** Outbox Relay, Notification Service, Integration Webhooks.
- **User Impact:** Delayed email/push alert (in-app inbox still accurate).
- **Technical Impact:** Unacknowledged outbox rows accumulate retries.
- **Severity:** `MEDIUM`
- **Detection:** Per-topic outbox retry & dead-letter metrics.
- **Prevention:** Durable transactional outbox with per-subscriber retry tracking & exponential backoff.
- **Mitigation:** Failure in Notification or Analytics subscriber never blocks core Workflow Engine progression.
- **Recovery:** Automatic retries up to cap -> dead-letter table for inspection & replay once provider recovers.
- **Required Test Cases:** Simulated email provider outage confirming workflow still completes and alert delivers upon recovery.
- **Remaining Risk:** Permanently invalid recipient email/webhook endpoint requires user update.

### `FM-BE-006` — Race conditions
- **Description:** Concurrent requests mutate overlapping workflow/task/approval state simultaneously.
- **Trigger:** Double-click approval, parallel worker callbacks, simultaneous cancel + submit.
- **Root Cause:** Unserialized access to shared mutable rows.
- **Affected Components:** API, Workflow Engine, Scheduler.
- **User Impact:** Duplicate actions or inconsistent status if unguarded.
- **Technical Impact:** Lost updates or invariant violations.
- **Severity:** `HIGH`
- **Detection:** Optimistic lock conflict counters, DB unique constraint violation logs.
- **Prevention:** ACID transactions, deterministic row lock ordering, partial unique indexes, `Idempotency-Key`, monotonic `fencing_token`, optimistic `version`.
- **Mitigation:** Clean `409 Conflict` returned to losing operation without corrupting state.
- **Recovery:** Automatic idempotent retry for safe worker operations; UI refresh for users.
- **Required Test Cases:** `TC-ASG-004`, concurrent approval/cancel stress tests.
- **Remaining Risk:** Subtle multi-entity races across newly added features (mitigated via chaos/concurrency test suite).

### `FM-BE-007` — Stale cache
- **Description:** Read cache or authorization cache serves outdated workflow status or fails to reflect a newly revoked permission/executor.
- **Trigger:** Missed cache invalidation or excessive TTL.
- **Root Cause:** Distributed cache coherence lag.
- **Affected Components:** Authz Cache, Read Projections, PWA Summary Cache.
- **User Impact:** Stale UI status or brief window of revoked access if authz cached too long.
- **Technical Impact:** Authorization bypass window or UI confusion.
- **Severity:** `HIGH` (for authz) / `LOW` (for UI summaries)
- **Detection:** Version mismatch errors (`409`) and permission-revocation latency probes.
- **Prevention:** **Never cache authoritative state-machine decisions or critical revocation checks beyond minimal seconds (prefer direct indexed DB checks for MVP)**; use `ETag`/`version` on UI reads.
- **Mitigation:** Explicit cache invalidation on permission/executor revocation (`UC-015`).
- **Recovery:** Server rejects stale writes via `expected_version` and forces client reload.
- **Required Test Cases:** Revoke user/executor -> verify immediate `403` on next request.
- **Remaining Risk:** Brief UI display staleness during offline PWA viewing (explicitly labeled with sync timestamp).

### `FM-BE-008` — Data inconsistency across stores
- **Description:** DB references an object-storage artifact that was never uploaded/was deleted, or DB `blockchain_anchors` disagrees with on-chain Solana PDA.
- **Trigger:** Crash between object-storage write and DB commit, or RPC drop during chain confirmation.
- **Root Cause:** Multi-system writes without shared ACID commit.
- **Affected Components:** Object Storage, Database, Solana Adapter.
- **User Impact:** Broken artifact download or incorrect settlement badge.
- **Technical Impact:** Orphaned files or projection drift.
- **Severity:** `HIGH`
- **Detection:** Verification Gate 1 verifies object existence + SHA-256; periodic GC & Solana Reconciliation Worker detect drift.
- **Prevention:** Upload-first-then-commit-reference pattern for artifacts; never mark tx finalized before chain confirmation.
- **Mitigation:** Reject incomplete references before task completes; block payouts on reconciliation mismatch.
- **Recovery:** Garbage-collect unreferenced orphan uploads after TTL; reconcile DB anchor projection to finalized on-chain PDA; alert operator on unexpected drift.
- **Required Test Cases:** `TC-VER-003`, `TC-BC-009`.
- **Remaining Risk:** Accidental manual deletion inside object storage bucket (mitigated via bucket versioning & restricted IAM).

### `FM-BE-009` — Resource exhaustion
- **Description:** CPU, memory, file descriptors, or DB connections saturate under load spike or runaway queries.
- **Trigger:** Traffic burst, missing DB index, or unbounded export query.
- **Root Cause:** Uncapped concurrency or missing pagination/timeouts.
- **Affected Components:** API Server, Workers, Relational DB.
- **User Impact:** Elevated latency or timeouts (`503`/`504`).
- **Technical Impact:** Cascading retries worsen saturation.
- **Severity:** `HIGH`
- **Detection:** Saturation metrics (CPU > 80%, DB pool > 85%, p95 latency spike, GC/OOM alerts).
- **Prevention:** Mandatory cursor pagination, DB statement timeouts, bounded connection pools, per-workspace quotas, load testing before release.
- **Mitigation:** Shed non-critical traffic (analytics/exports) via rate limits while prioritizing core task heartbeats and state commits.
- **Recovery:** Horizontal autoscale stateless API/worker replicas; kill runaway queries; add missing indexes.
- **Required Test Cases:** Load & stress test suite (`PERFORMANCE_AND_SCALABILITY.md`).
- **Remaining Risk:** Sudden 100x organic/adversarial spike exceeding vertical DB capacity before read-replica/sharding expansion.

---

## 6. PWA Failures (`FM-PWA-001` to `FM-PWA-009`)

### `FM-PWA-001` — Browser goes offline mid-session
- **Description:** Mobile/desktop client loses internet connectivity while viewing workflows or editing a draft.
- **Trigger:** Tunnel, airplane mode, flaky cellular network.
- **Root Cause:** Mobile/network environment reality.
- **Affected Components:** PWA Client, Service Worker, IndexedDB.
- **User Impact:** Live updates pause; authoritative actions unavailable.
- **Technical Impact:** Pending fetch calls fail (`TypeError: Failed to fetch`).
- **Severity:** `MEDIUM`
- **Detection:** `navigator.onLine` + failed health/fetch detection triggers persistent **Offline Mode** indicator.
- **Prevention:** App-shell caching + explicit offline boundary (`DEC-015`).
- **Mitigation:** Allow read-only inspection of cached non-sensitive summaries & local draft authoring; disable authoritative buttons (Approve, Activate, Claim) with honest explanation.
- **Recovery:** Automatically detect reconnect (`online` / foreground resume), validate session, sync local drafts, and re-fetch authoritative state.
- **Required Test Cases:** `TC-PWA-002`, `TC-PWA-003`, `TC-PWA-004`, `TC-PWA-005`.
- **Remaining Risk:** Unsynced local draft lost if user clears browser data before reconnecting.

### `FM-PWA-002` — Service Worker update fails or gets stuck
- **Description:** Broken SW deployment fails to install, or old tabs keep running mismatched outdated JS chunks against a newer API.
- **Trigger:** Syntax error in `sw.js`, aggressive HTTP caching on `sw.js`, or unclosed background tabs.
- **Root Cause:** Misconfigured SW headers or unsafe update flow.
- **Affected Components:** Service Worker, CDN/Hosting, Frontend App.
- **User Impact:** Broken UI or inability to load latest release.
- **Technical Impact:** Chunk `404` errors or API contract mismatches.
- **Severity:** `HIGH`
- **Detection:** Client error telemetry (chunk-load errors, SW registration failures) + app version header check.
- **Prevention:** Serve `sw.js` with `Cache-Control: no-cache, no-store, must-revalidate`; keep previous hashed static assets deployed across rolling window; automated E2E SW update tests.
- **Mitigation:** Controlled "Update available — Reload" banner (no mid-form `skipWaiting()` surprises); emergency kill-switch SW capability.
- **Recovery:** User reloads to activate new worker; on fatal `426` mismatch, prompt mandatory reload.
- **Required Test Cases:** `TC-PWA-009`.
- **Remaining Risk:** Users keeping a standalone PWA tab frozen for weeks without interacting.

### `FM-PWA-003` — Local cache becomes stale
- **Description:** IndexedDB summary shows a workflow as `ACTIVE` or an approval as `PENDING` when it already completed or was rejected on the server.
- **Trigger:** Prolonged offline session or missed SSE event.
- **Root Cause:** Client-side cached snapshot divergence.
- **Affected Components:** PWA IndexedDB Cache, UI.
- **User Impact:** Decisions based on outdated view if not clearly labeled.
- **Technical Impact:** Version mismatch on subsequent edits.
- **Severity:** `MEDIUM`
- **Detection:** `synced_at` timestamp + `ETag`/`version` comparison upon reconnect.
- **Prevention:** Never allow authoritative approvals/claims offline; visibly display `"Last synced: [time]"` whenever offline or disconnected from SSE.
- **Mitigation:** Force immediate foreground revalidation upon `online` and `visibilitychange`.
- **Recovery:** Overwrite local summary cache with server-authoritative response.
- **Required Test Cases:** `TC-PWA-008`.
- **Remaining Risk:** Brief seconds-long lag during degraded cellular connectivity.

### `FM-PWA-004` — Local queued action conflicts with server state
- **Description:** User edits a `DRAFT` offline while a teammate edited or activated the same workflow online.
- **Trigger:** Concurrent offline + online modifications to the same draft.
- **Root Cause:** Optimistic local drafting without locking server state.
- **Affected Components:** PWA Sync Queue, Workflow API.
- **User Impact:** Potential lost edits if blindly overwritten.
- **Technical Impact:** Server returns `409 VERSION_CONFLICT` or `409 WORKFLOW_NOT_DRAFT`.
- **Severity:** `MEDIUM`
- **Detection:** Mandatory `expected_version` check on sync request.
- **Prevention:** Limit offline queue strictly to drafts; include `base_version` + `Idempotency-Key`.
- **Mitigation:** **Never silently overwrite server data and never silently discard user's local edits.**
- **Recovery:** Display clear Conflict Resolution modal (*Keep Server*, *Save My Draft as Copy*, or *Review & Merge*).
- **Required Test Cases:** `TC-PWA-006`, `TC-PWA-007`, `TC-PWA-008`.
- **Remaining Risk:** Manual merge friction on heavily edited drafts.

### `FM-PWA-005` — User closes app during an operation
- **Description:** User taps **Approve** or **Activate** and immediately swipes the mobile PWA closed before HTTP response arrives.
- **Trigger:** Mobile UX interruption / OS background kill.
- **Root Cause:** Aborted client-side response reading.
- **Affected Components:** PWA Client, Backend API.
- **User Impact:** User unsure whether action succeeded; might tap again upon reopening.
- **Technical Impact:** Potential duplicate submission if retried without idempotency.
- **Severity:** `MEDIUM`
- **Detection:** Reopening app fetches authoritative server state and reconciles pending `Idempotency-Key`.
- **Prevention:** Persist `Idempotency-Key` before sending critical mutations; backend commits atomically regardless of client socket drop.
- **Mitigation:** Reopening dashboard immediately reflects true server status (`ACTIVE`/`APPROVED`).
- **Recovery:** If user retries with persisted key, backend returns original result without duplicating action.
- **Required Test Cases:** `TC-REL-001`, mid-request abort & reopen test.
- **Remaining Risk:** Action never left the device before OS kill (user simply sees it still `PENDING` and retries safely).

### `FM-PWA-006` — Authentication expires while offline
- **Description:** User's session expires while offline with unsynced local workflow drafts queued in IndexedDB.
- **Trigger:** Session TTL elapsed during offline period.
- **Root Cause:** Normal security session expiration.
- **Affected Components:** PWA Sync Engine, Auth Module.
- **User Impact:** Sync fails until re-authenticated; risk of losing local draft if poorly handled.
- **Technical Impact:** `401 Unauthorized` returned during sync probe.
- **Severity:** `MEDIUM`
- **Detection:** Pre-sync `GET /api/v1/auth/me` returns `401`.
- **Prevention:** Separate local draft storage from ephemeral session state, scoped by `user_id`.
- **Mitigation:** Pause sync queue cleanly without deleting local drafts; show clear re-login prompt.
- **Recovery:** If same user re-authenticates, resume sync automatically; if a *different* user logs in, wipe prior user's local storage immediately for privacy (`THR-PWA-008`).
- **Required Test Cases:** `TC-PWA-011`.
- **Remaining Risk:** User abandoning device without re-logging in leaves unconfirmed non-sensitive draft until browser eviction/clear.

### `FM-PWA-007` — Push notification fails or permission denied
- **Description:** User denies Web Push, Safari isn't pinned to Home Screen, or push relay returns `410 Gone` / drops notification.
- **Trigger:** User privacy preference, iOS PWA constraints, or expired subscription.
- **Root Cause:** Inherently best-effort nature of Web Push.
- **Affected Components:** Notification Service, PWA Client.
- **User Impact:** User misses real-time mobile push banner.
- **Technical Impact:** Failed push delivery records.
- **Severity:** `MEDIUM`
- **Detection:** Push HTTP `404`/`410`/5xx responses logged; permission state tracked in UI settings.
- **Prevention:** **Never make Web Push the sole channel for critical alerts (`REQ-FUNC-024`).** Request permission only on user gesture with clear iOS guidance.
- **Mitigation:** Always write to persistent In-App Inbox and dispatch Email for critical approvals/failures.
- **Recovery:** Mark `410 Gone` subscriptions `EXPIRED`; allow user to re-enable cleanly in settings.
- **Required Test Cases:** `TC-PWA-012`.
- **Remaining Risk:** User also ignores email and in-app inbox (mitigated by approval escalation timeouts).

### `FM-PWA-008` — PWA installation fails
- **Description:** Browser refuses install prompt due to manifest error, invalid icon size, HTTPS issue, or unsupported platform behavior.
- **Trigger:** Broken `manifest.webmanifest`, missing `192`/`512` icons, or Safari desktop/iOS differences.
- **Root Cause:** Manifest regression or browser policy difference.
- **Affected Components:** Web App Manifest, Hosting.
- **User Impact:** Cannot pin RELAY as standalone app.
- **Technical Impact:** Degraded mobile UX, though full web app still works.
- **Severity:** `LOW`
- **Detection:** Automated Lighthouse PWA audit in CI + install telemetry.
- **Prevention:** CI manifest/icon validation; graceful fallback to standard mobile web app.
- **Mitigation:** Full application functionality remains usable directly in the mobile browser.
- **Recovery:** Deploy corrected manifest/icon assets.
- **Required Test Cases:** `TC-PWA-001`, CI Lighthouse manifest audit.
- **Remaining Risk:** Corporate MDM policies blocking PWA installation on managed devices.

### `FM-PWA-009` — Unsupported browser capability (or Safari storage eviction)
- **Description:** Browser lacks `SyncManager`, Web Push, or iOS Safari evicts unpinned IndexedDB storage (`QuotaExceededError` or 7-day purge).
- **Trigger:** Cross-browser spec differences (`PWA_ARCHITECTURE.md` Section 1).
- **Root Cause:** Platform restrictions (especially WebKit/iOS).
- **Affected Components:** PWA Client, Sync Engine, IndexedDB.
- **User Impact:** Offline cached summaries cleared or push unavailable.
- **Technical Impact:** Uncaught `QuotaExceededError` or `ReferenceError` if APIs aren't feature-detected.
- **Severity:** `MEDIUM`
- **Detection:** Client telemetry on feature availability and `QuotaExceededError`.
- **Prevention:** Strict runtime feature detection (`'serviceWorker' in navigator`, `'PushManager' in window`), never depend on `SyncManager`, wrap all IndexedDB writes in `try/catch` with LRU pruning.
- **Mitigation:** Graceful progressive degradation — server DB always remains single source of truth; UI notes when local cache is unavailable.
- **Recovery:** Re-populate lightweight summary cache automatically upon next online session.
- **Required Test Cases:** `TC-PWA-013`, cross-browser matrix tests (Chrome, Firefox, Safari/iOS).
- **Remaining Risk:** Unsynced local draft created offline on unpinned Safari lost if iOS evicts storage before reconnect (warn unpinned users clearly).

---

## 7. Blockchain / Solana Failures (`FM-BC-001` to `FM-BC-010` — `P1-Post-MVP`)

### `FM-BC-001` — Solana RPC unavailable
- **Description:** Primary Solana RPC endpoint returns 5xx, rate-limits (429), or stalls.
- **Trigger:** RPC provider outage or cluster congestion.
- **Root Cause:** External RPC node failure.
- **Affected Components:** Solana Adapter Worker, Reconciliation Worker.
- **User Impact:** Delayed on-chain commitment or escrow confirmation; off-chain workflows remain 100% unaffected.
- **Technical Impact:** Pending anchors queue up cleanly.
- **Severity:** `HIGH` (for opt-in escrowed workflows) / `NONE` (for off-chain workflows)
- **Detection:** RPC error rate, latency, and slot-lag health metrics.
- **Prevention:** Primary + secondary RPC failover; never execute RPC calls synchronously inside HTTP API handlers.
- **Mitigation:** Keep off-chain workflow execution decoupled from optional audit anchors.
- **Recovery:** Automatic retry with exponential backoff across healthy RPC provider once available.
- **Required Test Cases:** `TC-BC-007`.
- **Remaining Risk:** Simultaneous Solana cluster-wide halt (escrow settlement pauses safely without losing funds).

### `FM-BC-002` — Transaction rejected
- **Description:** Solana RPC or validator rejects transaction during simulation or submission (`InsufficientFunds`, `InvalidStateTransition`, `AccountNotInitialized`).
- **Trigger:** Invalid parameters, changed on-chain state, or insufficient fees.
- **Root Cause:** Precondition mismatch or client bug.
- **Affected Components:** Solana Adapter Worker.
- **User Impact:** On-chain milestone/settlement fails to apply.
- **Technical Impact:** Permanent deterministic failure if retried blindly.
- **Severity:** `HIGH`
- **Detection:** Pre-flight `simulateTransaction` error parsing + parsed custom program error codes.
- **Prevention:** Simulate before submit; fetch fresh PDA state prior to building instructions.
- **Mitigation:** Classify deterministic `InstructionError` as non-retryable immediately (do not burn priority fees retrying broken tx).
- **Recovery:** Reconcile against current on-chain PDA state (e.g., if `AlreadySettled`, mark DB synced); otherwise alert operator/user with human-readable error.
- **Required Test Cases:** `TC-BC-002`, `TC-BC-005`, `TC-BC-006`.
- **Remaining Risk:** Unhandled custom error code if program upgraded without syncing client error map.

### `FM-BC-003` — Transaction times out (blockhash expired)
- **Description:** Transaction was submitted, but cluster block height passed `last_valid_block_height` without confirmation.
- **Trigger:** Network congestion, too-low priority fee, or dropped UDP packet.
- **Root Cause:** Solana transactions expire after ~150 blocks (~60–90 seconds).
- **Affected Components:** Solana Adapter, Reconciliation Worker.
- **User Impact:** Delayed commitment/escrow confirmation.
- **Technical Impact:** Transaction is definitively invalid once block height passes `last_valid_block_height`.
- **Severity:** `MEDIUM`
- **Detection:** Poll `getBlockHeight()` vs stored `last_valid_block_height` and `getSignatureStatuses()`.
- **Prevention:** Dynamic priority fee estimation + rebroadcasting until expiry.
- **Mitigation:** Never mark succeeded on timeout; check PDA state before retrying.
- **Recovery:** Verify PDA unchanged -> rebuild transaction with fresh `recent_blockhash` and adjusted priority fee -> resubmit idempotently.
- **Required Test Cases:** `TC-BC-008`, `TC-BC-009`.
- **Remaining Risk:** Severe fee spikes during extreme Solana congestion exceeding configured fee ceiling (escalates to operator).

### `FM-BC-004` — Transaction submitted more than once
- **Description:** Worker crashes after `sendTransaction` and before DB update, or operator retries, submitting the same instruction twice.
- **Trigger:** Crash recovery or network retry.
- **Root Cause:** At-least-once submission loop.
- **Affected Components:** Solana Adapter, Solana Program.
- **User Impact:** Zero if program PDAs & state guards are idempotent.
- **Technical Impact:** Second transaction fails cleanly on-chain (`AlreadyInitialized` / `AlreadySettled`).
- **Severity:** `HIGH` (if unguarded) / `LOW` (with PDA & state machine)
- **Detection:** Deterministic PDA collision / custom error check + reconciliation.
- **Prevention:** Deterministic PDA seeds per `(workflow_id, task_index)` + strict single-use state transitions (`Verified -> Settled`).
- **Mitigation:** On-chain program guarantees zero double-settlement (`THR-BC-003`).
- **Recovery:** Reconciliation detects prior tx finalized on-chain and updates DB cleanly.
- **Required Test Cases:** `TC-BC-005`.
- **Remaining Risk:** Wasting one small Solana base transaction fee (~0.000005 SOL) on the rejected duplicate.

### `FM-BC-005` — Transaction confirmation delayed
- **Description:** Transaction reaches `confirmed` quickly but lags reaching `finalized`, or remains pending under congestion.
- **Trigger:** Cluster slot skips or validator latency.
- **Root Cause:** Consensus propagation delay.
- **Affected Components:** Solana Adapter, UI Status Display.
- **User Impact:** Extended `"Confirming on Solana..."` badge.
- **Technical Impact:** Settlement finalization waits cleanly.
- **Severity:** `LOW`
- **Detection:** Confirmation latency histogram alert.
- **Prevention:** Async background tracking; never block user HTTP requests waiting for `finalized`.
- **Mitigation:** Show distinct UI states (`Submitted` -> `Confirmed` -> `Finalized`) honestly; unlock irreversible high-value actions only at `finalized`.
- **Recovery:** Background poller completes transition automatically once `finalized`.
- **Required Test Cases:** `TC-BC-008`.
- **Remaining Risk:** Extended UX wait during network degradation.

### `FM-BC-006` — Insufficient SOL (for gas or rent exemption)
- **Description:** Sponsor wallet or RELAY relayer payer lacks enough SOL for transaction fees, priority fees, or PDA rent exemption.
- **Trigger:** Depleted payer wallet balance.
- **Root Cause:** Unmonitored fee balance.
- **Affected Components:** Relayer Wallet / User Wallet, Solana Adapter.
- **User Impact:** Cannot commit workflow or settle escrow until funded.
- **Technical Impact:** Simulation/submission fails (`InsufficientFunds`).
- **Severity:** `HIGH`
- **Detection:** Pre-flight balance check + low-SOL operational pager alert on RELAY relayer wallets.
- **Prevention:** Automated balance threshold alerts (warning & critical) + rent reclamation via `close_settled_accounts`.
- **Mitigation:** Fail gracefully before submission with clear user message ("Insufficient SOL for account rent/fees") without corrupting off-chain state.
- **Recovery:** Top up wallet -> retry pending anchor cleanly. (**Cannot self-recover without funding.**)
- **Required Test Cases:** `TC-BC-006`.
- **Remaining Risk:** Relayer fee exhaustion during sudden fee spike if alerts ignored.

### `FM-BC-007` — Account not initialized
- **Description:** Instruction attempts to reference a `WorkflowCommitment`, `TaskEscrowRecord`, or recipient Associated Token Account (ATA) that has not been created yet.
- **Trigger:** Out-of-order instruction dispatch or executor wallet lacking an SPL token ATA.
- **Root Cause:** Missing prerequisite account initialization.
- **Affected Components:** Solana Adapter, Solana Program.
- **User Impact:** Transaction rejected cleanly.
- **Technical Impact:** `AccountNotInitialized` error.
- **Severity:** `MEDIUM`
- **Detection:** Pre-flight account existence check & simulation.
- **Prevention:** Enforce instruction dependency order (`create_workflow_commitment` finalized before `fund_task_escrow`); create recipient ATA idempotently (`create_idempotent`) where appropriate.
- **Mitigation:** Fail prior to broadcast; zero funds lost.
- **Recovery:** Initialize missing prerequisite account/ATA, then retry instruction.
- **Required Test Cases:** `TC-BC-002`.
- **Remaining Risk:** Unfunded rent payer unable to create ATA (`FM-BC-006`).

### `FM-BC-008` — On-chain account state differs from backend expectations
- **Description:** Off-chain DB says `PENDING_FUNDING` or `VERIFIED`, while finalized on-chain PDA already shows `SETTLED` or `REFUNDED` (e.g., user interacted directly with program on-chain or crash occurred post-finality).
- **Trigger:** Direct on-chain user action, crash after broadcast, or manual recovery mismatch.
- **Root Cause:** External blockchain state mutated outside backend DB transaction.
- **Affected Components:** Reconciliation Worker, Database, Solana Program.
- **User Impact:** Stale settlement UI until reconciled.
- **Technical Impact:** Subsequent backend instructions fail with `InvalidStateTransition`.
- **Severity:** `HIGH`
- **Detection:** Periodic Reconciliation Worker comparing `blockchain_anchors` against live finalized PDA state.
- **Prevention:** Treat finalized on-chain PDA as authoritative for escrow/commitment state.
- **Mitigation:** Freeze conflicting automated chain actions immediately upon divergence detection.
- **Recovery:** Safe projection drift (e.g., `PENDING_CONFIRMATION` -> `FINALIZED`) auto-reconciles with audit log; unexpected semantic divergence (e.g., `CANCELLED` off-chain vs `SETTLED` on-chain) **requires manual operator/engineering reconciliation**.
- **Required Test Cases:** `TC-BC-009`.
- **Remaining Risk:** External human dispute if off-chain and on-chain actors took contradictory actions simultaneously.

### `FM-BC-009` — Program instruction fails unexpectedly
- **Description:** On-chain program aborts due to compute limit exhaustion (`ExceededCUs`), unexpected account size, or unhandled edge condition.
- **Trigger:** Complex CPI overhead or untested edge case.
- **Root Cause:** Insufficient compute budget or program bug.
- **Affected Components:** Solana Program, Solana Adapter.
- **User Impact:** On-chain action blocked.
- **Technical Impact:** Atomic transaction revert (no partial on-chain corruption).
- **Severity:** `HIGH`
- **Detection:** Program log parsing + simulation failure alerts.
- **Prevention:** Compute-unit benchmarking in Devnet/local validator tests; explicit `ComputeBudget` headroom; comprehensive Rust unit + fuzz tests.
- **Mitigation:** Solana's atomic transaction model guarantees zero partial on-chain state corruption on failure.
- **Recovery:** Adjust compute budget if CU-bound; if logic bug, **cannot auto-recover** — fix, audit, and deploy upgrade via multisig governance.
- **Required Test Cases:** `TC-BC-001`, CU profiling tests.
- **Remaining Risk:** Logic bug requiring multisig upgrade window.

### `FM-BC-010` — Program upgrade introduces account/ABI incompatibility
- **Description:** Deploying an upgraded Solana program alters struct byte layout or discriminator expectations, breaking deserialization of existing live `WorkflowCommitment` / `TaskEscrowRecord` PDAs.
- **Trigger:** Careless struct field insertion/reordering during upgrade.
- **Root Cause:** Missing account versioning / schema compatibility discipline.
- **Affected Components:** Solana Program, All Active Escrows, Backend Chain Adapter.
- **User Impact:** Existing active escrows become unreadable or un-settleable!
- **Technical Impact:** `AccountDidNotDeserialize` errors across live accounts.
- **Severity:** `CRITICAL`
- **Detection:** Mandatory upgrade-compatibility integration test loading legacy serialized accounts against new bytecode on Devnet/localnet before any upgrade.
- **Prevention:** Reserve explicit padding bytes or versioned account types (`WorkflowCommitmentV1`, `WorkflowCommitmentV2` with distinct discriminators/seeds); **never modify existing V1 account byte layouts in place**.
- **Mitigation:** Rehearsal on Devnet with live open V1 PDAs + multisig review gate before Mainnet upgrade.
- **Recovery:** If ever broken, deploy rollback bytecode immediately via multisig so V1 accounts remain settleable.
- **Required Test Cases:** Program upgrade compatibility test (create V1 accounts -> upgrade binary -> settle V1 accounts).
- **Remaining Risk:** Human oversight bypassing Devnet rehearsal (mitigated by mandatory CI/governance checklist).
