"""Bounded local collector; trusted explicit file selection, no automatic activation."""
import hashlib
import os
import stat
import time
from pathlib import Path
from acodex_secure_cleaner import open_root, protected, signature, FILE_FLAGS
from acodex_architecture_classifier import classify, persist_private, SCOPES, PRIVATE, require

MAX_FILES = 100
MAX_FILE = 8 * 1024 * 1024
MAX_BYTES = 64 * 1024 * 1024
SUFFIXES = {".patch", ".diff", ".pdf", ".md", ".txt", ".zip"}
EXTRA_PROTECTED = ("startup", "bootstrap", "baseline", "acopy", "rclone", "integrity", "recovery", "pin", "delivery")


def collect(scope, names, *, source_sha, pr_heads, allowed=SCOPES,
            max_bytes=MAX_BYTES, seconds=15, expected=None, reference_blobs=()):
    """Only explicitly reviewed direct filenames are read; no recursive walk.

    Main/PR identifiers are contextual labels, not authenticated evidence.
    No architecture, pin, backup, handle or sync assertion is promoted here.
    Caller must independently review scope and names before any content read.
    """
    require(type(names) is list and len(names) <= MAX_FILES, "SELECTION_LIMIT")
    require(type(max_bytes) is int and 0 < max_bytes <= MAX_BYTES, "BYTE_LIMIT")
    require(type(seconds) is int and 0 < seconds <= 15, "TIME_LIMIT")
    require(all(isinstance(n, str) and 0 < len(n) <= 255 and
                n not in (".", "..") and "/" not in n and "\\" not in n and
                all(32 <= ord(ch) != 127 for ch in n) for n in names), "NAME")
    require(len(set(names)) == len(names), "DUPLICATE_SELECTION")
    # Validate contextual labels before reading any file.
    classify([], source_sha=source_sha, pr_heads=pr_heads)
    require(expected is None or (type(expected) is dict and set(expected) == set(names)), "EXPECTED_SELECTION")
    require(isinstance(reference_blobs, (tuple, frozenset)) and len(reference_blobs) <= 10000 and
            all(isinstance(x, str) and len(x) == 40 and all(ch in "0123456789abcdef" for ch in x)
                for x in reference_blobs), "REFERENCE_BLOBS")
    reference_blobs = frozenset(reference_blobs)
    fd = open_root(scope, allowed)
    rows = []
    skipped = 0
    used = 0
    reference_matches = 0
    deadline = time.monotonic() + seconds
    try:
        root = os.fstat(fd)
        require(root.st_uid == os.geteuid() and not root.st_mode & 0o022, "ROOT_MODE")
        for name in sorted(names):
            require(time.monotonic() < deadline, "TIME_LIMIT")
            if (protected(name) or any(x in name.casefold() for x in EXTRA_PROTECTED)
                    or Path(name).suffix.casefold() not in SUFFIXES):
                skipped += 1
                continue
            before = os.stat(name, dir_fd=fd, follow_symlinks=False)
            if expected is not None:
                require(list(signature(before)) == expected[name], "SELECTION_CHANGED")
            if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1
                    or before.st_uid != os.geteuid() or before.st_mode & 0o133
                    or before.st_dev != root.st_dev or before.st_size > MAX_FILE):
                skipped += 1
                continue
            require(before.st_size <= max_bytes - used, "BYTE_LIMIT")
            with os.fdopen(os.open(name, FILE_FLAGS, dir_fd=fd), "rb") as stream:
                require(signature(os.fstat(stream.fileno())) == signature(before), "FILE_CHANGED")
                digest = hashlib.sha256()
                git_blob = hashlib.sha1(usedforsecurity=False)
                git_blob.update(b"blob " + str(before.st_size).encode("ascii") + bytes(1))
                remaining = before.st_size
                while remaining:
                    require(time.monotonic() < deadline, "TIME_LIMIT")
                    chunk = stream.read(min(65536, remaining))
                    require(bool(chunk), "FILE_CHANGED")
                    digest.update(chunk)
                    git_blob.update(chunk)
                    remaining -= len(chunk)
                    used += len(chunk)
                require(signature(os.fstat(stream.fileno())) == signature(before), "FILE_CHANGED")
            require(signature(os.stat(name, dir_fd=fd, follow_symlinks=False)) ==
                    signature(before), "FILE_CHANGED")
            retained = git_blob.hexdigest() in reference_blobs
            reference_matches += int(retained)
            rows.append(dict(scope=scope, name=name, sha256=digest.hexdigest(),
                             size=before.st_size, device=before.st_dev, inode=before.st_ino,
                             source_sha=source_sha, pr_heads=dict(pr_heads), active=True if retained else None,
                             superseded=None, restore_verified=None, sync_excluded=None,
                             handles_excluded=None, pins_verified=None))
        require(signature(os.fstat(fd)) == signature(root), "ROOT_CHANGED")
        check = open_root(scope, allowed)
        try:
            require(signature(os.fstat(check)) == signature(root), "ROOT_CHANGED")
        finally:
            os.close(check)
        require(time.monotonic() < deadline, "TIME_LIMIT")
    finally:
        os.close(fd)
    # Test roots map to a fixed logical scope only for synthetic fixtures.
    if scope not in SCOPES:
        require(allowed != SCOPES, "SCOPE")
        for row in rows:
            row["scope"] = "/public"
    body, summary = classify(rows, source_sha=source_sha, pr_heads=pr_heads)
    summary.update(selected=len(names), skipped=skipped, bytes_read=used,
                   reference_matches=reference_matches,
                   architecture_evidence="NOT_PROVEN", sync_exclusion="NOT_PROVEN",
                   activation="HOLD")
    return body, summary


def collect_private(scope, names, *, source_sha, pr_heads):
    """Production entrypoint for an independently reviewed caller, no CLI."""
    body, summary = collect(scope, names, source_sha=source_sha, pr_heads=pr_heads)
    require(persist_private(body, root=PRIVATE) == summary["manifest_sha256"], "MANIFEST_HASH")
    return summary
