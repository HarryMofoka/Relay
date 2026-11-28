# RELAY — Logical Database Schema Specification

> **Document Status:** `PROPOSED` (Logical Entities, Constraints & Access Rules) | `UNRESOLVED` (Database Engine Selection — see `DEC-005`) | **Implemented:** `NONE`  
> **Last Updated:** 2026-11-28  
> **Owner:** Principal Software Architect & Data Engineering  
> **Important Notice:** No database technology has been formally approved yet (`DEC-005`), and zero tables exist in the repository. Types below use engine-neutral SQL/logical types (e.g., `UUID`, `TEXT`, `TIMESTAMPTZ`, `BIGINT`, `JSONB/JSON`, `BOOLEAN`). Where relational ACID features such as row-level locks (`SKIP LOCKED`) are noted, they indicate capabilities required from whichever database engine is approved (with PostgreSQL currently recommended).

---

## 1. Entity Relationship Overview (`PROPOSED`)

```mermaid
erDiagram
    ORGANISATIONS ||--o{ WORKSPACES : contains
    ORGANISATIONS ||--o{ MEMBERSHIPS : governs
    USERS ||--o{ MEMBERSHIPS : holds
    WORKSPACES ||--o{ MEMBERSHIPS : scopes
    WORKSPACES ||--o{ WORKFLOWS : owns
    WORKSPACES ||--o{ EXECUTORS : authorizes
    WORKSPACES ||--o{ INTEGRATIONS : configures
    WORKSPACES ||--o{ BILLING_RECORDS : incurs
    WORKFLOWS ||--o{ TASKS : contains
    WORKFLOWS ||--o{ DEPENDENCIES : defines
    WORKFLOWS ||--o{ WORKFLOW_EVENTS : emits
    WORKFLOWS ||--o{ RECOVERY_OPERATIONS : tracks
    TASKS ||--o{ DEPENDENCIES : "upstream/downstream"
    CAPABILITIES ||--o{ TASKS : required_by
    EXECUTORS ||--o{ CAPABILITIES : declares
    EXECUTORS ||--o| AGENT_REGISTRATIONS : extends
    TASKS ||--o{ ASSIGNMENTS : leased_via
    EXECUTORS ||--o{ ASSIGNMENTS : receives
    TASKS ||--o{ EXECUTION_ATTEMPTS : runs
    EXECUTION_ATTEMPTS ||--o| EXECUTION_RESULTS : yields
    EXECUTION_RESULTS ||--o{ VERIFICATION_RECORDS : checked_by
    TASKS ||--o{ APPROVALS : gated_by
    INTEGRATIONS ||--o{ CREDENTIALS_METADATA : references
    USERS ||--o{ NOTIFICATIONS : receives
    WORKSPACES ||--o{ AUDIT_LOGS : records
```

---

## 2. Shared Schema Conventions (`PROPOSED`)

- **Primary Keys:** Globally unique time-sortable identifiers (`UUID` v7 or `ULID`) to prevent enumerable IDOR probing and maintain B-tree insert locality.
- **Tenant Isolation:** Every tenant-scoped table includes a non-null `workspace_id` indexed as the leading column in composite queries; application queries and optional Row-Level Security (RLS) always filter by `workspace_id`.
- **Optimistic Locking:** Mutable stateful entities (`workflows`, `tasks`, `approvals`, `assignments`) include `version BIGINT NOT NULL DEFAULT 1`.
- **Timestamps:** All timestamps stored in UTC (`TIMESTAMPTZ`).
- **Soft vs. Hard Deletion:** Operational entities use status/archival fields where audit traceability is needed; PII deletion follows [`PRIVACY_AND_DATA_GOVERNANCE.md`](../security/PRIVACY_AND_DATA_GOVERNANCE.md) (cryptographic erasure / de-identification in `users`).

---

## 3. Core Entities Specification (`PROPOSED`)

