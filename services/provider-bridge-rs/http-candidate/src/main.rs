//! Offline-only HTTP readiness and checkpoint candidate. No provider execution.
use axum::{Json, Router, extract::State, http::{HeaderMap, StatusCode, header}, response::{IntoResponse, Response}, routing::get};
use rusqlite::{Connection, OpenFlags};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use std::{env, fs, io, path::Path, sync::{Arc, Mutex, atomic::{AtomicU64, Ordering}}, time::Duration};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};

const MOUNT: &str = "/var/data";
const PRIVATE_DIR: &str = "/var/data/rusti-http";
const UID: u32 = 65532;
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
    if !meta.is_dir() || meta.uid() != uid || meta.mode() & 0o077 != 0 {
        return Err("PRIVATE_DIRECTORY_NOT_ADMITTED".into());
    }
    let path = dir.join("readiness.sqlite3");
    match fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(&path) {
        Ok(file) => file.sync_all()?,
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => (),
        Err(e) => return Err(e.into()),
    }
    let meta = fs::symlink_metadata(&path)?;
    if !meta.is_file() || meta.uid() != uid || meta.mode() & 0o077 != 0 || meta.nlink() != 1 {
        return Err("PRIVATE_DATABASE_NOT_ADMITTED".into());
    }
    let db = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    db.busy_timeout(Duration::from_millis(250))?;
    db.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;")?;
    let check: String = db.query_row("PRAGMA quick_check", [], |r| r.get(0))?;
    if check != "ok" { return Err("DATABASE_INTEGRITY_FAILED".into()); }
    db.execute_batch("BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS readiness_v1(id INTEGER PRIMARY KEY CHECK(id=1), boots INTEGER NOT NULL CHECK(boots>0));
        INSERT INTO readiness_v1(id,boots) VALUES(1,1) ON CONFLICT(id) DO UPDATE SET boots=boots+1;
        COMMIT;")?;
    Ok(db)
}

fn mounted_store() -> Result<Connection> {
    let mounts = fs::read_to_string("/proc/self/mountinfo")?;
    if !mounts.lines().any(|line| line.split_whitespace().nth(4) == Some(MOUNT)) ||
        fs::symlink_metadata(MOUNT)?.file_type().is_symlink() {
        return Err("PERSISTENT_MOUNT_NOT_PROVEN".into());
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

async fn health(State(app): State<App>) -> Response {
    let ready = boot_count(&app).is_some_and(|n| n > 0);
    json(if ready {StatusCode::OK} else {StatusCode::SERVICE_UNAVAILABLE},
      serde_json::json!({"ok":ready,"providerReady":false}))
}
async fn status(State(app): State<App>, headers: HeaderMap) -> Response {
    app.requests.fetch_add(1, Ordering::Relaxed);
    if !authorized(&headers, &app.token_hash) {
        app.denied.fetch_add(1, Ordering::Relaxed);
        return json(StatusCode::UNAUTHORIZED, serde_json::json!({"ok":false}));
    }
    let Some(boots) = boot_count(&app) else {
        return json(StatusCode::SERVICE_UNAVAILABLE, serde_json::json!({"ok":false}));
    };
    json(StatusCode::OK, serde_json::json!({
        "schema":"CAPITAL_AI_RUSTI_HTTP_STATUS@1","mode":"offline",
        "bootCount":boots,"statusRequests":app.requests.load(Ordering::Relaxed),
        "deniedRequests":app.denied.load(Ordering::Relaxed),"providerReady":false,
        "commercialActivation":false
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
    let token_hash=hash_token(&env::var("RUSTI_HTTP_TOKEN")?).ok_or("AUTH_CONFIG_INVALID")?;
    let db=mounted_store()?;
    let port: u16 = env::var("PORT")?.parse()?;
    if port == 0 { return Err("PORT_INVALID".into()); }
    let listener=tokio::net::TcpListener::bind(("0.0.0.0",port)).await?;
    let app=App{db:Arc::new(Mutex::new(db)),token_hash,requests:Arc::new(AtomicU64::new(0)),denied:Arc::new(AtomicU64::new(0))};
    eprintln!("{}", r#"{"schema":"CAPITAL_AI_RUSTI_EVENT@1","event":"offline_http_ready","providerReady":false}"#);
    axum::serve(listener,router(app)).with_graceful_shutdown(shutdown()).await?;
    Ok(())
}
#[tokio::main]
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
        let response=router.oneshot(Request::builder().uri("/v1/status").header(header::AUTHORIZATION,format!("Bearer {token}")).header(header::AUTHORIZATION,format!("Bearer {token}")).body(Body::empty()).unwrap()).await.unwrap();
        assert_eq!(response.status(),StatusCode::UNAUTHORIZED);
        drop(app);
        fs::remove_dir_all(dir).unwrap();
    }
}
