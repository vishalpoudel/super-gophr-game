//! Minimal axum health server (`GET /health` -> 200 "ok").

use axum::{Router, http::StatusCode, routing::get};
use tokio::net::TcpListener;

async fn health() -> (StatusCode, &'static str) {
    (StatusCode::OK, "ok")
}

/// Bind and serve the health endpoint on `0.0.0.0:<port>`. Runs until the process exits.
pub async fn serve(port: u16) -> std::io::Result<()> {
    let app = Router::new().route("/health", get(health));
    let addr = format!("0.0.0.0:{port}");
    let listener = TcpListener::bind(&addr).await?;
    tracing::info!(%addr, "health server listening");
    axum::serve(listener, app).await
}
