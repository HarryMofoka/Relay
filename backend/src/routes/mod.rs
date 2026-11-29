use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::{
        header::{ACCEPT, AUTHORIZATION, CONTENT_TYPE},
        HeaderValue, Method, StatusCode,
    },
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tower_http::cors::CorsLayer;
use tower_http::trace::TraceLayer;
use uuid::Uuid;

use crate::auth::{error_response, require_workspace_role, ApiErrorBody, AuthenticatedUser};
use crate::engine::{
    assert_workflow_transition, validate_acyclic_dag, AuthoringMode, DepEdge, EngineError,
    PrincipalKind, SideEffectClass, TaskNode, WorkflowStatus,
};
use crate::AppState;

pub fn build_router(state: Arc<AppState>) -> Router {
    let allowed_origin = std::env::var("RELAY_WEB_ORIGIN")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| {
            std::env::var("VERCEL_URL")
                .ok()
                .filter(|v| !v.trim().is_empty())
                .map(|host| format!("https://{host}"))
        })
        .unwrap_or_else(|| "http://localhost:3000".to_string());
    let cors = CorsLayer::new()
        .allow_origin(
            allowed_origin
                .parse::<HeaderValue>()
                .unwrap_or_else(|_| HeaderValue::from_static("http://localhost:3000")),
        )
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::PATCH, Method::DELETE])
        // Permit bearer tokens and JSON payloads on cross-origin browser requests.
        .allow_headers([AUTHORIZATION, CONTENT_TYPE, ACCEPT]);

    Router::new()
        .route("/api/v1/health", get(health))
        .route(
            "/api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/validate",
            post(validate_workflow),
        )
        .route(
            "/api/v1/workspaces/{workspace_id}/workflows/{workflow_id}/activate",
            post(activate_workflow),
        )
        .route("/api/v1/executor/tasks/claim", post(claim_next_task))
        .route(
            "/api/v1/workspaces/{workspace_id}/audit",
            get(list_audit_logs),
        )
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn health() -> Json<Value> {
    Json(json!({ "status": "ok", "service": "relay-backend", "version": "0.1.0" }))
}

#[derive(Deserialize)]
struct ActivateRequest {
    expected_version: i64,
    human_plan_approval_acknowledged: bool,
}

type TaskValidationRow = (Uuid, String, String, String, String, String, i32, i32);

