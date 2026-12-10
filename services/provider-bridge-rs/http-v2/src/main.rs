//! Stateless offline HTTP v2. No disk, provider or root recovery.
mod identity;
use axum::{Json, Router, extract::State, http::{HeaderMap, StatusCode, header}, response::{IntoResponse, Response}, routing::get};
use hyper_util::{rt::{TokioIo, TokioTimer}, service::TowerToHyperService};
use tokio::{sync::Semaphore, task::JoinSet, time::{Instant, timeout}};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use std::{env, sync::{Arc, atomic::{AtomicU64, Ordering}}, time::Duration};

const MAX_CONNECTIONS: usize = 32;
const MAX_ACCEPTS_PER_SECOND: u32 = 64;
const HEADER_TIMEOUT: Duration = Duration::from_secs(2);
const CONNECTION_TIMEOUT: Duration = Duration::from_secs(5);

struct AdmissionWindow { start: Instant, used: u32 }
impl AdmissionWindow {
    fn new(now: Instant) -> Self { Self { start: now, used: 0 } }
    fn admit(&mut self, now: Instant) -> bool {
        if now.duration_since(self.start) >= Duration::from_secs(1) {
            self.start = now;
            self.used = 0;
        }
        if self.used >= MAX_ACCEPTS_PER_SECOND { return false; }
        self.used += 1;
        true
    }
}
fn has_body(headers: &HeaderMap) -> bool {
    headers.contains_key(header::TRANSFER_ENCODING) ||
        headers.get_all(header::CONTENT_LENGTH).iter().count() > 1 ||
        headers.get_all(header::CONTENT_LENGTH).iter().any(|v| v.as_bytes() != b"0")
}

// Only static, allowlisted diagnostics cross the logging boundary. Never format
// an environment value, filesystem error, SQLite message or bearer token.
#[derive(Debug, PartialEq, Eq)]
struct StartupFailure { stage: &'static str, code: &'static str }
impl StartupFailure {
    fn new(stage: &'static str, code: &'static str) -> Self { Self { stage, code } }
    fn event(&self) -> serde_json::Value {
        serde_json::json!({"schema":"CAPITAL_AI_RUSTI_EVENT@1",
            "event":"startup_blocked","stage":self.stage,"code":self.code,"providerReady":false})
    }
}
struct RuntimeConfig { token_hash: [u8; 32], port: u16 }
fn runtime_config(mode: Option<&str>, source: Option<&str>, token: Option<&str>, port: Option<&str>)
    -> std::result::Result<RuntimeConfig, StartupFailure>
{
    if mode != Some("offline") {
        return Err(StartupFailure::new("configuration", "HTTP_MODE_NOT_ADMITTED"));
    }
    if source.is_none() {
        return Err(StartupFailure::new("build_identity", "BUILD_SOURCE_SHA_NOT_PROVEN"));
    }
    let token = token.ok_or(StartupFailure::new("configuration", "AUTH_CONFIG_MISSING"))?;
    let token_hash = hash_token(token).ok_or(StartupFailure::new("configuration", "AUTH_CONFIG_INVALID"))?;
    let port = port.ok_or(StartupFailure::new("configuration", "PORT_MISSING"))?
        .parse::<u16>().ok().filter(|p| *p != 0)
        .ok_or(StartupFailure::new("configuration", "PORT_INVALID"))?;
    Ok(RuntimeConfig { token_hash, port })
}
#[derive(Clone)]
struct App {
    token_hash: [u8; 32],
    requests: Arc<AtomicU64>,
    denied: Arc<AtomicU64>,
}

fn hash_token(token: &str) -> Option<[u8; 32]> {
    if token.len() != 64 || !token.bytes().all(|v| v.is_ascii_hexdigit()) { return None; }
    Some(Sha256::digest(token.as_bytes()).into())
}

fn authorized(headers: &HeaderMap, expected: &[u8; 32]) -> bool {
    if headers.get_all(header::AUTHORIZATION).iter().count() != 1 { return false; }
    headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok())
      .and_then(|v| v.strip_prefix("Bearer ")).and_then(hash_token)
      .is_some_and(|actual| bool::from(actual.ct_eq(expected)))
}

