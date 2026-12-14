"""Private classification of explicitly supplied file evidence; no deletion or scan."""
import hashlib
import json
import os
import re
import stat
from pathlib import Path
from acodex_secure_cleaner import protected, open_root

SCOPES = ("/public", "/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared",
          "/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/exports")
PRIVATE = "/var/lib/acodex-security"
MAX_ROWS = 1000
MAX_MANIFEST = 2 * 1024 * 1024
HEX = re.compile(r"[0-9a-f]{64}")
SHA = re.compile(r"[0-9a-f]{40}")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def canonical(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=True,
                      allow_nan=False).encode("ascii")


def classify(rows, *, source_sha, pr_heads):
    """Trusted caller supplies already verified evidence, not arbitrary job payloads.

    Evidence assertions are not independently authenticated here. Never grants
    filesystem authority. No inference from age, extension or duplicate alone.
    """
    require(isinstance(source_sha, str) and SHA.fullmatch(source_sha), "SOURCE_SHA")
    require(type(pr_heads) is dict and len(pr_heads) <= 100, "PR_HEADS")
    require(all(type(k) is int and k > 0 and isinstance(v, str) and SHA.fullmatch(v)
                for k, v in pr_heads.items()), "PR_HEADS")
    require(type(rows) is list and len(rows) <= MAX_ROWS, "ROW_LIMIT")
    entries = []
    seen = set()
    counts = {k: {"files": 0, "bytes": 0} for k in
              ("KEEP", "ARCHIVE", "DELETE_CANDIDATE", "REVIEW_REQUIRED")}
    for row in rows:
        require(type(row) is dict and set(row) == {
            "scope", "name", "sha256", "size", "device", "inode",
            "source_sha", "pr_heads", "active", "superseded", "restore_verified",
            "sync_excluded", "handles_excluded", "pins_verified"
        }, "ROW_SCHEMA")
        scope, name = row["scope"], row["name"]
        require(scope in SCOPES and isinstance(name, str) and
                0 < len(name) <= 255 and name not in (".", "..") and
                "/" not in name and "\\" not in name and
                all(32 <= ord(ch) != 127 for ch in name), "PATH_SCOPE")
        require(isinstance(row["sha256"], str) and HEX.fullmatch(row["sha256"]), "HASH")
        require(all(type(row[k]) is int and 0 <= row[k] <= 2**63-1
                    for k in ("size", "device", "inode")), "IDENTITY")
        require((scope, name) not in seen, "DUPLICATE_PATH")
        seen.add((scope, name))
        keys = ("active", "superseded", "restore_verified", "sync_excluded",
                "handles_excluded", "pins_verified")
        require(all(row[k] is None or type(row[k]) is bool for k in keys), "EVIDENCE_TYPE")
        require(isinstance(row["source_sha"], str) and SHA.fullmatch(row["source_sha"]),
                "ROW_SOURCE")
        require(type(row["pr_heads"]) is dict and len(row["pr_heads"]) <= 100 and
                all(type(k) is int and k > 0 and isinstance(v, str) and SHA.fullmatch(v)
                    for k, v in row["pr_heads"].items()), "ROW_PR_HEADS")
        bound = row["source_sha"] == source_sha and row["pr_heads"] == pr_heads
        # Executables, hidden files, runtime markers and unknown document types
        # remain protected. Only narrow historical artifact suffixes qualify.
        suffix = Path(name).suffix.casefold()
        if protected(name) or suffix in {".sh", ".py", ".js", ".mjs", ".so", ".apk"} or row["active"] is True:
            status = "KEEP"
        elif not bound or row["active"] is not False or row["pins_verified"] is not True:
            status = "REVIEW_REQUIRED"
        elif suffix not in {".patch", ".diff", ".zip", ".pdf", ".md", ".txt"}:
            status = "REVIEW_REQUIRED"
        elif row["superseded"] is not True:
            status = "REVIEW_REQUIRED"
        elif all(row[k] is True for k in ("restore_verified", "sync_excluded", "handles_excluded")):
            status = "DELETE_CANDIDATE"
        else:
            status = "ARCHIVE"
        item = dict(row, classification=status, deletion_authorized=False)
        entries.append(item)
        counts[status]["files"] += 1
        counts[status]["bytes"] += row["size"]
    body = {"schema": "CAPITAL_AI_ARCHITECTURE_CLEANER@1",
            "mode": "DRY_RUN", "source_sha": source_sha, "pr_heads": pr_heads,
            "entries": entries, "authority_granted": False}
    payload = canonical(body)
    require(len(payload) <= MAX_MANIFEST, "MANIFEST_LIMIT")
    digest = hashlib.sha256(payload).hexdigest()
    return body, {"counts": counts, "manifest_sha256": digest,
                  "authority_granted": False, "files_deleted": 0, "files_moved": 0}


def persist_private(body, *, root=PRIVATE):
    """Create-only private manifest; never overwrites or removes a file.

    root is fixed in production; alternate root is for trusted synthetic tests.
    A failed write may leave a partial file; no automatic deletion/rollback.
    """
    payload = canonical(body)
    require(len(payload) <= MAX_MANIFEST, "MANIFEST_LIMIT")
    digest = hashlib.sha256(payload).hexdigest()
    fd = open_root(root, (root,))
    try:
        s = os.fstat(fd)
        require(s.st_uid == os.geteuid() and stat.S_IMODE(s.st_mode) == 0o700,
                "PRIVATE_ROOT")
        name = "architecture-cleaner-" + digest + ".json"
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW | os.O_CLOEXEC
        out = os.open(name, flags, 0o600, dir_fd=fd)
        with os.fdopen(out, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        os.fsync(fd)
        return digest
    finally:
        os.close(fd)
