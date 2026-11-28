# RELAY — API Contracts Specification

> **Document Status:** `PROPOSED` (All endpoints below are proposed design contracts awaiting implementation and stack approval) | **Implemented:** `NONE`  
> **Last Updated:** 2026-11-28  
> **Owner:** Principal Software Architect & Backend Engineering  
> **Traceability:** Serves [`USE_CASES.md`](../product/USE_CASES.md), [`WORKFLOW_ENGINE.md`](./WORKFLOW_ENGINE.md), [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md), and [`TEST_CASES.md`](../engineering/TEST_CASES.md).

---

## 1. Global API Conventions (`PROPOSED`)

- **Base Path:** `/api/v1` over mandatory **HTTPS (TLS 1.2+)**; plain HTTP redirected or rejected.
- **Content-Type:** `application/json; charset=utf-8` (except direct pre-signed object storage uploads).
- **Versioning:** URI major versioning (`/api/v1/...`); additive non-breaking fields only within `v1`.
- **Correlation:** Clients may send `X-Correlation-ID` (UUID); backend generates one if absent and echoes it in responses and structured logs.
- **Idempotency:** All state-mutating `POST` commands (and non-idempotent transitions) require `Idempotency-Key: <UUID/token>` scoped to `(workspace_id, actor_id, route)`. Replays with identical body return the cached response; mismatched body returns `409 Conflict` (`IDEMPOTENCY_KEY_CONFLICT`).
- **Optimistic Concurrency:** Update/transition routes accept `If-Match` or body `expected_version` (`integer`); stale versions return `409 Conflict` (`VERSION_CONFLICT`).
- **Pagination:** Cursor-based (`?cursor=<opaque>&limit=25`, max `limit=100`).
- **Standard Error Envelope (`PROPOSED`):**
```json
{
  "error": {
    "code": "WORKFLOW_CYCLE_DETECTED",
    "message": "Workflow dependency graph contains a cycle.",
    "details": { "cycle": ["task_a", "task_b", "task_a"] },
    "correlation_id": "0193c9d1-8c2f-7a11-9c00-123456789abc",
    "retryable": false
  }
}
```
- **Standard Error HTTP Statuses:** `400` Bad Request, `401` Unauthorized, `403` Forbidden, `404` Not Found (also used instead of `403` across tenant boundaries to avoid ID enumeration), `409` Conflict (state/version/lease/idempotency), `422` Unprocessable Entity (schema/validation), `429` Too Many Requests (`Retry-After` header), `500`/`503` Server/Dependency Error.

---

## 2. Authentication & Session Endpoints (`PROPOSED`)

> *Note:* Exact registration/login payload fields depend on `DEC-008` (Passkeys/OIDC/Password). Contracts below reflect standard session-backed authentication.

### 2.1 `POST /api/v1/auth/register` (`PROPOSED`)
- **Purpose:** Register a new user account (`PENDING_VERIFICATION`).
- **Auth / Authz:** Public (unauthenticated).
- **Request:** `{ "email": "string", "display_name": "string", "credential": { ... } }`
- **Response (`201`):** `{ "user_id": "uuid", "status": "PENDING_VERIFICATION" }`
- **Validation:** Valid email format, password complexity/length (if password auth), disposable/abuse throttling.
- **Errors:** `422` invalid input, `429` rate limit (avoid email enumeration where feasible via uniform response UX).
- **Idempotency:** Optional `Idempotency-Key`.
- **Rate Limit:** Strict IP + email bucket (e.g., 5 req / 15 min / IP).

### 2.2 `POST /api/v1/auth/login` (`PROPOSED`)
- **Purpose:** Authenticate user and establish secure server-side session.
- **Auth / Authz:** Public.
- **Request:** `{ "email": "string", "credential": { ... } }`
- **Response (`200`):** `{ "user": { "user_id": "uuid", "display_name": "string" }, "mfa_required": false }` + `Set-Cookie` (`HttpOnly; Secure; SameSite=Lax`).
- **Validation:** Non-empty credentials.
- **Errors:** `401` generic invalid credentials, `423`/`429` account cooldown on brute force.
- **Idempotency:** Not required (non-state-duplicating session issue).
- **Rate Limit:** 10 attempts / 15 min per IP & account identifier.

