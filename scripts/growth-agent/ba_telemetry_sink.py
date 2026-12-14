"""Private, bounded BA consumer for CAPITAL_AI_EXECUTION_TELEMETRY@1.

Use only from a trusted owner runtime in the existing private checkpoint
directory. This is a separate analytics file, never a checkpoint or authority.
No HTTP ingress, provider calls, or automatic runtime activation.
"""
from contextlib import contextmanager
from datetime import datetime
import fcntl
import json
import os
from pathlib import Path
import re
import sqlite3
import stat

from execution_telemetry import SCHEMA, STEPS, STATUSES, DOMAINS

FIELDS = frozenset(("schema", "run_id", "sequence", "timestamp", "step",
                    "previous_step", "status", "domain", "authority_granted"))
MAX_EVENTS = 10000
FILE = "ba-execution-telemetry.sqlite3"


def validate_event(event):
    if type(event) is not dict or set(event) != FIELDS:
        raise ValueError("invalid event shape")
    if (event["schema"] != SCHEMA or event["authority_granted"] is not False
            or type(event["run_id"]) is not str
            or not re.fullmatch(r"[a-f0-9]{32}", event["run_id"])
            or type(event["sequence"]) is not int or not 1 <= event["sequence"] <= 256):
        raise ValueError("invalid event identity")
    for key, allowed, nullable in (("step", STEPS, False), ("previous_step", STEPS, True),
                                    ("status", STATUSES, False), ("domain", DOMAINS, True)):
        value = event[key]
        if not (nullable and value is None) and (type(value) is not str or value not in allowed):
            raise ValueError("invalid event enum")
    stamp = event["timestamp"]
    if type(stamp) is not str or not re.fullmatch(
            r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?\+00:00", stamp):
        raise ValueError("invalid UTC timestamp")
    datetime.fromisoformat(stamp)
    if (event["sequence"] == 1) != (event["previous_step"] is None):
        raise ValueError("invalid transition")
    return json.dumps(event, sort_keys=True, separators=(",", ":"), allow_nan=False)


def _private(info, mode, kind):
    return (kind(info.st_mode) and info.st_uid == os.geteuid()
            and stat.S_IMODE(info.st_mode) == mode)


class PrivateTelemetrySink:
    """Explicit trusted-host injection only. OS owner boundary, not tenant IAM."""
    def __init__(self, directory, *, enabled=False):
        if enabled is not True:
            raise ValueError("telemetry sink disabled")
        self.directory = Path(directory)
        if not self.directory.is_absolute() or self.directory.resolve(strict=True) != self.directory:
            raise ValueError("noncanonical directory")
        if not _private(self.directory.lstat(), 0o700, stat.S_ISDIR):
            raise ValueError("directory not private")

    @contextmanager
    def _connection(self, write):
        dfd = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            if not _private(os.fstat(dfd), 0o700, stat.S_ISDIR):
                raise ValueError("directory not private")
            flags = os.O_RDWR | os.O_NOFOLLOW | os.O_NONBLOCK
            lock = os.open(FILE + ".lock", flags | (os.O_CREAT if write else 0), 0o600, dir_fd=dfd)
            try:
                if not _private(os.fstat(lock), 0o600, stat.S_ISREG) or os.fstat(lock).st_nlink != 1:
                    raise ValueError("invalid lock")
                fcntl.flock(lock, (fcntl.LOCK_EX if write else fcntl.LOCK_SH) | fcntl.LOCK_NB)
                fd = os.open(FILE, flags | (os.O_CREAT if write else 0), 0o600, dir_fd=dfd)
                try:
                    info = os.fstat(fd)
                    if not _private(info, 0o600, stat.S_ISREG) or info.st_nlink != 1:
                        raise ValueError("invalid database")
                    # Private directory and stable inode under the dedicated analytics lock.
                    current = os.stat(FILE, dir_fd=dfd, follow_symlinks=False)
                    if (info.st_dev, info.st_ino) != (current.st_dev, current.st_ino):
                        raise ValueError("database identity changed")
                    parent = self.directory.lstat()
                    if (parent.st_dev, parent.st_ino) != (os.fstat(dfd).st_dev, os.fstat(dfd).st_ino):
                        raise ValueError("directory identity changed")
                    # Refuse unexpected journal files or links; no WAL or persistent sidecars.
                    for suffix in ("-journal", "-wal", "-shm"):
                        try:
                            side = os.stat(FILE + suffix, dir_fd=dfd, follow_symlinks=False)
                        except FileNotFoundError:
                            continue
                        if not _private(side, 0o600, stat.S_ISREG) or side.st_nlink != 1:
                            raise ValueError("unsafe SQLite sidecar")
                    uri = (self.directory / FILE).as_uri() + ("?mode=rw" if write else "?mode=ro")
                    conn = sqlite3.connect(uri, uri=True, timeout=2)
                    try:
                        conn.execute("PRAGMA trusted_schema=OFF")
                        if write:
                            conn.execute("PRAGMA journal_mode=DELETE")
                            conn.execute("CREATE TABLE IF NOT EXISTS events (run_id TEXT NOT NULL, seq INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(run_id, seq)) WITHOUT ROWID")
                        yield conn
                        if write:
                            conn.commit()
                    finally:
                        conn.close()
                finally:
                    os.close(fd)
            finally:
                os.close(lock)
        finally:
            os.close(dfd)

    def __call__(self, event):
        payload = validate_event(event)
        run, seq = event["run_id"], event["sequence"]
        with self._connection(True) as conn:
            conn.execute("BEGIN IMMEDIATE")
            existing = conn.execute("SELECT payload FROM events WHERE run_id=? AND seq=?", (run, seq)).fetchone()
            if existing is not None:
                if existing[0] != payload:
                    raise ValueError("conflicting duplicate")
                return "DUPLICATE"
            if conn.execute("SELECT count(*) FROM events").fetchone()[0] >= MAX_EVENTS:
                raise ValueError("telemetry capacity reached")
            if seq > 1:
                previous = conn.execute("SELECT payload FROM events WHERE run_id=? AND seq=?", (run, seq-1)).fetchone()
                if previous is None or json.loads(previous[0])["step"] != event["previous_step"]:
                    raise ValueError("missing or inconsistent predecessor")
            conn.execute("INSERT INTO events VALUES (?, ?, ?)", (run, seq, payload))
            return "RECORDED"

    def snapshot(self):
        """Owner-runtime readback only; not authenticated production evidence."""
        with self._connection(False) as conn:
            rows = conn.execute("SELECT payload FROM events ORDER BY run_id, seq LIMIT ?", (MAX_EVENTS+1,)).fetchall()
        if len(rows) > MAX_EVENTS:
            raise ValueError("telemetry capacity exceeded")
        events = []
        for (payload,) in rows:
            event = json.loads(payload)
            validate_event(event)
            events.append(event)
        return {"schema": "CAPITAL_AI_BA_TELEMETRY_SNAPSHOT@1", "events": events,
                "authority_granted": False, "evidence_status": "REVIEW_REQUIRED"}
