"""Opt-in telemetry for an already admitted reviewed-PR host.

Private atomic snapshot handoff only; no network, credential or authority effect.
The existing host must verify its identity before calling this wrapper.
"""
import fcntl
import json
import os
from pathlib import Path
import stat
from uuid import uuid4

from ba_telemetry_sink import PrivateTelemetrySink
from execution_telemetry import ExecutionTelemetry

FLAG = "CAPITAL_AI_BA_TELEMETRY_ENABLED"
SNAPSHOT = "ba-execution-telemetry.snapshot.json"
MAX_BYTES = 4 * 1024 * 1024


def _private(info, mode, kind):
    return kind(info.st_mode) and info.st_uid == os.geteuid() and stat.S_IMODE(info.st_mode) == mode


def publish_snapshot(sink):
    """Serialize exports; the existing consumer remains the source of truth."""
    directory = sink.directory
    dfd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        if not _private(os.fstat(dfd), 0o700, stat.S_ISDIR):
            raise ValueError("private snapshot directory required")
        lock = os.open(SNAPSHOT + ".lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600, dir_fd=dfd)
        try:
            info = os.fstat(lock)
            if not _private(info, 0o600, stat.S_ISREG) or info.st_nlink != 1:
                raise ValueError("invalid export lock")
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            report = sink.snapshot()
            # Recheck the exported run chain independently, including duplicate/gap rejection.
            previous = {}
            for e in report["events"]:
                seq, step = previous.get(e["run_id"], (0, None))
                if e["sequence"] != seq + 1 or e["previous_step"] != step:
                    raise ValueError("invalid snapshot chain")
                previous[e["run_id"]] = (e["sequence"], e["step"])
            payload = json.dumps(report, separators=(",", ":"), allow_nan=False).encode("utf-8")
            if len(payload) > MAX_BYTES:
                raise ValueError("snapshot capacity exceeded")
            try:
                target = os.stat(SNAPSHOT, dir_fd=dfd, follow_symlinks=False)
                if not _private(target, 0o600, stat.S_ISREG) or target.st_nlink != 1:
                    raise ValueError("unsafe existing snapshot")
            except FileNotFoundError:
                pass
            temp = ".ba-snapshot-" + uuid4().hex
            try:
                fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=dfd)
                with os.fdopen(fd, "wb") as stream:
                    stream.write(payload)
                    stream.flush()
                    os.fsync(stream.fileno())
                current = directory.lstat()
                opened = os.fstat(dfd)
                if (current.st_dev, current.st_ino) != (opened.st_dev, opened.st_ino):
                    raise ValueError("snapshot directory changed")
                os.replace(temp, SNAPSHOT, src_dir_fd=dfd, dst_dir_fd=dfd)
                os.fsync(dfd)
            finally:
                try:
                    os.unlink(temp, dir_fd=dfd)
                except FileNotFoundError:
                    pass
        finally:
            os.close(lock)
    finally:
        os.close(dfd)


def execute_with_telemetry(execute, actions, authority, task, checkpoint_path, *, env=None):
    """Only trusted host configuration enables collection; fail closed for analytics.

    A sink failure never grants or revokes the existing graph's authority and
    never causes an automatic re-execution of its effects.
    """
    env = os.environ if env is None else env
    if env.get(FLAG) != "true":
        return execute(actions, authority, task, checkpoint_path)
    try:
        sink = PrivateTelemetrySink(Path(checkpoint_path).parent, enabled=True)
        observer = ExecutionTelemetry(enabled=True, sink=sink)
    except (OSError, ValueError):
        return execute(actions, authority, task, checkpoint_path)
    result = execute(actions, authority, task, checkpoint_path, telemetry=observer)
    if observer.sequence and not observer.failed:
        try:
            publish_snapshot(sink)
        except (OSError, ValueError, RuntimeError):
            # Do not log paths, payloads or exceptions; no live-sync claim.
            pass
    return result