### 2.3 `POST /api/v1/auth/logout` (`PROPOSED`)
- **Purpose:** Revoke current server-side session and expire session cookie.
- **Auth / Authz:** Authenticated user + CSRF token.
- **Request:** `{ "revoke_all_sessions": false }`
- **Response (`204`):** No Content.
- **Errors:** `401`, `403` (CSRF mismatch).
- **Idempotency:** Naturally idempotent.
- **Rate Limit:** 30 req / min / session.

### 2.4 `GET /api/v1/auth/me` (`PROPOSED`)
- **Purpose:** Retrieve authenticated user profile and active workspace memberships.
- **Auth / Authz:** Authenticated user.
- **Response (`200`):** `{ "user": {...}, "workspaces": [{ "workspace_id": "uuid", "name": "string", "role": "OWNER" }] }`
- **Errors:** `401`.
- **Rate Limit:** 120 req / min / user.

---

## 3. Workspace & Permission Management (`PROPOSED`)

### 3.1 `POST /api/v1/workspaces` (`PROPOSED`)
- **Purpose:** Create a new team/personal workspace.
- **Auth / Authz:** Authenticated verified user.
- **Request:** `{ "name": "string", "type": "TEAM", "organisation_id": "uuid?" }`
- **Response (`201`):** `{ "workspace_id": "uuid", "name": "string", "role": "OWNER" }`
- **Validation:** Name 2–80 chars; user workspace creation quota.
- **Errors:** `401`, `422`, `429`.
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 10 req / hour / user.

### 3.2 `GET /api/v1/workspaces/{workspace_id}/members` (`PROPOSED`)
- **Purpose:** List workspace members and roles.
- **Auth / Authz:** Authenticated + active member of `workspace_id`.
- **Response (`200`):** `{ "items": [{ "membership_id": "uuid", "user_id": "uuid", "role": "OPERATOR", "status": "ACTIVE" }], "next_cursor": "string?" }`
- **Errors:** `401`, `404` (tenant masked).
- **Rate Limit:** 60 req / min / user.

### 3.3 `PATCH /api/v1/workspaces/{workspace_id}/members/{membership_id}` (`PROPOSED`)
- **Purpose:** Grant, update, or revoke member role/scopes (`UC-015`).
- **Auth / Authz:** Workspace `OWNER` or `ADMIN` (cannot elevate above own role; cannot revoke last `OWNER`).
- **Request:** `{ "role": "APPROVER", "status": "ACTIVE", "custom_scopes": ["approval:decide"] }`
- **Response (`200`):** Updated membership object + audit reference.
- **Errors:** `401`, `403`, `404`, `409` (`LAST_OWNER_PROTECTED`), `422`.
- **Idempotency:** Recommended `Idempotency-Key`.
- **Rate Limit:** 30 req / min / workspace.

---

## 4. Workflow Lifecycle & AI Planning Endpoints (`PROPOSED`)

### 4.1 `POST /api/v1/workspaces/{workspace_id}/workflows` (`PROPOSED`)
- **Purpose:** Create a new `DRAFT` workflow (`UC-001`).
- **Auth / Authz:** `workflow:create` in `workspace_id`.
- **Request:** `{ "name": "string", "objective": "string", "authoring_mode": "AI_ASSISTED", "deadline_at": "iso8601?" }`
- **Response (`201`):** `{ "workflow_id": "uuid", "status": "DRAFT", "version": 1, "created_at": "iso8601" }`
- **Validation:** `objective` 5–4,000 chars; workspace quota check.
- **Errors:** `401`, `403`, `422`, `429`.
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 30 req / min / workspace.

### 4.2 `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/plan` (`PROPOSED`)
- **Purpose:** Invoke AI Planner to produce clarifying questions or a structured `DRAFT` workflow proposal (`UC-002`).
- **Auth / Authz:** `workflow:edit`; workflow must be in `DRAFT`.
- **Request:** `{ "clarification_answers": [{ "question_id": "string", "answer": "string" }], "constraints": { "require_human_approval": true } }`
- **Response (`200` / `202`):** `{ "plan_status": "PROPOSAL_READY" | "NEEDS_CLARIFICATION", "questions": [...], "proposed_tasks": [...], "proposed_dependencies": [...], "risk_flags": [...], "unresolved_capabilities": [...] }`
- **Validation:** Active AI budget remaining; prompt/context size caps.
- **Errors:** `401`, `403`, `404`, `409` (not in `DRAFT`), `422`, `429` (AI quota), `503` (LLM unavailable).
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 10 req / min / workspace.

