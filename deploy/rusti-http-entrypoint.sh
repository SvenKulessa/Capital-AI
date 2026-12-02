#!/bin/sh
# Default: strictly unprivileged. Explicit, temporary recovery only.
set -eu
fail() {
    printf '{"schema":"CAPITAL_AI_RUSTI_MAINTENANCE@1","event":"storage_init_blocked","code":"%s","providerReady":false}\n' "$1" >&2
    exit 1
}
mount=/var/lib/capital-ai-agent
uid="$(id -u)"
gid="$(id -g)"
case "$uid:$gid" in
    10001:10001)
        [ -z "${RUSTI_STORAGE_INIT:-}" ] || fail UNPRIVILEGED_INIT_NOT_ALLOWED
        exec /usr/local/bin/capital-ai-rusti-http
        ;;
    0:0) ;;
    *) fail UNEXPECTED_RUNTIME_IDENTITY ;;
esac
[ "${RUSTI_STORAGE_INIT:-}" = repair-empty-mount-v1 ] || fail INIT_NOT_AUTHORIZED
[ "${RUSTI_HTTP_MODE:-}" = offline ] || fail OFFLINE_MODE_REQUIRED
[ "$#" -eq 0 ] || fail INIT_ARGUMENTS_NOT_ALLOWED
# The disk is runtime-only; never touch an image-layer directory or a symlink.
awk -v path="$mount" '$5 == path { n++ } END { exit !(n == 1) }' /proc/self/mountinfo || fail EXACT_MOUNT_NOT_PROVEN
for path in / /var /var/lib "$mount"; do
    [ -d "$path" ] && [ ! -L "$path" ] || fail UNSAFE_MOUNT_ANCESTRY
done
before="$(stat -c '%u:%g:%a' "$mount")" || fail MOUNT_STAT_FAILED
case "$before" in
    10001:10001:700) ;;
    0:0:700|0:0:750|0:0:755)
        # No recursion, no data ownership changes; unexpected content stops recovery.
        entries="$(find "$mount" -mindepth 1 -maxdepth 1 -print -quit)" || fail MOUNT_INVENTORY_FAILED
        [ -z "$entries" ] || fail NONEMPTY_MOUNT_REQUIRES_REVIEW
        chmod 0700 "$mount" || fail MOUNT_MODE_CHANGE_FAILED
        chown 10001:10001 "$mount" || fail MOUNT_OWNER_CHANGE_FAILED
        ;;
    *) fail MOUNT_METADATA_REQUIRES_REVIEW ;;
esac
[ "$(stat -c '%u:%g:%a' "$mount")" = 10001:10001:700 ] || fail MOUNT_READBACK_FAILED
printf '{"schema":"CAPITAL_AI_RUSTI_MAINTENANCE@1","event":"storage_init_admitted","previous":"%s","uid":10001,"gid":10001,"mode":"0700","providerReady":false}\n' "$before" >&2
unset RUSTI_STORAGE_INIT
umask 077
# No root HTTP listener or long-lived privileged process.
exec su-exec 10001:10001 /usr/local/bin/capital-ai-rusti-http
