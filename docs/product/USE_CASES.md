# RELAY — Primary Use Cases (`UC-001` to `UC-020`)

> **Document Status:** `CONFIRMED` (Use Case Inventory) | `PROPOSED` (Detailed Flows, Priority Classification & Acceptance Criteria)  
> **Last Updated:** 2026-11-28  
> **Owner:** Product & Principal Architecture  
> **Traceability:** Aligned with [`PRODUCT_REQUIREMENTS.md`](./PRODUCT_REQUIREMENTS.md), [`USER_FLOWS.md`](./USER_FLOWS.md), [`WORKFLOW_ENGINE.md`](../architecture/WORKFLOW_ENGINE.md), and [`TEST_CASES.md`](../engineering/TEST_CASES.md).

---

## 1. Use Case Priority Matrix (`PROPOSED`)

| Use Case ID | Title | Priority | Primary Actor(s) | Core Phase |
| :--- | :--- | :--- | :--- | :--- |
| `UC-001` | Create a workflow | `P0-MVP` | Individual / Business User | Phase 2 |
| `UC-002` | AI-assisted workflow planning | `P0-MVP` | User, AI Planner | Phase 2 |
| `UC-003` | Manually create a workflow | `P0-MVP` | Business User, Developer | Phase 2 |
| `UC-004` | Assign a task | `P0-MVP` | Workflow Engine, Operator | Phase 2 |
| `UC-005` | Register an executor | `P0-MVP` (HTTP/Human) / `P1` (AI Agents) | Developer, Admin | Phase 2 / 3 |
| `UC-006` | Execute a task | `P0-MVP` | Human, App Executor, AI Agent | Phase 2 |
| `UC-007` | Verify task completion | `P0-MVP` | Verification Service, Human Reviewer | Phase 2 |
| `UC-008` | Handle failed execution | `P0-MVP` | Workflow Engine, Recovery Service | Phase 2 |
| `UC-009` | Recover a workflow | `P0-MVP` (Manual/Retry) / `P1` (Auto-Reassign) | Recovery Service, Operator | Phase 2 / 3 |
| `UC-010` | Human approval | `P0-MVP` | Human Approver | Phase 2 |
| `UC-011` | Cancel a workflow | `P0-MVP` (Off-chain) / `P1` (Escrow unwind) | User, Operator | Phase 2 / 4 |
| `UC-012` | Monitor execution | `P0-MVP` | User, Workflow Operator | Phase 2 |
| `UC-013` | Handle external service failure | `P0-MVP` | Integration Connector, Recovery Service | Phase 2 |
| `UC-014` | Handle duplicate requests | `P0-MVP` | Backend API, Workflow Engine | Phase 1 / 2 |
| `UC-015` | Manage workflow permissions | `P0-MVP` (Workspace roles) / `P1` (Granular) | Workspace Admin, Owner | Phase 2 / 3 |
| `UC-016` | Handle AI agent failure | `P1-Post-MVP` | Agent Orchestrator, Recovery Service | Phase 3 |
| `UC-017` | Resume interrupted work | `P0-MVP` | Workflow Engine, PWA Client | Phase 1 / 2 |
| `UC-018` | View audit history | `P0-MVP` | User, Operator, Auditor | Phase 2 |
| `UC-019` | Manage notifications | `P0-MVP` (In-app/Email) / `P1` (Web Push) | User, Notification Service | Phase 2 / 3 |
| `UC-020` | Manage integrations | `P0-MVP` (Basic API) / `P1` (OAuth Suite) | Workspace Admin, Developer | Phase 2 / 3 |

---

## 2. Detailed Use Case Specifications

---

### `UC-001`: Create a workflow

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** An authenticated user initiates a new workflow by specifying a goal/objective, workspace context, and basic execution parameters, producing a persisted `DRAFT` workflow proposal.
- **Actors:** Individual User, Business User, Workflow Operator.
- **Preconditions:** User is authenticated, belongs to an active Workspace, and holds `workflow:create` permission.
- **Trigger:** User clicks **Create Workflow** in the web/PWA client or invokes `POST /api/v1/workflows`.
- **Main Flow:**
  1. User provides workflow title, objective statement, optional deadline, and authoring mode (AI-assisted or manual).
  2. RELAY validates required fields, workspace membership, and workspace workflow quotas.
  3. RELAY creates a workflow record in `DRAFT` state with a unique `workflow_id` and records a `workflow.created` audit event.
  4. RELAY routes the user into the planning/builder view (`UC-002` or `UC-003`).
- **Alternative Flows:**
  - *A1 (Offline Draft):* User is offline on the PWA; the client stores an unconfirmed local draft in IndexedDB clearly labeled "Local Draft — Not Saved to Server" and prompts to sync once online.
  - *A2 (Template Start):* User initializes from a previously saved workspace workflow template (`P1-Post-MVP`).
- **Failure Scenarios:**
  - Empty or oversized objective rejected with `422 Unprocessable Entity`.
  - Workspace quota exceeded rejected with `429 Too Many Requests` / `402` quota error.
  - Duplicate client submission handled via `Idempotency-Key` returning the original draft record.
- **Expected Outcome:** A persisted `DRAFT` workflow exists in the user's workspace; no tasks are executed yet.
- **Security Considerations:** Enforce workspace isolation (`workspace_id` derived from authorized membership), sanitize/encode objective text to prevent stored XSS, rate-limit creation to mitigate spam (`THR-ABUSE-001`).
- **Acceptance Criteria:**
  - Draft workflow is persisted with state `DRAFT` and audit event logged.
  - No execution or external calls occur during creation.
  - Repeated identical requests with the same `Idempotency-Key` create exactly one workflow.

---