### 4.3 `GET /api/v1/workspaces/{workspace_id}/workflows` & `GET /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}` (`PROPOSED`)
- **Purpose:** List workflows (with optional `?summary=true` safe for PWA summary caching) or fetch complete workflow graph, tasks, and current states (`UC-012`).
- **Auth / Authz:** `workflow:read` in `workspace_id`.
- **Response (`200`):** Workflow entity, task summaries/details, dependency edges, `ETag` / `version`.
- **Errors:** `401`, `404`.
- **Rate Limit:** 120 req / min / user.

### 4.4 `PUT /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/definition` (`PROPOSED`)
- **Purpose:** Author or edit tasks, dependencies, schemas, and policies on a `DRAFT` workflow (`UC-003`).
- **Auth / Authz:** `workflow:edit`; workflow must be `DRAFT`.
- **Request:** `{ "expected_version": 1, "tasks": [...], "dependencies": [...], "execution_config": {...}, "recovery_policy": {...} }`
- **Response (`200`):** `{ "workflow_id": "uuid", "status": "DRAFT", "definition_version": 2, "version": 2, "validation_preview": { "valid": true, "warnings": [] } }`
- **Validation:** Max tasks (200 MVP), JSON Schema syntax, valid task keys.
- **Errors:** `401`, `403`, `409` (`VERSION_CONFLICT` or non-`DRAFT`), `422`.
- **Idempotency:** Naturally idempotent with `expected_version`.
- **Rate Limit:** 60 req / min / workspace.

### 4.5 `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/validate` (`PROPOSED`)
- **Purpose:** Run deterministic validator (`DRAFT` -> `VALIDATING` -> `READY`).
- **Auth / Authz:** `workflow:edit`.
- **Request:** `{ "expected_version": 2 }`
- **Response (`200`):** `{ "status": "READY", "manifest_sha256": "hex", "version": 3 }`
- **Errors:** `409`, `422` (`WORKFLOW_CYCLE_DETECTED`, `UNRESOLVED_CAPABILITY`, `SCHEMA_MISMATCH`).
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 30 req / min / workspace.

### 4.6 `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/activate` (`PROPOSED`)
- **Purpose:** Explicitly approve and start workflow execution (`DRAFT`/`READY` -> `ACTIVE`). **Never callable by AI planner credentials (`DEC-002`).**
- **Auth / Authz:** Authenticated Human or explicitly authorized `workflow:activate` principal.
- **Request:** `{ "expected_version": 3, "human_plan_approval_acknowledged": true }`
- **Response (`200`):** `{ "workflow_id": "uuid", "status": "ACTIVE", "activated_at": "iso8601", "version": 4 }`
- **Errors:** `401`, `403` (`AI_ACTIVATION_FORBIDDEN`), `409`, `422` (validation failed).
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 30 req / min / workspace.

### 4.7 `POST /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/pause` & `/resume` & `/cancel` (`PROPOSED`)
- **Purpose:** Pause scheduling (`ACTIVE` -> `PAUSED`), resume (`PAUSED` -> `ACTIVE`), or initiate cancellation (`CANCELLING` -> `CANCELLED`, `UC-011`).
- **Auth / Authz:** `workflow:operate` (pause/resume) or `workflow:cancel` (cancel).
- **Request:** `{ "expected_version": 4, "reason": "string", "trigger_compensation": false }`
- **Response (`200` / `202`):** Updated workflow status + summary of cancelled/draining tasks.
- **Errors:** `401`, `403`, `409` (invalid state transition).
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 30 req / min / workspace.

### 4.8 `GET /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/stream` (`PROPOSED`)
- **Purpose:** Server-Sent Events (SSE) live stream of workflow & task state transitions (`UC-012`).
- **Auth / Authz:** `workflow:read`; supports `Last-Event-ID` for gapless resume.
- **Response (`200`, `text/event-stream`):** Sequence of `WorkflowEvent` payloads.
- **Rate Limit:** Max 5 concurrent streams per user session.

---

## 5. Task, Assignment, Execution & Verification Endpoints (`PROPOSED`)

### 5.1 `GET /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/tasks/{task_id}` (`PROPOSED`)
- **Purpose:** Inspect task definition, status, attempts, verification records, and failure diagnostics.
- **Auth / Authz:** `workflow:read`.
- **Response (`200`):** Task detail + attempt summaries + redacted diagnostics.
- **Rate Limit:** 120 req / min / user.

