-- =============================================================================
-- RELAY Core Schema Migration (PostgreSQL 17 / Supabase)
-- Matches docs/architecture/DATABASE_SCHEMA.md & WORKFLOW_ENGINE.md
-- Enforces DEC-002 (AI approval check), active-lease uniqueness, and tenant indexing
-- =============================================================================

create schema if not exists private;

-- 1. User Profiles (mirrors auth.users; allows POPIA/GDPR scrubbing per DEC-016)
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_normalized text,
  display_name text,
  status text not null default 'ACTIVE'
    check (status in ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DEIDENTIFIED')),
  mfa_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists user_profiles_active_email_uidx
  on public.user_profiles (email_normalized)
  where deleted_at is null and email_normalized is not null;

-- 2. Organisations
create table if not exists public.organisations (
  organisation_id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  plan_tier text not null default 'FREE',
  security_policy jsonb not null default '{}'::jsonb,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'SUSPENDED', 'CLOSED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Workspaces (Primary tenant isolation boundary)
create table if not exists public.workspaces (
  workspace_id uuid primary key default gen_random_uuid(),
  organisation_id uuid references public.organisations(organisation_id) on delete set null,
  name text not null check (char_length(name) between 1 and 100),
  slug text not null unique,
  type text not null default 'TEAM' check (type in ('PERSONAL', 'TEAM', 'ENTERPRISE')),
  quota_config jsonb not null default '{"max_concurrent_workflows":25,"max_ai_spend_usd_monthly":100}'::jsonb,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED', 'ARCHIVED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspaces_org_idx on public.workspaces (organisation_id) where organisation_id is not null;

-- 4. Memberships (Authoritative workspace RBAC — never user_metadata)
create table if not exists public.memberships (
  membership_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  role text not null check (role in ('OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER', 'AUDITOR', 'VIEWER')),
  custom_scopes jsonb not null default '[]'::jsonb,
  status text not null default 'ACTIVE' check (status in ('INVITED', 'ACTIVE', 'REVOKED')),
  invited_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (workspace_id, user_id)
);

create index if not exists memberships_user_workspace_idx on public.memberships (user_id, workspace_id) where status = 'ACTIVE';
create index if not exists memberships_workspace_idx on public.memberships (workspace_id);

-- 5. Capabilities (Versioned contracts — global built-in + workspace custom)
create table if not exists public.capabilities (
  capability_id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(workspace_id) on delete cascade,
  slug text not null,
  version text not null default '1.0.0',
  name text not null,
  description text,
  input_schema jsonb not null default '{}'::jsonb,
  output_schema jsonb not null default '{}'::jsonb,
  side_effect_class text not null default 'NONE'
    check (side_effect_class in ('NONE', 'IDEMPOTENT_EXTERNAL', 'NON_IDEMPOTENT_EXTERNAL')),
  compensating_capability_slug text,
  required_permission_scopes jsonb not null default '[]'::jsonb,
  execution_constraints jsonb not null default '{"max_timeout_sec":300,"max_payload_bytes":262144}'::jsonb,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'DEPRECATED', 'REVOKED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists capabilities_scope_slug_ver_uidx
  on public.capabilities (coalesce(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid), slug, version);

-- 6. Executors (Humans, App Services, AI Agents)
create table if not exists public.executors (
  executor_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  executor_type text not null check (executor_type in ('HUMAN', 'APP_SERVICE', 'AI_AGENT')),
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  transport_mode text not null default 'UI_INTERACTIVE'
    check (transport_mode in ('UI_INTERACTIVE', 'PULL_WORKER', 'HTTP_WEBHOOK', 'MANAGED_SANDBOX')),
  endpoint_url text,
  credential_hash text,
  trust_status text not null default 'PENDING_APPROVAL'
    check (trust_status in ('PENDING_APPROVAL', 'VERIFIED', 'SUSPENDED', 'REVOKED')),
  health_status text not null default 'HEALTHY'
    check (health_status in ('HEALTHY', 'DEGRADED', 'UNAVAILABLE')),
  max_concurrency integer not null default 5 check (max_concurrency > 0),
  bound_capability_slugs jsonb not null default '[]'::jsonb,
  last_heartbeat_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists executors_workspace_idx on public.executors (workspace_id, trust_status, health_status);
create index if not exists executors_user_idx on public.executors (user_id) where user_id is not null;

-- 7. Agent Registrations (AI guardrails & spend caps)
create table if not exists public.agent_registrations (
  agent_registration_id uuid primary key default gen_random_uuid(),
  executor_id uuid not null unique references public.executors(executor_id) on delete cascade,
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  agent_version text not null default '1.0.0',
  provider_profile text not null default 'default',
  allowed_tools jsonb not null default '[]'::jsonb,
  max_iterations integer not null default 8 check (max_iterations > 0),
  max_tokens_per_attempt integer not null default 16000 check (max_tokens_per_attempt > 0),
  max_cost_microusd_per_attempt bigint not null default 450000 check (max_cost_microusd_per_attempt > 0),
  prompt_policy_hash text,
  requires_independent_verifier boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_registrations_workspace_idx on public.agent_registrations (workspace_id);

-- 8. Workflows (DB-enforced DEC-002 human approval check!)
create table if not exists public.workflows (
  workflow_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  name text not null,
  description text,
  objective text not null,
  authoring_mode text not null default 'MANUAL' check (authoring_mode in ('MANUAL', 'AI_ASSISTED')),
  plan_approved_by_user_id uuid references auth.users(id) on delete set null,
  plan_approved_at timestamptz,
  definition_version integer not null default 1,
  status text not null default 'DRAFT'
    check (status in ('DRAFT', 'VALIDATING', 'READY', 'ACTIVE', 'PAUSED', 'RECOVERING', 'COMPLETED', 'FAILED', 'CANCELLING', 'CANCELLED')),
  execution_config jsonb not null default '{"failure_mode":"CONTINUE_INDEPENDENT_BRANCHES"}'::jsonb,
  permission_policy jsonb not null default '{}'::jsonb,
  verification_policy jsonb not null default '{}'::jsonb,
  recovery_policy jsonb not null default '{"max_attempts":3}'::jsonb,
  cancellation_policy jsonb not null default '{}'::jsonb,
  blockchain_config jsonb not null default '{"mode":"NONE"}'::jsonb,
  manifest_sha256 text,
  deadline_at timestamptz,
  activated_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workflows_ai_human_plan_approval_chk check (
    authoring_mode <> 'AI_ASSISTED'
    or status in ('DRAFT', 'VALIDATING', 'READY', 'CANCELLED')
    or plan_approved_by_user_id is not null
  )
);

create index if not exists workflows_workspace_status_idx on public.workflows (workspace_id, status, updated_at desc);
create index if not exists workflows_owner_idx on public.workflows (owner_user_id);

-- 9. Tasks
create table if not exists public.tasks (
  task_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  task_key text not null,
  title text not null,
  description text,
  capability_id uuid references public.capabilities(capability_id) on delete set null,
  capability_slug text not null,
  executor_type text not null default 'APP_SERVICE' check (executor_type in ('HUMAN', 'APP_SERVICE', 'AI_AGENT')),
  executor_requirements jsonb not null default '{}'::jsonb,
  assigned_executor_id uuid references public.executors(executor_id) on delete set null,
  input_schema jsonb not null default '{}'::jsonb,
  input_mapping jsonb not null default '{}'::jsonb,
  output_schema jsonb not null default '{}'::jsonb,
  side_effect_class text not null default 'NONE'
    check (side_effect_class in ('NONE', 'IDEMPOTENT_EXTERNAL', 'NON_IDEMPOTENT_EXTERNAL')),
  priority smallint not null default 50,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'READY', 'ASSIGNED', 'ACCEPTED', 'RUNNING', 'SUBMITTED', 'VERIFYING', 'VERIFIED', 'COMPLETED', 'RETRYABLE_FAILURE', 'PERMANENT_FAILURE', 'EXPIRED', 'DISPUTED', 'CANCELLED')),
  fencing_token bigint not null default 0,
  attempt_count integer not null default 0,
  max_attempts integer not null default 3 check (max_attempts > 0),
  next_retry_at timestamptz,
  lease_duration_sec integer not null default 60 check (lease_duration_sec between 10 and 3600),
  deadline_at timestamptz,
  retry_policy jsonb not null default '{}'::jsonb,
  verification_requirements jsonb not null default '{}'::jsonb,
  permission_scopes jsonb not null default '[]'::jsonb,
  last_output jsonb,
  last_error_code text,
  last_error_message text,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workflow_id, task_key)
);

create index if not exists tasks_workspace_workflow_idx on public.tasks (workspace_id, workflow_id);
create index if not exists tasks_scheduler_ready_idx
  on public.tasks (status, next_retry_at, priority desc)
  where status in ('READY', 'RETRYABLE_FAILURE');

-- 10. Dependencies (Directed Acyclic Edges)
create table if not exists public.dependencies (
  dependency_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  upstream_task_id uuid not null references public.tasks(task_id) on delete cascade,
  downstream_task_id uuid not null references public.tasks(task_id) on delete cascade,
  dependency_type text not null default 'COMPLETION' check (dependency_type in ('COMPLETION', 'CONDITIONAL')),
  condition_expr jsonb,
  created_at timestamptz not null default now(),
  check (upstream_task_id <> downstream_task_id),
  unique (workflow_id, upstream_task_id, downstream_task_id)
);

create index if not exists dependencies_workflow_idx on public.dependencies (workflow_id);
create index if not exists dependencies_downstream_idx on public.dependencies (downstream_task_id);

-- 11. Assignments (Execution Leases with Partial Unique Active Lease Index!)
create table if not exists public.assignments (
  assignment_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  executor_id uuid not null references public.executors(executor_id) on delete restrict,
  fencing_token bigint not null,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'ACCEPTED', 'COMPLETED', 'EXPIRED', 'REVOKED', 'RELEASED')),
  assigned_at timestamptz not null default now(),
  accepted_at timestamptz,
  lease_expires_at timestamptz not null,
  revoked_at timestamptz,
  revocation_reason text,
  version bigint not null default 1
);

create unique index if not exists assignments_active_task_uidx
  on public.assignments (task_id)
  where status in ('ACTIVE', 'ACCEPTED');
create index if not exists assignments_workspace_idx on public.assignments (workspace_id);
create index if not exists assignments_lease_expiry_idx
  on public.assignments (lease_expires_at)
  where status in ('ACTIVE', 'ACCEPTED');

-- 12. Execution Attempts
create table if not exists public.execution_attempts (
  attempt_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  assignment_id uuid references public.assignments(assignment_id) on delete set null,
  executor_id uuid references public.executors(executor_id) on delete set null,
  attempt_number integer not null,
  fencing_token bigint not null,
  outbound_idempotency_key text not null,
  status text not null default 'STARTED'
    check (status in ('STARTED', 'RUNNING', 'SUBMITTED', 'SUCCEEDED', 'FAILED_RETRYABLE', 'FAILED_PERMANENT', 'EXPIRED', 'CANCELLED')),
  started_at timestamptz not null default now(),
  last_heartbeat_at timestamptz,
  finished_at timestamptz,
  error_code text,
  error_message_redacted text,
  usage_metrics jsonb not null default '{}'::jsonb,
  unique (task_id, attempt_number),
  unique (task_id, fencing_token)
);

create index if not exists execution_attempts_task_idx on public.execution_attempts (task_id, attempt_number desc);
create index if not exists execution_attempts_workspace_idx on public.execution_attempts (workspace_id);

-- 13. Execution Results
create table if not exists public.execution_results (
  result_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  attempt_id uuid not null unique references public.execution_attempts(attempt_id) on delete cascade,
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  payload_json jsonb not null default '{}'::jsonb,
  artifact_refs jsonb not null default '[]'::jsonb,
  payload_sha256 text not null,
  submitted_at timestamptz not null default now()
);

create index if not exists execution_results_task_idx on public.execution_results (task_id);
create index if not exists execution_results_workspace_idx on public.execution_results (workspace_id);

-- 14. Verification Records (Append-only)
create table if not exists public.verification_records (
  verification_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  result_id uuid references public.execution_results(result_id) on delete set null,
  gate_name text not null,
  verifier_type text not null
    check (verifier_type in ('SCHEMA', 'DETERMINISTIC_RULE', 'AUTOMATED_TEST', 'ARTIFACT_INTEGRITY', 'EXTERNAL_CHECK', 'INDEPENDENT_AGENT', 'HUMAN_APPROVAL')),
  verifier_actor_id uuid,
  outcome text not null check (outcome in ('PASSED', 'FAILED', 'DISPUTED', 'ERROR')),
  diagnostics jsonb not null default '[]'::jsonb,
  verification_sha256 text not null,
  verified_at timestamptz not null default now()
);

create index if not exists verification_records_task_idx on public.verification_records (task_id, verified_at desc);
create index if not exists verification_records_workspace_idx on public.verification_records (workspace_id);

-- 15. Approvals (Human-in-the-loop checkpoints — never silent auto-approve)
create table if not exists public.approvals (
  approval_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  result_id uuid references public.execution_results(result_id) on delete set null,
  required_approver_policy jsonb not null default '{"roles":["OWNER","ADMIN","APPROVER"]}'::jsonb,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'REJECTED', 'ESCALATED', 'EXPIRED', 'CANCELLED')),
  decided_by_user_id uuid references auth.users(id) on delete set null,
  decision_rationale text,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  timeout_policy text not null default 'ESCALATE' check (timeout_policy in ('ESCALATE', 'FAIL_TASK', 'PAUSE_WORKFLOW')),
  decided_at timestamptz,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists approvals_workspace_status_idx on public.approvals (workspace_id, status, expires_at);
