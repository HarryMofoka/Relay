use std::sync::Arc;

use axum::{
    extract::FromRequestParts,
    http::{request::Parts, StatusCode},
    Json,
};
use jsonwebtoken::{decode, Algorithm, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::AppState;

#[derive(Debug, Deserialize)]
struct SupabaseClaims {
    sub: String,
    #[allow(dead_code)]
    exp: usize,
    role: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AuthenticatedUser {
    pub user_id: Uuid,
}

#[derive(Serialize)]
pub struct ApiErrorBody {
    pub error: ApiErrorDetail,
}

#[derive(Serialize)]
pub struct ApiErrorDetail {
    pub code: String,
    pub message: String,
    pub correlation_id: Uuid,
    pub retryable: bool,
}

pub fn error_response(
    status: StatusCode,
    code: &str,
    message: &str,
    retryable: bool,
) -> (StatusCode, Json<ApiErrorBody>) {
    (
        status,
        Json(ApiErrorBody {
            error: ApiErrorDetail {
                code: code.to_string(),
                message: message.to_string(),
                correlation_id: Uuid::new_v4(),
                retryable,
            },
        }),
    )
}

impl FromRequestParts<Arc<AppState>> for AuthenticatedUser {
    type Rejection = (StatusCode, Json<ApiErrorBody>);

    async fn from_request_parts(
        parts: &mut Parts,
        state: &Arc<AppState>,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|h| h.to_str().ok())
            .ok_or_else(|| {
                error_response(StatusCode::UNAUTHORIZED, "AUTH_REQUIRED", "Missing bearer token.", false)
            })?;

        let token = auth_header.strip_prefix("Bearer ").ok_or_else(|| {
            error_response(StatusCode::UNAUTHORIZED, "INVALID_AUTH_HEADER", "Expected Bearer token.", false)
        })?;

        let mut validation = Validation::new(Algorithm::HS256);
        // Enforce audience, not-before, and authenticated role so anon/non-user JWTs are rejected.
        validation.validate_nbf = true;
        validation.set_audience(&["authenticated"]);

        let token_data = decode::<SupabaseClaims>(
            token,
            &DecodingKey::from_secret(state.supabase_jwt_secret.as_bytes()),
            &validation,
        )
        .map_err(|_| {
            error_response(StatusCode::UNAUTHORIZED, "INVALID_TOKEN", "Session token is invalid or expired.", false)
        })?;

        if token_data.claims.role.as_deref() != Some("authenticated") {
            return Err(error_response(
                StatusCode::UNAUTHORIZED,
                "INVALID_ROLE_CLAIM",
                "Session token must carry the authenticated user role.",
                false,
            ));
        }

        let user_id = Uuid::parse_str(&token_data.claims.sub).map_err(|_| {
            error_response(StatusCode::UNAUTHORIZED, "INVALID_SUBJECT", "Invalid user subject claim.", false)
        })?;

        Ok(Self { user_id })
    }
}

/// Verifies active membership directly against public.memberships (never user_metadata!).
pub async fn require_workspace_role(
    db: &sqlx::PgPool,
    workspace_id: Uuid,
    user_id: Uuid,
    allowed_roles: &[&str],
) -> Result<String, (StatusCode, Json<ApiErrorBody>)> {
    let role: Option<String> = sqlx::query_scalar(
        "select role from public.memberships where workspace_id = $1 and user_id = $2 and status = 'ACTIVE'",
    )
    .bind(workspace_id)
    .bind(user_id)
    .fetch_optional(db)
    .await
    .map_err(|_| {
        error_response(StatusCode::INTERNAL_SERVER_ERROR, "DB_ERROR", "Failed verifying membership.", true)
    })?;

    match role {
        Some(r) if allowed_roles.contains(&r.as_str()) => Ok(r),
        Some(_) => Err(error_response(
            StatusCode::FORBIDDEN,
            "INSUFFICIENT_ROLE",
            "Your workspace role cannot perform this action.",
            false,
        )),
        None => Err(error_response(
            StatusCode::NOT_FOUND,
            "WORKSPACE_NOT_FOUND",
            "Workspace not found.",
            false,
        )),
    }
}
