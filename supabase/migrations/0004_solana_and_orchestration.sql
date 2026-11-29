-- =============================================================================
-- RELAY Migration 0004: Solana Coordination Projections, Wallet Links &
-- Server-Only Credential Persistence RPC
-- Matches docs/architecture/SMART_CONTRACT_SPEC.md (v1) & EXISTING_ARCHITECTURE_AUDIT.md
-- =============================================================================

-- 1. User Wallets (Opt-in SIWS-verified Solana public keys; zero private keys!)
create table if not exists public.user_wallets (
  wallet_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  solana_pubkey text not null unique,
  wallet_label text not null default 'Connected Wallet',
  cluster text not null default 'devnet' check (cluster in ('devnet', 'mainnet-beta', 'localnet')),
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists user_wallets_user_idx on public.user_wallets (user_id);

-- 2. Single-use SIWS Wallet Ownership Challenges
create table if not exists public.wallet_auth_challenges (
  challenge_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  solana_pubkey text not null,
  nonce text not null unique,
  message text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists wallet_auth_challenges_user_idx on public.wallet_auth_challenges (user_id, expires_at desc);

-- 3. Executor Signing Authorities (Public identity readable by workspace members)
create table if not exists public.executor_signing_authorities (
  authority_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  executor_id uuid not null unique references public.executors(executor_id) on delete cascade,
  solana_pubkey text not null,
  custody_mode text not null default 'KMS_DELEGATED'
    check (custody_mode in ('USER_WALLET', 'KMS_DELEGATED', 'EXTERNAL_WORKER')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'ROTATING', 'REVOKED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists executor_signing_authorities_workspace_idx on public.executor_signing_authorities (workspace_id);

-- 4. Server-Only Signer Custody Metadata (Zero direct client RLS policies)
create table if not exists public.executor_signer_secrets (
  secret_id uuid primary key default gen_random_uuid(),
  authority_id uuid not null unique references public.executor_signing_authorities(authority_id) on delete cascade,
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  kms_key_ref text not null,
  key_version integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists executor_signer_secrets_workspace_idx on public.executor_signer_secrets (workspace_id);

-- 5. Workflow On-Chain Records (Projection of Solana WorkflowAccount PDA)
create table if not exists public.workflow_onchain_records (
  workflow_id uuid primary key references public.workflows(workflow_id) on delete cascade,
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  program_id text not null default 'Re1ayCoord111111111111111111111111111111111',
  cluster text not null default 'devnet' check (cluster in ('devnet', 'mainnet-beta', 'localnet')),
  onchain_pda text not null unique,
  owner_pubkey text not null,
  definition_version integer not null default 1 check (definition_version >= 1),
  definition_hash text not null,
  onchain_status text not null default 'Draft'
    check (onchain_status in ('Draft', 'Active', 'Paused', 'Completed', 'Cancelled')),
  sync_status text not null default 'PENDING'
    check (sync_status in ('PENDING', 'SUBMITTED', 'CONFIRMED', 'FINALIZED', 'DIVERGED', 'FAILED')),
  last_tx_signature text,
  last_finalized_slot bigint,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists workflow_onchain_records_workspace_idx on public.workflow_onchain_records (workspace_id, sync_status);

-- 6. Per-Workflow Executor Permissions (Projection of Solana ExecutorPermission PDA)
create table if not exists public.workflow_executor_permissions (
  permission_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  executor_id uuid not null references public.executors(executor_id) on delete cascade,
  executor_pubkey text not null,
  permission_pda text not null unique,
  is_active boolean not null default true,
  authorized_at timestamptz not null default now(),
  revoked_at timestamptz,
  sync_status text not null default 'PENDING'
    check (sync_status in ('PENDING', 'SUBMITTED', 'CONFIRMED', 'FINALIZED', 'FAILED')),
  last_tx_signature text,
  updated_at timestamptz not null default now(),
  unique (workflow_id, executor_id)
);

create index if not exists wf_exec_perms_workspace_idx on public.workflow_executor_permissions (workspace_id, workflow_id);
create index if not exists wf_exec_perms_executor_idx on public.workflow_executor_permissions (executor_id);

-- 7. Immutable Execution Attestations (Projection of Solana ExecutionAttestation PDA)
create table if not exists public.execution_attestations (
  attestation_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid not null references public.workflows(workflow_id) on delete cascade,
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  attempt_id uuid references public.execution_attempts(attempt_id) on delete set null,
  attempt_number integer not null check (attempt_number >= 1),
  attestation_pda text not null unique,
  task_id_hash text not null,
  executor_pubkey text not null,
  definition_version integer not null check (definition_version >= 1),
  result_hash text not null,
  evidence_hash text not null,
  outcome text not null check (outcome in ('Success', 'Failure')),
  tx_signature text,
  commitment_status text not null default 'PENDING'
    check (commitment_status in ('PENDING', 'SUBMITTED', 'CONFIRMED', 'FINALIZED', 'FAILED')),
  recorded_at timestamptz not null default now(),
  unique (workflow_id, task_id, attempt_number)
);

create index if not exists exec_attestations_workspace_wf_idx on public.execution_attestations (workspace_id, workflow_id);
create index if not exists exec_attestations_task_idx on public.execution_attestations (task_id, attempt_number desc);
create index if not exists exec_attestations_attempt_idx on public.execution_attestations (attempt_id) where attempt_id is not null;

-- 8. Chain Transactions & Indexer Cursors
create table if not exists public.chain_transactions (
  tx_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(workspace_id) on delete cascade,
  workflow_id uuid references public.workflows(workflow_id) on delete set null,
  instruction_name text not null,
  cluster text not null default 'devnet',
  tx_signature text unique,
  target_pda text not null,
  recent_blockhash text,
  last_valid_block_height bigint,
  status text not null default 'PENDING_SIGNATURE'
    check (status in ('PENDING_SIGNATURE', 'SUBMITTED', 'CONFIRMED', 'FINALIZED', 'EXPIRED', 'FAILED')),
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chain_transactions_workspace_idx on public.chain_transactions (workspace_id, status, created_at desc);
create index if not exists chain_transactions_workflow_idx on public.chain_transactions (workflow_id) where workflow_id is not null;

create table if not exists public.chain_indexer_cursors (
  program_id text primary key,
  cluster text not null default 'devnet',
  last_finalized_slot bigint not null default 0,
  last_signature text,
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- Enable RLS on ALL New Tables
-- =============================================================================
alter table public.user_wallets enable row level security;
alter table public.wallet_auth_challenges enable row level security;
alter table public.executor_signing_authorities enable row level security;
alter table public.executor_signer_secrets enable row level security;
alter table public.workflow_onchain_records enable row level security;
alter table public.workflow_executor_permissions enable row level security;
alter table public.execution_attestations enable row level security;
alter table public.chain_transactions enable row level security;
alter table public.chain_indexer_cursors enable row level security;

-- user_wallets (self-only)
create policy user_wallets_select_self on public.user_wallets
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy user_wallets_insert_self on public.user_wallets
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy user_wallets_delete_self on public.user_wallets
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- wallet_auth_challenges (self-only)
create policy wallet_challenges_select_self on public.wallet_auth_challenges
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy wallet_challenges_insert_self on public.wallet_auth_challenges
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy wallet_challenges_update_self on public.wallet_auth_challenges
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- executor_signing_authorities
create policy exec_sign_auth_select_member on public.executor_signing_authorities
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy exec_sign_auth_write_admin on public.executor_signing_authorities
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

create policy exec_sign_auth_update_admin on public.executor_signing_authorities
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN'])));

-- workflow_onchain_records
create policy wf_onchain_select_member on public.workflow_onchain_records
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy wf_onchain_insert_operator on public.workflow_onchain_records
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'MEMBER'])));

create policy wf_onchain_update_operator on public.workflow_onchain_records
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

-- workflow_executor_permissions
create policy wf_exec_perms_select_member on public.workflow_executor_permissions
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy wf_exec_perms_insert_operator on public.workflow_executor_permissions
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

create policy wf_exec_perms_update_operator on public.workflow_executor_permissions
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

-- execution_attestations (SELECT + INSERT only; strictly immutable)
create policy exec_attest_select_member on public.execution_attestations
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy exec_attest_insert_operator on public.execution_attestations
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'APPROVER', 'MEMBER'])));