### `UC-002`: AI-assisted workflow planning

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** The AI Planner translates a user's natural-language objective into a structured, reviewable workflow proposal (DAG of tasks, dependencies, required capabilities, I/O schemas, verification conditions, resource estimates, and identified risks).
- **Actors:** User, AI Planning Service, Capability Registry, Workflow Engine Validator.
- **Preconditions:** A `DRAFT` workflow exists with a non-empty objective; workspace has available AI planning budget; user holds `workflow:edit`.
- **Trigger:** User requests **Generate Plan** on a `DRAFT` workflow.
- **Main Flow:**
  1. Planning service gathers the objective, user-supplied context, and read-only metadata of capabilities authorized for the workspace.
  2. AI Planner evaluates whether critical information is missing; if so, it returns clarifying questions to the user before drafting the full graph.
  3. AI Planner outputs a strictly structured JSON proposal containing candidate tasks, DAG edges, required capability IDs, input/output schemas, verification gates, estimated timeouts/costs, and risk flags (e.g., external side effects).
  4. Backend deterministically validates the proposal against the Workflow Plan JSON Schema, checks DAG acyclicity, and cross-checks referenced capabilities against the Capability Registry.
  5. Proposal is saved as a versioned draft plan and presented to the user in graph + list views.
  6. User reviews, edits tasks/approvals/policies as desired, and explicitly clicks **Approve & Activate** (or keeps in `DRAFT`).
- **Alternative Flows:**
  - *A1 (Missing Capability):* AI identifies a required step for which no workspace capability exists; RELAY marks that task with `UNRESOLVED_CAPABILITY` so the user can attach an executor or convert it to a human task.
  - *A2 (User Rejects Proposal):* User discards the proposal or asks for regeneration with feedback; previous draft version remains intact.
- **Failure Scenarios:**
  - AI returns malformed JSON or cyclic graph -> backend rejects output, retries up to configured limit with error feedback, or returns a clear error offering manual authoring (`UC-003`).
  - AI provider outage/timeout -> system surfaces transient error without corrupting the `DRAFT` workflow.
  - Prompt injection inside attached user document attempts to inject unauthorized tasks -> planner cannot activate workflows or grant permissions; human approval gate catches anomalies.
- **Expected Outcome:** A validated, human-reviewed workflow proposal ready for explicit activation; AI never executes tasks directly.
- **Security Considerations:** Planner operates with read-only capability metadata and zero integration credentials; untrusted context wrapped as data; mandatory human approval boundary before transitioning out of `DRAFT` (`DEC-002`).
- **Acceptance Criteria:**
  - Invalid AI JSON or cyclic graphs are deterministically rejected before reaching `READY`.
  - Hallucinated capability IDs are flagged and cannot be activated.
  - Activating an AI-generated workflow always requires an authenticated human user action recorded in the audit log.

---

### `UC-003`: Manually create a workflow

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** A user defines tasks, dependencies, capability bindings, input/output contracts, retry rules, deadlines, and verification conditions manually without invoking AI.
- **Actors:** Business User, Developer, Workflow Operator.
- **Preconditions:** Authenticated user with `workflow:edit` permission on a `DRAFT` workflow.
- **Trigger:** User opens the manual workflow builder or submits a structured workflow manifest via API.
- **Main Flow:**
  1. User adds tasks specifying name, description, required capability, input mapping, output schema, deadline, retry policy, and verification rules.
  2. User connects task dependencies (sequential, parallel fan-out, fan-in, or conditional in `P1`).
  3. User configures workflow-level cancellation, recovery, and approval policies.
  4. User triggers **Validate & Ready** (transitions `DRAFT` -> `VALIDATING` -> `READY`).
  5. Deterministic validator verifies acyclicity, non-dangling dependency IDs, output-to-input schema compatibility, and permission authorization.
- **Alternative Flows:**
  - *A1 (API/Manifest Authoring):* Developer submits a declarative JSON/YAML workflow specification via `PUT /api/v1/workflows/{id}/definition`.
- **Failure Scenarios:**
  - Cycle detected (e.g., `T1 -> T2 -> T1`) -> validation fails with exact cycle path; workflow returns to `DRAFT`.
  - Incompatible data mapping between upstream output and downstream input -> validation error highlights offending fields.
- **Expected Outcome:** A validated workflow in `READY` state that can be explicitly activated (`ACTIVE`).
- **Security Considerations:** Enforce strict limits on task count, graph depth, and payload sizes to prevent DoS; verify user has rights to bind every selected capability/integration.
- **Acceptance Criteria:**
  - Workflows can be created, validated, and executed with AI features completely disabled.
  - Cyclic graphs and missing dependencies are always rejected during `VALIDATING`.

---

### `UC-004`: Assign a task

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** A task in `READY` state is matched and assigned to an authorized, capability-compatible human, application, or AI agent executor under a bounded lease.
- **Actors:** Task Scheduler, Executor Registry, Workflow Operator (manual override), Executor.
- **Preconditions:** Workflow is `ACTIVE`; all upstream dependencies of the task are `COMPLETED`; task is `READY`.
- **Trigger:** Scheduler evaluates newly `READY` tasks, an executor polls/claims a task, or an operator manually assigns an executor.
- **Main Flow:**
  1. Scheduler queries eligible executors that hold the required capability version, workspace authorization, and healthy availability status.
  2. Engine atomically transitions the task `READY` -> `ASSIGNED` inside a database transaction using optimistic locking / row lock (`SELECT ... FOR UPDATE SKIP LOCKED`), creating an `Assignment` record and issuing an execution lease + fencing token.
  3. Task dispatch notification/request is queued via transactional outbox to the assigned executor.
  4. Executor acknowledges receipt, transitioning the task `ASSIGNED` -> `ACCEPTED`.
