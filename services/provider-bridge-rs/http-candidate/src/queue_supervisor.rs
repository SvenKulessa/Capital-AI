//! Opt-in, single child supervision within the existing Tokio HTTP process.
//! No new listener, network route, dependency, or provider credentials.
use std::{process::{Child, Command, Stdio}, time::Duration};
use tokio::time::{sleep, Instant};

const CHILD_DEADLINE: Duration = Duration::from_secs(240);
const POLL: Duration = Duration::from_millis(100);
const TICK_PAUSE: Duration = Duration::from_secs(15);

// Cancellation and unexpected task drop must not leave a child executing.
struct ChildGuard(Child);
impl Drop for ChildGuard {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

fn command(source_sha: &str) -> Command {
    let mut cmd = Command::new("python3");
    cmd.arg("/app/scripts/growth-agent/rusti_queue_tick.py")
        .current_dir("/app")
        .env_clear()
        .env("PATH", "/usr/local/bin:/usr/bin:/bin")
        .env("HOME", "/nonexistent")
        .env("PYTHONPATH", "/opt/worker-packages")
        .env("PYTHONDONTWRITEBYTECODE", "1")
        .env("PYTHONUNBUFFERED", "1")
        .env("LANGSMITH_TRACING", "false")
        .env("LANGCHAIN_TRACING_V2", "false")
        .env("LANGGRAPH_STRICT_MSGPACK", "true")
        .env("OTEL_SDK_DISABLED", "true")
        .env("CAPITAL_AI_OFFLINE_WORKER_ENABLED", "true")
        .env("CAPITAL_AI_RUSTI_QUEUE_ENABLED", "true")
        .env("RUSTI_QUEUE_SOURCE_SHA", source_sha)
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    cmd
}

pub async fn supervise(source_sha: &'static str) {
    let mut unexpected_exits = 0u8;
    loop {
        let Ok(child) = command(source_sha).spawn() else { return; };
        let mut child = ChildGuard(child);
        let deadline = Instant::now() + CHILD_DEADLINE;
        loop {
            match child.0.try_wait() {
                Ok(Some(status)) => {
                    if status.success() {
                        unexpected_exits = 0;
                    } else if matches!(status.code(), Some(2 | 3 | 4)) {
                        // Explicit gate/config/storage failure: do not retry.
                        return;
                    } else {
                        unexpected_exits += 1;
                        if unexpected_exits > 2 { return; }
                    }
                    break;
                }
                Ok(None) if Instant::now() < deadline => sleep(POLL).await,
                // Timeout kills and reaps the child before a further tick. SQLite
                // recovers the old lease on expiry, not by guessing completion.
                Ok(None) => {
                    unexpected_exits += 1;
                    if unexpected_exits > 2 { return; }
                    break;
                },
                Err(_) => return,
            }
        }
        drop(child);
        sleep(TICK_PAUSE).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn child_environment_is_explicit() {
        let c = command("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
        let keys: Vec<_> = c.get_envs().filter_map(|(k, v)| v.map(|_| k.to_string_lossy().into_owned())).collect();
        assert!(keys.contains(&"RUSTI_QUEUE_SOURCE_SHA".to_string()));
        assert!(!keys.iter().any(|k| k.contains("TOKEN") || k.contains("KEY") || k.starts_with("NATS_")));
        assert!(CHILD_DEADLINE < Duration::from_secs(300));
    }
}
