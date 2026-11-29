-- =============================================================================
-- RELAY RLS Policies, Atomic SKIP LOCKED RPCs & System Seed Capabilities
-- Strictly follows Supabase Security Checklist:
--  - RLS enabled on EVERY table in public
--  - (select auth.uid()) wrapped for query performance
--  - TO authenticated explicit role scoping (never deprecated auth.role())
--  - Private schema helper functions with explicit auth.uid() checks & search_path=''
--  - Zero direct client read access to credentials_metadata
-- =============================================================================

grant usage on schema private to authenticated;

-- Private membership helper (indexed lookup, non-exposed schema)
create or replace function private.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'
  );
$$;

create or replace function private.has_workspace_role(p_workspace_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'
      and m.role = any(p_roles)
  );
$$;

revoke execute on function private.is_workspace_member(uuid) from public, anon;
revoke execute on function private.has_workspace_role(uuid, text[]) from public, anon;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.has_workspace_role(uuid, text[]) to authenticated;

-- Enable RLS on ALL 22 public tables
alter table public.user_profiles enable row level security;
alter table public.organisations enable row level security;
alter table public.workspaces enable row level security;
alter table public.memberships enable row level security;
alter table public.capabilities enable row level security;
alter table public.executors enable row level security;
alter table public.agent_registrations enable row level security;
alter table public.workflows enable row level security;
alter table public.tasks enable row level security;
alter table public.dependencies enable row level security;
alter table public.assignments enable row level security;
alter table public.execution_attempts enable row level security;
alter table public.execution_results enable row level security;
alter table public.verification_records enable row level security;
alter table public.approvals enable row level security;
alter table public.workflow_events enable row level security;
alter table public.notifications enable row level security;
alter table public.integrations enable row level security;
alter table public.credentials_metadata enable row level security;
alter table public.audit_logs enable row level security;
alter table public.recovery_operations enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.outbox_events enable row level security;

-- 1. user_profiles (self-only)
create policy user_profiles_select_self on public.user_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy user_profiles_insert_self on public.user_profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy user_profiles_update_self on public.user_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. workspaces
create policy workspaces_select_member on public.workspaces
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy workspaces_update_admin on public.workspaces
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

-- 3. memberships
create policy memberships_select_member on public.memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_workspace_member(workspace_id))
  );

create policy memberships_manage_admin on public.memberships
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

create policy memberships_update_admin on public.memberships
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

-- 4. capabilities (global system capabilities readable by all authenticated; custom scoped to workspace)
create policy capabilities_select on public.capabilities
  for select to authenticated
  using (workspace_id is null or (select private.is_workspace_member(workspace_id)));

create policy capabilities_insert_admin on public.capabilities
  for insert to authenticated
  with check (workspace_id is not null and (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

-- 5. executors & agent_registrations
create policy executors_select_member on public.executors
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy executors_insert_admin on public.executors
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

create policy executors_update_admin on public.executors
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

create policy agent_reg_select_member on public.agent_registrations
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy agent_reg_write_admin on public.agent_registrations
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

create policy agent_reg_update_admin on public.agent_registrations
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

-- 6. workflows, tasks, dependencies
create policy workflows_select_member on public.workflows
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy workflows_insert_member on public.workflows
  for insert to authenticated
  with check (
    owner_user_id = (select auth.uid())
    and (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER']))
  );

create policy workflows_update_operator on public.workflows
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

create policy tasks_select_member on public.tasks
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy tasks_insert_operator on public.tasks
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

create policy tasks_update_operator on public.tasks
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])));

create policy dependencies_select_member on public.dependencies
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy dependencies_insert_operator on public.dependencies
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

-- 7. assignments, execution_attempts, execution_results, verification_records
create policy assignments_select_member on public.assignments
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy assignments_write_operator on public.assignments
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

create policy attempts_select_member on public.execution_attempts
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy attempts_insert_operator on public.execution_attempts
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

create policy attempts_update_operator on public.execution_attempts
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

create policy results_select_member on public.execution_results
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy results_insert_operator on public.execution_results
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

create policy verifications_select_member on public.verification_records
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy verifications_insert_operator on public.verification_records
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'APPROVER', 'MEMBER'])));

-- 8. approvals
create policy approvals_select_member on public.approvals
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy approvals_insert_operator on public.approvals
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

create policy approvals_update_approver on public.approvals
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'APPROVER'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'APPROVER'])));

-- 9. workflow_events & recovery_operations
create policy events_select_member on public.workflow_events
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy events_insert_member on public.workflow_events
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])));

create policy recovery_select_member on public.recovery_operations
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy recovery_insert_operator on public.recovery_operations
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