- **Alternative Flows:**
  - *A1 (Manual Assignment):* Operator specifies an explicit authorized human or executor before/during execution.
  - *A2 (No Eligible Executor):* Task stays `READY` (or alerts operator after SLA threshold) until a compatible executor becomes available.
- **Failure Scenarios:**
  - Concurrent claim attempts by two executors -> atomic lock guarantees exactly one succeeds; the second receives `409 Conflict`.
  - Executor fails to accept within acceptance timeout -> lease expires (`EXPIRED`), triggering recovery/reassignment (`UC-009`).
- **Expected Outcome:** Exactly one active assignment lease exists for the task at any given time.
- **Security Considerations:** Verify executor authorization against workspace and task permission scope; reject cross-workspace claims (`THR-AUTHZ-002`).
- **Acceptance Criteria:**
  - Concurrent claims never produce two active assignments for the same task.
  - Capability-mismatched or revoked executors are always rejected.

---

### `UC-005`: Register an executor

- **Priority:** `P0-MVP` (Human & HTTP service executors) / `P1-Post-MVP` (AI Agents) (`PROPOSED`)
- **Description:** A developer or workspace administrator registers an executor and declares its typed capabilities, endpoint/transport configuration, input/output schemas, and required permission boundaries.
- **Actors:** Developer, AI Agent Developer, Workspace Administrator.
- **Preconditions:** Authenticated user with `executor:register` permission in the workspace.
- **Trigger:** User submits an executor & capability registration form or calls `POST /api/v1/executors`.
- **Main Flow:**
  1. Registrant defines executor type (`HUMAN`, `APP_SERVICE`, `AI_AGENT`), name, callback/webhook endpoint or pull-worker identity, health check config, and rate/concurrency limits.
  2. Registrant attaches one or more versioned Capability declarations (JSON Schema for input/output, side-effect class, max timeout, required scopes).
  3. RELAY validates schema syntax, URL security (HTTPS required, SSRF private-IP rejection), and stores the executor in `PENDING_VERIFICATION` or `ACTIVE` (depending on workspace trust policy).
  4. RELAY provisions scoped authentication credentials (e.g., hashed API key / mTLS / signed webhook secret) displayed once to the registrant.
- **Alternative Flows:**
  - *A1 (Capability Version Upgrade):* Registrant publishes `v2` of a capability without breaking existing workflows pinned to `v1`.
- **Failure Scenarios:**
  - Invalid JSON Schema or SSRF-targeting internal URL (e.g., `169.254.169.254`) -> rejected with `422`.
  - Capability registered by unapproved user -> requires admin approval before eligibility for task assignment.
- **Expected Outcome:** Executor is registered with explicit trust state and typed capabilities; registration does not automatically grant access to all workspace integrations.
- **Security Considerations:** Registration alone does **not** confer trust (`CONFIRMED` principle). Enforce SSRF validation, credential hashing at rest, and explicit workspace approval policies.
- **Acceptance Criteria:**
  - Registered executor can authenticate only with its issued scoped credentials.
  - Private network / metadata endpoints are rejected at registration and execution time.

---

### `UC-006`: Execute a task

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** An assigned executor validates inputs, performs the contracted digital work within its lease and permission boundaries, sends heartbeats if long-running, and submits its output.
- **Actors:** Assigned Executor (Human, Application Service, or AI Agent), Workflow Engine.
- **Preconditions:** Task is `ACCEPTED`, lease is valid, executor credentials are active, and task inputs are resolved from verified upstream outputs.
- **Trigger:** Executor begins work and signals `RUNNING` (or submits work via UI/API).
- **Main Flow:**
  1. Engine transitions task `ACCEPTED` -> `RUNNING` and opens an `ExecutionAttempt` record tied to a unique `attempt_id`, `fencing_token`, and `idempotency_key`.
  2. Executor receives strictly scoped input payload and short-lived scoped credentials (if required by the task policy).
  3. Executor validates inputs against its capability schema and executes the task.
  4. For long-running tasks, executor sends periodic heartbeats renewing the lease within the absolute task deadline.
  5. Executor submits the output artifact/payload + execution metadata along with `attempt_id`, `fencing_token`, and `Idempotency-Key`.
  6. Engine validates active lease + matching `fencing_token`, stores the result, and transitions task `RUNNING` -> `SUBMITTED` -> triggers verification (`UC-007`).
- **Alternative Flows:**
  - *A1 (Large Output Artifact):* Executor uploads binary/large files via time-limited pre-signed object storage URL and submits the artifact reference + SHA-256 digest.
- **Failure Scenarios:**
  - Lease expires before submission -> late submission with stale `fencing_token` is rejected with `409 Conflict` (stale attempt) so it cannot overwrite a newer recovery attempt.
  - Executor reports error -> transitions to `UC-008`.
- **Expected Outcome:** Result is durably stored and queued for independent verification.
- **Security Considerations:** Validate `fencing_token`, executor identity, payload size limits, and file type/malware policies; never pass unrelated workflow data to the executor.
- **Acceptance Criteria:**
  - Stale-lease submissions are rejected and logged without mutating task state.
  - Every attempt records start time, end time, executor ID, and audit trail.

---

### `UC-007`: Verify task completion

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** RELAY independently verifies that submitted task output satisfies all defined completion conditions before marking the task `VERIFIED` and `COMPLETED`.
- **Actors:** Verification Service, Independent Verifier / Automated Check, Human Reviewer (when configured).
- **Preconditions:** Task is in `SUBMITTED` state with a persisted `ExecutionResult`.
- **Trigger:** Automatic transition `SUBMITTED` -> `VERIFYING` upon result storage.
- **Main Flow:**
  1. Verification Service executes deterministic checks: JSON Schema conformance, required artifact integrity (hash/non-empty), and declarative assertion rules.
  2. If external confirmation or independent verification agent is configured (`P1`), RELAY dispatches the verification check without reusing the producing agent's self-assessment.
  3. If human approval is configured, RELAY invokes `UC-010`.
  4. Once all verification gates pass, RELAY creates a `VerificationRecord` (`PASSED`), transitions `VERIFYING` -> `VERIFIED` -> `COMPLETED`, records optional on-chain commitment (`P1`), and unlocks downstream tasks whose dependencies are now satisfied.
