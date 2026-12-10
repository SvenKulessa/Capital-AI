"""Private metadata-only naming review; never a collector selection."""
import errno
import hashlib
import os
import stat
import time
from pathlib import Path
from acodex_secure_cleaner import open_root, protected, signature
from acodex_architecture_classifier import canonical, classify, persist_private, require, SCOPES
from acodex_architecture_policy import architecture_keep, contract_valid, name_conforms

SCOPES_REVIEW = SCOPES[:2]
KINDS = ("KEEP", "NONCONFORMING_REVIEW", "UNSAFE", "EPERM", "OTHER_ERROR", "OTHER")

def review(scope, *, contract, source_sha, pr_heads, allowed=SCOPES_REVIEW,
           max_entries=1000, seconds=15):
    require(contract_valid(contract), "NAMING_CONTRACT")
    classify([], source_sha=source_sha, pr_heads=pr_heads)
    require(type(max_entries) is int and 0 < max_entries <= 1000, "ENTRY_LIMIT")
    require(type(seconds) is int and 0 < seconds <= 15, "TIME_LIMIT")
    counts = {k: {"files": 0, "bytes": 0} for k in KINDS}
    rows = []
    visited = 0
    complete = True
    deadline = time.monotonic() + seconds
    fd = open_root(scope, allowed)
    try:
        root = os.fstat(fd)
        require(root.st_uid == os.geteuid() and not root.st_mode & 0o022, "ROOT_MODE")
        with os.scandir(fd) as entries:
            for entry in entries:
                if visited >= max_entries or time.monotonic() >= deadline:
                    complete = False
                    break
                visited += 1
                name = entry.name
                if protected(name) or architecture_keep(name) or len(name) > 255 or chr(92) in name:
                    counts["KEEP"]["files"] += 1
                    continue
                try:
                    s = os.stat(name, dir_fd=fd, follow_symlinks=False)
                except OSError as exc:
                    key = "EPERM" if exc.errno == errno.EPERM else "OTHER_ERROR"
                    counts[key]["files"] += 1
                    continue
                size = s.st_size if stat.S_ISREG(s.st_mode) else 0
                suffix = Path(name).suffix.casefold()
                if (not stat.S_ISREG(s.st_mode) or s.st_nlink != 1 or s.st_uid != os.geteuid()
                        or s.st_mode & 0o022 or s.st_dev != root.st_dev):
                    key = "UNSAFE"
                elif suffix.lstrip(".") not in contract["allowedExtensions"]:
                    key = "OTHER"
                elif name_conforms(name, contract):
                    key = "KEEP"
                else:
                    key = "NONCONFORMING_REVIEW"
                    rows.append(dict(name=name, signature=list(signature(s)), size=size,
                                     classification="REVIEW_REQUIRED", deletion_authorized=False))
                counts[key]["files"] += 1
                counts[key]["bytes"] += size
        require(signature(os.fstat(fd)) == signature(root), "ROOT_CHANGED")
        check = open_root(scope, allowed)
        try:
            require(signature(os.fstat(check)) == signature(root), "ROOT_CHANGED")
        finally:
            os.close(check)
        require(complete and time.monotonic() < deadline and not counts["OTHER_ERROR"]["files"], "INCOMPLETE")
    finally:
        os.close(fd)
    rows.sort(key=lambda x: x["name"])
    body = dict(schema="CAPITAL_AI_SCRIPT_NAMING_REVIEW@1", scope=scope,
                source_sha=source_sha, pr_heads=pr_heads,
                mode="PARTIAL_REVIEW_ONLY" if counts["EPERM"]["files"] else "NAMING_REVIEW_ONLY",
                complete=False, collector_allowed=False, authority_granted=False,
                deletion_authorized=False, candidates=rows,
                contract_sha256=hashlib.sha256(canonical(contract)).hexdigest())
    digest = hashlib.sha256(canonical(body)).hexdigest()
    return body, dict(counts=counts, entries=visited, manifest_sha256=digest,
                      candidate_count=len(rows), candidate_bytes=sum(x["size"] for x in rows),
                      contents_read=0, deletion_authorized=False, collector_allowed=False,
                      architecture_evidence="NOT_PROVEN", files_deleted=0, files_moved=0)

def review_private(scope, **kwargs):
    require("allowed" not in kwargs, "PRODUCTION_SCOPE")
    body, summary = review(scope, **kwargs)
    require(persist_private(body) == summary["manifest_sha256"], "MANIFEST_HASH")
    return summary