create policy recovery_update_operator on public.recovery_operations
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

-- 10. notifications (strictly own notifications)
create policy notifications_select_self on public.notifications
  for select to authenticated
  using (recipient_user_id = (select auth.uid()) and (select private.is_workspace_member(workspace_id)));

create policy notifications_insert_member on public.notifications
  for insert to authenticated
  with check ((select private.is_workspace_member(workspace_id)));

create policy notifications_update_self on public.notifications
  for update to authenticated
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));

-- 11. integrations (never exposes raw credentials_metadata)
create policy integrations_select_member on public.integrations
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy integrations_insert_admin on public.integrations
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

create policy integrations_update_admin on public.integrations
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

create policy integrations_delete_admin on public.integrations
  for delete to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

-- 12. audit_logs (SELECT + INSERT only; zero UPDATE/DELETE policies + immutable trigger)
create policy audit_logs_select_member on public.audit_logs
  for select to authenticated
  using (workspace_id is not null and (select private.is_workspace_member(workspace_id)));

create policy audit_logs_insert_member on public.audit_logs
  for insert to authenticated
  with check (workspace_id is not null and (select private.is_workspace_member(workspace_id)));

-- Note: credentials_metadata, organisations, idempotency_keys, and outbox_events have RLS enabled
-- with explicit zero direct client policies so only server/service roles or audited RPCs touch them.