async fn validate_workflow(
    State(state): State<Arc<AppState>>,
    user: AuthenticatedUser,
    Path((workspace_id, workflow_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<Value>, (StatusCode, Json<ApiErrorBody>)> {
    require_workspace_role(&state.db, workspace_id, user.user_id, &["OWNER", "ADMIN", "OPERATOR", "MEMBER"]).await?;

    let wf: Option<(String, String, String)> = sqlx::query_as(
        "select name, objective, status from public.workflows where workspace_id = $1 and workflow_id = $2",
    )
    .bind(workspace_id)
    .bind(workflow_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed loading workflow.", true))?;

    let (wf_name, wf_objective, wf_status) = wf.ok_or_else(|| {
        error_response(StatusCode::NOT_FOUND, "WORKFLOW_NOT_FOUND", "Workflow not found.", false)
    })?;

    if wf_status != "DRAFT" && wf_status != "VALIDATING" {
        return Err(error_response(
            StatusCode::CONFLICT,
            "INVALID_WORKFLOW_STATE",
            "Only DRAFT or VALIDATING workflows can be validated.",
            false,
        ));
    }

    let rows: Vec<TaskValidationRow> = sqlx::query_as(
        "select task_id, task_key, title, capability_slug, executor_type, side_effect_class, max_attempts, lease_duration_sec from public.tasks where workspace_id = $1 and workflow_id = $2",
    )
    .bind(workspace_id)
    .bind(workflow_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed loading tasks.", true))?;

    let id_to_key: std::collections::HashMap<Uuid, String> =
        rows.iter().map(|r| (r.0, r.1.clone())).collect();
    let tasks: Vec<TaskNode> = rows
        .into_iter()
        .map(
            |(_, task_key, title, capability_slug, executor_type, se, max_attempts, lease_duration_sec)| {
                TaskNode {
                    task_key,
                    title,
                    capability_slug,
                    executor_type,
                    side_effect_class: match se.as_str() {
                        "IDEMPOTENT_EXTERNAL" => SideEffectClass::IdempotentExternal,
                        "NON_IDEMPOTENT_EXTERNAL" => SideEffectClass::NonIdempotentExternal,
                        _ => SideEffectClass::None,
                    },
                    max_attempts,
                    lease_duration_sec,
                }
            },
        )
        .collect();

    let dep_rows: Vec<(Uuid, Uuid)> = sqlx::query_as(
        "select upstream_task_id, downstream_task_id from public.dependencies where workspace_id = $1 and workflow_id = $2",
    )
    .bind(workspace_id)
    .bind(workflow_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed loading dependencies.", true))?;

    let mut deps: Vec<DepEdge> = Vec::with_capacity(dep_rows.len());
    for (up, down) in dep_rows {
        let Some(upstream_task_key) = id_to_key.get(&up) else {
            return Err(error_response(
                StatusCode::UNPROCESSABLE_ENTITY,
                "INVALID_DEPENDENCY",
                "Dependency references an unknown upstream task.",
                false,
            ));
        };
        let Some(downstream_task_key) = id_to_key.get(&down) else {
            return Err(error_response(
                StatusCode::UNPROCESSABLE_ENTITY,
                "INVALID_DEPENDENCY",
                "Dependency references an unknown downstream task.",
                false,
            ));
        };
        deps.push(DepEdge {
            upstream_task_key: upstream_task_key.clone(),
            downstream_task_key: downstream_task_key.clone(),
        });
    }

    let validated = validate_acyclic_dag(&wf_name, &wf_objective, &tasks, &deps).map_err(|e| {
        let code = match e {
            EngineError::CycleDetected(_) => "WORKFLOW_CYCLE_DETECTED",
            _ => "WORKFLOW_INVALID_DAG",
        };
        error_response(StatusCode::UNPROCESSABLE_ENTITY, code, &e.to_string(), false)
    })?;

    let updated = sqlx::query(
        "update public.workflows set status = 'READY', manifest_sha256 = $1, version = version + 1, updated_at = now() where workspace_id = $2 and workflow_id = $3 and status in ('DRAFT', 'VALIDATING')",
    )
    .bind(&validated.manifest_sha256)
    .bind(workspace_id)
    .bind(workflow_id)
    .execute(&state.db)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed updating workflow.", true))?;

    if updated.rows_affected() != 1 {
        return Err(error_response(
            StatusCode::CONFLICT,
            "WORKFLOW_STATE_CONFLICT",
            "Workflow changed state concurrently; refresh and retry.",
            false,
        ));
    }

    Ok(Json(json!({
        "status": "READY",
        "topological_order": validated.topological_order,
        "manifest_sha256": validated.manifest_sha256
    })))
}

async fn activate_workflow(
    State(state): State<Arc<AppState>>,
    user: AuthenticatedUser,
    Path((workspace_id, workflow_id)): Path<(Uuid, Uuid)>,
    Json(body): Json<ActivateRequest>,
) -> Result<Json<Value>, (StatusCode, Json<ApiErrorBody>)> {
    require_workspace_role(&state.db, workspace_id, user.user_id, &["OWNER", "ADMIN", "OPERATOR"]).await?;

    let wf: Option<(String, String, i64, Option<Uuid>)> = sqlx::query_as(
        "select status, authoring_mode, version, plan_approved_by_user_id from public.workflows where workspace_id = $1 and workflow_id = $2",
    )
    .bind(workspace_id)
    .bind(workflow_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed reading workflow.", true))?;

    let (status_str, mode_str, version, existing_approver) = wf.ok_or_else(|| {
        error_response(StatusCode::NOT_FOUND, "WORKFLOW_NOT_FOUND", "Workflow not found.", false)
    })?;

    if version != body.expected_version {
        return Err(error_response(
            StatusCode::CONFLICT,
            "VERSION_CONFLICT",
            "Workflow was modified concurrently; refresh and retry.",
            false,
        ));
    }

    let from_status = WorkflowStatus::parse_db(&status_str).ok_or_else(|| {
        error_response(
            StatusCode::CONFLICT,
            "INVALID_WORKFLOW_STATUS",
            "Workflow is in an unrecognized state.",
            false,
        )
    })?;
    let mode = if mode_str == "AI_ASSISTED" {
        AuthoringMode::AiAssisted
    } else {
        AuthoringMode::Manual
    };
    let explicit_approver = if body.human_plan_approval_acknowledged {
        Some(user.user_id)
    } else {
        None
    };
    // Preserve prior approval on PAUSED -> ACTIVE resume without forging new approval when false.
    let effective_approver = explicit_approver.or(existing_approver);

    assert_workflow_transition(
        from_status,
        WorkflowStatus::Active,
        PrincipalKind::HumanUser,
        mode,
        effective_approver,
    )
    .map_err(|e| error_response(StatusCode::UNPROCESSABLE_ENTITY, "TRANSITION_BLOCKED", &e.to_string(), false))?;

    let mut tx = state.db.begin().await.map_err(|_| {
        error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed starting activation transaction.", true)
    })?;

    let updated = sqlx::query(
        r#"
        update public.workflows
        set status = 'ACTIVE',
            plan_approved_by_user_id = coalesce($1, plan_approved_by_user_id),
            plan_approved_at = case when $1 is not null then now() else plan_approved_at end,
            activated_at = coalesce(activated_at, now()),
            version = version + 1,
            updated_at = now()
        where workspace_id = $2
          and workflow_id = $3
          and version = $4
          and status = $5
        "#,
    )
    .bind(explicit_approver)
    .bind(workspace_id)
    .bind(workflow_id)
    .bind(body.expected_version)
    .bind(&status_str)
    .execute(&mut *tx)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Activation failed.", true))?;

    if updated.rows_affected() != 1 {
        return Err(error_response(
            StatusCode::CONFLICT,
            "VERSION_CONFLICT",
            "Workflow was modified concurrently; refresh and retry.",
            false,
        ));
    }

    // Unlock root tasks (zero upstream dependencies) from PENDING -> READY inside the same transaction.
    sqlx::query(
        r#"
        update public.tasks t
        set status = 'READY', version = version + 1, updated_at = now()
        where t.workspace_id = $1
          and t.workflow_id = $2
          and t.status = 'PENDING'
          and not exists (
            select 1 from public.dependencies d
            where d.workspace_id = t.workspace_id
              and d.workflow_id = t.workflow_id
              and d.downstream_task_id = t.task_id
          )
        "#,
    )
    .bind(workspace_id)
    .bind(workflow_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed unlocking root tasks.", true))?;

    tx.commit().await.map_err(|_| {
        error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed committing activation.", true)
    })?;

    Ok(Json(json!({ "workflow_id": workflow_id, "status": "ACTIVE", "version": version + 1 })))
}

#[derive(Deserialize)]
struct ClaimRequest {
    workspace_id: Uuid,
    executor_id: Uuid,
    capability_slugs: Vec<String>,
}

async fn claim_next_task(
    State(state): State<Arc<AppState>>,
    user: AuthenticatedUser,
    Json(body): Json<ClaimRequest>,
) -> Result<Json<Value>, (StatusCode, Json<ApiErrorBody>)> {
    require_workspace_role(&state.db, body.workspace_id, user.user_id, &["OWNER", "ADMIN", "OPERATOR"]).await?;

    let claimed: Option<Value> = sqlx::query_scalar(
        "select private.claim_next_ready_task($1, $2, $3)",
    )
    .bind(body.workspace_id)
    .bind(body.executor_id)
    .bind(&body.capability_slugs)
    .fetch_one(&state.db)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "CLAIM_FAILED", "Task claim failed.", true))?;

    Ok(Json(json!({ "claimed": claimed })))
}

#[derive(Serialize)]
struct AuditItem {
    audit_id: Uuid,
    action: String,
    resource_type: String,
    resource_id: Uuid,
    created_at: chrono::DateTime<chrono::Utc>,
}

async fn list_audit_logs(
    State(state): State<Arc<AppState>>,
    user: AuthenticatedUser,
    Path(workspace_id): Path<Uuid>,
) -> Result<Json<Value>, (StatusCode, Json<ApiErrorBody>)> {
    // Match Next.js API and PostgreSQL RLS audit visibility (OWNER, ADMIN, OPERATOR, AUDITOR only).
    require_workspace_role(
        &state.db,
        workspace_id,
        user.user_id,
        &["OWNER", "ADMIN", "OPERATOR", "AUDITOR"],
    )
    .await?;

    let rows: Vec<(Uuid, String, String, Uuid, chrono::DateTime<chrono::Utc>)> = sqlx::query_as(
        "select audit_id, action, resource_type, resource_id, created_at from public.audit_logs where workspace_id = $1 order by created_at desc limit 50",
    )
    .bind(workspace_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed reading audit logs.", true))?;

    let items: Vec<AuditItem> = rows
        .into_iter()
        .map(|(audit_id, action, resource_type, resource_id, created_at)| AuditItem {
            audit_id,
            action,
            resource_type,
            resource_id,
            created_at,
        })
        .collect();

    Ok(Json(json!({ "items": items })))
}