fn baked_source_sha() -> Option<&'static str> {
    option_env!("RUSTI_BUILD_SOURCE_SHA")
        .filter(|s| s.len() == 40 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)))
}

fn json(status: StatusCode, body: serde_json::Value) -> Response {
    (status, [(header::CACHE_CONTROL, "no-store"), (header::X_CONTENT_TYPE_OPTIONS, "nosniff")], Json(body)).into_response()
}

async fn health(headers: HeaderMap) -> Response {
    if has_body(&headers) { return json(StatusCode::BAD_REQUEST, serde_json::json!({"ok":false})); }
    json(StatusCode::OK, serde_json::json!({"ok":true,"providerReady":false,"persistentReady":false}))
}
async fn status(State(app): State<App>, headers: HeaderMap) -> Response {
    app.requests.fetch_add(1, Ordering::Relaxed);
    if has_body(&headers) { return json(StatusCode::BAD_REQUEST, serde_json::json!({"ok":false})); }
    if !authorized(&headers, &app.token_hash) {
        app.denied.fetch_add(1, Ordering::Relaxed);
        return json(StatusCode::UNAUTHORIZED, serde_json::json!({"ok":false}));
    }
    json(StatusCode::OK, serde_json::json!({
        "schema":"CAPITAL_AI_RUSTI_HTTP_STATUS@2","mode":"offline","storageMode":"stateless","persistentReady":false,
        "statusRequests":app.requests.load(Ordering::Relaxed),
        "deniedRequests":app.denied.load(Ordering::Relaxed),"providerReady":false,
        "commercialActivation":false,
        "buildSourceSha":baked_source_sha(),
        "sourceEvidence":"BUILD_ARG_UNATTESTED",
        "signedRuntimeIdentity":"NOT_PROVEN"
    }))
}
fn router(app: App) -> Router {
    Router::new().route("/healthz",get(health)).route("/v1/status",get(status)).with_state(app)
}

async fn shutdown() {
    if let Ok(mut sig) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
        tokio::select! { _ = sig.recv() => {}, _ = tokio::signal::ctrl_c() => {} }
    } else { let _ = tokio::signal::ctrl_c().await; }
}
async fn run() -> std::result::Result<(), StartupFailure> {
    let config = runtime_config(env::var("RUSTI_HTTP_MODE").ok().as_deref(), baked_source_sha(),
        env::var("RUSTI_HTTP_TOKEN").ok().as_deref(), env::var("PORT").ok().as_deref())?;
    let RuntimeConfig { token_hash, port } = config;
    if !identity::check_current() { return Err(StartupFailure::new("identity", "RUNTIME_IDENTITY_NOT_ADMITTED")); }
    if env::var_os("RUSTI_STORAGE_INIT").is_some() { return Err(StartupFailure::new("configuration", "STORAGE_INIT_NOT_ADMITTED")); }
    let listener=tokio::net::TcpListener::bind(("0.0.0.0",port)).await
        .map_err(|_| StartupFailure::new("listener", "PORT_BIND_FAILED"))?;
    let app=App{token_hash,requests:Arc::new(AtomicU64::new(0)),denied:Arc::new(AtomicU64::new(0))};
    eprintln!("{}", serde_json::json!({"schema":"CAPITAL_AI_RUSTI_EVENT@1","event":"offline_http_ready",
        "port":port,"persistentStoreReady":false,"runtimeIdentity":"NONROOT_ZERO_CAPS_NNP","buildSourceSha":baked_source_sha(),"providerReady":false}));
    let service = router(app);
    let limit = Arc::new(Semaphore::new(MAX_CONNECTIONS));
    let mut tasks = JoinSet::new();
    let stop = shutdown();
    tokio::pin!(stop);
    let mut admission = AdmissionWindow::new(Instant::now());
    loop {
        tokio::select! {
            _ = &mut stop => break,
            _ = tasks.join_next(), if !tasks.is_empty() => {},
            accepted = listener.accept() => {
                let (stream, _) = accepted.map_err(|_| StartupFailure::new("listener", "CONNECTION_ACCEPT_FAILED"))?;
                if !admission.admit(Instant::now()) { continue; }
                let Ok(permit) = limit.clone().try_acquire_owned() else { continue; };
                let service = TowerToHyperService::new(service.clone());
                tasks.spawn(async move {
                    let _permit = permit;
                    let mut builder = hyper::server::conn::http1::Builder::new();
                    builder.timer(TokioTimer::new())
                        .header_read_timeout(HEADER_TIMEOUT)
                        .max_buf_size(8192)
                        .max_headers(32)
                        .keep_alive(false);
                    let _ = timeout(CONNECTION_TIMEOUT, builder.serve_connection(TokioIo::new(stream), service)).await;
                });
            }
        }
    }
    // No persistent state or provider operations.
    tasks.shutdown().await;
    Ok(())
}
#[tokio::main(worker_threads = 2)]
async fn main() -> std::process::ExitCode {
    match run().await {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(error) => { eprintln!("{}", error.event()); std::process::ExitCode::FAILURE }
    }
}