- **Alternative Flows:**
  - *A1 (Partial / Multi-Gate Verification):* Multiple gates run in order (schema -> deterministic rules -> human approval); failure at any cheap deterministic gate short-circuits expensive downstream checks.
- **Failure Scenarios:**
  - Output violates schema or fails deterministic rule -> `VerificationRecord` (`FAILED`) created with exact diagnostic reasons; task enters `UC-008` (`RETRYABLE_FAILURE` or `PERMANENT_FAILURE`).
  - Human rejects output -> handled per rejection policy (retry with feedback, dispute, or fail).
- **Expected Outcome:** Only independently verified outputs advance the workflow DAG.
- **Security Considerations:** Strict separation between producer and verifier; AI confidence scores ignored as proof; verify artifact hashes against tampering (`THR-EXEC-003`).
- **Acceptance Criteria:**
  - Invalid schema output never unlocks downstream tasks.
  - Every `COMPLETED` task links to at least one `PASSED` verification record.

---

### `UC-008`: Handle failed execution

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** When a task fails during execution, times out, or fails verification, RELAY records full diagnostic context, classifies the failure, preserves completed work, and determines safe next steps.
- **Actors:** Workflow Engine, Recovery Service, Task Scheduler.
- **Preconditions:** Task is in `ASSIGNED`, `ACCEPTED`, `RUNNING`, or `VERIFYING` state.
- **Trigger:** Executor returns an error, heartbeat/lease expires, task deadline elapses, or verification fails.
- **Main Flow:**
  1. Engine records error code, category, sanitized error message, and attempt telemetry on the `ExecutionAttempt`.
  2. Failure classifier inspects error type (transient network/5xx vs. deterministic 4xx/validation/policy error), remaining retry budget, and task side-effect classification.
  3. If error is transient AND task side effects are `NONE` or `IDEMPOTENT_EXTERNAL` AND attempts < `max_attempts`, task transitions to `RETRYABLE_FAILURE` and schedules recovery (`UC-009`).
  4. If error is deterministic, retries are exhausted, or side effects are `NON_IDEMPOTENT_EXTERNAL` with ambiguous outcome, task transitions to `PERMANENT_FAILURE` (or `DISPUTED`/manual-review) and alerts the workflow operator (`UC-019`).
  5. All previously `VERIFIED`/`COMPLETED` tasks in the workflow remain untouched.
- **Alternative Flows:**
  - *A1 (Workflow Still Making Parallel Progress):* Independent sibling branches not depending on the failed task continue executing unless the workflow policy is `FAIL_FAST`.
- **Failure Scenarios:**
  - Error message contains secrets or stack traces -> redaction filter strips sensitive fields before persistence and UI display.
- **Expected Outcome:** Accurate failure classification, zero corruption of completed tasks, and transparent operator diagnostics.
- **Security Considerations:** Redact credentials/tokens from captured error logs (`REQ-NFR-005`); prevent untrusted executors from spoofing error classifications to bypass limits.
- **Acceptance Criteria:**
  - Non-idempotent tasks with uncertain side effects are never auto-retried blindly.
  - Completed sibling/upstream tasks retain `COMPLETED` status and artifacts.

---

### `UC-009`: Recover a workflow

- **Priority:** `P0-MVP` (Retry with backoff + Manual Reassignment) / `P1-Post-MVP` (Automated fallback executor & compensation) (`PROPOSED`)
- **Description:** RELAY recovers a failed or expired task via safe backoff retry, alternative executor reassignment, fallback branch, or operator-guided intervention while preserving previously verified work.
- **Actors:** Recovery Service, Workflow Operator, Alternative Executor.
- **Preconditions:** Workflow has at least one task in `RETRYABLE_FAILURE`, `EXPIRED`, or recoverable `PERMANENT_FAILURE`; workflow enters `RECOVERING` (if blocked) or recovers in-place.
- **Trigger:** Scheduled retry timer fires, recovery policy selects an alternate executor, or operator initiates manual recovery.
- **Main Flow:**
  1. Recovery Service creates a `RecoveryOperation` audit record (`strategy`: `RETRY_SAME`, `REASSIGN_EXECUTOR`, `FALLBACK_PATH`, `MANUAL_OVERRIDE`, or `COMPENSATE`).
  2. For `RETRY_SAME`, engine waits exponential backoff + jitter, resets task to `READY`, and dispatches a new `ExecutionAttempt` with incremented `fencing_token` (reusing idempotency semantics where appropriate for external dedup).
  3. For `REASSIGN_EXECUTOR`, engine selects another authorized, capability-compatible executor, revokes the prior lease, assigns the replacement, and executes (`UC-006`).
  4. Once replacement output passes verification (`UC-007`), Recovery Service marks the `RecoveryOperation` `SUCCEEDED`, transitions workflow back to `ACTIVE`, and unlocks blocked downstream tasks.
- **Alternative Flows:**
  - *A1 (Irrecoverable Task):* No compatible executor exists or upstream side effect cannot be safely retried -> workflow transitions to `PAUSED` or `FAILED` with clear compensation/manual options; completed work stays exportable/inspectable.
