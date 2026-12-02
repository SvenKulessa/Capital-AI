#!/usr/bin/env bash
set -euo pipefail
# Synthetic CI only. Never use a production mount or bearer token.
image="capital-ai-rusti-http:$GITHUB_SHA"
name="rusti-http-$GITHUB_RUN_ID"
dir="$(mktemp -d)"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; sudo rm -rf -- "$dir"' EXIT
mkdir -p rusti-http-evidence
docker build --build-arg RUSTI_SOURCE_SHA="$GITHUB_SHA" --file deploy/Dockerfile.rusti-http.candidate --tag "$image" .
test "$(docker image inspect --format '{{.Config.User}}' "$image")" = 10001:10001
token="$(printf 'ab%.0s' {1..32})"
# Render-managed shell prerequisites: no SSH server, private home, root-owned code.
docker run --rm --network none --read-only --entrypoint /bin/sh "$image" -ec '
  test "$(id -u):$(id -g)" = 10001:10001
  test "$HOME" = /home/rusti
  test "$(stat -c "%u:%g:%a" "$HOME/.ssh")" = 10001:10001:700
  test "$(stat -c "%u:%g:%a" /usr/local/bin/capital-ai-rusti-http)" = 0:0:555
  test ! -w /usr/local/bin/rusti-http-entrypoint
  test ! -u "$(command -v su-exec)"
  if command -v sshd >/dev/null 2>&1; then exit 1; fi
'
# Use only a synthetic empty bind mount. The default image remains non-root.
recovery="$dir/recovery"
mkdir "$recovery"
sudo chown 0:0 "$recovery"
sudo chmod 0755 "$recovery"
expect_init_failure() {
  local expected="$1"
  shift
  local receipt="rusti-http-evidence/init-$expected.json"
  if docker run --rm --network none --read-only "$@" "$image" >"$receipt" 2>&1; then return 1; fi
  python3 - "$receipt" "$expected" <<'PY'
import json, sys
with open(sys.argv[1]) as source: event=json.load(source)
assert event == {"schema":"CAPITAL_AI_RUSTI_MAINTENANCE@1","event":"storage_init_blocked","code":sys.argv[2],"providerReady":False}
PY
}
expect_init_failure INIT_NOT_AUTHORIZED --user 0:0
expect_init_failure EXACT_MOUNT_NOT_PROVEN --user 0:0 -e RUSTI_STORAGE_INIT=repair-empty-mount-v1
expect_init_failure UNPRIVILEGED_INIT_NOT_ALLOWED -e RUSTI_STORAGE_INIT=repair-empty-mount-v1
sudo touch "$recovery/sentinel"
expect_init_failure NONEMPTY_MOUNT_REQUIRES_REVIEW --user 0:0 -e RUSTI_STORAGE_INIT=repair-empty-mount-v1 --mount "type=bind,src=$recovery,dst=/var/lib/capital-ai-agent"
test "$(sudo stat -c '%u:%g:%a' "$recovery")" = 0:0:755
test -f "$recovery/sentinel"
sudo rm "$recovery/sentinel"
expect_init_failure INIT_AUTH_CONFIG_INVALID --user 0:0 -e RUSTI_STORAGE_INIT=repair-empty-mount-v1 -e PORT=8080 --mount "type=bind,src=$recovery,dst=/var/lib/capital-ai-agent"
expect_init_failure INIT_AUTH_CONFIG_INVALID --user 0:0 -e RUSTI_STORAGE_INIT=repair-empty-mount-v1 -e RUSTI_HTTP_TOKEN=bad-synthetic-token -e PORT=8080 --mount "type=bind,src=$recovery,dst=/var/lib/capital-ai-agent"
expect_init_failure INIT_PORT_INVALID --user 0:0 -e RUSTI_STORAGE_INIT=repair-empty-mount-v1 -e RUSTI_HTTP_TOKEN="$token" -e PORT=65536 --mount "type=bind,src=$recovery,dst=/var/lib/capital-ai-agent"
test "$(sudo stat -c '%u:%g:%a' "$recovery")" = 0:0:755
docker run -d --name "$name" --user 0:0 --network none --read-only --cap-drop ALL --cap-add CHOWN --cap-add SETUID --cap-add SETGID --security-opt no-new-privileges --memory 512m --cpus 0.5 --pids-limit 64 --mount "type=bind,src=$recovery,dst=/var/lib/capital-ai-agent" -e RUSTI_STORAGE_INIT=repair-empty-mount-v1 -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token" "$image" >/dev/null
for attempt in $(seq 1 30); do
  if docker logs "$name" 2>&1 | grep -q '"event":"offline_http_ready"'; then break; fi
  sleep 1
