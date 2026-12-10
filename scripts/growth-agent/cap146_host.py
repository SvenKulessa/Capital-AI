"""Opt-in CAP146 host inspection, never execution or authority.

Only the existing owner worker constructs the authenticated transport. Historical
contract pins remain independent of current main and checkout profile identities.
"""
import base64
import hashlib
import hmac
from pathlib import Path

from domain_profile_binding import SOURCES, MAX_SOURCE_BYTES, load_domain_profiles, _read_source
from operating_contract import CONTRACT, SCHEMA, SHA, DIGEST, REPOSITORY, load_json, validate_candidate, _same

HISTORICAL = {"base_sha": "2d92f563d718a051a49501a9a0e3113c7dd42563",
              "root_blob": "32dc64b734973693e66728633fbc5c5088e50302",
              "app_blob": "7eac9a53af2370fb6f945a942ec541dbffa14254",
              "trust_blob": "2e8f21daca92a1a786b4818957d6c74071f1a53a"}
CONTRACT_DIGEST = "6dda2ed58935cdeef796426a1701d822bab93b32ca3eca283defc9e03b783b1a"
SCHEMA_DIGEST = "8e9ba480a29d2661cd7bcbd45aa1572d167b9c09c5fb5d75cf8aa169d1b773f2"
REPO_ID = 1293009324


def git_blob_id(raw):
    return hashlib.sha1(b"blob " + str(len(raw)).encode("ascii") + b"\0" + raw,
                        usedforsecurity=False).hexdigest()


class ProfileSourceReader:
    """Fixed-path GET only. Transport is constructed by authenticated owner host."""
    def __init__(self, http):
        self._http = http

    def main(self):
        value = self._http.github_profile("/branches/main")
        sha = value.get("commit", {}).get("sha")
        if value.get("name") != "main" or not isinstance(sha, str) or not SHA.fullmatch(sha):
            raise ValueError("CAP146_MAIN_NOT_PROVEN")
        return sha

    def read(self, commit, path):
        if path not in SOURCES or not isinstance(commit, str) or not SHA.fullmatch(commit):
            raise ValueError("CAP146_SOURCE_SCOPE")
        item = self._http.github_profile("/contents/" + path + "?ref=" + commit)
        if (item.get("path") != path or item.get("type") != "file"
                or item.get("encoding") != "base64" or type(item.get("size")) is not int
                or not 0 < item["size"] <= MAX_SOURCE_BYTES
                or not isinstance(item.get("sha"), str) or not SHA.fullmatch(item["sha"])
                or not isinstance(item.get("content"), str)
                or len(item["content"]) > 250000):
            raise ValueError("CAP146_BLOB_METADATA")
        raw = base64.b64decode(item["content"].replace("\n", ""), validate=True)
        if len(raw) != item["size"] or not hmac.compare_digest(git_blob_id(raw), item["sha"]):
            raise ValueError("CAP146_BLOB_INTEGRITY")
        return raw


def bundle_digest(raw):
    digest = hashlib.sha256(b"CAPITAL_AI_SOLO2_DOMAIN_BUNDLE@1\x00")
    for path in SOURCES:
        digest.update(path.encode("ascii") + b"\x00")
        digest.update(hashlib.sha256(raw[path]).digest())
    return digest.hexdigest()


def inspect_host(root, *, reader, expected_main, expected_head, verify_checkout, verify_git_binding,
                 checkpoint_metadata=None):
    """Trusted in-process composition only; never consume task-supplied callbacks."""
    if not all(isinstance(s, str) and SHA.fullmatch(s) for s in (expected_main, expected_head)):
        raise ValueError("CAP146_EXACT_PINS_REQUIRED")
    if not isinstance(reader, ProfileSourceReader) or not callable(verify_checkout):
        raise ValueError("CAP146_HOST_REQUIRED")
    verify_checkout(expected_head)
    if reader.main() != expected_main:
        raise ValueError("CAP146_MAIN_DRIFT")
    tree_blobs = verify_git_binding(expected_main, expected_head)
    if (type(tree_blobs) is not dict or set(tree_blobs) != set(SOURCES)
            or not all(isinstance(oid, str) and SHA.fullmatch(oid) for oid in tree_blobs.values())):
        raise ValueError("CAP146_PROFILE_TREE_NOT_PROVEN")
    root = Path(root)
    contract = load_json(root / CONTRACT)
    schema = load_json(root / SCHEMA)
    validate_candidate(contract, schema, expected_digest=CONTRACT_DIGEST,
                       expected_schema_digest=SCHEMA_DIGEST, expected_source=HISTORICAL)
    remote = {path: reader.read(expected_head, path) for path in SOURCES}
    if any(not hmac.compare_digest(git_blob_id(remote[p]), tree_blobs[p]) for p in SOURCES):
        raise ValueError("CAP146_PROFILE_TREE_MISMATCH")
    local = {path: _read_source(root, path) for path in SOURCES}
    if any(not hmac.compare_digest(remote[p], local[p]) for p in SOURCES):
        raise ValueError("CAP146_PROFILE_BYTES_MISMATCH")
    bundle = load_domain_profiles(root)
    if (bundle["bundle_sha256"] != bundle_digest(remote)
            or bundle["permission_expansion"] is not False or bundle["provider_access"] is not False):
        raise ValueError("CAP146_BUNDLE_MISMATCH")
    if any(not hmac.compare_digest(remote[p], _read_source(root, p)) for p in SOURCES):
        raise ValueError("CAP146_PROFILE_DRIFT")
    verify_checkout(expected_head)
    if reader.main() != expected_main:
        raise ValueError("CAP146_MAIN_DRIFT")
    result = {"schema": "CAPITAL_AI_CAP146_HOST_INSPECTION@1", "repository": REPOSITORY,
              "repository_id": REPO_ID, "historical_sha": HISTORICAL["base_sha"],
              "main_sha": expected_main, "checkout_sha": expected_head,
              "contract_digest": CONTRACT_DIGEST, "schema_digest": SCHEMA_DIGEST,
              "profile_bundle_digest": bundle["bundle_sha256"],
              "profile_blobs": {p: git_blob_id(remote[p]) for p in SOURCES},
              "activation": False, "authority_granted": False,
              "status": "HOST_INSPECTION_ONLY"}
    if checkpoint_metadata is not None and not _same(checkpoint_metadata, result):
        raise ValueError("CAP146_CHECKPOINT_MISMATCH")
    return result