- **Failure Scenarios:**
  - Retry storm across many failing tasks -> workspace retry budget and circuit breaker throttle recovery and alert operators.
- **Expected Outcome:** Workflow resumes forward execution from the point of failure without repeating verified upstream tasks.
- **Security Considerations:** Replacement executor must pass full authorization and capability checks; manual overrides require elevated workspace permissions and explicit audit reason.
- **Acceptance Criteria:**
  - Verified upstream tasks are never re-executed during downstream recovery.
  - Every recovery action is recorded in `RecoveryOperation` and workflow audit history.

---

### `UC-010`: Human approval

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** A workflow pauses an affected branch until an authorized human reviewer inspects evidence and records an approval or rejection decision.
- **Actors:** Human Approver, Workflow Owner, Escalation Contact, Notification Service.
- **Preconditions:** A task requires human approval (either as an explicit approval task or as a verification gate); authorized reviewer(s) are configured.
- **Trigger:** Upstream dependency completes or task enters `VERIFYING` with a human gate.
- **Main Flow:**
  1. RELAY creates an `Approval` request (`PENDING`) specifying required reviewer role/users, evidence links, risk summary, and expiration deadline.
  2. Notification Service alerts assigned reviewers via configured channels (in-app + email, plus Web Push in `P1`).
  3. Authenticated reviewer opens the approval detail screen, inspects upstream outputs/artifacts, and submits **Approve** or **Reject** with optional/mandatory rationale.
  4. Backend verifies reviewer identity, authorization, and that the approval is still `PENDING` (preventing double-submission).
  5. On **Approve**, verification succeeds and downstream tasks unlock. On **Reject**, task transitions per policy (send back for rework/retry with feedback, or `PERMANENT_FAILURE`).
- **Alternative Flows:**
  - *A1 (Timeout & Escalation):* Reviewer does not act before deadline -> RELAY escalates to backup approver or applies configured timeout action (`EXPIRE_FAIL` or `PAUSE_FOR_OPERATOR`). Auto-approve on timeout is **disabled by default** for safety.
- **Failure Scenarios:**
  - Unauthorized workspace member attempts to approve via direct API call -> rejected `403 Forbidden` and security event logged.
  - Reviewer is offline on PWA -> UI blocks submission and informs reviewer connectivity is required for authoritative approvals.
- **Expected Outcome:** Authoritative, non-repudiable human decision recorded before sensitive execution proceeds.
- **Security Considerations:** Server-side authorization check, CSRF protection, optional step-up re-authentication/MFA for high-risk approvals (`P1`), immutable audit attribution.
- **Acceptance Criteria:**
  - Unauthorized users cannot approve or reject.
  - Decisions cannot be submitted offline or duplicated.
  - Timeout behavior executes deterministically without silent auto-approval.

---

### `UC-011`: Cancel a workflow

- **Priority:** `P0-MVP` (Off-chain cancellation) / `P1-Post-MVP` (Compensating actions & Solana escrow unwind) (`PROPOSED`)
- **Description:** An authorized user cancels an active, paused, or ready workflow according to its cancellation policy, cleanly terminating pending work and handling in-flight tasks and commitments.
- **Actors:** Workflow Owner, Workflow Operator, Active Executors, Solana Program (`P1`).
- **Preconditions:** Workflow is in `DRAFT`, `READY`, `ACTIVE`, `PAUSED`, or `RECOVERING`; actor holds `workflow:cancel`.
- **Trigger:** User clicks **Cancel Workflow**, confirms side-effect warning, and submits cancellation reason.
- **Main Flow:**
  1. Engine transitions workflow to `CANCELLING` atomically so no new `PENDING`/`READY` tasks are scheduled.
  2. All `PENDING` and `READY` tasks transition immediately to `CANCELLED`.
  3. For in-flight (`ASSIGNED`/`ACCEPTED`/`RUNNING`) tasks, RELAY revokes leases and dispatches cooperative cancellation signals to executors, awaiting grace-period acknowledgment or lease expiry.
  4. If workflow has configured compensating actions for already-completed non-reversible steps (`P1`), RELAY triggers or surfaces them to the operator.
  5. If Solana escrow is attached (`P1`), RELAY executes the contract's cancellation/refund settlement rule respecting already-verified milestone payouts.
  6. Once in-flight tasks settle and unwind finishes, workflow transitions `CANCELLING` -> `CANCELLED`.
- **Alternative Flows:**
  - *A1 (Draft Cancellation):* `DRAFT` or `READY` workflow transitions directly to `CANCELLED` with zero side effects.
- **Failure Scenarios:**
  - External executor ignores cancellation signal and submits late output -> stale/cancelled task state rejects output (`409 Conflict`) and flags potential orphan side effect for operator visibility.
- **Expected Outcome:** Workflow halts cleanly with transparent accounting of completed, cancelled, and any orphaned external actions.
- **Security Considerations:** Prevent cancellation abuse to dodge payment/escrow after work has already been legitimately verified (`THR-WF-007`).
- **Acceptance Criteria:**
  - Zero pending tasks start after `CANCELLING` begins.
  - Already-verified completed tasks are never silently erased from audit history.

---

### `UC-012`: Monitor execution

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** Users and workflow operators inspect real-time workflow status, DAG progress, per-task execution attempts, errors, logs, and recovery actions.
- **Actors:** Individual User, Business User, Workflow Operator.
- **Preconditions:** User is authenticated and holds `workflow:read` on the workspace.
- **Trigger:** User opens Dashboard or Workflow Detail page (desktop or mobile PWA).
- **Main Flow:**
  1. Client fetches workflow summary, task states, dependency edges, active alerts, and recent events.
  2. Client subscribes to live state updates (SSE or WebSocket, with polling fallback) for near-real-time status changes.
  3. User inspects workflow graph (or accessible list/timeline view on mobile), drills into any task to inspect inputs, outputs, attempts, verification records, and failure diagnostics.
