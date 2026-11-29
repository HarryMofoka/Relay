-- =============================================================================
-- RELAY Migration 0005: Security, Composite Tenant FKs, Invariant Triggers,
-- RLS Hardening & Credential Revocation RPC (Zero-Drop Idempotent DDL)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Composite (workspace_id, <pk>) Unique Constraints + Child FKs (INV-008)
--    Prevents cross-tenant UUID injection, resource squatting, and deadlocking.
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'workflows_ws_wf_uidx') then
    alter table public.workflows add constraint workflows_ws_wf_uidx unique (workspace_id, workflow_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tasks_ws_task_uidx') then
    alter table public.tasks add constraint tasks_ws_task_uidx unique (workspace_id, task_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'executors_ws_exec_uidx') then
    alter table public.executors add constraint executors_ws_exec_uidx unique (workspace_id, executor_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'integrations_ws_int_uidx') then
    alter table public.integrations add constraint integrations_ws_int_uidx unique (workspace_id, integration_id);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'tasks_ws_wf_fk') then
    alter table public.tasks
      add constraint tasks_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'deps_ws_wf_fk') then
    alter table public.dependencies
      add constraint deps_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'deps_ws_up_fk') then
    alter table public.dependencies
      add constraint deps_ws_up_fk
      foreign key (workspace_id, upstream_task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'deps_ws_down_fk') then
    alter table public.dependencies
      add constraint deps_ws_down_fk
      foreign key (workspace_id, downstream_task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'assignments_ws_task_fk') then
    alter table public.assignments
      add constraint assignments_ws_task_fk
      foreign key (workspace_id, task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'assignments_ws_exec_fk') then
    alter table public.assignments
      add constraint assignments_ws_exec_fk
      foreign key (workspace_id, executor_id) references public.executors (workspace_id, executor_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'attempts_ws_wf_fk') then
    alter table public.execution_attempts
      add constraint attempts_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'attempts_ws_task_fk') then
    alter table public.execution_attempts
      add constraint attempts_ws_task_fk
      foreign key (workspace_id, task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'results_ws_task_fk') then
    alter table public.execution_results
      add constraint results_ws_task_fk
      foreign key (workspace_id, task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'verifications_ws_task_fk') then
    alter table public.verification_records
      add constraint verifications_ws_task_fk
      foreign key (workspace_id, task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'approvals_ws_wf_fk') then
    alter table public.approvals
      add constraint approvals_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'approvals_ws_task_fk') then
    alter table public.approvals
      add constraint approvals_ws_task_fk
      foreign key (workspace_id, task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_ws_wf_fk') then
    alter table public.workflow_events
      add constraint events_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'agent_reg_ws_exec_fk') then
    alter table public.agent_registrations
      add constraint agent_reg_ws_exec_fk
      foreign key (workspace_id, executor_id) references public.executors (workspace_id, executor_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exec_sign_auth_ws_exec_fk') then
    alter table public.executor_signing_authorities
      add constraint exec_sign_auth_ws_exec_fk
      foreign key (workspace_id, executor_id) references public.executors (workspace_id, executor_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wf_onchain_ws_wf_fk') then
    alter table public.workflow_onchain_records
      add constraint wf_onchain_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wf_exec_perms_ws_wf_fk') then
    alter table public.workflow_executor_permissions
      add constraint wf_exec_perms_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wf_exec_perms_ws_exec_fk') then
    alter table public.workflow_executor_permissions
      add constraint wf_exec_perms_ws_exec_fk
      foreign key (workspace_id, executor_id) references public.executors (workspace_id, executor_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exec_attest_ws_wf_fk') then
    alter table public.execution_attestations
      add constraint exec_attest_ws_wf_fk
      foreign key (workspace_id, workflow_id) references public.workflows (workspace_id, workflow_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exec_attest_ws_task_fk') then
    alter table public.execution_attestations
      add constraint exec_attest_ws_task_fk
      foreign key (workspace_id, task_id) references public.tasks (workspace_id, task_id) on delete cascade;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Database-Enforced Protocol Invariant Triggers (DEC-002, INV-005, SIWS)
-- -----------------------------------------------------------------------------
create or replace function private.enforce_completed_task_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'COMPLETED' then
    raise exception 'INV-005: Completed verified tasks are immutable and cannot be modified or deleted';
  end if;
  return new;
end;
$$;

create or replace trigger trg_tasks_immutable_completed
  before update or delete on public.tasks
  for each row
  execute function private.enforce_completed_task_immutability();

create or replace function private.enforce_workflow_authoring_mode_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.authoring_mode = 'AI_ASSISTED' and new.authoring_mode <> 'AI_ASSISTED' then
    raise exception 'DEC-002: AI_ASSISTED workflows cannot be downgraded to MANUAL authoring_mode';
  end if;
  return new;
end;
$$;

create or replace trigger trg_workflows_authoring_mode_lock
  before update on public.workflows
  for each row
  execute function private.enforce_workflow_authoring_mode_immutability();

create or replace function private.enforce_siws_challenge_single_use()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.consumed_at is not null then
    raise exception 'SIWS challenge has already been consumed and is immutable';
  end if;
  if new.message <> old.message or new.nonce <> old.nonce or new.expires_at <> old.expires_at or new.solana_pubkey <> old.solana_pubkey then
    raise exception 'SIWS challenge payload fields are immutable';
  end if;
  return new;
end;
$$;

create or replace trigger trg_wallet_challenges_single_use
  before update on public.wallet_auth_challenges
  for each row
  execute function private.enforce_siws_challenge_single_use();

create or replace function private.enforce_user_profile_self_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if new.status <> old.status then
      raise exception 'Users cannot modify their own account status';
    end if;
    if new.mfa_enabled <> old.mfa_enabled then
      raise exception 'Users cannot modify MFA verification state directly';
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger trg_user_profiles_self_guard
  before update on public.user_profiles
  for each row
  execute function private.enforce_user_profile_self_guard();

-- -----------------------------------------------------------------------------
-- 3. Hardened RLS Policies (ALTER POLICY + Idempotent CREATE POLICY)
-- -----------------------------------------------------------------------------

-- 3a. Fix ADMIN -> OWNER privilege escalation on memberships
alter policy memberships_manage_admin on public.memberships
  with check (
    (
      role = 'OWNER'
      and (select private.has_workspace_role(workspace_id, array['OWNER']))
    )
    or (
      role <> 'OWNER'
      and (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN']))
    )
  );

alter policy memberships_update_admin on public.memberships
  using (
    (
      role = 'OWNER'
      and (select private.has_workspace_role(workspace_id, array['OWNER']))
    )
    or (
      role <> 'OWNER'
      and (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN']))
    )
  )
  with check (
    (
      role = 'OWNER'
      and (select private.has_workspace_role(workspace_id, array['OWNER']))
    )
    or (
      role <> 'OWNER'
      and (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN']))
    )
  );

-- 3b. Restrict executor trust updates strictly to OWNER/ADMIN (blocks OPERATOR self-approval)
alter policy executors_update_admin on public.executors
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

-- 3c. Allow APPROVER workflow progression under RLS so approved checkpoints advance cleanly
alter policy workflows_update_operator on public.workflows
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])));

alter policy attempts_insert_operator on public.execution_attempts
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])));