done
docker logs "$name" >rusti-http-evidence/storage-init.jsonl 2>&1
python3 - <<'PY'
import json
with open("rusti-http-evidence/storage-init.jsonl") as source: events=[json.loads(line) for line in source]
assert len(events)==2
assert events[0]=={"schema":"CAPITAL_AI_RUSTI_MAINTENANCE@1","event":"storage_init_admitted","previous":"0:0:755","uid":10001,"gid":10001,"mode":"0700","providerReady":False}
assert events[1]["event"]=="offline_http_ready" and events[1]["persistentStoreReady"] is True
PY
docker exec --user 10001:10001 "$name" cat /proc/1/status | awk '
  /^Uid:/ { uid=($2==10001 && $3==10001 && $4==10001 && $5==10001) }
  /^Gid:/ { gid=($2==10001 && $3==10001 && $4==10001 && $5==10001) }
  /^CapEff:/ { cap=($2=="0000000000000000") }
  /^CapPrm:/ { prm=($2=="0000000000000000") }
  /^NoNewPrivs:/ { nnp=($2==1) }
  END { exit !(uid && gid && cap && prm && nnp) }'
test "$(sudo stat -c '%u:%g:%a' "$recovery")" = 10001:10001:700
docker stop --time 5 "$name" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$name")" = 0
docker rm "$name" >/dev/null
sudo rm -rf -- "$recovery"
echo RUSTI_SYNTHETIC_STORAGE_INIT_AND_PRIVILEGE_DROP_PASS
# Missing mount, missing auth, and wrong mount ownership fail closed.
expect_startup_failure() {
  local expected="$1"
  shift
  local receipt="rusti-http-evidence/startup-$expected.json"
  if docker run --rm --network none --read-only "$@" "$image" >"$receipt" 2>&1; then return 1; fi
  python3 - "$receipt" "$expected" <<'PY'
import json, sys
with open(sys.argv[1]) as source: event=json.load(source)
assert set(event)=={"schema","event","stage","code","providerReady"}
assert event["schema"]=="CAPITAL_AI_RUSTI_EVENT@1"
assert event["event"]=="startup_blocked" and event["code"]==sys.argv[2]
assert event["providerReady"] is False
assert "ab"*32 not in json.dumps(event)
PY
}
expect_startup_failure PERSISTENT_MOUNT_NOT_PROVEN -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token"
expect_startup_failure HTTP_MODE_NOT_ADMITTED -e RUSTI_HTTP_MODE=online -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token"
expect_startup_failure AUTH_CONFIG_INVALID -e PORT=8080 -e RUSTI_HTTP_TOKEN=invalid-synthetic-token
expect_startup_failure PORT_INVALID -e PORT=0 -e RUSTI_HTTP_TOKEN="$token"
chmod 0755 "$dir"
expect_startup_failure AUTH_CONFIG_MISSING --mount "type=bind,src=$dir,dst=/var/lib/capital-ai-agent" -e PORT=8080
expect_startup_failure PERSISTENT_MOUNT_PERMISSIONS_DENIED --mount "type=bind,src=$dir,dst=/var/lib/capital-ai-agent" -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token"
sudo chown 10001:10001 "$dir"
sudo chmod 0700 "$dir"
start() {
  docker run -d --name "$name" --read-only --cap-drop ALL --security-opt no-new-privileges --memory 512m --cpus 0.5 --pids-limit 64 \
    --mount "type=bind,src=$dir,dst=/var/lib/capital-ai-agent" -p 127.0.0.1::8080 -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token" \
    -e NATS_URL=nats://unreachable.invalid:4222 "$image" >/dev/null
  port="$(docker port "$name" 8080/tcp | awk -F: 'NR==1{print $NF}')"
  export RUSTI_TEST_PORT="$port" RUSTI_TEST_TOKEN="$token"
  for attempt in $(seq 1 30); do
    if curl -fsS --max-time 1 "http://127.0.0.1:$port/healthz" >/dev/null; then return; fi
    sleep 1
  done
  docker logs "$name" >&2
  return 1
}
start
docker logs "$name" 2>&1 | python3 -c 'import json,sys; e=json.load(sys.stdin); assert e["event"]=="offline_http_ready" and e["port"]==8080 and e["persistentStoreReady"] is True'
python3 - <<'PY' | tee rusti-http-evidence/first-start.json
import json, os, socket, urllib.request, urllib.error
port=int(os.environ["RUSTI_TEST_PORT"]); token=os.environ["RUSTI_TEST_TOKEN"]
base=f"http://127.0.0.1:{port}"
def req(path, auth=None, method="GET", data=None):
    headers={} if auth is None else {"Authorization":"Bearer "+auth}
    try:
        with urllib.request.urlopen(urllib.request.Request(base+path,headers=headers,method=method,data=data),timeout=6) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as exc:
        return exc.code, {}