- **Alternative Flows:**
  - *A1 (Offline Viewing):* PWA displays last-synced non-sensitive summary with explicit "Offline — Last synced at [timestamp]" banner.
- **Failure Scenarios:**
  - Live update channel disconnects -> client gracefully degrades to polling with backoff and shows reconnect indicator.
- **Expected Outcome:** Operators immediately understand what succeeded, what is running, what failed, and what needs human action.
- **Security Considerations:** Enforce tenant/workspace scoping on both HTTP APIs and real-time subscription channels; redact secrets from all visible payloads.
- **Acceptance Criteria:**
  - State transitions appear cleanly in both desktop graph and mobile list views.
  - Failed tasks clearly display root error category and affected downstream tasks.

---

### `UC-013`: Handle external service failure

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** An external API or SaaS integration fails, times out, hits rate limits, or returns malformed data during task execution; RELAY contains the impact without corrupting workflow state.
- **Actors:** Integration Connector, Executor, Recovery Service, Workflow Operator.
- **Preconditions:** A task relies on an external HTTP API or integration connector.
- **Trigger:** External service returns HTTP 429/5xx, times out, drops connection, returns expired OAuth token error (401), or returns schema-breaking response.
- **Main Flow:**
  1. Integration connector catches transport/HTTP/schema failure within strict outbound timeout budgets.
  2. Connector maps external error to a normalized RELAY failure code (`EXT_TIMEOUT`, `EXT_RATE_LIMITED`, `EXT_AUTH_EXPIRED`, `EXT_UNAVAILABLE`, `EXT_SCHEMA_DRIFT`).
  3. Circuit breaker updates integration health state to prevent cascading failures across unrelated workflows.
  4. For `EXT_RATE_LIMITED` / `EXT_UNAVAILABLE` on idempotent operations, Recovery Service schedules exponential backoff respecting `Retry-After` headers.
  5. For `EXT_AUTH_EXPIRED`, task pauses/fails cleanly and alerts workspace admin to re-authorize the integration (`UC-020`) without burning retries.
  6. For `EXT_SCHEMA_DRIFT`, verification rejects malformed payload and escalates to operator.
- **Alternative Flows:**
  - *A1 (Fallback Integration):* If workflow defines an alternative capability/executor (`P1`), recovery routes to the secondary provider.
- **Failure Scenarios:**
  - Request timed out after external server already processed a non-idempotent write -> flagged `AMBIGUOUS_SIDE_EFFECT`; automatic retry blocked; operator prompted to verify external state.
- **Expected Outcome:** Workflow state remains consistent; integration outage is isolated and observable.
- **Security Considerations:** Avoid leaking external credentials in error captures; enforce outbound SSRF allowlists/denylists and response size caps.
- **Acceptance Criteria:**
  - Expired integration credentials stop retry loops immediately and request re-authorization.
  - Circuit breaker prevents retry storms against an unavailable external service.

---

### `UC-014`: Handle duplicate requests

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** Duplicate API commands, duplicate task dispatches, or duplicate executor/webhook callbacks arrive at RELAY; the system deduplicates them without triggering unintended duplicate side effects.
- **Actors:** Client App, Executor, External Webhook Sender, Backend API, Workflow Engine.
- **Preconditions:** Mutating API endpoints and execution callbacks enforce idempotency keys and fencing tokens.
- **Trigger:** Network retry, browser refresh, queue redelivery, or webhook provider retry sends the same request more than once.
- **Main Flow:**
  1. Request arrives carrying an `Idempotency-Key` (and `attempt_id` + `fencing_token` for execution callbacks).
  2. Backend checks the transactional idempotency store inside the same database transaction as the state change.
  3. If key matches a completed prior request with identical request fingerprint, RELAY returns the cached original response without re-executing business logic.
  4. If key matches a prior request with a *different* payload fingerprint, RELAY rejects with `409 Conflict` / `422`.
  5. For outbound task execution, RELAY passes a deterministic `attempt_idempotency_key` to executors/integrations that support idempotency headers.
- **Alternative Flows:**
  - *A1 (Duplicate Webhook Without Explicit Key):* Connector derives deterministic deduplication key from verified provider event ID + source.
- **Failure Scenarios:**
  - Two identical requests arrive simultaneously -> unique constraint / lock serializes them; the second waits or receives `409 Conflict (In Progress)` cleanly.
- **Expected Outcome:** Zero duplicate workflow creations, duplicate approvals, or duplicate task transitions.
- **Security Considerations:** Scope idempotency keys per `(workspace_id, actor_id, route)` so one tenant cannot probe or collide with another tenant's keys.
- **Acceptance Criteria:**
  - Replaying a workflow creation, approval, or task submission 5 times concurrently produces exactly 1 state mutation.

---

### `UC-015`: Manage workflow permissions

- **Priority:** `P0-MVP` (Workspace roles) / `P1-Post-MVP` (Workflow & task-level granular ACLs) (`PROPOSED`)
- **Description:** A workspace administrator or workflow owner grants, updates, or revokes permissions for human participants, executors, and AI agents.
- **Actors:** Workspace Administrator, Workflow Owner.
- **Preconditions:** Actor is authenticated and holds `permissions:manage` on the workspace or workflow.
- **Trigger:** Actor modifies role assignments, task approvers, or executor/agent scopes via Settings or Workflow Access UI.
- **Main Flow:**
  1. Actor selects target principal (user, executor, or AI agent) and assigns or revokes explicit permission scopes.
  2. Backend validates that the actor cannot grant higher privileges than they hold (no privilege escalation) and cannot remove the last Workspace Owner.
  3. Permission update persists transactionally, invalidates affected authorization caches/short-lived tokens, and appends a `permissions.updated` audit log entry.
  4. Any active agent/executor whose authorization was revoked is immediately blocked from further claims or credential retrieval.