### 5.2 `POST /api/v1/workspaces/{workspace_id}/tasks/{task_id}/assign` (`PROPOSED`)
- **Purpose:** Manually assign or reassign a task to an authorized executor (`UC-004`, `UC-009`).
- **Auth / Authz:** `workflow:operate`.
- **Request:** `{ "executor_id": "uuid", "expected_version": 2, "reason": "string" }`
- **Response (`200`):** `{ "assignment_id": "uuid", "fencing_token": 2, "lease_expires_at": "iso8601" }`
- **Errors:** `403`, `409` (`TASK_ALREADY_ASSIGNED`), `422` (`CAPABILITY_MISMATCH` or `EXECUTOR_NOT_VERIFIED`).
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 60 req / min / workspace.

### 5.3 `POST /api/v1/executor/tasks/claim` (`PROPOSED`)
- **Purpose:** Authenticated pull-worker executor claims next eligible `READY` task matching its capabilities (`UC-004`).
- **Auth / Authz:** Valid active Executor credential (`trust_status = VERIFIED`).
- **Request:** `{ "capability_slugs": ["document.generate_pdf@1.2.0"], "max_tasks": 1 }`
- **Response (`200`):** `{ "claimed": [{ "task_id": "uuid", "attempt_id": "uuid", "fencing_token": 1, "outbound_idempotency_key": "string", "lease_expires_at": "iso8601", "inputs": {...} }] }`
- **Errors:** `401`, `403` (`EXECUTOR_REVOKED`), `429`.
- **Idempotency:** Lease-atomic (`SKIP LOCKED`).
- **Rate Limit:** Configured per executor concurrency profile.

### 5.4 `POST /api/v1/executor/tasks/{task_id}/accept` & `/heartbeat` (`PROPOSED`)
- **Purpose:** Executor acknowledges assignment (`ASSIGNED -> ACCEPTED -> RUNNING`) and renews lease within deadline (`UC-006`).
- **Auth / Authz:** Assigned Executor matching active `fencing_token`.
- **Request:** `{ "attempt_id": "uuid", "fencing_token": 1, "progress_pct": 40 }`
- **Response (`200`):** `{ "lease_expires_at": "iso8601", "cancel_requested": false }`
- **Errors:** `401`, `403`, `409` (`STALE_FENCING_TOKEN` or `LEASE_EXPIRED`).
- **Idempotency:** Naturally idempotent.
- **Rate Limit:** 1 heartbeat / 5 sec / active task.

### 5.5 `POST /api/v1/executor/tasks/{task_id}/submit` (`PROPOSED`)
- **Purpose:** Submit task execution output or structured failure report (`UC-006`, `UC-008`).
- **Auth / Authz:** Assigned Executor matching active `fencing_token`.
- **Request:** `{ "attempt_id": "uuid", "fencing_token": 1, "outcome": "SUCCESS" | "FAILURE", "output": {...}, "artifact_refs": [...], "error": { "code": "string", "message": "string" } }`
- **Response (`200`):** `{ "task_status": "SUBMITTED" | "RETRYABLE_FAILURE" | "PERMANENT_FAILURE", "result_id": "uuid?" }`
- **Validation:** Active lease + exact `fencing_token` + payload size limit (e.g., 256 KB inline JSON; larger files via pre-signed upload endpoint `POST /api/v1/executor/tasks/{task_id}/artifacts/upload-url`).
- **Errors:** `401`, `403`, `409` (`STALE_FENCING_TOKEN`, `TASK_CANCELLED`), `413` Payload Too Large, `422`.
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 60 req / min / executor.

### 5.6 `GET /api/v1/workspaces/{workspace_id}/tasks/{task_id}/verifications` (`PROPOSED`)
- **Purpose:** Inspect independent verification records for a task (`UC-007`).
- **Auth / Authz:** `workflow:read`.
- **Response (`200`):** List of `VerificationRecord` entries with pass/fail gate diagnostics.
- **Rate Limit:** 120 req / min / user.

---

## 6. Recovery & Human Approval Endpoints (`PROPOSED`)

