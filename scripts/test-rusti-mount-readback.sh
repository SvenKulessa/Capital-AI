#!/bin/sh
set -eu
script="$(dirname "$0")/rusti-mount-readback.sh"
M=/var/lib/capital-ai-agent
check() {
    expected=$1; count=$2; input=$3
    out=$(printf '%s\n' "$input" | sh "$script" --classify-stdin)
    printf '%s\n' "$out" | grep -Fx "VOLUME_CLASS=$expected" >/dev/null
    printf '%s\n' "$out" | grep -Fx "MOUNT_COUNT=$count" >/dev/null
    printf '%s\n' "$out" | grep -Fx 'PERSISTENCE=NOT_PROVEN' >/dev/null
    ! printf '%s\n' "$out" | grep -q 'private-pod-id'
    printf 'PASS %s count=%s\n' "$expected" "$count"
}
empty="1 0 259:1 /var/lib/kubelet/pods/private-pod-id/volumes/kubernetes.io~empty-dir/disk $M rw - ext4 /dev/root rw"
other="2 0 259:2 / $M rw - ext4 /dev/example rw"
check EMPTY_DIR_OBSERVED 1 "$empty"
check EXACT_MOUNT_UNCLASSIFIED 1 "$other"
check NOT_PROVEN 0 "2 0 259:2 / ${M}-other rw - ext4 /dev/example rw"
check NOT_PROVEN 2 "$empty
$other"
check NOT_PROVEN 0 ''
if sh "$script" --unexpected >/dev/null 2>&1; then exit 1; fi
printf 'PASS invalid argument rejected\n'
