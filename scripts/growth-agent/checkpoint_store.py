"""Private, synchronous SQLite snapshots for the existing offline operations.

Only JSON data is loaded. Legacy databases are never converted, erased or
treated as a fresh task. A digest detects corruption, not caller authority.
"""
from __future__ import annotations

from contextlib import closing, contextmanager
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import stat

from offline_scope import bind_checkpoint


_SCHEMA = """CREATE TABLE local_checkpoints (
    kind TEXT NOT NULL, task TEXT NOT NULL, phase TEXT NOT NULL,
    payload TEXT NOT NULL, digest TEXT NOT NULL, PRIMARY KEY (kind, task)
)"""
_LIMIT = 1024 * 1024


def _digest(kind, task, phase, payload):
    raw = json.dumps([kind, task, phase, payload], separators=(",", ":"))
    return hashlib.sha256(raw.encode("ascii")).hexdigest()


class Checkpoint:
    def __init__(self, conn, kind, task):
        self.conn = conn
        self.kind = kind
        self.task = task

    def load(self):
        row = self.conn.execute(
            "SELECT phase, payload, digest FROM local_checkpoints WHERE kind=? AND task=?",
            (self.kind, self.task)).fetchone()
        if row is None:
            return None
        phase, payload, digest = row
        if (not isinstance(payload, str) or len(payload) > _LIMIT
                or digest != _digest(self.kind, self.task, phase, payload)):
            raise ValueError("invalid checkpoint digest")
        state = json.loads(payload)
        if not isinstance(state, dict) or state.get("task_id") != self.task:
            raise ValueError("checkpoint scope mismatch")
        return phase, state

    def save(self, phase, state):
        if not isinstance(state, dict) or state.get("task_id") != self.task:
            raise ValueError("checkpoint scope mismatch")
        payload = json.dumps(state, allow_nan=False, sort_keys=True, separators=(",", ":"))
        if len(payload) > _LIMIT:
            raise ValueError("checkpoint too large")
        with self.conn:
            self.conn.execute(
                "INSERT INTO local_checkpoints VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT(kind, task) DO UPDATE SET phase=excluded.phase, "
                "payload=excluded.payload, digest=excluded.digest",
                (self.kind, self.task, phase, payload,
                 _digest(self.kind, self.task, phase, payload)))


def _private_file(path):
    if path.is_symlink():
        raise ValueError("checkpoint symlink forbidden")
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    info = os.fstat(fd)
    if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid()
            or stat.S_IMODE(info.st_mode) != 0o600 or info.st_nlink != 1):
        os.close(fd)
        raise ValueError("checkpoint file must be a private regular file")
    return fd


@contextmanager
def open_checkpoint(db_path, task_id, kind):
    """Retain the per-file nonblocking lock across read, action and commit."""
    if (not isinstance(task_id, str) or not re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", task_id)
            or kind not in ("review", "bound", "research", "licensed")):
        raise ValueError("invalid checkpoint task")
    path = Path(db_path)
    if not path.is_absolute() or path.suffix != ".sqlite3":
        raise ValueError("checkpoint path must be absolute SQLite")
    directory = path.parent
    info = directory.lstat()
    if (not stat.S_ISDIR(info.st_mode) or stat.S_IMODE(info.st_mode) != 0o700
            or info.st_uid != os.geteuid() or directory.resolve(strict=True) != directory):
        raise ValueError("checkpoint directory not owner-private")
    lock_path = path.with_name(path.name + ".lock")
    lockfd = _private_file(lock_path)
    try:
        fcntl.flock(lockfd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fd = _private_file(path)
        try:
            if not (os.path.samestat(lock_path.lstat(), os.fstat(lockfd))
                    and os.path.samestat(directory.lstat(), info)):
                raise ValueError("checkpoint identity changed")
            for suffix in ("-wal", "-shm", "-journal"):
                sidecar = Path(str(path) + suffix)
                if sidecar.is_symlink():
                    raise ValueError("checkpoint sidecar symlink")
            with closing(sqlite3.connect(path, timeout=5.0)) as conn:
                if not os.path.samestat(path.lstat(), os.fstat(fd)):
                    raise ValueError("checkpoint identity changed")
                conn.execute("PRAGMA trusted_schema=OFF")
                conn.execute("PRAGMA synchronous=FULL")
                objects = dict(conn.execute("SELECT name, sql FROM sqlite_master "
                                            "WHERE name NOT LIKE 'sqlite_%'"))
                bound = kind in ("bound", "research")
                if objects:
                    expected = {"local_checkpoints"}
                    if bound:
                        expected.add("capital_offline_scope")
                    if set(objects) != expected or objects.get("local_checkpoints") != _SCHEMA:
                        raise ValueError("legacy or foreign checkpoint denied")
                    if conn.execute("SELECT 1 FROM local_checkpoints WHERE kind != ? LIMIT 1",
                                    (kind,)).fetchone():
                        raise ValueError("checkpoint scope mismatch")
                else:
                    conn.execute(_SCHEMA)
                if bound:
                    bind_checkpoint(conn, task_id)
                yield Checkpoint(conn, kind, task_id)
        finally:
            os.close(fd)
    finally:
        os.close(lockfd)


def evaluate_once(evaluate, task_id, db_path, initial, *, kind):
    """Read-only computations have no intermediate effects to resume."""
    if initial.get("task_id") != task_id:
        raise ValueError("checkpoint scope mismatch")
    with open_checkpoint(db_path, task_id, kind) as checkpoint:
        stored = checkpoint.load()
        if stored is None:
            result = evaluate(initial)
            checkpoint.save("done", result)
            stored = checkpoint.load()
            if stored != ("done", result):
                raise ValueError("checkpoint readback failed")
        phase, result = stored
        if phase != "done" or any(result.get(k) != v for k, v in initial.items()):
            raise ValueError("checkpoint scope mismatch")
        return result
