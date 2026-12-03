#!/usr/bin/env bash
# Existing CI only. No production disk, providers, network or deployment.
set -euo pipefail
image="capital-ai-hybrid-rusti:$GITHUB_SHA"
state="$(mktemp -d "$RUNNER_TEMP/rusti-hybrid.XXXXXXXX")"
name="rusti-hybrid-$GITHUB_RUN_ID"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; sudo rm -rf -- "$state"' EXIT
mkdir -p "$state"/{checkpoints,inbox,approvals}
printf '%s\n' '{"schema":"CAPITAL_AI_OFFLINE_RESEARCH@1","task_id":"ssr05-ci-job","domain":"PLATFORM","query":"LangGraph checkpoint"}' > "$state/inbox/task.json"
chmod 0700 "$state" "$state"/{checkpoints,inbox,approvals}
chmod 0600 "$state/inbox/task.json"
sudo chown -R 10001:10001 "$state"
limits=(--network none --read-only --cap-drop ALL --security-opt no-new-privileges --memory 512m --cpus 0.5 --pids-limit 64 --user 10001:10001)
mount=(--mount "type=bind,src=$state,dst=/var/lib/capital-ai-agent")
token="$(printf 'ab%.0s' {1..32})" # public synthetic credential only
# Real pinned Python/SQLite/graph recovery under the same resource limits.
docker run --rm "${limits[@]}" --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --entrypoint python3 "$image" /app/scripts/growth-agent/test_rusti_queue_recovery.py
# Read-only diagnostic query; no external network or output of task data.
counts() {
  docker exec "$name" python3 -c 'import sqlite3;from pathlib import Path;p=Path("/var/lib/capital-ai-agent/rusti-jobs.sqlite3");print("ABSENT" if not p.exists() else sqlite3.connect("file:"+str(p)+"?mode=ro",uri=True).execute("SELECT state||\":\"||attempts FROM rusti_job_v1").fetchone()[0])'
}
health() {
  docker exec "$name" python3 -c 'import urllib.request,json;assert json.load(urllib.request.urlopen("http://127.0.0.1:8080/healthz",timeout=3))["ok"] is True' >/dev/null 2>&1
}
start() {
  docker run -d --name "$name" "${limits[@]}" "${mount[@]}" -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token" "$@" "$image" >/dev/null
  for _ in {1..30}; do if health; then return; fi; sleep 1; done
  return 1
}
stop() {
  docker stop --time 10 "$name" >/dev/null
  test "$(docker inspect --format '{{.State.OOMKilled}}:{{.State.ExitCode}}' "$name")" = false:0
  docker rm "$name" >/dev/null
}
# Default disabled: server can start, but the queue must not be created.
start
sleep 2
test "$(counts)" = ABSENT
stop
start -e CAPITAL_AI_RUSTI_QUEUE_ENABLED=true -e CAPITAL_AI_OFFLINE_WORKER_ENABLED=true
for _ in {1..90}; do
  if [[ "$(counts 2>/dev/null || true)" = DONE:1 ]]; then break; fi
  sleep 1
done
test "$(counts)" = DONE:1
# Verify authenticated status binds the exact CI checkout and stays offline.
docker exec "$name" python3 -c 'import urllib.request,json,sys; r=urllib.request.Request("http://127.0.0.1:8080/v1/status",headers={"Authorization":"Bearer "+sys.argv[1]}); s=json.load(urllib.request.urlopen(r,timeout=3)); assert s["providerReady"] is False and s["buildSourceSha"]==sys.argv[2]' "$token" "$GITHUB_SHA"
docker exec "$name" python3 -c 'from pathlib import Path; import json; p=Path("/sys/fs/cgroup"); memory=int((p/"memory.max").read_text()); peak=int((p/"memory.peak").read_text()); quota,period=map(int,(p/"cpu.max").read_text().split()); assert 0<peak<=memory==536870912 and quota*2==period; print(json.dumps({"memoryPeakBytes":peak,"memoryLimitBytes":memory,"cpuQuota":quota,"cpuPeriod":period}))'
docker stats --no-stream --format '{{json .}}' "$name"
stop
start -e CAPITAL_AI_RUSTI_QUEUE_ENABLED=true -e CAPITAL_AI_OFFLINE_WORKER_ENABLED=true
sleep 17
test "$(counts)" = DONE:1
stop
echo 'SSR05_HYBRID_PROCESS_RESTART_PASS'