assert req("/healthz")[0]==200
assert req("/v1/status")[0]==401
assert req("/v1/status","b"*64)[0]==401
assert req("/v1/status",token,"POST")[0]==405
assert req("/healthz",data=b"x")[0]==400
assert req("/v1/provider/execute",token)[0]==404
code, body=req("/v1/status",token)
assert code==200 and body["bootCount"]==1 and body["providerReady"] is False
assert body["commercialActivation"] is False
assert body["buildSourceSha"] == os.environ["GITHUB_SHA"]
assert body["sourceEvidence"] == "BUILD_ARG_UNATTESTED"
assert body["signedRuntimeIdentity"] == "NOT_PROVEN"
with socket.create_connection(("127.0.0.1",port),timeout=6) as s:
    s.sendall(b"GET /healthz HTTP/1.1\r\nHost: localhost\r\nX-Large: "+b"x"*16000+b"\r\n\r\n")
    try: data=s.recv(1024)
    except ConnectionResetError: data=b""
    assert not data or b" 431 " in data or b" 400 " in data, data[:80]
with socket.create_connection(("127.0.0.1",port),timeout=6) as s:
    s.sendall(b"GET /healthz HTTP/1.1\r\nHost: ")
    try: data=s.recv(1024)
    except ConnectionResetError: data=b""
    assert not data or b" 408 " in data, data[:80]
print(json.dumps(body,sort_keys=True))
PY
docker stats --no-stream --format '{{json .}}' "$name" > rusti-http-evidence/resources.json
test "$(docker inspect --format '{{.State.OOMKilled}}' "$name")" = false
docker stop --time 5 "$name" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$name")" = 0
docker rm "$name" >/dev/null
start
python3 - <<'PY' | tee rusti-http-evidence/restart.json
import json, os, urllib.request
port=os.environ["RUSTI_TEST_PORT"]; token=os.environ["RUSTI_TEST_TOKEN"]
req=urllib.request.Request(f"http://127.0.0.1:{port}/v1/status",headers={"Authorization":"Bearer "+token})
with urllib.request.urlopen(req,timeout=6) as response: data=json.loads(response.read())
assert data["bootCount"]==2 and data["providerReady"] is False
assert data["buildSourceSha"] == os.environ["GITHUB_SHA"]
print(json.dumps(data,sort_keys=True))
PY
sudo stat -c '%a %u:%g %n' "$dir/rusti-http" "$dir/rusti-http/readiness.sqlite3" | tee rusti-http-evidence/mount-modes.txt
test "$(sudo stat -c '%a:%u' "$dir/rusti-http")" = 700:10001
test "$(sudo stat -c '%a:%u' "$dir/rusti-http/readiness.sqlite3")" = 600:10001
docker stop --time 5 "$name" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$name")" = 0
echo RUSTI_HTTP_SYNTHETIC_RESTART_PASS