create index if not exists approvals_workflow_idx on public.approvals (workflow_id);

-- 16. Workflow Events (Ordered stream for timelines & SSE)
create table if not exists public.workflow_events (
  event_id uuid primary key default gen_random_uuid(),
  sequence_num bigint generated always as identity,
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  task_id uuid references public.tasks(task_id) on delete set null,
  attempt_id uuid references public.execution_attempts(attempt_id) on delete set null,
  event_type text not null,
  actor_type text not null default 'SYSTEM' check (actor_type in ('USER', 'EXECUTOR', 'SYSTEM')),
  actor_id uuid,
  correlation_id uuid not null default gen_random_uuid(),
  payload jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  unique (workflow_id, sequence_num)
);

create index if not exists workflow_events_workflow_seq_idx on public.workflow_events (workflow_id, sequence_num desc);
create index if not exists workflow_events_workspace_idx on public.workflow_events (workspace_id, occurred_at desc);

-- 17. Notifications
create table if not exists public.notifications (
  notification_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid references public.workflow_events(event_id) on delete set null,
  category text not null
    check (category in ('APPROVAL_REQUIRED', 'TASK_FAILED', 'WORKFLOW_RECOVERING', 'WORKFLOW_COMPLETED', 'SECURITY_ALERT', 'INTEGRATION_AUTH')),
  severity text not null default 'INFO' check (severity in ('INFO', 'WARNING', 'CRITICAL')),
  title text not null,
  summary_safe text not null,
  deep_link_path text not null default '/dashboard',
  read_at timestamptz,
  channel_delivery_status jsonb not null default '{"in_app":"DELIVERED"}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_unread_idx
  on public.notifications (recipient_user_id, created_at desc)
  where read_at is null;
create index if not exists notifications_workspace_idx on public.notifications (workspace_id);

-- 18. Integrations
create table if not exists public.integrations (
  integration_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  provider_key text not null,
  display_name text not null,
  base_url text,
  auth_type text not null default 'API_KEY' check (auth_type in ('API_KEY', 'OAUTH2', 'HMAC_WEBHOOK', 'MTLS', 'NONE')),
  masked_hint text not null default '••••',
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'AUTH_EXPIRED', 'DEGRADED', 'DISCONNECTED')),
  circuit_breaker_state text not null default 'CLOSED' check (circuit_breaker_state in ('CLOSED', 'OPEN', 'HALF_OPEN')),
  last_health_check_at timestamptz,
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists integrations_workspace_idx on public.integrations (workspace_id, status);