-- =============================================================================
-- Atomic Workspace Bootstrap RPC (for frictionless /signup onboarding)
-- =============================================================================
create or replace function public.bootstrap_user_workspace(
  p_workspace_name text,
  p_workspace_type text default 'TEAM',
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_workspace_id uuid;
  v_slug text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select email into v_email from auth.users where id = v_uid;

  insert into public.user_profiles (user_id, email_normalized, display_name, status)
  values (v_uid, lower(v_email), coalesce(nullif(trim(p_display_name), ''), split_part(v_email, '@', 1)), 'ACTIVE')
  on conflict (user_id) do update
    set display_name = coalesce(nullif(trim(p_display_name), ''), public.user_profiles.display_name),
        updated_at = now();

  v_slug := regexp_replace(lower(trim(p_workspace_name)), '[^a-z0-9]+', '-', 'g') || '-' || substr(gen_random_uuid()::text, 1, 6);

  insert into public.workspaces (name, slug, type)
  values (trim(p_workspace_name), v_slug, case when p_workspace_type in ('PERSONAL', 'TEAM', 'ENTERPRISE') then p_workspace_type else 'TEAM' end)
  returning workspace_id into v_workspace_id;

  insert into public.memberships (user_id, workspace_id, role, status)
  values (v_uid, v_workspace_id, 'OWNER', 'ACTIVE');

  -- Seed default executors so newly created workspaces can immediately execute workflows
  insert into public.executors (workspace_id, executor_type, user_id, name, transport_mode, trust_status, health_status, bound_capability_slugs)
  values
    (v_workspace_id, 'HUMAN', v_uid, coalesce(nullif(trim(p_display_name), ''), 'Workspace Owner') || ' (Approval Desk)', 'UI_INTERACTIVE', 'VERIFIED', 'HEALTHY', '["human.approval@1.0.0"]'::jsonb),
    (v_workspace_id, 'AI_AGENT', null, 'Document & Summary AI Agent', 'MANAGED_SANDBOX', 'VERIFIED', 'HEALTHY', '["docs.extract_entities@1.4.0","ai.draft_summary@1.2.0"]'::jsonb),
    (v_workspace_id, 'AI_AGENT', null, 'Backup Reasoning Agent', 'MANAGED_SANDBOX', 'VERIFIED', 'HEALTHY', '["docs.extract_entities@1.4.0","ai.draft_summary@1.2.0"]'::jsonb),
    (v_workspace_id, 'APP_SERVICE', null, 'Deterministic Rules & API Runner', 'PULL_WORKER', 'VERIFIED', 'HEALTHY', '["rules.validate_dataset@1.0.0","http.fetch_data@1.0.0","billing.provision@2.1.0","cms.publish_entry@1.1.0"]'::jsonb);

  insert into public.audit_logs (workspace_id, actor_type, actor_id, action, resource_type, resource_id, new_state)
  values (v_workspace_id, 'USER', v_uid, 'workspace.created', 'workspace', v_workspace_id, jsonb_build_object('name', trim(p_workspace_name), 'type', p_workspace_type));

  return jsonb_build_object('workspace_id', v_workspace_id, 'slug', v_slug, 'role', 'OWNER');
end;
$$;

revoke execute on function public.bootstrap_user_workspace(text, text, text) from public, anon;
grant execute on function public.bootstrap_user_workspace(text, text, text) to authenticated;

-- =============================================================================
-- Atomic SKIP LOCKED Task Claim Function (DEC-009, INV-003)
-- =============================================================================
create or replace function private.claim_next_ready_task(
  p_workspace_id uuid,
  p_executor_id uuid,
  p_capability_slugs text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks%rowtype;
  v_assignment_id uuid;
  v_attempt_id uuid;
  v_lease_expires timestamptz;
  v_new_token bigint;
  v_new_attempt integer;
begin
  select *
    into v_task
  from public.tasks t
  where t.workspace_id = p_workspace_id
    and t.status = 'READY'
    and t.capability_slug = any(p_capability_slugs)
    and (t.next_retry_at is null or t.next_retry_at <= now())
  order by t.priority desc, t.created_at asc
  limit 1
  for update skip locked;

  if not found then
    return null;
  end if;

  v_new_token := v_task.fencing_token + 1;
  v_new_attempt := v_task.attempt_count + 1;
  v_lease_expires := now() + make_interval(secs => v_task.lease_duration_sec);

  update public.tasks
  set status = 'ASSIGNED',
      assigned_executor_id = p_executor_id,
      fencing_token = v_new_token,
      attempt_count = v_new_attempt,
      version = version + 1,
      updated_at = now()
  where task_id = v_task.task_id;

  insert into public.assignments (workspace_id, task_id, executor_id, fencing_token, status, lease_expires_at)
  values (p_workspace_id, v_task.task_id, p_executor_id, v_new_token, 'ACTIVE', v_lease_expires)
  returning assignment_id into v_assignment_id;

  insert into public.execution_attempts (
    workspace_id, workflow_id, task_id, assignment_id, executor_id,
    attempt_number, fencing_token, outbound_idempotency_key, status
  )
  values (
    p_workspace_id, v_task.workflow_id, v_task.task_id, v_assignment_id, p_executor_id,
    v_new_attempt, v_new_token,
    encode(pg_catalog.sha256(convert_to(v_task.workflow_id::text || ':' || v_task.task_id::text || ':' || v_new_attempt::text, 'UTF8')), 'hex'),
    'STARTED'
  )
  returning attempt_id into v_attempt_id;

  insert into public.outbox_events (workspace_id, aggregate_type, aggregate_id, topic, payload)
  values (
    p_workspace_id, 'task', v_task.task_id, 'task.assigned',
    jsonb_build_object('task_id', v_task.task_id, 'attempt_id', v_attempt_id, 'fencing_token', v_new_token)
  );

  return jsonb_build_object(
    'task_id', v_task.task_id,
    'workflow_id', v_task.workflow_id,
    'assignment_id', v_assignment_id,
    'attempt_id', v_attempt_id,
    'fencing_token', v_new_token,
    'lease_expires_at', v_lease_expires
  );
end;
$$;

revoke execute on function private.claim_next_ready_task(uuid, uuid, text[]) from public, anon, authenticated;

-- =============================================================================
-- Seed System Built-In Capabilities
-- =============================================================================
insert into public.capabilities (workspace_id, slug, version, name, description, side_effect_class)
values
  (null, 'docs.extract_entities@1.4.0', '1.4.0', 'Document Entity Extraction', 'Extract structured records from uploaded documents.', 'NONE'),
  (null, 'ai.draft_summary@1.2.0', '1.2.0', 'Executive Brief Drafting', 'Synthesize structured summaries from validated upstream data.', 'NONE'),
  (null, 'rules.validate_dataset@1.0.0', '1.0.0', 'Deterministic Rules Check', 'Validate required fields, totals, and business policy assertions.', 'NONE'),
  (null, 'http.fetch_data@1.0.0', '1.0.0', 'HTTP Data Connector', 'Fetch structured JSON records from an approved HTTPS API.', 'IDEMPOTENT_EXTERNAL'),
  (null, 'human.approval@1.0.0', '1.0.0', 'Human Approval Checkpoint', 'Pause workflow cleanly for authorized human review and rationale.', 'NONE'),
  (null, 'billing.provision@2.1.0', '2.1.0', 'CRM & Billing Provisioning', 'One-time external account or payout action with duplicate-retry guard.', 'NON_IDEMPOTENT_EXTERNAL'),
  (null, 'cms.publish_entry@1.1.0', '1.1.0', 'External Publish & Notify', 'One-time external publishing action with timeout safety pause.', 'NON_IDEMPOTENT_EXTERNAL')
on conflict do nothing;
