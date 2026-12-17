"""Owner review of pinned naming manifests. No content reads of candidates or deletion."""
import hashlib
import json
import os
import stat
from pathlib import Path
from acodex_secure_cleaner import open_root, protected, signature, FILE_FLAGS
from acodex_architecture_classifier import canonical, classify, persist_private, require, PRIVATE, SCOPES, HEX, MAX_MANIFEST
from acodex_architecture_policy import contract_valid, name_conforms

def _unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "DUPLICATE_JSON_KEY")
        result[key] = value
    return result

def decode_manifest(data):
    """Restore only the typed top-level PR map; preserve original canonical bytes."""
    body = json.loads(data, object_pairs_hook=_unique_pairs)
    require(type(body) is dict, "JSON_SCHEMA")
    heads = body.get("pr_heads")
    require(type(heads) is dict and len(heads) <= 100, "PR_HEADS")
    require(all(type(k) is str and k.isascii() and k.isdecimal()
                and len(k) <= 20 and int(k) > 0 and str(int(k)) == k
                for k in heads), "PR_HEADS")
    body["pr_heads"] = {int(k): v for k, v in heads.items()}
    classify([], source_sha=body.get("source_sha"), pr_heads=body["pr_heads"])
    require(canonical(body) == data, "CANONICAL")
    return body

def load_private(pin, *, root=PRIVATE):
    require(isinstance(pin, str) and HEX.fullmatch(pin), "PIN")
    fd = open_root(root, (root,))
    try:
        s = os.fstat(fd)
        require(s.st_uid == os.geteuid() and stat.S_IMODE(s.st_mode) == 0o700, "PRIVATE_ROOT")
        name = "architecture-cleaner-" + pin + ".json"
        before = os.stat(name, dir_fd=fd, follow_symlinks=False)
        require(stat.S_ISREG(before.st_mode) and before.st_nlink == 1
                and before.st_uid == os.geteuid() and stat.S_IMODE(before.st_mode) == 0o600
                and before.st_dev == s.st_dev and before.st_size <= MAX_MANIFEST, "MANIFEST_METADATA")
        with os.fdopen(os.open(name, FILE_FLAGS, dir_fd=fd), "rb") as stream:
            require(signature(os.fstat(stream.fileno())) == signature(before), "MANIFEST_CHANGED")
            data = stream.read(MAX_MANIFEST + 1)
            require(signature(os.fstat(stream.fileno())) == signature(before), "MANIFEST_CHANGED")
        require(signature(os.stat(name, dir_fd=fd, follow_symlinks=False)) == signature(before), "MANIFEST_CHANGED")
        require(len(data) == before.st_size and hashlib.sha256(data).hexdigest() == pin, "MANIFEST_HASH")
        return decode_manifest(data)
    finally:
        os.close(fd)

def prepare(inputs, *, contract, source_sha, pr_heads, reviewed_head, allowed=SCOPES[:2]):
    """Revalidate metadata only. Every row remains HOLD until independent evidence exists."""
    require(contract_valid(contract), "NAMING_CONTRACT")
    classify([], source_sha=source_sha, pr_heads=pr_heads)
    require(isinstance(reviewed_head, str) and len(reviewed_head)==40
            and all(c in "0123456789abcdef" for c in reviewed_head), "REVIEW_HEAD")
    require(type(inputs) is list and len(inputs)==2, "INPUT_COUNT")
    contract_digest = hashlib.sha256(canonical(contract)).hexdigest()
    rows = []
    seen = set()
    pins = []
    counts = {k: {"files":0,"bytes":0} for k in ("KEEP","CHANGED_OR_UNAVAILABLE","HOLD_EVIDENCE")}
    for pin, body in inputs:
        require(isinstance(pin,str) and HEX.fullmatch(pin) and hashlib.sha256(canonical(body)).hexdigest()==pin, "INPUT_HASH")
        require(type(body) is dict and body.get("schema")=="CAPITAL_AI_SCRIPT_NAMING_REVIEW@1"
                and body.get("mode") in ("NAMING_REVIEW_ONLY","PARTIAL_REVIEW_ONLY")
                and all(body.get(k) is False for k in ("complete","collector_allowed","authority_granted","deletion_authorized"))
                and body.get("contract_sha256")==contract_digest, "INPUT_SCHEMA")
        # E17 snapshot is historical. A changed context never establishes dependency evidence.
        scope=body.get("scope")
        require(scope in allowed and scope not in seen, "SCOPE")
        seen.add(scope)
        pins.append(pin)
        candidates=body.get("candidates")
        require(type(candidates) is list and len(candidates)<=1000, "ROW_LIMIT")
        fd=open_root(scope,allowed)
        try:
            root=os.fstat(fd)
            require(root.st_uid==os.geteuid() and not root.st_mode & 0o022, "ROOT_MODE")
            names=set()
            for row in candidates:
                require(type(row) is dict and set(row)=={"name","signature","size","classification","deletion_authorized"}, "ROW_SCHEMA")
                name=row["name"]
                require(isinstance(name,str) and 0<len(name)<=255 and name not in (".","..")
                        and "/" not in name and chr(92) not in name and all(ord(c)>=32 and ord(c)!=127 for c in name)
                        and name not in names, "NAME")
                names.add(name)
                size=row["size"]
                require(type(size) is int and 0<=size<=2**63-1 and type(row["signature"]) is list
                        and len(row["signature"])==8 and all(type(x) is int for x in row["signature"])
                        and row["classification"]=="REVIEW_REQUIRED" and row["deletion_authorized"] is False, "ROW_VALUE")
                if protected(name) or name_conforms(name,contract) or Path(name).suffix.casefold().lstrip(".") not in contract["allowedExtensions"]:
                    status="KEEP"
                else:
                    try:
                        s=os.stat(name,dir_fd=fd,follow_symlinks=False)
                        valid=(stat.S_ISREG(s.st_mode) and s.st_nlink==1 and s.st_uid==os.geteuid()
                               and not s.st_mode & 0o022 and s.st_dev==root.st_dev
                               and list(signature(s))==row["signature"] and s.st_size==size)
                    except OSError:
                        valid=False
                    status="HOLD_EVIDENCE" if valid else "CHANGED_OR_UNAVAILABLE"
                rows.append(dict(scope=scope,name=name,signature=row["signature"],size=size,
                                 status=status,source_manifest=pin,content_sha256=None,
                                 startup_pins="NOT_PROVEN",architecture="NOT_PROVEN",
                                 restore="NOT_PROVEN",sync="NOT_PROVEN",handles="NOT_PROVEN",
                                 deletion_authorized=False))
                counts[status]["files"]+=1
                counts[status]["bytes"]+=size
            require(signature(os.fstat(fd))==signature(root),"ROOT_CHANGED")
            check=open_root(scope,allowed)
            try:
                require(signature(os.fstat(check))==signature(root),"ROOT_CHANGED")
            finally:
                os.close(check)
        finally:
            os.close(fd)
    require(seen==set(allowed) and len(rows)<=1000,"SCOPE_COVERAGE")
    result=dict(schema="CAPITAL_AI_OWNER_DELETION_REVIEW@1",mode="HOLD_ONLY",
                source_sha=source_sha,reviewed_head=reviewed_head,pr_heads=pr_heads,
                source_manifests=pins,entries=rows,approved_entries=[],
                collector_allowed=False,deletion_authorized=False,authority_granted=False)
    return result,dict(counts=counts,manifest_sha256=hashlib.sha256(canonical(result)).hexdigest(),
                       eligible_count=0,eligible_bytes=0,contents_read=0,files_deleted=0,files_moved=0)
