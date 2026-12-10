#!/usr/bin/env bash
# Synthetic tests only: a stub checks invocation, not cryptographic trust.
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
helper=scripts/verify-rusti-v2-handoff.sh
sha="$(printf 'a%.0s' {1..40})"
image="ghcr.io/svenkulessa/capital-ai-rusti-v2@sha256:$(printf 'b%.0s' {1..64})"
cat > "$tmp/gh" <<'STUB'
#!/usr/bin/env bash
set -eu
printf '%s\n' "$*" >> "$RUSTI_STUB_LOG"
if [[ "${RUSTI_STUB_FAIL:-}" == all ]]; then exit 1; fi
if [[ "${RUSTI_STUB_FAIL:-}" == sbom && "$*" == *--predicate-type* ]]; then exit 1; fi
STUB
chmod 700 "$tmp/gh"
export PATH="$tmp:$PATH" RUSTI_STUB_LOG="$tmp/calls"
for bad in "ghcr.io/svenkulessa/capital-ai:latest" "ghcr.io/svenkulessa/capital-ai@${image##*@}"; do
  if bash "$helper" "$bad" "$sha" existing > "$tmp/out"; then exit 1; fi
  test ! -s "$tmp/out"
done
test ! -e "$RUSTI_STUB_LOG"
for failure in all sbom; do
  if RUSTI_STUB_FAIL="$failure" bash "$helper" "$image" "$sha" existing > "$tmp/out"; then exit 1; fi
  test ! -s "$tmp/out"
done
: > "$RUSTI_STUB_LOG"
bash "$helper" "$image" "$sha" true > "$tmp/out"
test "$(wc -l < "$RUSTI_STUB_LOG")" = 2
grep -Fq -- "--source-digest $sha --source-ref refs/heads/main" "$RUSTI_STUB_LOG"
grep -Fq -- "--predicate-type https://cyclonedx.org/bom" "$RUSTI_STUB_LOG"
grep -Fq "url: $image" "$tmp/out"
grep -Fq 'name: "true"' "$tmp/out"
grep -Fq 'type: pserv' "$tmp/out"
grep -Fq 'runtime: image' "$tmp/out"
! grep -Eq '^[[:space:]]*(disk|dockerfilePath|repo|branch):' "$tmp/out"
echo RUSTI_V2_HANDOFF_SYNTHETIC_PASS
