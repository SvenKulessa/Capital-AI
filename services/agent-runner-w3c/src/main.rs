mod agent_runner;
mod game_w3c;
mod jamba_moe;
mod optimize_tags;
mod visual_ssr;

use axum::{Router, routing::get, response::Html};
use std::sync::Arc;
use tokio::sync::{Semaphore, watch};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let (tx, rx) = watch::channel(game_w3c::Frame::default());
    let slots = Arc::new(Semaphore::new(64));
    let runner = agent_runner::Runner::new();
    let mode = std::env::var("U7_MODE").unwrap_or_else(|_| "local".into());
    if mode != "local" && mode != "edge-preview" { return Err("invalid mode".into()); }
    let cache = agent_runner::Cache::connect().await?;
    let sim = tokio::spawn(agent_runner::run(runner, tx, cache));
    let app = Router::new()
        .route("/", get(|| async { Html(visual_ssr::PAGE) }))
        .route("/healthz", get(|| async { axum::Json(serde_json::json!({
            "ok": true, "mode": "DEMO_ONLY", "providerCalls": 0, "verifiedPoints": null
        })) }))
        .route("/ws/frames", get(game_w3c::upgrade))
        .with_state(game_w3c::GameState { frames: rx, slots });
    let port: u16 = std::env::var("PORT").unwrap_or_else(|_| "8080".into()).parse()?;
    // Only local preview. Existing authenticated ingress integration is a separate gate.
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    axum::serve(listener, app).with_graceful_shutdown(async {
        let _ = tokio::signal::ctrl_c().await;
    }).await?;
    sim.abort();
    let _ = sim.await;
    Ok(())
}
