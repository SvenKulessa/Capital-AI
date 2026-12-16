#!/usr/bin/env bash
# Synthetic candidate only. No publishing, production credentials or mounts.
set -euo pipefail
dir=services/provider-bridge-rs/http-v2
out=rusti-http-evidence/v2
mkdir -p "$out"
git ls-files --error-unmatch "$dir/Cargo.lock"
cargo tree --locked --manifest-path "$dir/Cargo.toml" > "$out/cargo-tree.txt"
! grep -Eq '(^|[[:space:]])(rusqlite|libsqlite3-sys|async-nats|ring) v' "$out/cargo-tree.txt"
# Test, Clippy and compilation run within the Dockerfile's networkless build stage.
cargo audit --file "$dir/Cargo.lock"
(cd "$dir"; cargo deny check advisories licenses bans sources)
git diff --exit-code -- "$dir/Cargo.lock"
bash scripts/test-rusti-v2-handoff.sh
image="capital-ai-rusti-v2:$GITHUB_SHA"
name="rusti-v2-$GITHUB_RUN_ID"
complete=0
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  if [[ "${RUSTI_RETAIN_IMAGE:-0}" != 1 || "$complete" != 1 ]]; then rm -f "$out/image.tar"; fi
}
trap cleanup EXIT
docker build --build-arg RUSTI_SOURCE_SHA="$GITHUB_SHA" -f deploy/Dockerfile.rusti-v2 . -t "$image"
test "$(docker image inspect --format '{{.Config.User}}' "$image")" = 10001:10001
test "$(docker image inspect --format '{{json .Config.Entrypoint}}' "$image")" = '["/usr/local/bin/capital-ai-rusti-v2"]'
token="$(printf 'ab%.0s' {1..32})"
if docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges -e PORT=8080 "$image" > "$out/no-token.json" 2>&1; then exit 1; fi
grep -q AUTH_CONFIG_MISSING "$out/no-token.json"
if docker run --rm --user 0:0 --network none --read-only --cap-drop ALL --security-opt no-new-privileges -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token" "$image" > "$out/root-denied.json" 2>&1; then exit 1; fi
grep -q RUNTIME_IDENTITY_NOT_ADMITTED "$out/root-denied.json"
if docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token" -e RUSTI_STORAGE_INIT=legacy "$image" > "$out/storage-denied.json" 2>&1; then exit 1; fi
grep -q STORAGE_INIT_NOT_ADMITTED "$out/storage-denied.json"
docker run -d --name "$name" --read-only --cap-drop ALL --security-opt no-new-privileges --memory 512m --cpus 0.5 --pids-limit 64 -p 127.0.0.1::8080 -e PORT=8080 -e RUSTI_HTTP_TOKEN="$token" "$image" >/dev/null
test "$(docker inspect --format '{{len .Mounts}}' "$name")" = 0
port="$(docker port "$name" 8080/tcp | awk -F: 'NR==1{print $NF}')"
for attempt in $(seq 1 20); do
  if curl -fsS --max-time 1 "http://127.0.0.1:$port/healthz" > "$out/health.json"; then break; fi
  sleep 1
done
jq -e '.ok == true and .providerReady == false and .persistentReady == false' "$out/health.json"
test "$(curl -sS --max-time 2 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/v1/status")" = 401
curl -fsS --max-time 2 -H "Authorization: Bearer $token" "http://127.0.0.1:$port/v1/status" > "$out/status.json"
jq -e --arg sha "$GITHUB_SHA" '.storageMode=="stateless" and .persistentReady==false and .providerReady==false and .commercialActivation==false and .buildSourceSha==$sha and .signedRuntimeIdentity=="NOT_PROVEN" and (has("bootCount")|not)' "$out/status.json"
docker logs "$name" > "$out/startup.jsonl" 2>&1
grep -q NONROOT_ZERO_CAPS_NNP "$out/startup.jsonl"
docker stop --time 5 "$name" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$name")" = 0
docker save "$image" -o "$out/image.tar"
chmod a+r "$out/image.tar"
node scripts/docker-archive-config.mjs "$out/image.tar" > "$out/image-id.txt"
docker run --rm -v "$PWD/$out:/reports:ro" capital-ai-security image --input /reports/image.tar --ignorefile /dev/null --scanners vuln,secret --list-all-pkgs --exit-code 0 --format json > "$out/trivy.json"
jq -e 'any(.Results[]; .Type=="cargo" and (.Target|endswith("Cargo.lock")) and (.Packages|length)>0)' "$out/trivy.json"
test "$(jq -er '.Metadata.ImageID' "$out/trivy.json")" = "$(cat "$out/image-id.txt")"
node scripts/summarize-trivy.mjs "$out/trivy.json" --gate
docker run --rm -v "$PWD/$out:/reports:ro" capital-ai-security image --input /reports/image.tar --ignorefile /dev/null --scanners vuln --format cyclonedx > "$out/sbom.cdx.json"
sha256sum "$out/image.tar" > "$out/image.tar.sha256"
complete=1
echo RUSTI_V2_STATELESS_SYNTHETIC_PASS
