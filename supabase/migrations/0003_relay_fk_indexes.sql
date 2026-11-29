-- Covering indexes on high-traffic foreign key columns flagged by Supabase performance advisor
create index if not exists approvals_task_idx on public.approvals (task_id);
create index if not exists assignments_executor_idx on public.assignments (executor_id);
create index if not exists capabilities_workspace_idx on public.capabilities (workspace_id) where workspace_id is not null;
create index if not exists dependencies_upstream_idx on public.dependencies (upstream_task_id);
create index if not exists dependencies_workspace_idx on public.dependencies (workspace_id);
create index if not exists execution_attempts_workflow_idx on public.execution_attempts (workflow_id);
create index if not exists execution_attempts_executor_idx on public.execution_attempts (executor_id) where executor_id is not null;
create index if not exists recovery_operations_task_idx on public.recovery_operations (task_id);
create index if not exists tasks_assigned_executor_idx on public.tasks (assigned_executor_id) where assigned_executor_id is not null;
create index if not exists workflow_events_task_idx on public.workflow_events (task_id) where task_id is not null;
