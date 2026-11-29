use std::time::Duration;
use uuid::Uuid;

use crate::engine::{should_auto_retry_on_timeout, SideEffectClass};

/// Stateless Lease Reaper (UC-017, INV-009):
/// Reconstructs expired execution leases purely from PostgreSQL.
/// NON_IDEMPOTENT_EXTERNAL timeouts transition to PERMANENT_FAILURE (AMBIGUOUS_SIDE_EFFECT)
/// and NEVER blindly auto-retry.
pub async fn run_lease_reaper(db: sqlx::PgPool) {
    let mut interval = tokio::time::interval(Duration::from_secs(10));
    loop {
        interval.tick().await;
        let expired: Result<Vec<(Uuid, Uuid, String, i32, i32)>, _> = sqlx::query_as(
            r#"
            select a.assignment_id, t.task_id, t.side_effect_class, t.attempt_count, t.max_attempts
            from public.assignments a
            join public.tasks t on t.task_id = a.task_id
            where a.status in ('ACTIVE', 'ACCEPTED')
              and a.lease_expires_at < now()
            limit 25
            "#,
        )
        .fetch_all(&db)
        .await;

        if let Ok(rows) = expired {
            for (assignment_id, task_id, se_str, attempts, max_attempts) in rows {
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

                let _ = sqlx::query(
                    "update public.assignments set status = 'EXPIRED', revoked_at = now(), revocation_reason = $1 where assignment_id = $2",
                )
                .bind(err_code)
                .bind(assignment_id)
                .execute(&db)
                .await;

                let _ = sqlx::query(
                    "update public.tasks set status = $1, last_error_code = $2, version = version + 1, updated_at = now() where task_id = $3 and status <> 'COMPLETED'",
                )
                .bind(next_status)
                .bind(err_code)
                .bind(task_id)
                .execute(&db)
                .await;
            }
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
