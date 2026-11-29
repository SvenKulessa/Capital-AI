use axum::{extract::{State, ws::{WebSocket, WebSocketUpgrade, Message}}, response::{Response, IntoResponse}, http::{StatusCode, HeaderMap}};
use serde::{Serialize, Deserialize};
use std::sync::Arc;
use tokio::{sync::{Semaphore, watch}, time::{timeout, Duration}};

#[derive(Clone, Copy, Default, Debug, Serialize, Deserialize)]
pub struct Frame { pub seq: u64, pub angle: f64 }
#[derive(Clone)]
pub struct GameState { pub frames: watch::Receiver<Frame>, pub slots: Arc<Semaphore> }

pub async fn upgrade(State(state): State<GameState>, headers: HeaderMap, ws: WebSocketUpgrade) -> Response {
    // Local-only synthetic preview: reject unknown browser origins.
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".into());
    let origin = format!("http://127.0.0.1:{port}");
    if headers.get("origin").and_then(|h| h.to_str().ok()) != Some(origin.as_str()) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let Ok(permit) = state.slots.clone().try_acquire_owned() else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    ws.max_message_size(1024).max_frame_size(1024).on_upgrade(move |socket| async move {
        let _permit = permit;
        stream(socket, state.frames).await;
    })
}
async fn stream(mut socket: WebSocket, mut frames: watch::Receiver<Frame>) {
    loop {
        tokio::select! {
            incoming = socket.recv() => match incoming {
                Some(Ok(Message::Ping(bytes))) => {
                    if !matches!(timeout(Duration::from_secs(1), socket.send(Message::Pong(bytes))).await, Ok(Ok(()))) { break; }
                }
                Some(Ok(Message::Pong(_))) => {},
                _ => break,
            },
            changed = frames.changed() => {
                if changed.is_err() { break; }
                let snapshot = *frames.borrow_and_update();
                let Ok(payload) = serde_json::to_string(&snapshot) else { break; };
                if !matches!(timeout(Duration::from_secs(1), socket.send(Message::Text(payload.into()))).await, Ok(Ok(()))) { break; }
            }
        }
    }
}