-- 19. Credentials Metadata (Server-only encrypted envelopes; zero client SELECT policy!)
create table if not exists public.credentials_metadata (
  credential_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  integration_id uuid not null references public.integrations(integration_id) on delete cascade,
  key_version integer not null default 1,
  kms_key_id text not null default 'local-aes256gcm-v1',
  encrypted_payload text not null,
  masked_hint text not null default '••••',
  granted_scopes jsonb not null default '[]'::jsonb,
  expires_at timestamptz,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'ROTATING', 'REVOKED')),
  rotated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists credentials_metadata_integration_idx on public.credentials_metadata (integration_id);
create index if not exists credentials_metadata_workspace_idx on public.credentials_metadata (workspace_id);

-- 20. Audit Logs (Strictly append-only with immutable trigger)
create table if not exists public.audit_logs (
  audit_id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(workspace_id) on delete cascade,
  actor_type text not null default 'USER' check (actor_type in ('USER', 'EXECUTOR', 'API_KEY', 'SYSTEM')),
  actor_id uuid,
  action text not null,
  resource_type text not null,
  resource_id uuid not null,
  previous_state jsonb,
  new_state jsonb,
  correlation_id uuid not null default gen_random_uuid(),
  entry_hash text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_workspace_created_idx on public.audit_logs (workspace_id, created_at desc);
create index if not exists audit_logs_resource_idx on public.audit_logs (resource_type, resource_id);

create or replace function private.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is strictly append-only; UPDATE and DELETE are prohibited';
end;
$$;

create or replace trigger audit_logs_immutable_trg
  before update or delete on public.audit_logs
  for each row execute function private.prevent_audit_mutation();

-- 21. Recovery Operations
create table if not exists public.recovery_operations (
  recovery_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  trigger_attempt_id uuid references public.execution_attempts(attempt_id) on delete set null,
  strategy text not null
    check (strategy in ('RETRY_SAME', 'REASSIGN_EXECUTOR', 'FALLBACK_BRANCH', 'COMPENSATE', 'MANUAL_OVERRIDE', 'OPERATOR_ABORT')),
  initiated_by_type text not null check (initiated_by_type in ('SYSTEM', 'USER')),
  initiated_by_id uuid,
  previous_executor_id uuid references public.executors(executor_id) on delete set null,
  replacement_executor_id uuid references public.executors(executor_id) on delete set null,
  reason text not null,
  status text not null default 'INITIATED' check (status in ('INITIATED', 'IN_PROGRESS', 'SUCCEEDED', 'FAILED')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists recovery_operations_workflow_idx on public.recovery_operations (workflow_id, created_at desc);
create index if not exists recovery_operations_workspace_idx on public.recovery_operations (workspace_id);

-- 22. Infrastructure Supporting Tables: Idempotency Keys & Transactional Outbox
create table if not exists public.idempotency_keys (
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  actor_id uuid not null,
  route_key text not null,
  idempotency_key text not null,
  request_hash text not null,
  response_status integer not null,
  response_body jsonb not null,
  expires_at timestamptz not null default (now() + interval '48 hours'),
  created_at timestamptz not null default now(),
  primary key (workspace_id, actor_id, route_key, idempotency_key)
);

create index if not exists idempotency_keys_expires_idx on public.idempotency_keys (expires_at);

create table if not exists public.outbox_events (
  outbox_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  aggregate_type text not null,
  aggregate_id uuid not null,
  topic text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'PENDING' check (status in ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD_LETTER')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists outbox_events_pending_idx
  on public.outbox_events (status, available_at)
  where status in ('PENDING', 'PROCESSING');
create index if not exists outbox_events_workspace_idx on public.outbox_events (workspace_id);
