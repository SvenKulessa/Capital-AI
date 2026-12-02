//! Offline-only HTTP readiness and checkpoint candidate. No provider execution.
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
async fn run() -> Result<()> {
    if env::var("RUSTI_HTTP_MODE").as_deref() != Ok("offline") {
        return Err("HTTP_MODE_NOT_ADMITTED".into());
    }
    baked_source_sha().ok_or("BUILD_SOURCE_SHA_NOT_PROVEN")?;
    let token_hash=hash_token(&env::var("RUSTI_HTTP_TOKEN")?).ok_or("AUTH_CONFIG_INVALID")?;
    let port: u16 = env::var("PORT")?.parse()?;
    if port == 0 { return Err("PORT_INVALID".into()); }
    let listener=tokio::net::TcpListener::bind(("0.0.0.0",port)).await?;
    let db=mounted_store()?;
    let app=App{db:Arc::new(Mutex::new(db)),token_hash,requests:Arc::new(AtomicU64::new(0)),denied:Arc::new(AtomicU64::new(0))};
    eprintln!("{}", serde_json::json!({"schema":"CAPITAL_AI_RUSTI_EVENT@1","event":"offline_http_ready","providerReady":false}));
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
                let (stream, _) = accepted?;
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
    tasks.shutdown().await;
    Ok(())
}
#[tokio::main(worker_threads = 2)]
async fn main() -> std::process::ExitCode {
    match run().await {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(_) => { eprintln!("RUSTI_HTTP_STARTUP_BLOCKED"); std::process::ExitCode::FAILURE }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;
    use std::os::unix::fs::{symlink, PermissionsExt};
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