### 3.1 `users`
- **Purpose:** Authenticated human identities interacting with RELAY.
- **Fields:**
  - `user_id` (`UUID`, PK)
  - `email_normalized` (`TEXT`, UNIQUE, nullable after POPIA/GDPR erasure)
  - `display_name` (`TEXT`, nullable after erasure)
  - `status` (`ENUM`: `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `DEIDENTIFIED`)
  - `auth_provider_ref` (`TEXT`, nullable — external IdP subject if applicable)
  - `password_hash` (`TEXT`, nullable — Argon2id if password auth selected)
  - `mfa_enabled` (`BOOLEAN`, NOT NULL, DEFAULT `false`)
  - `email_verified_at` (`TIMESTAMPTZ`, nullable)
  - `created_at`, `updated_at`, `deleted_at` (`TIMESTAMPTZ`)
- **Constraints:** `UNIQUE (email_normalized)` where `deleted_at IS NULL`.
- **Ownership / Access:** Self-readable; admin-manageable for account safety; never expose `password_hash`.
- **Retention:** Retained while account active; PII scrubbed/de-identified upon verified deletion request (`DEC-016`).

### 3.2 `organisations`
- **Purpose:** Legal/business grouping owning multiple workspaces, billing, and enterprise security policies (`P1-Post-MVP` full multi-workspace governance).
- **Fields:** `organisation_id` (`UUID`, PK), `name` (`TEXT`, NOT NULL), `slug` (`TEXT`, UNIQUE), `plan_tier` (`TEXT`), `security_policy` (`JSON`, e.g., MFA required, data residency region), `status` (`ENUM`: `ACTIVE`, `SUSPENDED`, `CLOSED`), `created_at`, `updated_at`.
- **Ownership / Access:** Managed by Organisation Owners/Admins.
- **Retention:** Active lifetime + statutory contractual/financial retention window.

### 3.3 `workspaces`
- **Purpose:** Primary tenant isolation boundary for workflows, executors, integrations, and audit logs.
- **Fields:** `workspace_id` (`UUID`, PK), `organisation_id` (`UUID`, FK -> `organisations`, nullable for individual personal workspaces), `name` (`TEXT`, NOT NULL), `slug` (`TEXT`, UNIQUE), `type` (`ENUM`: `PERSONAL`, `TEAM`, `ENTERPRISE`), `quota_config` (`JSON` — max concurrent workflows, AI token cap, storage cap), `status` (`ENUM`: `ACTIVE`, `SUSPENDED`, `ARCHIVED`), `created_at`, `updated_at`.
- **Constraints:** Every workspace must have at least one active `OWNER` membership.
- **Ownership / Access:** Members with active `memberships` record only.
- **Retention:** Active lifetime + configurable archival/deletion grace period (e.g., 30 days).

### 3.4 `memberships`
- **Purpose:** Maps `users` to `workspaces` (and optionally `organisations`) with explicit roles and granular permission overrides.
- **Fields:** `membership_id` (`UUID`, PK), `user_id` (`UUID`, FK -> `users`, NOT NULL), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `role` (`ENUM`: `OWNER`, `ADMIN`, `OPERATOR`, `MEMBER`, `APPROVER`, `AUDITOR`, `VIEWER`), `custom_scopes` (`JSON`, optional least-privilege adjustments), `status` (`ENUM`: `INVITED`, `ACTIVE`, `REVOKED`), `invited_by_user_id` (`UUID`, FK -> `users`), `created_at`, `updated_at`, `revoked_at`.
- **Constraints:** `UNIQUE (workspace_id, user_id)`.
- **Ownership / Access:** Readable by workspace members; mutable only by `OWNER`/`ADMIN` with non-escalation checks.
- **Retention:** Revoked memberships retained as immutable status records for audit reference (de-identified if user erased).

### 3.5 `workflows`
- **Purpose:** Authoritative workflow definition metadata, policies, and current lifecycle state.
- **Fields:** `workflow_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `owner_user_id` (`UUID`, FK -> `users`, NOT NULL), `name` (`TEXT`, NOT NULL), `description` (`TEXT`), `objective` (`TEXT`, NOT NULL), `authoring_mode` (`ENUM`: `MANUAL`, `AI_ASSISTED`), `plan_approved_by_user_id` (`UUID`, FK -> `users`, nullable), `plan_approved_at` (`TIMESTAMPTZ`, nullable), `definition_version` (`INT`, NOT NULL, DEFAULT `1`), `status` (`ENUM`: `DRAFT`, `VALIDATING`, `READY`, `ACTIVE`, `PAUSED`, `RECOVERING`, `COMPLETED`, `FAILED`, `CANCELLING`, `CANCELLED`), `execution_config` (`JSON`), `permission_policy` (`JSON`), `verification_policy` (`JSON`), `recovery_policy` (`JSON`), `cancellation_policy` (`JSON`), `blockchain_config` (`JSON`, default `{"mode":"NONE"}`), `manifest_sha256` (`TEXT`, computed on activation), `deadline_at` (`TIMESTAMPTZ`, nullable), `activated_at`, `completed_at`, `cancelled_at`, `version` (`BIGINT`, NOT NULL), `created_at`, `updated_at`.
- **Constraints:** `CHECK (authoring_mode != 'AI_ASSISTED' OR status IN ('DRAFT','VALIDATING','CANCELLED') OR plan_approved_by_user_id IS NOT NULL)` — database-enforced human approval invariant (`DEC-002`)!
- **Ownership / Access:** Strictly scoped to `workspace_id` and workflow `permission_policy`.
- **Retention:** Default 1–7 years per workspace plan and POPIA/GDPR retention schedule.

### 3.6 `tasks`
- **Purpose:** Individual schedulable units of work belonging to a workflow.
- **Fields:** `task_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `workflow_id` (`UUID`, FK -> `workflows`, NOT NULL), `task_key` (`TEXT`, NOT NULL), `title` (`TEXT`, NOT NULL), `description` (`TEXT`), `capability_id` (`UUID`, FK -> `capabilities`, nullable only while `DRAFT` unresolved), `capability_version_constraint` (`TEXT`), `executor_requirements` (`JSON`), `assigned_executor_id` (`UUID`, FK -> `executors`, nullable), `input_schema` (`JSON`), `input_mapping` (`JSON`), `output_schema` (`JSON`), `side_effect_class` (`ENUM`: `NONE`, `IDEMPOTENT_EXTERNAL`, `NON_IDEMPOTENT_EXTERNAL`, NOT NULL), `priority` (`SMALLINT`, NOT NULL, DEFAULT `50`), `status` (`ENUM`: `PENDING`, `READY`, `ASSIGNED`, `ACCEPTED`, `RUNNING`, `SUBMITTED`, `VERIFYING`, `VERIFIED`, `COMPLETED`, `RETRYABLE_FAILURE`, `PERMANENT_FAILURE`, `EXPIRED`, `DISPUTED`, `CANCELLED`), `fencing_token` (`BIGINT`, NOT NULL, DEFAULT `0`), `attempt_count` (`INT`, NOT NULL, DEFAULT `0`), `max_attempts` (`INT`, NOT NULL, DEFAULT `3`), `next_retry_at` (`TIMESTAMPTZ`, nullable), `lease_duration_sec` (`INT`, NOT NULL), `deadline_at` (`TIMESTAMPTZ`, nullable), `retry_policy` (`JSON`), `verification_requirements` (`JSON`), `permission_scopes` (`JSON`), `version` (`BIGINT`, NOT NULL, DEFAULT `1`), `created_at`, `updated_at`.
- **Constraints:** `UNIQUE (workflow_id, task_key)`; composite index `(status, next_retry_at, priority)` for scheduler claiming.
- **Ownership / Access:** Scoped to `workspace_id`; executors only see tasks currently assigned to them.
- **Retention:** Matches parent workflow retention.

### 3.7 `dependencies`
- **Purpose:** Directed acyclic edges connecting upstream tasks to downstream tasks within a workflow.
- **Fields:** `dependency_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `workflow_id` (`UUID`, FK -> `workflows`, NOT NULL), `upstream_task_id` (`UUID`, FK -> `tasks`, NOT NULL), `downstream_task_id` (`UUID`, FK -> `tasks`, NOT NULL), `dependency_type` (`ENUM`: `COMPLETION`, `CONDITIONAL`), `condition_expr` (`JSON`, nullable — structured safe AST, never arbitrary JS/eval), `created_at`.
- **Constraints:** `CHECK (upstream_task_id <> downstream_task_id)`; `UNIQUE (workflow_id, upstream_task_id, downstream_task_id)`; full cycle check enforced by validator before `READY`.
- **Ownership / Access:** Matches parent workflow.
- **Retention:** Matches parent workflow.

### 3.8 `capabilities`
- **Purpose:** Versioned, schema-defined contracts describing what work an executor can perform.
- **Fields:** `capability_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, nullable for system built-in capabilities), `slug` (`TEXT`, NOT NULL), `version` (`TEXT`, semver NOT NULL), `name` (`TEXT`, NOT NULL), `description` (`TEXT`), `input_schema` (`JSON`, NOT NULL), `output_schema` (`JSON`, NOT NULL), `side_effect_class` (`ENUM`: `NONE`, `IDEMPOTENT_EXTERNAL`, `NON_IDEMPOTENT_EXTERNAL`, NOT NULL), `compensating_capability_slug` (`TEXT`, nullable), `required_permission_scopes` (`JSON`), `execution_constraints` (`JSON` — max timeout, max payload bytes), `status` (`ENUM`: `ACTIVE`, `DEPRECATED`, `REVOKED`), `created_at`, `updated_at`.
- **Constraints:** `UNIQUE (COALESCE(workspace_id, '00000000-0000-0000-0000-000000000000'), slug, version)`.
- **Ownership / Access:** System capabilities readable globally; workspace capabilities isolated to `workspace_id`.
- **Retention:** Versioned records preserved (marked `DEPRECATED` rather than hard-deleted) while referenced by historical workflows.

### 3.9 `executors`
- **Purpose:** Registered execution entities (humans, application HTTP services, or AI agents) authorized to execute capabilities.
- **Fields:** `executor_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `executor_type` (`ENUM`: `HUMAN`, `APP_SERVICE`, `AI_AGENT`, NOT NULL), `user_id` (`UUID`, FK -> `users`, nullable — set if `HUMAN`), `name` (`TEXT`, NOT NULL), `transport_mode` (`ENUM`: `UI_INTERACTIVE`, `PULL_WORKER`, `HTTP_WEBHOOK`, `MANAGED_SANDBOX`), `endpoint_url` (`TEXT`, nullable — HTTPS validated against SSRF), `credential_hash` (`TEXT`, nullable — hashed executor auth secret), `trust_status` (`ENUM`: `PENDING_APPROVAL`, `VERIFIED`, `SUSPENDED`, `REVOKED`, NOT NULL), `health_status` (`ENUM`: `HEALTHY`, `DEGRADED`, `UNAVAILABLE`), `max_concurrency` (`INT`, NOT NULL, DEFAULT `5`), `last_heartbeat_at` (`TIMESTAMPTZ`, nullable), `created_at`, `updated_at`.
- **Join Table (`executor_capabilities`):** `(executor_id, capability_id, bound_at, status)` linking executors to supported capabilities.
- **Ownership / Access:** Managed by workspace `ADMIN`/`OWNER`; credential hashes never returned via API.
- **Retention:** Marked `REVOKED` (soft-disabled) to preserve historical attempt attribution.

### 3.10 `agent_registrations`
- **Purpose:** AI-agent-specific governance, model configuration, tool allowlists, and cost guardrails extending `executors` (`executor_type = AI_AGENT`).
- **Fields:** `agent_registration_id` (`UUID`, PK), `executor_id` (`UUID`, FK -> `executors`, UNIQUE, NOT NULL), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `agent_version` (`TEXT`, NOT NULL), `provider_profile` (`TEXT`), `allowed_tools` (`JSON`, default `[]` — explicit allowlist), `max_iterations` (`INT`, NOT NULL, DEFAULT `10`), `max_tokens_per_attempt` (`INT`, NOT NULL), `max_cost_microusd_per_attempt` (`BIGINT`, NOT NULL), `prompt_policy_hash` (`TEXT`), `requires_independent_verifier` (`BOOLEAN`, NOT NULL, DEFAULT `true`), `created_at`, `updated_at`.
- **Constraints:** `max_iterations > 0 AND max_tokens_per_attempt > 0`.
- **Ownership / Access:** Workspace `ADMIN` / authorized AI developer; runtime policy enforced server-side.
- **Retention:** Retained with executor audit lifecycle.

### 3.11 `assignments`
- **Purpose:** Active and historical lease records binding a task to a specific executor with expiration and fencing token.
- **Fields:** `assignment_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `task_id` (`UUID`, FK -> `tasks`, NOT NULL), `executor_id` (`UUID`, FK -> `executors`, NOT NULL), `fencing_token` (`BIGINT`, NOT NULL), `status` (`ENUM`: `ACTIVE`, `ACCEPTED`, `COMPLETED`, `EXPIRED`, `REVOKED`, `RELEASED`), `assigned_at` (`TIMESTAMPTZ`, NOT NULL), `accepted_at` (`TIMESTAMPTZ`, nullable), `lease_expires_at` (`TIMESTAMPTZ`, NOT NULL), `revoked_at` (`TIMESTAMPTZ`, nullable), `revocation_reason` (`TEXT`, nullable), `version` (`BIGINT`, NOT NULL).
- **Constraints:** Partial unique index `UNIQUE (task_id) WHERE status IN ('ACTIVE', 'ACCEPTED')` — mathematically prevents duplicate concurrent active leases!
- **Ownership / Access:** Control plane + assigned executor (read own lease).
- **Retention:** Retained with workflow execution history.

### 3.12 `execution_attempts`
- **Purpose:** Immutable-once-closed log of every individual attempt to run a task.
- **Fields:** `attempt_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `workflow_id` (`UUID`, FK -> `workflows`, NOT NULL), `task_id` (`UUID`, FK -> `tasks`, NOT NULL), `assignment_id` (`UUID`, FK -> `assignments`, NOT NULL), `executor_id` (`UUID`, FK -> `executors`, NOT NULL), `attempt_number` (`INT`, NOT NULL), `fencing_token` (`BIGINT`, NOT NULL), `outbound_idempotency_key` (`TEXT`, NOT NULL), `status` (`ENUM`: `STARTED`, `RUNNING`, `SUBMITTED`, `SUCCEEDED`, `FAILED_RETRYABLE`, `FAILED_PERMANENT`, `EXPIRED`, `CANCELLED`), `started_at` (`TIMESTAMPTZ`, NOT NULL), `last_heartbeat_at` (`TIMESTAMPTZ`), `finished_at` (`TIMESTAMPTZ`, nullable), `error_code` (`TEXT`, nullable), `error_message_redacted` (`TEXT`, nullable), `usage_metrics` (`JSON` — duration_ms, ai_tokens, cost_microusd).
- **Constraints:** `UNIQUE (task_id, attempt_number)`; `UNIQUE (task_id, fencing_token)`.
- **Retention:** Retained per workspace audit policy (90 days free, 1–7 years paid/enterprise).

### 3.13 `execution_results`
- **Purpose:** Stores the structured payload and/or object storage artifact references submitted by an execution attempt.
- **Fields:** `result_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `attempt_id` (`UUID`, FK -> `execution_attempts`, UNIQUE, NOT NULL), `task_id` (`UUID`, FK -> `tasks`, NOT NULL), `payload_json` (`JSON`, size-bounded), `artifact_refs` (`JSON` — array of `{object_key, sha256, byte_size, content_type}`), `payload_sha256` (`TEXT`, NOT NULL), `submitted_at` (`TIMESTAMPTZ`, NOT NULL).
- **Ownership / Access:** Scoped to workspace; downstream tasks read only mapped fields after verification passes.
- **Retention:** Subject to workspace data retention & POPIA/GDPR erasure schedules.

### 3.14 `verification_records`
- **Purpose:** Independent verification outcomes validating an `execution_result` before unlocking downstream tasks.
- **Fields:** `verification_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `task_id` (`UUID`, FK -> `tasks`, NOT NULL), `result_id` (`UUID`, FK -> `execution_results`, NOT NULL), `gate_name` (`TEXT`, NOT NULL), `verifier_type` (`ENUM`: `SCHEMA`, `DETERMINISTIC_RULE`, `AUTOMATED_TEST`, `EXTERNAL_CHECK`, `INDEPENDENT_AGENT`, `HUMAN_APPROVAL`), `verifier_actor_id` (`UUID`, nullable), `outcome` (`ENUM`: `PASSED`, `FAILED`, `DISPUTED`, `ERROR`), `diagnostics` (`JSON` — schema errors, rule failures, sanitized evidence), `verification_sha256` (`TEXT`, NOT NULL), `verified_at` (`TIMESTAMPTZ`, NOT NULL).
- **Constraints:** Append-only; `outcome = PASSED` required across all configured gates before task enters `VERIFIED`.
- **Retention:** Retained with workflow audit lifecycle.

### 3.15 `approvals`
- **Purpose:** Tracks human-in-the-loop approval requests, decisions, escalations, and timeouts (`UC-010`).
- **Fields:** `approval_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `workflow_id` (`UUID`, FK -> `workflows`, NOT NULL), `task_id` (`UUID`, FK -> `tasks`, NOT NULL), `result_id` (`UUID`, FK -> `execution_results`, nullable), `required_approver_policy` (`JSON` — user IDs or roles), `status` (`ENUM`: `PENDING`, `APPROVED`, `REJECTED`, `ESCALATED`, `EXPIRED`, `CANCELLED`), `decided_by_user_id` (`UUID`, FK -> `users`, nullable), `decision_rationale` (`TEXT`, nullable), `expires_at` (`TIMESTAMPTZ`, NOT NULL), `timeout_policy` (`ENUM`: `ESCALATE`, `FAIL_TASK`, `PAUSE_WORKFLOW` — never silent auto-approve), `decided_at` (`TIMESTAMPTZ`, nullable), `version` (`BIGINT`, NOT NULL), `created_at`, `updated_at`.
- **Constraints:** Once in `APPROVED`/`REJECTED`/`EXPIRED`/`CANCELLED`, immutable.
- **Retention:** Retained as governance/compliance evidence per workspace retention schedule.

### 3.16 `workflow_events`
- **Purpose:** Ordered domain event stream powering execution timelines, live SSE updates, metrics, and replay diagnostics.
- **Fields:** `event_id` (`UUID`, PK), `sequence_num` (`BIGINT` monotonic per workflow), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `workflow_id` (`UUID`, FK -> `workflows`, NOT NULL), `task_id` (`UUID`, nullable), `attempt_id` (`UUID`, nullable), `event_type` (`TEXT`, e.g., `task.verified`, `workflow.recovering`), `actor_type` (`ENUM`: `USER`, `EXECUTOR`, `SYSTEM`), `actor_id` (`UUID`, nullable), `correlation_id` (`UUID`, NOT NULL), `payload` (`JSON`, secret-redacted), `occurred_at` (`TIMESTAMPTZ`, NOT NULL).
- **Constraints:** Append-only; `UNIQUE (workflow_id, sequence_num)`.
- **Retention:** Tiered retention (hot DB + cold archive export in `P1`).

### 3.17 `notifications`
- **Purpose:** Persistent in-app notification records and multi-channel delivery tracking (`UC-019`).
- **Fields:** `notification_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `recipient_user_id` (`UUID`, FK -> `users`, NOT NULL), `event_id` (`UUID`, FK -> `workflow_events`), `category` (`ENUM`: `APPROVAL_REQUIRED`, `TASK_FAILED`, `WORKFLOW_RECOVERING`, `WORKFLOW_COMPLETED`, `SECURITY_ALERT`, `INTEGRATION_AUTH`), `severity` (`ENUM`: `INFO`, `WARNING`, `CRITICAL`), `title` (`TEXT`, NOT NULL), `summary_safe` (`TEXT`, NOT NULL — strictly secret-free), `deep_link_path` (`TEXT`, NOT NULL), `read_at` (`TIMESTAMPTZ`, nullable), `channel_delivery_status` (`JSON` — `{in_app, email, web_push}`), `created_at`.
- **Retention:** 90–180 days rolling cleanup for read notifications.

### 3.18 `integrations`
- **Purpose:** External SaaS, API, or webhook connections configured within a workspace (`UC-020`).
- **Fields:** `integration_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `provider_key` (`TEXT`, NOT NULL — e.g., `custom_http`, `github`, `slack`), `display_name` (`TEXT`, NOT NULL), `base_url` (`TEXT`, nullable — SSRF validated), `auth_type` (`ENUM`: `API_KEY`, `OAUTH2`, `HMAC_WEBHOOK`, `MTLS`, `NONE`), `status` (`ENUM`: `ACTIVE`, `AUTH_EXPIRED`, `DEGRADED`, `DISCONNECTED`), `circuit_breaker_state` (`ENUM`: `CLOSED`, `OPEN`, `HALF_OPEN`), `last_health_check_at` (`TIMESTAMPTZ`), `created_by_user_id` (`UUID`, FK -> `users`), `created_at`, `updated_at`.
- **Ownership / Access:** Managed by workspace `ADMIN`/`OWNER`; explicitly bound per workflow/capability.
- **Retention:** Configuration retained until disconnected; secrets destroyed immediately on disconnect.

### 3.19 `credentials_metadata`
- **Purpose:** Non-secret metadata and KMS ciphertext pointers for integration secrets. **Plaintext credentials are never stored unencrypted.**
- **Fields:** `credential_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `integration_id` (`UUID`, FK -> `integrations`, NOT NULL), `key_version` (`INT`, NOT NULL), `kms_key_id` (`TEXT`, NOT NULL), `encrypted_payload` (`BYTEA`, NOT NULL — KMS envelope ciphertext), `masked_hint` (`TEXT` — e.g., `...a8f2`), `granted_scopes` (`JSON`), `expires_at` (`TIMESTAMPTZ`, nullable), `status` (`ENUM`: `ACTIVE`, `ROTATING`, `REVOKED`), `rotated_at`, `created_at`.
- **Ownership / Access:** `encrypted_payload` readable **only** by the server-side Credential Proxy role—never selected by standard API controllers.
- **Retention:** Immediately cryptographically wiped upon integration disconnect or key rotation grace expiry.

### 3.20 `audit_logs`
- **Purpose:** Tamper-evident, append-only security and governance trail across workspaces (`UC-018`).
- **Fields:** `audit_id` (`UUID`, PK), `workspace_id` (`UUID`, nullable for global auth events), `actor_type` (`ENUM`: `USER`, `EXECUTOR`, `API_KEY`, `SYSTEM`), `actor_id` (`UUID`, nullable — indirect reference enabling user PII de-identification without deleting audit rows), `action` (`TEXT`, NOT NULL — e.g., `workflow.activated`, `approval.approved`, `permissions.revoked`), `resource_type` (`TEXT`, NOT NULL), `resource_id` (`UUID`, NOT NULL), `previous_state` (`JSON`, redacted), `new_state` (`JSON`, redacted), `ip_hash` (`TEXT`, nullable — hashed/truncated per privacy policy), `correlation_id` (`UUID`, NOT NULL), `entry_hash` (`TEXT` — optional hash-chain digest for tamper detection), `created_at` (`TIMESTAMPTZ`, NOT NULL).
- **Constraints:** Application DB user granted `INSERT` and `SELECT` only (`UPDATE` and `DELETE` revoked on `audit_logs`).
- **Retention:** 1–7 years per statutory/compliance policy (`POPIA` Section 14 lawful purpose / proof exceptions).

### 3.21 `recovery_operations`
- **Purpose:** Explicit record of every automated or manual recovery/compensation attempt (`UC-009`).
- **Fields:** `recovery_id` (`UUID`, PK), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `workflow_id` (`UUID`, FK -> `workflows`, NOT NULL), `task_id` (`UUID`, FK -> `tasks`, NOT NULL), `trigger_attempt_id` (`UUID`, FK -> `execution_attempts`), `strategy` (`ENUM`: `RETRY_SAME`, `REASSIGN_EXECUTOR`, `FALLBACK_BRANCH`, `COMPENSATE`, `MANUAL_OVERRIDE`, `OPERATOR_ABORT`), `initiated_by_type` (`ENUM`: `SYSTEM`, `USER`), `initiated_by_id` (`UUID`, nullable), `previous_executor_id` (`UUID`, nullable), `replacement_executor_id` (`UUID`, nullable), `reason` (`TEXT`, NOT NULL), `status` (`ENUM`: `INITIATED`, `IN_PROGRESS`, `SUCCEEDED`, `FAILED`), `created_at`, `completed_at`.
- **Retention:** Matches parent workflow audit lifecycle.

### 3.22 `billing_records` (`PROPOSED` Placeholder — `P1`/`P2`)
- **Purpose:** Usage metering ledger and subscription/invoice references supporting future monetization without distorting MVP core tables.
- **Fields:** `billing_record_id` (`UUID`, PK), `organisation_id` (`UUID`, nullable), `workspace_id` (`UUID`, FK -> `workspaces`, NOT NULL), `period_start`, `period_end` (`TIMESTAMPTZ`), `metric_type` (`ENUM`: `TASK_EXECUTION`, `AI_TOKENS`, `STORAGE_GB_DAY`, `SOLANA_SETTLEMENT`), `quantity` (`BIGINT`, NOT NULL), `unit_cost_microusd` (`BIGINT`, nullable), `external_invoice_ref` (`TEXT`, nullable), `created_at`.
- **Retention:** Statutory financial retention (e.g., 5 years under South African Tax Administration Act where applicable).

---

## 4. Essential Infrastructure Supporting Tables (`PROPOSED`)

To uphold `WORKFLOW_ENGINE.md` reliability guarantees inside the Modular Monolith:
1. **`idempotency_keys`:** `(workspace_id, actor_id, route_key, idempotency_key)` PK, `request_hash`, `response_status`, `response_body`, `expires_at` (24–72h TTL). Prevents duplicate API mutations (`UC-014`).
2. **`outbox_events`:** `(outbox_id, aggregate_type, aggregate_id, topic, payload, status, attempts, available_at, locked_until, created_at)` ensuring atomic state + dispatch publishing (`DEC-009`).
3. **`blockchain_anchors` (`P1-Post-MVP`):** `(anchor_id, workspace_id, workflow_id, task_id, anchor_type, commitment_sha256, cluster, pda_address_derived, tx_signature, status, last_valid_block_height, finalized_slot, created_at, updated_at)` reconciling off-chain records against Solana PDA state.
4. **`push_subscriptions` (`P1-Post-MVP`):** `(subscription_id, user_id, workspace_id, endpoint_url, p256dh_key, auth_secret_encrypted, user_agent_summary, status, last_failure_at, created_at)`.