- **Alternative Flows:**
  - *A1 (Emergency Revocation):* Admin revokes a compromised agent or user; active sessions/tokens are invalidated and in-flight leases are cancelled.
- **Failure Scenarios:**
  - Attempt to remove last owner -> rejected `409 Conflict`.
- **Expected Outcome:** Least-privilege access enforced consistently across API, workers, and agents.
- **Security Considerations:** Guard against privilege escalation (`THR-AUTH-007`), stale JWT authorization after revocation (short TTL + revocation list), and cross-workspace access (`THR-AUTHZ-001`).
- **Acceptance Criteria:**
  - Revoked user/executor receives `403 Forbidden` on next protected request within revocation SLA.
  - Permission changes always generate immutable audit entries.

---

### `UC-016`: Handle AI agent failure

- **Priority:** `P1-Post-MVP` (`PROPOSED`)
- **Description:** An AI execution agent returns invalid output, exceeds token/cost/time limits, enters a tool loop, becomes unavailable, or attempts an unauthorized tool call; RELAY contains and recovers safely.
- **Actors:** AI Execution Agent, Agent Orchestrator, Verification Service, Recovery Service, Operator.
- **Preconditions:** A task is assigned to an AI agent under explicit tool allowlists, token budget, iteration cap, and lease timeout.
- **Trigger:** Agent exceeds budget/iterations, invokes disallowed tool, emits invalid schema, crashes, or fails verification.
- **Main Flow:**
  1. Agent Orchestrator enforces hard runtime guardrails: blocks disallowed tool calls immediately, terminates execution on max tool iterations, token cap, or lease timeout.
  2. Orchestrator captures bounded execution trace (redacted), token usage, and failure reason (`AGENT_BUDGET_EXCEEDED`, `AGENT_LOOP_DETECTED`, `AGENT_POLICY_VIOLATION`, `AGENT_INVALID_OUTPUT`, `AGENT_UNAVAILABLE`).
  3. For `AGENT_POLICY_VIOLATION` (e.g., suspected prompt injection attempting disallowed tool), RELAY halts the attempt immediately, flags a security event, and disables auto-retry on the same unpatched prompt/context.
  4. For transient unavailability or bounded schema failure, Recovery Service routes to retry (with stricter constraint feedback), an alternative agent/human executor, or manual review (`UC-009`).
- **Alternative Flows:**
  - *A1 (Conflicting Multi-Agent Verification):* Independent verification agent disagrees with execution agent -> escalates to human reviewer (`UC-010`).
- **Failure Scenarios:**
  - Malicious external document triggers prompt injection -> agent attempts to exfiltrate data via unapproved endpoint -> tool allowlist & egress policy block the call and log `THR-AI-001`.
- **Expected Outcome:** Agent failure cannot escape its sandbox, drain unbounded funds, or corrupt verified workflow state.
- **Security Considerations:** Default-deny tool allowlist, hard token/cost quotas, zero direct credential access, prompt-injection telemetry (`THR-AI-001` through `THR-AI-008`).
- **Acceptance Criteria:**
  - Disallowed tool calls are blocked before execution and raise a security audit event.
  - Token/step caps deterministically terminate runaway agent loops.

---

### `UC-017`: Resume interrupted work

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** Workflows interrupted by backend restarts, worker crashes, network outages, or user browser closure resume cleanly from durable persisted state.
- **Actors:** Workflow Engine, Background Workers, Recovery Sweep Scheduler, PWA Client.
- **Preconditions:** All workflow state transitions and job dispatches are committed transactionally to durable storage.
- **Trigger:** Backend/worker restarts, network reconnects, or user reopens RELAY in browser/PWA.
- **Main Flow:**
  1. On worker/server startup, the Lease Reaper and Outbox Relay scan persisted durable tables for: (a) unsent outbox messages, (b) `READY` tasks awaiting dispatch, and (c) `ASSIGNED`/`RUNNING` tasks whose leases expired during downtime.
  2. Unsent outbox events are dispatched idempotently.
  3. Expired leases enter failure/recovery handling (`UC-008` / `UC-009`) without losing any previously `COMPLETED` tasks.
  4. When a user reopens the web/PWA client after closure or network loss, the client fetches authoritative workflow state from the server and reconciles any local unsynced workflow drafts.
- **Alternative Flows:**
  - *A1 (Client Offline Draft Conflict):* User edited a `DRAFT` offline while another team member modified the same draft online -> client detects version mismatch (`ETag` / `version`) and prompts user to merge or save as copy.
- **Failure Scenarios:**
  - Database temporarily unavailable on restart -> service fails readiness probe, retries connection with backoff, and refuses to accept mutating traffic until durable storage is healthy.
- **Expected Outcome:** Zero lost committed workflow progress across crashes, deployments, or client disconnects.
- **Security Considerations:** Re-validate session validity upon PWA reconnect; prompt re-authentication if session expired while offline without silently dropping unsynced local drafts.
- **Acceptance Criteria:**
  - Killing a worker process mid-workflow leaves zero stuck tasks after lease expiry + recovery sweep.
  - Closing the browser during an active workflow has zero impact on server-side execution.

---

### `UC-018`: View audit history