alter policy attempts_update_operator on public.execution_attempts
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])))
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])));

alter policy results_insert_operator on public.execution_results
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])));

alter policy approvals_insert_operator on public.approvals
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER', 'APPROVER'])));

-- 3d. Harden notifications update & audit_logs read/insert attribution
alter policy notifications_update_self on public.notifications
  using (recipient_user_id = (select auth.uid()) and (select private.is_workspace_member(workspace_id)))
  with check (recipient_user_id = (select auth.uid()) and (select private.is_workspace_member(workspace_id)));

alter policy audit_logs_select_member on public.audit_logs
  using (
    workspace_id is not null
    and (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'AUDITOR', 'OPERATOR']))
  );

alter policy audit_logs_insert_member on public.audit_logs
  with check (
    workspace_id is not null
    and actor_type = 'USER'
    and actor_id = (select auth.uid())
    and (select private.is_workspace_member(workspace_id))
  );

-- 3e. Add new missing policies idempotently (assignments revoke, draft definition delete, wallet update)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'assignments' and policyname = 'assignments_update_operator'
  ) then
    create policy assignments_update_operator on public.assignments
      for update to authenticated
      using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])))
      with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tasks' and policyname = 'tasks_delete_draft'
  ) then
    create policy tasks_delete_draft on public.tasks
      for delete to authenticated
      using (
        (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER']))
        and exists (
          select 1 from public.workflows w
          where w.workspace_id = tasks.workspace_id
            and w.workflow_id = tasks.workflow_id
            and w.status in ('DRAFT', 'READY')
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'dependencies' and policyname = 'dependencies_delete_draft'
  ) then
    create policy dependencies_delete_draft on public.dependencies
      for delete to authenticated
      using (
        (select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER']))
        and exists (
          select 1 from public.workflows w
          where w.workspace_id = dependencies.workspace_id
            and w.workflow_id = dependencies.workflow_id
            and w.status in ('DRAFT', 'READY')
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_wallets' and policyname = 'user_wallets_update_self'
  ) then
    create policy user_wallets_update_self on public.user_wallets
      for update to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()));
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Credential Revocation RPC + Hardened Bootstrap & SKIP LOCKED Claim RPCs
-- -----------------------------------------------------------------------------
create or replace function public.revoke_integration_credentials(
  p_workspace_id uuid,
  p_integration_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revoked integer;
begin
  if not (select private.has_workspace_role(p_workspace_id, array['OWNER', 'ADMIN'])) then
    raise exception 'Only workspace admins may revoke integration credentials';
  end if;

  update public.credentials_metadata
  set status = 'REVOKED'
  where workspace_id = p_workspace_id
    and integration_id = p_integration_id
    and status = 'ACTIVE';

  get diagnostics v_revoked = row_count;
  return v_revoked;
end;
$$;

revoke execute on function public.revoke_integration_credentials(uuid, uuid) from public, anon;
grant execute on function public.revoke_integration_credentials(uuid, uuid) to authenticated;

-- Upgrade existing seeded APP_SERVICE runner to MANAGED_SANDBOX so fail-closed orchestrator works seamlessly
update public.executors
set transport_mode = 'MANAGED_SANDBOX', updated_at = now()
where name = 'Deterministic Rules & API Runner'
  and executor_type = 'APP_SERVICE'
  and transport_mode = 'PULL_WORKER'
  and endpoint_url is null;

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
  v_profile_status text;
  v_workspace_id uuid;
  v_slug text;
  v_norm_type text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select status into v_profile_status from public.user_profiles where user_id = v_uid;
  if v_profile_status is not null and v_profile_status <> 'ACTIVE' then
    raise exception 'Suspended or deidentified accounts cannot create workspaces';
  end if;

  select email into v_email from auth.users where id = v_uid;
  v_norm_type := case when p_workspace_type in ('PERSONAL', 'TEAM', 'ENTERPRISE') then p_workspace_type else 'TEAM' end;

  insert into public.user_profiles (user_id, email_normalized, display_name, status)
  values (v_uid, lower(v_email), coalesce(nullif(trim(p_display_name), ''), split_part(v_email, '@', 1)), 'ACTIVE')
  on conflict (user_id) do update
    set display_name = coalesce(nullif(trim(p_display_name), ''), public.user_profiles.display_name),
        updated_at = now();

  v_slug := regexp_replace(lower(trim(p_workspace_name)), '[^a-z0-9]+', '-', 'g') || '-' || substr(gen_random_uuid()::text, 1, 6);

  insert into public.workspaces (name, slug, type)
  values (trim(p_workspace_name), v_slug, v_norm_type)
  returning workspace_id into v_workspace_id;

  insert into public.memberships (user_id, workspace_id, role, status)
  values (v_uid, v_workspace_id, 'OWNER', 'ACTIVE');

  insert into public.executors (workspace_id, executor_type, user_id, name, transport_mode, trust_status, health_status, bound_capability_slugs)
  values
    (v_workspace_id, 'HUMAN', v_uid, coalesce(nullif(trim(p_display_name), ''), 'Workspace Owner') || ' (Approval Desk)', 'UI_INTERACTIVE', 'VERIFIED', 'HEALTHY', '["human.approval@1.0.0"]'::jsonb),
    (v_workspace_id, 'AI_AGENT', null, 'Document & Summary AI Agent', 'MANAGED_SANDBOX', 'VERIFIED', 'HEALTHY', '["docs.extract_entities@1.4.0","ai.draft_summary@1.2.0"]'::jsonb),
    (v_workspace_id, 'AI_AGENT', null, 'Backup Reasoning Agent', 'MANAGED_SANDBOX', 'VERIFIED', 'HEALTHY', '["docs.extract_entities@1.4.0","ai.draft_summary@1.2.0"]'::jsonb),
    (v_workspace_id, 'APP_SERVICE', null, 'Deterministic Rules & API Runner', 'MANAGED_SANDBOX', 'VERIFIED', 'HEALTHY', '["rules.validate_dataset@1.0.0","http.fetch_data@1.0.0","billing.provision@2.1.0","cms.publish_entry@1.1.0"]'::jsonb);

  insert into public.audit_logs (workspace_id, actor_type, actor_id, action, resource_type, resource_id, new_state)
  values (v_workspace_id, 'USER', v_uid, 'workspace.created', 'workspace', v_workspace_id, jsonb_build_object('name', trim(p_workspace_name), 'type', v_norm_type));

  return jsonb_build_object('workspace_id', v_workspace_id, 'slug', v_slug, 'role', 'OWNER');
end;
$$;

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
  v_exec public.executors%rowtype;
  v_active_leases integer;
  v_effective_caps text[];
  v_task public.tasks%rowtype;
  v_assignment_id uuid;
  v_attempt_id uuid;
  v_lease_expires timestamptz;
  v_new_token bigint;
  v_new_attempt integer;
begin
  select *
    into v_exec
  from public.executors e
  where e.workspace_id = p_workspace_id
    and e.executor_id = p_executor_id
    and e.trust_status = 'VERIFIED'
    and e.health_status = 'HEALTHY';

  if not found then
    return null;
  end if;

  select count(*)::integer
    into v_active_leases
  from public.assignments a
  where a.workspace_id = p_workspace_id
    and a.executor_id = p_executor_id
    and a.status in ('ACTIVE', 'ACCEPTED');

  if v_active_leases >= v_exec.max_concurrency then
    return null;
  end if;

  select array_agg(c)
    into v_effective_caps
  from jsonb_array_elements_text(v_exec.bound_capability_slugs) as c
  where c = any(p_capability_slugs);

  if v_effective_caps is null or array_length(v_effective_caps, 1) is null then
    return null;
  end if;

  select t.*
    into v_task
  from public.tasks t
  join public.workflows w
    on w.workspace_id = t.workspace_id
   and w.workflow_id = t.workflow_id
  where t.workspace_id = p_workspace_id
    and w.status in ('ACTIVE', 'RECOVERING')
    and t.status = 'READY'
    and t.capability_slug = any(v_effective_caps)
    and (t.next_retry_at is null or t.next_retry_at <= now())
  order by t.priority desc, t.created_at asc
  limit 1
  for update of t skip locked;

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
    encode(pg_catalog.sha256(convert_to(v_task.workflow_id::text || ':' || v_task.task_id::text || ':run', 'UTF8')), 'hex'),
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
