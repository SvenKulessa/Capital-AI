"""Read-only Drive metadata review. Injected trusted provider; no mutation ports."""
import hashlib
import re
from pathlib import PurePosixPath
from acodex_architecture_policy import architecture_keep, contract_valid, name_conforms
from acodex_architecture_classifier import canonical, classify, require, MAX_MANIFEST, persist_private
from acodex_owner_review import load_private

ID = re.compile(r"[A-Za-z0-9_-]{10,200}", re.ASCII)
VERSION = re.compile(r"[1-9][0-9]{0,19}", re.ASCII)
RETIRED = re.compile(r"(?<![a-z0-9])(?:rusti|nats)(?![a-z0-9])", re.ASCII)
MAX_PAGES = 100
MAX_ROWS = 1000

def valid_id(value):
    return isinstance(value, str) and ID.fullmatch(value) is not None

def retirement_review(name, contract):
    """Retirement is an advisory signal; existing KEEP policy stays binding."""
    lower = name.casefold()
    retired = RETIRED.search(lower) is not None
    # Preserve all existing markers except the retirement label itself.
    remaining = RETIRED.sub("", lower)
    if architecture_keep(remaining) or lower.startswith(".") or "langgraph" in lower:
        return "KEEP"
    if retired:
        return "RETIREMENT_REVIEW"
    if architecture_keep(name) or name_conforms(name, contract):
        return "KEEP"
    if PurePosixPath(name).suffix.casefold().lstrip(".") not in contract["allowedExtensions"]:
        return "KEEP"
    return "HOLD_EVIDENCE"

def metadata(row, folder):
    require(type(row) is dict, "METADATA")
    require(valid_id(row.get("id")) and row["id"] != folder, "FILE_ID")
    require(row.get("parents") == [folder] and row.get("trashed") is False, "PARENT")
    name = row.get("name")
    require(isinstance(name, str) and 0 < len(name) <= 255 and name not in (".", "..")
            and "/" not in name and chr(92) not in name
            and all(32 <= ord(c) != 127 for c in name), "NAME")
    version = row.get("version")
    require(isinstance(version, str) and VERSION.fullmatch(version), "VERSION")
    mime = row.get("mimeType")
    require(isinstance(mime, str) and 0 < len(mime) <= 255, "MIME")
    return dict(id=row["id"], name=name, version=version, mimeType=mime,
                parents=[folder], trashed=False)

def inventory(provider, *, folder, contract, source_sha, pr_heads):
    """Provider must authenticate its own authority; caller claims are insufficient.
    Ports: assert_read_authorized(folder), get_metadata(id), list_page(folder, token).
    No content reads, recursive traversal, credentials, or write calls.
    """
    require(contract_valid(contract), "NAMING_CONTRACT")
    classify([], source_sha=source_sha, pr_heads=pr_heads)
    require(valid_id(folder) and folder == contract.get("driveFolderId"), "FOLDER_SCOPE")
    require(provider.assert_read_authorized(folder) is True, "READ_AUTHORITY")
    def check_folder():
        f = provider.get_metadata(folder)
        require(type(f) is dict and f.get("id") == folder
                and f.get("mimeType") == "application/vnd.google-apps.folder"
                and f.get("trashed") is False, "FOLDER_IDENTITY")
        v = f.get("version")
        require(isinstance(v, str) and VERSION.fullmatch(v), "FOLDER_VERSION")
        return v
    fv = check_folder()
    def listing():
        rows = {}
        seen = set()
        token = None
        for _ in range(MAX_PAGES):
            page = provider.list_page(folder, token)
            require(type(page) is dict and type(page.get("files")) is list
                    and "nextPageToken" in page and page.get("incompleteSearch") is False, "PAGE")
            for raw in page["files"]:
                row = metadata(raw, folder)
                require(row["id"] not in rows, "DUPLICATE_ID")
                rows[row["id"]] = row
                require(len(rows) <= MAX_ROWS, "ROW_LIMIT")
            token = page["nextPageToken"]
            if token is None:
                return rows
            require(isinstance(token, str) and 0 < len(token) <= 4096
                    and token not in seen, "PAGE_TOKEN")
            seen.add(token)
        raise ValueError("PAGE_LIMIT")
    rows = listing()
    entries = []
    counts = dict(KEEP=0, RETIREMENT_REVIEW=0, HOLD_EVIDENCE=0)
    for key in sorted(rows):
        row = rows[key]
        require(metadata(provider.get_metadata(key), folder) == row, "VERSION_OR_ID_DRIFT")
        status = ("KEEP" if row["mimeType"].startswith("application/vnd.google-apps.")
                  else retirement_review(row["name"], contract))
        counts[status] += 1
        entries.append(dict(row, status=status, runtime_retirement="OWNER_REPORTED_NOT_PROVEN",
                            dependency_evidence="NOT_PROVEN", deletion_authorized=False))
    require(listing() == rows and check_folder() == fv, "LISTING_DRIFT")
    body = dict(schema="CAPITAL_AI_DRIVE_OWNER_REVIEW@1", mode="HOLD_ONLY",
                source_sha=source_sha, pr_heads=pr_heads, folder_id=folder,
                folder_version=fv, entries=entries, approved_entries=[],
                collector_allowed=False, authority_granted=False, deletion_authorized=False)
    payload = canonical(body)
    require(len(payload) <= MAX_MANIFEST, "MANIFEST_LIMIT")
    return body, dict(counts=counts, manifest_sha256=hashlib.sha256(payload).hexdigest(),
                      contents_read=0, drive_mutations=0, deletion_authorized=False)

def save_review(body, *, root="/var/lib/acodex-security"):
    require(body.get("schema") == "CAPITAL_AI_DRIVE_OWNER_REVIEW@1"
            and body.get("mode") == "HOLD_ONLY" and body.get("approved_entries") == []
            and all(body.get(k) is False for k in ("collector_allowed", "authority_granted", "deletion_authorized"))
            and all(e.get("deletion_authorized") is False for e in body["entries"]), "REVIEW_BOUNDARY")
    pin = persist_private(body, root=root)
    require(load_private(pin, root=root) == body, "MANIFEST_READBACK")
    return pin
