#!/bin/sh
# Isolated cache acceptance harness; never targets managed Render.
set -eu
umask 077
: "${VALKEY_IMAGE:?Set verified valkey/valkey@sha256 digest}"
printf '%s\n' "$VALKEY_IMAGE" | grep -Eq '^valkey/valkey@sha256:[a-f0-9]{64}$'
[ "$VALKEY_IMAGE" = "valkey/valkey@sha256:9971099af41c36e887aabdfe22b80c0fe45df949163dfc9cb434febc57cfc3fc" ] || { echo "Image digest drift"; exit 1; }
for cmd in docker openssl trivy syft sha256sum; do command -v "$cmd" >/dev/null; done
work=$(mktemp -d)
name="cai-valkey-test-$$"
candidate="cai-valkey-acceptance:local-$$"
if docker image inspect "$candidate" >/dev/null 2>&1; then
  rm -rf "$work"
  echo "Candidate tag already exists"
  exit 1
fi
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || :; docker network rm "$name" >/dev/null 2>&1 || :; docker image rm "$candidate" >/dev/null 2>&1 || :; rm -rf "$work"; }
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
# Official digest remains pinned; signed Alpine v3.24 packages are version-pinned.
# The derived image exists only in this isolated Docker daemon, never in a registry.
docker pull "$VALKEY_IMAGE"
cat > "$work/Dockerfile" <<'DOCKERFILE'
FROM valkey/valkey@sha256:9971099af41c36e887aabdfe22b80c0fe45df949163dfc9cb434febc57cfc3fc
USER 0:0
RUN apk add --no-cache --upgrade --repositories-file /dev/null --repository https://dl-cdn.alpinelinux.org/alpine/v3.24/main openssl=3.5.10-r0 libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 ssl_client=1.37.0-r32
USER 10001:10001
DOCKERFILE
docker build --pull=false --no-cache --tag "$candidate" "$work"
candidate_id=$(docker image inspect --format '{{.Id}}' "$candidate")
printf '%s\n' "$candidate_id" | grep -Eq '^sha256:[a-f0-9]{64}$'
assert_candidate() {
  [ "$(docker image inspect --format '{{.Id}}' "$candidate")" = "$candidate_id" ] || { echo "Candidate image identity drift"; exit 1; }
}
mkdir -p evidence
assert_candidate
syft "docker:$candidate" -o cyclonedx-json > evidence/valkey-sbom.json
test -s evidence/valkey-sbom.json
sha256sum evidence/valkey-sbom.json
assert_candidate
trivy image --image-src docker --exit-code 1 --severity HIGH,CRITICAL "$candidate"
assert_candidate
docker run --rm --pull never --network none --memory 256m --cpus .5 --pids-limit 64 --user 10001:10001 --read-only --cap-drop ALL --security-opt no-new-privileges --entrypoint sh "$candidate_id" -ec '
  installed=$(apk --network=no --repositories-file /dev/null list --manifest)
  test -n "$installed"
  for package in openssl libcrypto3 libssl3; do
    printf "%s\n" "$installed" | grep -Fx "$package 3.5.10-r0"
  done
  for package in busybox busybox-binsh ssl_client; do
    printf "%s\n" "$installed" | grep -Fx "$package 1.37.0-r32"
  done
'
password=$(openssl rand -hex 32)
hash=$(printf '%s' "$password" | openssl dgst -sha256 -r | cut -d ' ' -f1)
printf 'user default off\nuser cache on #%s ~cache:* -@all +ping +get +set +del +exists +expire +ttl\n' "$hash" > "$work/users.acl"
chmod 444 "$work/users.acl"
docker network create --internal "$name" >/dev/null
docker run --pull never -d --name "$name" --network "$name" --memory 256m --cpus .5 --pids-limit 64 --user 10001:10001 --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /data:uid=10001,gid=10001 --tmpfs /tmp --mount "type=bind,src=$work/users.acl,dst=/etc/users.acl,readonly" "$candidate_id" valkey-server --bind 0.0.0.0 --protected-mode yes --aclfile /etc/users.acl --save "" --appendonly no --maxmemory 128mb --maxmemory-policy allkeys-lru --cluster-enabled no --maxmemory-clients 0 --dir /data >/dev/null
cli() { printf '%s\n' "$password" | docker exec -i "$name" sh -c 'IFS= read -r VALKEYCLI_AUTH; export VALKEYCLI_AUTH; exec valkey-cli --user cache --raw "$@"' sh "$@"; }
ready() {
  i=0
  until [ "$(cli ping 2>/dev/null || :)" = PONG ]; do
    i=$((i+1))
    if [ "$i" -ge 30 ]; then
      echo "Authenticated readiness failed"
      docker inspect --format '{{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' "$name"
      docker logs --tail 30 "$name" 2>&1 || :
      docker exec "$name" valkey-cli ping 2>&1 || :
      return 1
    fi
    sleep 1
  done
  echo "Authenticated readiness PASS"
}
ready
docker exec "$name" valkey-server --version | grep -E "v=8\\.1\\.12([[:space:]]|$)"
docker exec "$name" valkey-cli ping 2>&1 | grep -q NOAUTH
cli set cache:smoke ok | grep -qx OK
cli get cache:smoke | grep -qx ok
cli set forbidden value | grep -q NOPERM
echo "ACL acceptance PASS"
docker stats --no-stream --format "{{.MemUsage}} {{.CPUPerc}}" "$name"
docker restart "$name" >/dev/null
ready
[ "$(cli exists cache:smoke)" = 0 ]
cli set cache:smoke rebuilt | grep -qx OK
cli get cache:smoke | grep -qx rebuilt
echo 'Recovery acceptance PASS'
printf 'base_image=%s\ncandidate_image_id=%s\nopenssl_package_version=3.5.10-r0\nbusybox_package_version=1.37.0-r32\nrecovery=PASS\nauth=PASS\n' "$VALKEY_IMAGE" "$candidate_id" > evidence/valkey-receipt.txt