### 6.1 `POST /api/v1/workspaces/{workspace_id}/tasks/{task_id}/recover` (`PROPOSED`)
- **Purpose:** Operator triggers explicit manual recovery (`RETRY_SAME`, `REASSIGN_EXECUTOR`, `COMPENSATE`, or `OPERATOR_ABORT`) on a failed/expired/disputed task (`UC-009`).
- **Auth / Authz:** `workflow:operate`.
- **Request:** `{ "strategy": "REASSIGN_EXECUTOR", "replacement_executor_id": "uuid?", "acknowledge_side_effect_risk": true, "reason": "string", "expected_version": 5 }`
- **Response (`200`):** `{ "recovery_id": "uuid", "task_status": "READY", "workflow_status": "ACTIVE" }`
- **Validation:** Mandatory `acknowledge_side_effect_risk = true` when retrying `NON_IDEMPOTENT_EXTERNAL` tasks.
- **Errors:** `401`, `403`, `409`, `422`.
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 30 req / min / workspace.

### 6.2 `GET /api/v1/workspaces/{workspace_id}/approvals` & `POST /api/v1/workspaces/{workspace_id}/approvals/{approval_id}/decision` (`PROPOSED`)
- **Purpose:** List pending human approvals or submit authoritative `APPROVE` / `REJECT` decision (`UC-010`).
- **Auth / Authz:** Authenticated Human matching `approval.required_approver_policy` (never AI agents or unauthorized members).
- **Request (Decision):** `{ "decision": "APPROVED" | "REJECTED", "rationale": "string", "expected_version": 1 }`
- **Response (`200`):** `{ "approval_id": "uuid", "status": "APPROVED", "decided_at": "iso8601" }`
- **Validation:** `rationale` required on `REJECTED`; approval must still be `PENDING` and non-expired.
- **Errors:** `401`, `403` (`NOT_AUTHORIZED_APPROVER`), `409` (`ALREADY_DECIDED` or `APPROVAL_EXPIRED`), `422`.
- **Idempotency:** Mandatory `Idempotency-Key`.
- **Rate Limit:** 60 req / min / user.

---

## 7. Executors, Capabilities, Integrations, Notifications & Audit (`PROPOSED`)

### 7.1 `POST /api/v1/workspaces/{workspace_id}/executors` & `GET /api/v1/workspaces/{workspace_id}/capabilities` (`PROPOSED`)
- **Purpose:** Register an executor (`UC-005`) or discover versioned capabilities authorized in the workspace.
- **Auth / Authz:** `executor:register` (POST) / `workflow:read` (GET).
- **Validation:** Valid JSON Schema on capabilities, HTTPS-only + SSRF IP filter on webhook endpoints, valid `side_effect_class`.
- **Errors:** `401`, `403`, `422` (`SSRF_BLOCKED_ENDPOINT`, `INVALID_JSON_SCHEMA`).
- **Idempotency:** Mandatory `Idempotency-Key` on POST.
- **Rate Limit:** 20 registrations / hour / workspace; 120 discovery reads / min.

### 7.2 `POST /api/v1/workspaces/{workspace_id}/integrations`, `/test`, & `DELETE /.../integrations/{id}` (`PROPOSED`)
- **Purpose:** Connect, health-test, rotate credentials, or disconnect external integrations (`UC-020`).
- **Auth / Authz:** `integration:manage` (`OWNER`/`ADMIN`).
- **Validation:** OAuth `state` + PKCE validation on callback; secret payloads encrypted via KMS immediately and **never echoed** in responses.
- **Errors:** `401`, `403`, `409` (disconnecting integration used by active workflow without `force_confirm: true`), `422`.
- **Idempotency:** Mandatory `Idempotency-Key` on create.
- **Rate Limit:** 20 mutations / min; 10 health tests / min / integration.

### 7.3 `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `PUT /api/v1/notifications/preferences`, `POST /api/v1/notifications/push-subscriptions` (`PROPOSED`)
- **Purpose:** Read/acknowledge in-app notifications, update channel preferences, and register/remove Web Push subscriptions (`UC-019`, `P1` push).
- **Auth / Authz:** Authenticated user (own notifications only).
- **Validation:** Push endpoint URL format validation.
- **Rate Limit:** 120 reads / min; 30 mutations / min.

### 7.4 `GET /api/v1/workspaces/{workspace_id}/audit` & `GET /api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/audit` (`PROPOSED`)
- **Purpose:** Query immutable chronological audit logs (`UC-018`).
- **Auth / Authz:** `audit:read` (workspace-wide) or `workflow:read` (workflow-scoped).
- **Query Params:** `from`, `to`, `action`, `actor_id`, `task_id`, `cursor`, `limit`.
- **Response (`200`):** `{ "items": [AuditRecord], "next_cursor": "string?" }` (strictly read-only; no `PUT`/`PATCH`/`DELETE` routes exist).
- **Rate Limit:** 60 req / min / user.
