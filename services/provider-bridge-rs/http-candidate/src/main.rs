//! Offline-only HTTP readiness and checkpoint candidate. No provider execution.
#[cfg(feature = "hybrid-queue")]
mod queue_supervisor;
use axum::{Json, Router, extract::State, http::{HeaderMap, StatusCode, header}, response::{IntoResponse, Response}, routing::get};
use rusqlite::{Connection, OpenFlags, TransactionBehavior};
use hyper_util::{rt::{TokioIo, TokioTimer}, service::TowerToHyperService};
use tokio::{sync::Semaphore, task::JoinSet, time::{Instant, timeout}};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use std::{env, fs, io, path::Path, sync::{Arc, Mutex, atomic::{AtomicU64, Ordering}}, time::Duration};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};

const MOUNT: &str = "/var/lib/capital-ai-agent";
const PRIVATE_DIR: &str = "/var/lib/capital-ai-agent/rusti-http";
const UID: u32 = 10001;
const MAX_CONNECTIONS: usize = 32;
const MAX_ACCEPTS_PER_SECOND: u32 = 64;
const MAX_DB_BYTES: u64 = 16 * 1024 * 1024;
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
type Error = Box<dyn std::error::Error + Send + Sync>;
type Result<T> = std::result::Result<T, Error>;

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
fn store_failure(error: &Error) -> StartupFailure {
    let code = match error.to_string().as_str() {
        "PRIVATE_DIRECTORY_NOT_ADMITTED" => "PRIVATE_DIRECTORY_NOT_ADMITTED",
        "PRIVATE_DATABASE_NOT_ADMITTED" => "PRIVATE_DATABASE_NOT_ADMITTED",
        "DATABASE_INTEGRITY_FAILED" => "DATABASE_INTEGRITY_FAILED",
        "BOOT_COUNTER_LIMIT" => "BOOT_COUNTER_LIMIT",
        "PERSISTENT_MOUNT_NOT_PROVEN" => "PERSISTENT_MOUNT_NOT_PROVEN",
        "PERSISTENT_MOUNT_ANCESTRY_DENIED" => "PERSISTENT_MOUNT_ANCESTRY_DENIED",
        "PERSISTENT_MOUNT_PERMISSIONS_DENIED" => "PERSISTENT_MOUNT_PERMISSIONS_DENIED",
        _ => match error.downcast_ref::<io::Error>().map(io::Error::kind) {
            Some(io::ErrorKind::PermissionDenied) => "STORE_PERMISSION_DENIED",
            Some(io::ErrorKind::NotFound) => "STORE_PATH_MISSING",
            _ => "STORE_OPEN_FAILED",
        },
    };
    StartupFailure::new("persistent_store", code)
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
    db: Arc<Mutex<Connection>>,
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

fn open_store(dir: &Path, uid: u32) -> Result<Connection> {
    let meta = fs::symlink_metadata(dir)?;
    if !meta.is_dir() || meta.uid() != uid || meta.mode() & 0o777 != 0o700 {
        return Err("PRIVATE_DIRECTORY_NOT_ADMITTED".into());
    }
    let path = dir.join("readiness.sqlite3");
    match fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(&path) {
        Ok(file) => file.sync_all()?,
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => (),
        Err(e) => return Err(e.into()),
    }
    let meta = fs::symlink_metadata(&path)?;
    if !meta.is_file() || meta.uid() != uid || meta.mode() & 0o777 != 0o600 || meta.nlink() != 1 || meta.len() > MAX_DB_BYTES {
        return Err("PRIVATE_DATABASE_NOT_ADMITTED".into());
    }
    let mut db = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW)?;
    db.busy_timeout(Duration::from_millis(250))?;
    db.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA max_page_count=1024;")?;
    let check: String = db.query_row("PRAGMA quick_check", [], |r| r.get(0))?;
    if check != "ok" { return Err("DATABASE_INTEGRITY_FAILED".into()); }
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    tx.execute_batch("CREATE TABLE IF NOT EXISTS readiness_v1(id INTEGER PRIMARY KEY CHECK(id=1), boots INTEGER NOT NULL CHECK(boots>0)) STRICT;")?;
    let changed = tx.execute("INSERT INTO readiness_v1(id,boots) VALUES(1,1) ON CONFLICT(id) DO UPDATE SET boots=boots+1 WHERE boots<9223372036854775807", [])?;
    if changed != 1 { return Err("BOOT_COUNTER_LIMIT".into()); }
    tx.commit()?;
    Ok(db)
}