- **Priority:** `P0-MVP` (`PROPOSED`)
- **Description:** Authorized users inspect a chronological, tamper-evident audit history of workflow modifications, task assignments, approvals, execution attempts, verification outcomes, failures, recoveries, and optional blockchain commitment references.
- **Actors:** Workflow Owner, Workflow Operator, Workspace Administrator, Compliance Auditor.
- **Preconditions:** Authenticated user holds `audit:read` (or `workflow:read` for workflow-scoped events).
- **Trigger:** User opens the **Audit History** tab on a workflow or the workspace Audit Log console, or queries `GET /api/v1/workflows/{id}/audit`.
- **Main Flow:**
  1. Backend validates authorization and query filters (time range, event type, actor, task ID).
  2. Backend returns paginated, strictly ordered immutable audit records with `event_id`, `timestamp`, `actor_type`, `actor_id`, `action`, `resource_id`, `previous_state`, `new_state`, `correlation_id`, and optional on-chain anchor reference (`P1`).
  3. User may export filtered audit logs in JSON/CSV (`P1`) subject to workspace export permissions.
- **Alternative Flows:**
  - *A1 (De-identified Former User):* If a past actor exercised POPIA/GDPR deletion, audit entries preserve structural integrity using a pseudonymized/tombstoned actor token rather than deleted PII.
- **Failure Scenarios:**
  - Non-admin attempts to read workspace-wide security audit logs -> rejected `403 Forbidden`.
- **Expected Outcome:** Complete, verifiable reconstruction of *who did what, when, and why* across the entire workflow lifecycle.
- **Security Considerations:** Audit tables are append-only at the application role level; secrets and sensitive payloads are never stored raw in audit records; enforce tenant isolation.
- **Acceptance Criteria:**
  - Every state transition and approval produces a corresponding immutable audit record.
  - Audit endpoints reject mutation attempts (`PUT`/`PATCH`/`DELETE` do not exist).

---

### `UC-019`: Manage notifications

- **Priority:** `P0-MVP` (In-app + Email) / `P1-Post-MVP` (Web Push + Webhooks) (`PROPOSED`)
- **Description:** Users configure notification preferences and receive timely alerts about pending approvals, task failures, reassignments, escalations, and workflow completions.
- **Actors:** User, Workflow Operator, Notification Service.
- **Preconditions:** User is authenticated; workflow events publish to the Notification Service via transactional outbox.
- **Trigger:** A notifiable workflow event occurs (e.g., `approval.requested`, `task.permanent_failure`, `workflow.completed`) or user updates notification settings.
- **Main Flow:**
  1. User configures per-channel preferences (in-app, email, optional Web Push) and event severity filters.
  2. When a notifiable event fires, Notification Service resolves subscribed authorized recipients and creates persistent in-app `Notification` records.
  3. Service dispatches external channels (email, Web Push) asynchronously with delivery tracking and retry on transient channel failures.
  4. User views notifications in-app, marks items read, and deep-links directly to the relevant approval or failed task.
- **Alternative Flows:**
  - *A1 (Web Push Denied / Expired Subscription):* If browser denies Web Push or push endpoint returns `410 Gone`, RELAY cleanly disables that push subscription and continues delivering critical alerts via in-app inbox and email.
- **Failure Scenarios:**
  - Email provider temporarily unreachable -> notification delivery retries via background queue without blocking workflow execution.
- **Expected Outcome:** Critical workflow events reliably reach responsible humans through redundant channels.
- **Security Considerations:** Never include sensitive workflow outputs, credentials, or secrets in push notification payloads or unencrypted email bodies—send summary + authenticated deep link only (`REQ-PWA-005`).
- **Acceptance Criteria:**
  - Critical failure and approval notifications always persist in the in-app inbox even if Push or Email delivery fails.
  - Push payloads contain zero sensitive task data.

---

### `UC-020`: Manage integrations

- **Priority:** `P0-MVP` (API Key / Webhook connectors) / `P1-Post-MVP` (OAuth2 Connector Catalog) (`PROPOSED`)
- **Description:** Workspace administrators connect, configure, authorize, test, rotate credentials for, and disconnect external third-party services used by executors.
- **Actors:** Workspace Administrator, Developer.
- **Preconditions:** Authenticated user holds `integration:manage` in the workspace.
- **Trigger:** User opens **Integrations** settings to add, test, update, or revoke an external service connection.
- **Main Flow:**
  1. User selects integration type (custom HTTP/webhook connector or supported OAuth2 service) and completes authorization with least-privilege scopes.
  2. Backend encrypts credentials via KMS envelope encryption, stores only non-secret `CredentialMetadata` (provider, scopes, expiration, masked fingerprint) in the primary database, and never returns raw secrets to the browser again.
  3. User triggers **Test Connection**; backend executes a bounded read-only health check and records status (`HEALTHY`, `DEGRADED`, `AUTH_EXPIRED`, `ERROR`).
  4. Admin binds the integration explicitly to approved workflows/capabilities (integrations are **not** globally readable by all agents by default).
  5. When disconnecting, backend revokes external tokens (where supported), destroys encrypted secret material, marks dependent paused/draft bindings as requiring attention, and logs an audit event.
- **Alternative Flows:**
  - *A1 (Credential Rotation):* Admin rotates API key with zero downtime by validating the new credential before swapping active version.
- **Failure Scenarios:**
  - OAuth callback state parameter mismatch (CSRF attempt) -> rejected immediately and logged.
  - Disconnecting an integration currently referenced by an `ACTIVE` workflow -> UI warns admin of impacted workflows and requires explicit confirmation.
- **Expected Outcome:** External services are securely connected, testable, least-privilege scoped, and cleanly revocable.
- **Security Considerations:** Strict OAuth `state` + PKCE, KMS envelope encryption, zero credential leakage to frontend/logs/AI agents, SSRF controls on custom endpoints.
- **Acceptance Criteria:**
  - Stored secrets cannot be retrieved in plaintext via any UI or public API endpoint.
  - Revoking an integration immediately prevents subsequent task executions from using it.