#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;
    #[test]
    fn config_and_limits() {
        let token = "ab".repeat(32);
        let sha = "d".repeat(40);
        assert!(runtime_config(Some("offline"), Some(&sha), Some(&token), Some("8080")).is_ok());
        for (mode, source, auth, port) in [(Some("online"),Some(sha.as_str()),Some(token.as_str()),Some("8080")),(Some("offline"),None,Some(token.as_str()),Some("8080")),(Some("offline"),Some(sha.as_str()),None,Some("8080")),(Some("offline"),Some(sha.as_str()),Some("bad"),Some("8080")),(Some("offline"),Some(sha.as_str()),Some(token.as_str()),Some("0"))] {
            let error = runtime_config(mode,source,auth,port).err().unwrap();
            assert!(!error.event().to_string().contains(&token));
        }
        let now=Instant::now();
        let mut window=AdmissionWindow::new(now);
        for _ in 0..MAX_ACCEPTS_PER_SECOND { assert!(window.admit(now)); }
        assert!(!window.admit(now));
        assert!(window.admit(now+Duration::from_secs(1)));
    }
    #[tokio::test]
    async fn stateless_routes_and_auth() {
        let token="ab".repeat(32);
        let auth=format!("Bearer {token}");
        let app=App{token_hash:hash_token(&token).unwrap(),requests:Arc::new(AtomicU64::new(0)),denied:Arc::new(AtomicU64::new(0))};
        let router=router(app);
        for (method,path,bearer,expected) in [
            ("GET","/healthz",None,StatusCode::OK),
            ("GET","/v1/status",None,StatusCode::UNAUTHORIZED),
            ("GET","/v1/status",Some("Bearer invalid"),StatusCode::UNAUTHORIZED),
            ("GET","/v1/status",Some(auth.as_str()),StatusCode::OK),
            ("POST","/v1/status",Some(auth.as_str()),StatusCode::METHOD_NOT_ALLOWED),
            ("GET","/v1/provider/execute",Some(auth.as_str()),StatusCode::NOT_FOUND),
        ] {
            let mut req=Request::builder().method(method).uri(path);
            if let Some(v)=bearer { req=req.header(header::AUTHORIZATION,v); }
            let response=router.clone().oneshot(req.body(Body::empty()).unwrap()).await.unwrap();
            assert_eq!(response.status(),expected);
            if path=="/v1/status" && expected==StatusCode::OK {
                let body=axum::body::to_bytes(response.into_body(),4096).await.unwrap();
                let value:serde_json::Value=serde_json::from_slice(&body).unwrap();
                assert_eq!(value["storageMode"],"stateless");
                assert_eq!(value["persistentReady"],false);
                assert_eq!(value["providerReady"],false);
                assert_eq!(value["commercialActivation"],false);
                assert!(value.get("bootCount").is_none());
            }
        }
        let req=Request::builder().uri("/v1/status").header(header::AUTHORIZATION,auth.as_str()).header(header::AUTHORIZATION,auth.as_str()).body(Body::empty()).unwrap();
        assert_eq!(router.clone().oneshot(req).await.unwrap().status(),StatusCode::UNAUTHORIZED);
        let req=Request::builder().uri("/healthz").header(header::CONTENT_LENGTH,"1").body(Body::from("x")).unwrap();
        assert_eq!(router.oneshot(req).await.unwrap().status(),StatusCode::BAD_REQUEST);
    }
}