fn baked_source_sha() -> Option<&'static str> {
    option_env!("RUSTI_BUILD_SOURCE_SHA")
        .filter(|s| s.len() == 40 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)))
}

fn mounted_store() -> Result<Connection> {
    let mounts = fs::read_to_string("/proc/self/mountinfo")?;
    if !mounts.lines().any(|line| line.split_whitespace().nth(4) == Some(MOUNT)) ||
        fs::symlink_metadata(MOUNT)?.file_type().is_symlink() {
        return Err("PERSISTENT_MOUNT_NOT_PROVEN".into());
    }
    for ancestor in Path::new(MOUNT).ancestors() {
        if fs::symlink_metadata(ancestor)?.file_type().is_symlink() {
            return Err("PERSISTENT_MOUNT_ANCESTRY_DENIED".into());
        }
    }
    let root = fs::symlink_metadata(MOUNT)?;
    if !root.is_dir() || root.uid() != UID || root.mode() & 0o777 != 0o700 {
        return Err("PERSISTENT_MOUNT_PERMISSIONS_DENIED".into());
    }
    let dir = Path::new(PRIVATE_DIR);
    match fs::DirBuilder::new().mode(0o700).create(dir) {
        Ok(()) => (),
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => (),
        Err(e) => return Err(e.into()),
    }
    open_store(dir, UID)
}

fn boot_count(app: &App) -> Option<i64> {
    let db = app.db.try_lock().ok()?;
    db.query_row("SELECT boots FROM readiness_v1 WHERE id=1", [], |r| r.get(0)).ok()
}
fn json(status: StatusCode, body: serde_json::Value) -> Response {
    (status, [(header::CACHE_CONTROL, "no-store"), (header::X_CONTENT_TYPE_OPTIONS, "nosniff")], Json(body)).into_response()
}

