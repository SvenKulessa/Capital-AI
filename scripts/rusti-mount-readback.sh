#!/bin/sh
# Read-only diagnostic. Never infer persistence from mount path or df capacity.
set -eu
M=/var/lib/capital-ai-agent
classify() {
    awk -v m="$M" '
        $5 == m {
            n++
            if ($4 ~ /(^|\/)kubernetes\.io~empty-dir(\/|$)/) ephemeral++
        }
        END {
            print "MOUNT_COUNT=" n+0
            if (n != 1) print "VOLUME_CLASS=NOT_PROVEN"
            else if (ephemeral == 1) print "VOLUME_CLASS=EMPTY_DIR_OBSERVED"
            else print "VOLUME_CLASS=EXACT_MOUNT_UNCLASSIFIED"
            print "PERSISTENCE=NOT_PROVEN"
        }'
}
case "${1:-}" in
    --classify-stdin) [ "$#" -eq 1 ] || exit 2; echo 'MODE=SYNTHETIC'; classify; exit 0 ;;
    '') [ "$#" -eq 0 ] || exit 2 ;;
    *) exit 2 ;;
esac
printf 'MODE=READ_ONLY\n'
classify < /proc/self/mountinfo
if [ -d "$M" ] && [ ! -L "$M" ]; then
    stat -c 'MOUNT_UID=%u MOUNT_GID=%g MOUNT_MODE=%a' "$M"
    df -Pk "$M" | awk 'NR==2 {print "FILESYSTEM_1K_BLOCKS=" $2, "FILESYSTEM_USED_PERCENT=" $5}'
else
    echo 'MOUNT_METADATA=NOT_PROVEN'
fi
printf 'SHELL_UID=%s SHELL_GID=%s SHELL_UMASK=%s\n' "$(id -u)" "$(id -g)" "$(umask)"
awk '/^(Uid|Gid|Umask):/ {print "PID1_" $1, $2}' /proc/1/status 2>/dev/null || echo 'PID1_IDENTITY=NOT_PROVEN'
for key in cpu.max memory.max memory.current memory.peak pids.max; do
    f="/sys/fs/cgroup/$key"
    if [ -r "$f" ]; then
        awk -v k="$key" 'NR==1 && /^(max|[0-9]+)( (max|[0-9]+))?$/ {print k "=" $0; ok=1} END {if(!ok) print k "=NOT_PROVEN"}' "$f"
    else
        printf '%s=NOT_PROVEN\n' "$key"
    fi
done
