#!/usr/bin/env bash
set -euo pipefail

source_sha="${1:?expected source SHA}"
output_path="${2:?expected temporary output path}"
expected_tag_oid="${3-}"
[[ "$source_sha" =~ ^[a-f0-9]{40}$ ]]
if [[ -n "$expected_tag_oid" ]]; then
  [[ "$expected_tag_oid" =~ ^[a-f0-9]{40}$ ]]
fi
umask 077
response="$(mktemp "${RUNNER_TEMP:-/tmp}/ghcr-rights-api.XXXXXX")"
trap 'rm -f -- "$response"' EXIT
node scripts/fetch-ghcr-detached-rights.mjs "$source_sha" > "$response"
args=("$response" Dockerfile "$source_sha")
if [[ -n "$expected_tag_oid" ]]; then args+=("$expected_tag_oid"); fi
node scripts/ghcr-detached-rights.mjs "${args[@]}" > "$output_path"
