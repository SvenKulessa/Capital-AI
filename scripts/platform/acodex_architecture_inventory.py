"""Metadata-only direct inventory and explicitly reviewed collector handoff."""
import errno
import hashlib
import os
import stat
import time
from pathlib import Path
from acodex_secure_cleaner import open_root, protected, signature
from acodex_architecture_classifier import canonical, classify, persist_private, require, PRIVATE, SCOPES
from acodex_architecture_collector import collect, EXTRA_PROTECTED, SUFFIXES, MAX_FILES, MAX_FILE, MAX_BYTES

SCAN_SCOPES = SCOPES[:2]
MAX_ENTRIES = 1000

def digest(body):
    return hashlib.sha256(canonical(body)).hexdigest()

def inventory(scope, *, source_sha, pr_heads, allowed=SCAN_SCOPES,
              max_entries=MAX_ENTRIES, seconds=15, partial_review=False):
    """No file content opens, no recursion; candidate names stay private."""
    require(type(partial_review) is bool, "PARTIAL_MODE")
    classify([], source_sha=source_sha, pr_heads=pr_heads)
    require(type(max_entries) is int and 0 < max_entries <= MAX_ENTRIES, "ENTRY_LIMIT")
    require(type(seconds) is int and 0 < seconds <= 15, "TIME_LIMIT")
    fd = open_root(scope, allowed)
    candidates = []
    counts = dict(entries=0, protected=0, unsafe=0, unknown=0, oversized=0, errors=0)
    denied = 0
    other_errors = 0
    observed_bytes = 0
    deadline = time.monotonic() + seconds
    complete = True
    try:
        root = os.fstat(fd)
        require(root.st_uid == os.geteuid() and not root.st_mode & 0o022, "ROOT_MODE")
        with os.scandir(fd) as entries:
            for entry in entries:
                if counts["entries"] >= max_entries or time.monotonic() >= deadline:
                    complete = False
                    break
                counts["entries"] += 1
                name = entry.name
                if (protected(name) or any(x in name.casefold() for x in EXTRA_PROTECTED)
                        or "\\" in name or len(name) > 255):
                    counts["protected"] += 1
                    continue
                try:
                    s = os.stat(name, dir_fd=fd, follow_symlinks=False)
                except OSError as exc:
                    counts["errors"] += 1
                    if exc.errno == errno.EPERM:
                        denied += 1
                    else:
                        other_errors += 1
                    continue
                if stat.S_ISREG(s.st_mode):
                    observed_bytes += s.st_size
                if (not stat.S_ISREG(s.st_mode) or s.st_nlink != 1
                        or s.st_uid != os.geteuid() or s.st_mode & 0o133
                        or s.st_dev != root.st_dev):
                    counts["unsafe"] += 1
                elif Path(name).suffix.casefold() not in SUFFIXES:
                    counts["unknown"] += 1
                elif s.st_size > MAX_FILE:
                    counts["oversized"] += 1
                else:
                    candidates.append({"name": name, "signature": list(signature(s)), "size": s.st_size})
        require(signature(os.fstat(fd)) == signature(root), "ROOT_CHANGED")
        check = open_root(scope, allowed)
        try:
            require(signature(os.fstat(check)) == signature(root), "ROOT_CHANGED")
        finally:
            os.close(check)
        bounded_complete = complete and time.monotonic() < deadline
        complete = bounded_complete and not counts["errors"]
        partial = partial_review and bounded_complete and denied > 0 and not other_errors
    finally:
        os.close(fd)
    candidates.sort(key=lambda x: x["name"])
    body = dict(schema=("CAPITAL_AI_ARCHITECTURE_PARTIAL_REVIEW@1" if partial else
                        "CAPITAL_AI_ARCHITECTURE_SELECTION@1"), scope=scope,
                source_sha=source_sha, pr_heads=dict(pr_heads), complete=complete,
                candidates=candidates if complete or partial else [], authority_granted=False)
    if partial:
        body.update(mode="PARTIAL_REVIEW_ONLY", excluded_eperm=denied,
                    collector_allowed=False, deletion_authorized=False)
    summary = dict(counts=counts, complete=complete, partial_review_only=partial,
                   excluded_eperm=denied, other_errors=other_errors,
                   observed_regular_bytes=observed_bytes,
                   candidate_count=len(body["candidates"]),
                   candidate_bytes=sum(x["size"] for x in body["candidates"]),
                   selection_sha256=digest(body), contents_read=0, activation="HOLD",
                   files_deleted=0, files_moved=0)
    return body, summary

