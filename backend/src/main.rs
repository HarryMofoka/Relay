mod auth;
mod canonical;
mod engine;
mod routes;
mod workers;

use std::net::SocketAddr;
use std::sync::Arc;

use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;

#[derive(Clone)]
pub struct AppState {
    pub db: sqlx::PgPool,
    pub supabase_jwt_secret: String,
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .json()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let database_url = std::env::var("DATABASE_URL")
        .expect("DATABASE_URL must be set to start relay-backend");
    let supabase_jwt_secret = std::env::var("SUPABASE_JWT_SECRET")
        .expect("SUPABASE_JWT_SECRET must be set to start relay-backend securely")
        .trim()
        .to_string();
    // Fail closed at startup rather than verifying HS256 JWTs against an empty or weak secret.
    assert!(
        supabase_jwt_secret.len() >= 32,
        "SUPABASE_JWT_SECRET must be at least 32 bytes to verify HS256 JWTs safely"
    );
    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8080);

    let db = PgPoolOptions::new()
        .max_connections(15)
        .connect(&database_url)
        .await
        .expect("Failed to connect to Supabase PostgreSQL");

    let state = Arc::new(AppState {
        db: db.clone(),
        supabase_jwt_secret,
    });

    // Spawn stateless background workers (Lease Reaper + Transactional Outbox Relay)
    tokio::spawn(workers::run_lease_reaper(db.clone()));
    tokio::spawn(workers::run_outbox_relay(db));

    let app = routes::build_router(state);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!(%addr, "relay-backend listening");

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");
    axum::serve(listener, app).await.expect("Axum server exited unexpectedly");
}
