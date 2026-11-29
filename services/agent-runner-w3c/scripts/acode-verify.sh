#!/bin/sh
set -eu
umask 077
: "${EXPECTED_SHA:?expected full commit SHA required}"
case "$EXPECTED_SHA" in *[!0-9a-f]*|'') exit 2;; esac
[ "${#EXPECTED_SHA}" -eq 40 ]
[ "$(git rev-parse HEAD)" = "$EXPECTED_SHA" ]
git diff --quiet && git diff --cached --quiet
cd "$(dirname "$0")/.."
command -v cargo >/dev/null
cargo fmt --check
cargo check
cargo test
printf 'SHA=%s\nTEST=PASS\nMERGE=NOT_REQUESTED_BY_LOCAL_TEST\n' "$EXPECTED_SHA"