def inventory_private(scope, *, source_sha, pr_heads, partial_review=False):
    body, summary = inventory(scope, source_sha=source_sha, pr_heads=pr_heads,
                              partial_review=partial_review)
    require(body["complete"] or summary["partial_review_only"], "INCOMPLETE")
    require(persist_private(body) == summary["selection_sha256"], "SELECTION_HASH")
    return summary

def reference_blobs(reference, *, expected_sha256):
    """Pinned historical reference, positive retention only; not live authority."""
    require(digest(reference) == expected_sha256, "REFERENCE_HASH")
    require(reference.get("schema") == "CAPITAL_AI_ARCHITECTURE_REFERENCE@1"
            and reference.get("repository") == "SvenKulessa/Capital-AI"
            and reference.get("coverage") == "SELECTED_POSITIVE_RETENTION_ONLY", "REFERENCE_SCHEMA")
    rows = reference.get("references")
    require(type(rows) is list and len(rows) <= 10000, "REFERENCE_LIMIT")
    require(all(type(x) is dict and isinstance(x.get("blob"), str)
                and len(x["blob"]) == 40 and all(ch in "0123456789abcdef" for ch in x["blob"])
                for x in rows), "REFERENCE_BLOB")
    return frozenset(x["blob"] for x in rows)

def reviewed_collect(selection, *, selection_sha256, names, source_sha, pr_heads,
                     reference, reference_sha256, allowed=SCAN_SCOPES):
    """Trusted local caller explicitly reviews selected names; digest is not authorization."""
    require(digest(selection) == selection_sha256, "SELECTION_HASH")
    require(selection.get("schema") == "CAPITAL_AI_ARCHITECTURE_SELECTION@1"
            and selection.get("complete") is True and selection.get("authority_granted") is False,
            "SELECTION_SCHEMA")
    require(selection.get("source_sha") == source_sha and selection.get("pr_heads") == pr_heads,
            "CONTEXT_DRIFT")
    require(type(names) is list and 0 < len(names) <= MAX_FILES
            and all(isinstance(n, str) for n in names)
            and len(set(names)) == len(names), "SELECTION_LIMIT")
    rows = selection.get("candidates")
    require(type(rows) is list and len(rows) <= MAX_ENTRIES, "CANDIDATE_LIMIT")
    index = {x["name"]: x for x in rows}
    require(len(index) == len(rows) and all(n in index for n in names), "UNSELECTED")
    require(sum(index[n]["size"] for n in names) <= MAX_BYTES, "BYTE_LIMIT")
    blobs = reference_blobs(reference, expected_sha256=reference_sha256)
    body, summary = collect(selection["scope"], names, source_sha=source_sha, pr_heads=pr_heads,
                            allowed=allowed, expected={n:index[n]["signature"] for n in names},
                            reference_blobs=blobs)
    summary["reference_coverage"] = "SELECTED_POSITIVE_RETENTION_ONLY"
    summary["selection_sha256"] = selection_sha256
    summary["reference_sha256"] = reference_sha256
    return body, summary

def reviewed_collect_private(selection, **kwargs):
    require("allowed" not in kwargs, "PRODUCTION_SCOPE")
    body, summary = reviewed_collect(selection, **kwargs)
    require(persist_private(body, root=PRIVATE) == summary["manifest_sha256"], "MANIFEST_HASH")
    return summary