async fn health(State(app): State<App>, headers: HeaderMap) -> Response {
    if has_body(&headers) { return json(StatusCode::BAD_REQUEST, serde_json::json!({"ok":false})); }
    let ready = boot_count(&app).is_some_and(|n| n > 0);
    json(if ready {StatusCode::OK} else {StatusCode::SERVICE_UNAVAILABLE},
      serde_json::json!({"ok":ready,"providerReady":false}))
}
async fn status(State(app): State<App>, headers: HeaderMap) -> Response {
    app.requests.fetch_add(1, Ordering::Relaxed);
    if has_body(&headers) { return json(StatusCode::BAD_REQUEST, serde_json::json!({"ok":false})); }
    if !authorized(&headers, &app.token_hash) {
        app.denied.fetch_add(1, Ordering::Relaxed);
        return json(StatusCode::UNAUTHORIZED, serde_json::json!({"ok":false}));
    }
    let Some(boots) = boot_count(&app) else {
        return json(StatusCode::SERVICE_UNAVAILABLE, serde_json::json!({"ok":false}));
    };
    json(StatusCode::OK, serde_json::json!({
        "schema":"CAPITAL_AI_RUSTI_HTTP_STATUS@1","mode":"offline",
        "bootCount":boots,"sqliteVersion":rusqlite::version(),"statusRequests":app.requests.load(Ordering::Relaxed),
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
    let queue_enabled = match env::var("CAPITAL_AI_RUSTI_QUEUE_ENABLED") {
        Ok(value) if value == "true" => true,
        Ok(value) if value == "false" => false,
        Err(env::VarError::NotPresent) => false,
        _ => return Err(StartupFailure::new("queue", "QUEUE_MODE_INVALID")),
    };
    if queue_enabled && !cfg!(feature = "hybrid-queue") {
        return Err(StartupFailure::new("queue", "QUEUE_NOT_BUILT"));
    }
    if queue_enabled && (env::var("CAPITAL_AI_OFFLINE_WORKER_ENABLED").ok().as_deref() != Some("true") ||
        env::vars_os().any(|(key, value)| key.to_string_lossy().starts_with("NATS_") && !value.is_empty()) ||
        env::var_os("CAI_CONTROLLER_ENABLED").is_some_and(|v| v != "false")) {
        return Err(StartupFailure::new("queue", "OFFLINE_QUEUE_NOT_ADMITTED"));
    }
    // A TCP health probe must not succeed before persistent-store admission.
    let db=mounted_store().map_err(|error| store_failure(&error))?;
    let listener=tokio::net::TcpListener::bind(("0.0.0.0",port)).await
        .map_err(|_| StartupFailure::new("listener", "PORT_BIND_FAILED"))?;
    let app=App{db:Arc::new(Mutex::new(db)),token_hash,requests:Arc::new(AtomicU64::new(0)),denied:Arc::new(AtomicU64::new(0))};
    eprintln!("{}", serde_json::json!({"schema":"CAPITAL_AI_RUSTI_EVENT@1","event":"offline_http_ready",
        "port":port,"persistentStoreReady":true,"buildSourceSha":baked_source_sha(),"providerReady":false}));
    let service = router(app);
    let limit = Arc::new(Semaphore::new(MAX_CONNECTIONS));
    let mut tasks = JoinSet::new();
    let mut queue_worker: JoinSet<()> = JoinSet::new();
    #[cfg(feature = "hybrid-queue")]
    if queue_enabled {
        let source = baked_source_sha().ok_or_else(|| StartupFailure::new("queue", "SOURCE_SHA_MISSING"))?;
        queue_worker.spawn(queue_supervisor::supervise(source));
    }
    let stop = shutdown();
    tokio::pin!(stop);
    let mut admission = AdmissionWindow::new(Instant::now());
    loop {
        tokio::select! {
            _ = &mut stop => break,
            _ = queue_worker.join_next(), if !queue_worker.is_empty() => {
                return Err(StartupFailure::new("queue", "QUEUE_SUPERVISOR_STOPPED"));
            }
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
    // All HTTP operations are read-only; no transaction remains on shutdown.
    queue_worker.shutdown().await;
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
    use std::os::unix::fs::{symlink, PermissionsExt};
    #[test]
    fn startup_configuration_is_fail_closed_and_redacted() {
        let token = "ab".repeat(32);
        let sha = "d".repeat(40);
        for (mode, source, auth, port, expected) in [
            (None, Some(sha.as_str()), Some(token.as_str()), Some("8080"), "HTTP_MODE_NOT_ADMITTED"),
            (Some("online"), Some(sha.as_str()), Some(token.as_str()), Some("8080"), "HTTP_MODE_NOT_ADMITTED"),
            (Some("offline"), None, Some(token.as_str()), Some("8080"), "BUILD_SOURCE_SHA_NOT_PROVEN"),
            (Some("offline"), Some(sha.as_str()), None, Some("8080"), "AUTH_CONFIG_MISSING"),
            (Some("offline"), Some(sha.as_str()), Some("private-secret-do-not-log"), Some("8080"), "AUTH_CONFIG_INVALID"),
            (Some("offline"), Some(sha.as_str()), Some(token.as_str()), None, "PORT_MISSING"),
            (Some("offline"), Some(sha.as_str()), Some(token.as_str()), Some("0"), "PORT_INVALID"),
            (Some("offline"), Some(sha.as_str()), Some(token.as_str()), Some("65536"), "PORT_INVALID"),
            (Some("offline"), Some(sha.as_str()), Some(token.as_str()), Some("secret-port"), "PORT_INVALID"),
        ] {
            let failure = runtime_config(mode, source, auth, port).err().unwrap();
            assert_eq!(failure.code, expected);
            let event = failure.event().to_string();
            assert!(!event.contains(&token));
            assert!(!event.contains("private-secret"));
            assert!(!event.contains("secret-port"));
        }
        for port in ["8080", "10000"] {
            let config = runtime_config(Some("offline"), Some(&sha), Some(&token), Some(port)).unwrap();
            assert_eq!(config.port.to_string(), port);
            assert_eq!(config.token_hash, hash_token(&token).unwrap());
        }
    }
    #[test]
    fn store_diagnostics_never_emit_raw_errors() {
        for code in ["PERSISTENT_MOUNT_NOT_PROVEN", "PERSISTENT_MOUNT_ANCESTRY_DENIED",
            "PERSISTENT_MOUNT_PERMISSIONS_DENIED", "PRIVATE_DIRECTORY_NOT_ADMITTED",
            "PRIVATE_DATABASE_NOT_ADMITTED", "DATABASE_INTEGRITY_FAILED", "BOOT_COUNTER_LIMIT"] {
            let error: Error = code.into();
            assert_eq!(store_failure(&error), StartupFailure::new("persistent_store", code));
        }
        for (kind, code) in [(io::ErrorKind::PermissionDenied, "STORE_PERMISSION_DENIED"),
            (io::ErrorKind::NotFound, "STORE_PATH_MISSING"), (io::ErrorKind::Other, "STORE_OPEN_FAILED")] {
            let error: Error = io::Error::new(kind, "private-path-and-token").into();
            let failure = store_failure(&error);
            assert_eq!(failure.code, code);
            assert!(!failure.event().to_string().contains("private-path-and-token"));
        }
        let error: Error = "private-path-and-token".into();
        assert_eq!(store_failure(&error).code, "STORE_OPEN_FAILED");
    }
    #[test]
    fn connection_admission_is_bounded() {
        let now=Instant::now();
        let mut window=AdmissionWindow::new(now);
        for _ in 0..MAX_ACCEPTS_PER_SECOND { assert!(window.admit(now)); }
        assert!(!window.admit(now));
        assert!(window.admit(now+Duration::from_secs(1)));
    }
    #[test]
    fn unsafe_or_corrupt_store_is_rejected() {
        let dir=std::env::temp_dir().join(format!("rusti-negative-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        fs::DirBuilder::new().mode(0o700).create(&dir).unwrap();
        let uid=fs::metadata(&dir).unwrap().uid();
        let path=dir.join("readiness.sqlite3");
        fs::set_permissions(&dir,fs::Permissions::from_mode(0o755)).unwrap();
        assert!(open_store(&dir,uid).is_err());
        fs::set_permissions(&dir,fs::Permissions::from_mode(0o700)).unwrap();
        let other=dir.join("other");
        fs::write(&other,b"not sqlite").unwrap();
        fs::set_permissions(&other,fs::Permissions::from_mode(0o600)).unwrap();
        symlink(&other,&path).unwrap();
        assert!(open_store(&dir,uid).is_err());
        fs::remove_file(&path).unwrap();
        fs::hard_link(&other,&path).unwrap();
        assert!(open_store(&dir,uid).is_err());
        fs::remove_file(&path).unwrap();
        fs::rename(&other,&path).unwrap();
        assert!(open_store(&dir,uid).is_err());
        fs::remove_dir_all(dir).unwrap();
    }
    #[tokio::test]
    async fn offline_http_and_restart() {
        let dir=std::env::temp_dir().join(format!("rusti-http-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        fs::DirBuilder::new().mode(0o700).create(&dir).unwrap();
        let uid=fs::metadata(&dir).unwrap().uid();
        let db=open_store(&dir,uid).unwrap(); drop(db);
        let db=open_store(&dir,uid).unwrap();
        let token="a".repeat(64);
        let app=App{db:Arc::new(Mutex::new(db)),token_hash:hash_token(&token).unwrap(),requests:Arc::new(AtomicU64::new(0)),denied:Arc::new(AtomicU64::new(0))};
        assert_eq!(boot_count(&app),Some(2));
        let router=router(app.clone());
        for (path, auth, expected) in [
            ("/healthz",None,StatusCode::OK),
            ("/v1/status",None,StatusCode::UNAUTHORIZED),
            ("/v1/status",Some(format!("Bearer {}","b".repeat(64))),StatusCode::UNAUTHORIZED),
            ("/v1/status",Some(format!("Bearer {token}")),StatusCode::OK),
            ("/v1/provider/execute",Some(format!("Bearer {token}")),StatusCode::NOT_FOUND),
        ] {
            let mut req=Request::builder().uri(path);
            if let Some(v)=auth { req=req.header(header::AUTHORIZATION,v); }
            let response=router.clone().oneshot(req.body(Body::empty()).unwrap()).await.unwrap();
            assert_eq!(response.status(),expected);
            if path=="/v1/status" && expected==StatusCode::OK {
                let body=axum::body::to_bytes(response.into_body(),4096).await.unwrap();
                let value:serde_json::Value=serde_json::from_slice(&body).unwrap();
                assert_eq!(value["bootCount"],2);
                assert_eq!(value["providerReady"],false);
                assert_eq!(value["commercialActivation"],false);
            }
        }
        let response=router.clone().oneshot(Request::builder().method("POST").uri("/v1/status").body(Body::empty()).unwrap()).await.unwrap();
        assert_eq!(response.status(),StatusCode::METHOD_NOT_ALLOWED);
        let body_response=router.clone().oneshot(Request::builder().uri("/healthz").header(header::CONTENT_LENGTH,"1").body(Body::from("x")).unwrap()).await.unwrap();
        assert_eq!(body_response.status(),StatusCode::BAD_REQUEST);
        let response=router.oneshot(Request::builder().uri("/v1/status").header(header::AUTHORIZATION,format!("Bearer {token}")).header(header::AUTHORIZATION,format!("Bearer {token}")).body(Body::empty()).unwrap()).await.unwrap();
        assert_eq!(response.status(),StatusCode::UNAUTHORIZED);
        drop(app);
        fs::remove_dir_all(dir).unwrap();
    }
}
