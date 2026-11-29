use std::time::Duration;
use uuid::Uuid;

use crate::engine::{should_auto_retry_on_timeout, SideEffectClass};

type ExpiredLeaseRow = (Uuid, Uuid, i64, Uuid, Uuid, String, i32, i32);

/// Stateless Lease Reaper (UC-017, INV-003, INV-004, INV-005, INV-009):
/// Reconstructs expired execution leases purely from PostgreSQL inside a row-locked transaction.
/// - Uses `FOR UPDATE OF a SKIP LOCKED` so multiple backend replicas never double-reap a lease.
/// - Checks `a.fencing_token = t.fencing_token` (INV-003) and excludes COMPLETED/CANCELLED tasks (INV-004/INV-005).
/// - NON_IDEMPOTENT_EXTERNAL timeouts transition to PERMANENT_FAILURE (AMBIGUOUS_SIDE_EFFECT)
///   and NEVER blindly auto-retry (INV-009).
pub async fn run_lease_reaper(db: sqlx::PgPool) {
    let mut interval = tokio::time::interval(Duration::from_secs(10));
    loop {
        interval.tick().await;
        let Ok(mut tx) = db.begin().await else {
            tracing::warn!("lease_reaper failed to begin transaction");
            continue;
        };

        let expired: Result<Vec<ExpiredLeaseRow>, _> = sqlx::query_as(
            r#"
            select a.assignment_id, a.workspace_id, a.fencing_token,
                   t.task_id, t.workflow_id, t.side_effect_class,
                   t.attempt_count, t.max_attempts
            from public.assignments a
            join public.tasks t
              on t.task_id = a.task_id
             and t.workspace_id = a.workspace_id
            where a.status in ('ACTIVE', 'ACCEPTED')
              and a.lease_expires_at < now()
              and a.fencing_token = t.fencing_token
              and t.status not in ('COMPLETED', 'CANCELLED')
            order by a.lease_expires_at asc
            limit 25
            for update of a skip locked
            "#,
        )
        .fetch_all(&mut *tx)
        .await;

        let Ok(rows) = expired else {
            tracing::warn!("lease_reaper query failed");
            continue;
        };

        if rows.is_empty() {
            let _ = tx.rollback().await;
            continue;
        }

        let mut all_ok = true;
        for (assignment_id, workspace_id, fencing_token, task_id, workflow_id, se_str, attempts, max_attempts) in rows {
            let se = match se_str.as_str() {
                "IDEMPOTENT_EXTERNAL" => SideEffectClass::IdempotentExternal,
                "NON_IDEMPOTENT_EXTERNAL" => SideEffectClass::NonIdempotentExternal,
                _ => SideEffectClass::None,
            };
            let next_status = if should_auto_retry_on_timeout(se, attempts, max_attempts) {
                "READY"
            } else {
                "PERMANENT_FAILURE"
            };
            let err_code = if se == SideEffectClass::NonIdempotentExternal {
                "AMBIGUOUS_SIDE_EFFECT"
            } else {
                "LEASE_EXPIRED"
            };

            if sqlx::query(
                "update public.assignments set status = 'EXPIRED', revoked_at = now(), revocation_reason = $1 where workspace_id = $2 and assignment_id = $3 and status in ('ACTIVE', 'ACCEPTED')",
            )
            .bind(err_code)
            .bind(workspace_id)
            .bind(assignment_id)
            .execute(&mut *tx)
            .await
            .is_err()
            {
                all_ok = false;
                break;
            }

            // Close any in-flight execution attempt bound to this expired lease.
            if sqlx::query(
                "update public.execution_attempts set status = 'EXPIRED', finished_at = now(), error_code = $1 where workspace_id = $2 and assignment_id = $3 and status in ('STARTED', 'RUNNING', 'SUBMITTED')",
            )
            .bind(err_code)
            .bind(workspace_id)
            .bind(assignment_id)
            .execute(&mut *tx)
            .await
            .is_err()
            {
                all_ok = false;
                break;
            }

            if sqlx::query(
                "update public.tasks set status = $1, last_error_code = $2, version = version + 1, updated_at = now() where workspace_id = $3 and task_id = $4 and fencing_token = $5 and status not in ('COMPLETED', 'CANCELLED')",
            )
            .bind(next_status)
            .bind(err_code)
            .bind(workspace_id)
            .bind(task_id)
            .bind(fencing_token)
            .execute(&mut *tx)
            .await
            .is_err()
            {
                all_ok = false;
                break;
            }

            // Surface permanent failures at the workflow level so operators see RECOVERING status immediately.
            if next_status == "PERMANENT_FAILURE"
                && sqlx::query(
                    "update public.workflows set status = 'RECOVERING', version = version + 1, updated_at = now() where workspace_id = $1 and workflow_id = $2 and status = 'ACTIVE'",
                )
                .bind(workspace_id)
                .bind(workflow_id)
                .execute(&mut *tx)
                .await
                .is_err()
            {
                all_ok = false;
                break;
            }
        }

        if all_ok {
            if let Err(err) = tx.commit().await {
                tracing::warn!(?err, "lease_reaper failed to commit transaction");
            }
        } else {
            let _ = tx.rollback().await;
        }
    }
}

/// Stateless Transactional Outbox Relay (DEC-009):
/// Polls pending outbox rows using FOR UPDATE SKIP LOCKED.
pub async fn run_outbox_relay(db: sqlx::PgPool) {
    let mut interval = tokio::time::interval(Duration::from_secs(5));
    loop {
        interval.tick().await;
        let _ = sqlx::query(
            r#"
            update public.outbox_events
            set status = 'PUBLISHED', attempts = attempts + 1
            where outbox_id in (
              select outbox_id from public.outbox_events
              where status = 'PENDING' and available_at <= now()
              order by created_at asc
              limit 50
              for update skip locked
            )
            "#,
        )
        .execute(&db)
        .await;
    }
}
