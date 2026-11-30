#!/bin/sh
# Isolated cache acceptance harness; never targets managed Render.
set -eu
umask 077
: "${VALKEY_IMAGE:?Set verified valkey/valkey@sha256 digest}"
printf '%s\n' "$VALKEY_IMAGE" | grep -Eq '^valkey/valkey@sha256:[a-f0-9]{64}$'
for cmd in docker openssl trivy syft; do command -v "$cmd" >/dev/null; done
work=$(mktemp -d)
name="cai-valkey-test-$$"
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || :; docker network rm "$name" >/dev/null 2>&1 || :; rm -rf "$work"; }
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
docker pull "$VALKEY_IMAGE"
mkdir -p evidence
syft "$VALKEY_IMAGE" -o cyclonedx-json > evidence/valkey-sbom.json
trivy image --exit-code 1 --severity HIGH,CRITICAL "$VALKEY_IMAGE"
password=$(openssl rand -hex 32)
hash=$(printf '%s' "$password" | openssl dgst -sha256 -r | cut -d ' ' -f1)
printf 'user default off\nuser cache on #%s ~cache:* -@all +ping +get +set +del +exists +expire +ttl\n' "$hash" > "$work/users.acl"
chmod 444 "$work/users.acl"
docker network create --internal "$name" >/dev/null
docker run -d --name "$name" --network "$name" --memory 256m --cpus .5 --pids-limit 64 --user 10001:10001 --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /data:uid=10001,gid=10001 --tmpfs /tmp --mount "type=bind,src=$work/users.acl,dst=/etc/users.acl,readonly" "$VALKEY_IMAGE" valkey-server --bind 0.0.0.0 --protected-mode yes --aclfile /etc/users.acl --save "" --appendonly no --maxmemory 128mb --maxmemory-policy allkeys-lru --cluster-enabled no --maxmemory-clients 0 --dir /data >/dev/null
cli() { printf '%s\n' "$password" | docker exec -i "$name" sh -c 'IFS= read -r VALKEYCLI_AUTH; export VALKEYCLI_AUTH; exec valkey-cli --user cache --raw "$@"' sh "$@"; }
ready() { i=0; until [ "$(cli ping 2>/dev/null || :)" = PONG ]; do i=$((i+1)); [ "$i" -lt 30 ] || return 1; sleep 1; done; }
ready
docker exec "$name" valkey-server --version
docker exec "$name" valkey-cli ping 2>&1 | grep -q NOAUTH
cli set cache:smoke ok | grep -qx OK
cli get cache:smoke | grep -qx ok
cli set forbidden value | grep -q NOPERM
docker restart "$name" >/dev/null
ready
[ "$(cli exists cache:smoke)" = 0 ]
cli set cache:smoke rebuilt | grep -qx OK
cli get cache:smoke | grep -qx rebuilt
printf 'image=%s\nrecovery=PASS\nauth=PASS\n' "$VALKEY_IMAGE" > evidence/valkey-receipt.txt