-- chain_transactions
create policy chain_tx_select_member on public.chain_transactions
  for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy chain_tx_insert_operator on public.chain_transactions
  for insert to authenticated
  with check ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR', 'APPROVER', 'MEMBER'])));

create policy chain_tx_update_operator on public.chain_transactions
  for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['OWNER', 'ADMIN', 'OPERATOR'])));

-- Note: executor_signer_secrets and chain_indexer_cursors intentionally have zero client RLS policies.

-- =============================================================================
-- Write-Only Encrypted Credential Persistence RPC (Fixes Audit Gap on credentials_metadata)
-- =============================================================================
create or replace function public.store_integration_credential(
  p_workspace_id uuid,
  p_integration_id uuid,
  p_key_version integer,
  p_kms_key_id text,
  p_encrypted_payload text,
  p_masked_hint text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cred_id uuid;
begin
  if not (select private.has_workspace_role(p_workspace_id, array['OWNER', 'ADMIN'])) then
    raise exception 'Only workspace admins may store integration credentials';
  end if;

  if not exists (
    select 1 from public.integrations
    where integration_id = p_integration_id and workspace_id = p_workspace_id
  ) then
    raise exception 'Integration not found in workspace';
  end if;

  update public.credentials_metadata
  set status = 'REVOKED'
  where integration_id = p_integration_id
    and workspace_id = p_workspace_id
    and status = 'ACTIVE';

  insert into public.credentials_metadata (
    workspace_id, integration_id, key_version, kms_key_id, encrypted_payload, masked_hint, status
  )
  values (
    p_workspace_id, p_integration_id, p_key_version, p_kms_key_id, p_encrypted_payload, p_masked_hint, 'ACTIVE'
  )
  returning credential_id into v_cred_id;

  return v_cred_id;
end;
$$;

revoke execute on function public.store_integration_credential(uuid, uuid, integer, text, text, text) from public, anon;
grant execute on function public.store_integration_credential(uuid, uuid, integer, text, text, text) to authenticated;
