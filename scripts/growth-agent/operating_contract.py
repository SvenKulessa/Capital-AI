"""CAP-146 candidate validation only. Never grants authority or starts a worker."""
import argparse
from dataclasses import dataclass
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import stat
import sys

CONTRACT = "contracts/platform/AUTONOMOUS_OPERATING_CONTRACT@1.json"
SCHEMA = "contracts/platform/AUTONOMOUS_OPERATING_CONTRACT@1.schema.json"
SHA = re.compile(r"[0-9a-f]{40}\Z")
DIGEST = re.compile(r"[0-9a-f]{64}\Z")
REPOSITORY = "SvenKulessa/Capital-AI"


def _pairs(items):
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError("duplicate JSON field")
        result[key] = value
    return result


def _invalid_constant(value):
    raise ValueError("nonfinite JSON value")


def load_json(path):
    """Read bounded UTF-8 JSON without following links or blocking on FIFOs.

    Reuses the original CAP-146 candidate's descriptor-based file checks.
    File identity is not a trusted digest or a runtime authority decision.
    """
    maximum = 262144
    path = Path(path).absolute()
    if ".." in path.parts or path.name in ("", ".", ".."):
        raise ValueError("unsafe contract path")
    directory_flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
    directory = os.open(path.anchor, directory_flags)
    try:
        for component in path.parts[1:-1]:
            child = os.open(component, directory_flags, dir_fd=directory)
            os.close(directory)
            directory = child
        fd = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC | os.O_NONBLOCK,
                     dir_fd=directory)
        try:
            before = os.fstat(fd)
            if not stat.S_ISREG(before.st_mode) or not 0 < before.st_size <= maximum:
                raise ValueError("unsafe contract file")
            raw = bytearray()
            while len(raw) <= maximum:
                chunk = os.read(fd, min(8192, maximum + 1 - len(raw)))
                if not chunk:
                    break
                raw.extend(chunk)

            def signature(info):
                return (info.st_dev, info.st_ino, info.st_size,
                        info.st_mtime_ns, info.st_ctime_ns)

            if (len(raw) != before.st_size or len(raw) > maximum
                    or signature(before) != signature(os.fstat(fd))
                    or signature(before) != signature(os.stat(
                        path.name, dir_fd=directory, follow_symlinks=False))
                    or signature(before) != signature(os.stat(path, follow_symlinks=False))):
                raise ValueError("contract changed during read")
        finally:
            os.close(fd)
    finally:
        os.close(directory)
    value = json.loads(raw.decode("utf-8", errors="strict"),
                       object_pairs_hook=_pairs, parse_constant=_invalid_constant)
    if type(value) is not dict:
        raise ValueError("contract object required")
    return value


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"),
                                    ensure_ascii=True, allow_nan=False).encode()).hexdigest()


def _same(a, b):
    # JSON boolean is not a JSON number.
    return json.dumps(a, sort_keys=True, separators=(",", ":"), allow_nan=False) == json.dumps(
        b, sort_keys=True, separators=(",", ":"), allow_nan=False)


def _closed_validate(value, schema, root=False):
    """Implement only the exact closed const/object subset used by this schema.

    Reject unsupported schema keywords rather than silently ignoring them.
    This is not a general-purpose Draft 2020-12 implementation.
    """
    if type(schema) is not dict:
        raise ValueError("invalid schema")
    keys = set(schema)
    if root:
        if schema.get("$schema") != "https://json-schema.org/draft/2020-12/schema":
            raise ValueError("schema dialect mismatch")
        if type(schema.get("title")) is not str:
            raise ValueError("schema title missing")
        keys -= {"$schema", "title"}
    if keys == {"const"} or keys == {"type", "const"} and schema["type"] == "array":
        if not _same(value, schema["const"]):
            raise ValueError("contract constant mismatch")
        if schema.get("type") == "array" and type(value) is not list:
            raise ValueError("expected array")
        return
    if (keys != {"type", "additionalProperties", "required", "properties"}
            or schema["type"] != "object" or schema["additionalProperties"] is not False
            or type(schema["properties"]) is not dict or type(schema["required"]) is not list
            or len(schema["required"]) != len(schema["properties"])
            or set(schema["required"]) != set(schema["properties"])
            or type(value) is not dict or set(value) != set(schema["properties"])):
        raise ValueError("closed object mismatch")
    for key, child in schema["properties"].items():
        _closed_validate(value[key], child)


def validate_candidate(contract, schema, *, expected_digest, expected_schema_digest, expected_source):
    """Expected inputs must originate from the trusted caller, not this contract."""
    if not isinstance(expected_digest, str) or not DIGEST.fullmatch(expected_digest):
        raise ValueError("missing trusted digest")
    if not isinstance(expected_schema_digest, str) or not DIGEST.fullmatch(expected_schema_digest):
        raise ValueError("missing trusted schema digest")
    if not hmac.compare_digest(digest(contract), expected_digest) or not hmac.compare_digest(
            digest(schema), expected_schema_digest):
        raise ValueError("digest mismatch")
    _closed_validate(contract, schema, root=True)
    if (type(expected_source) is not dict
            or set(expected_source) != {"base_sha", "root_blob", "app_blob", "trust_blob"}
            or any(not isinstance(v, str) or not SHA.fullmatch(v) for v in expected_source.values())
            or contract.get("source") != expected_source):
        raise ValueError("source binding mismatch")
    if (contract.get("repository") != REPOSITORY
            or contract.get("schema") != "CAPITAL_AI_AUTONOMOUS_OPERATING_CONTRACT@1"
            or type(contract.get("version")) is not int or contract["version"] != 1
            or contract.get("activation") is not False or contract.get("authority_granted") is not False
            or contract.get("projection_status") != "PARTIAL_REQUIREMENTS_PROJECTION"
            or not _same(contract.get("parts"), [1, 2, 3, 4, 5, 6])
            or not _same(contract.get("limits"), {"sessions": 3, "repository_writers": 1,
                                                "repairs": 2, "minutes": 30, "budget_delta_eur": 0})
            or contract.get("watchdog") != {"name": "SUNNY", "advisory_only": True}
            or contract.get("rollback") != {"mode": "disable_candidate_and_restore_reviewed_baseline",
                                            "baseline_sha": expected_source["base_sha"]}):
        raise ValueError("security invariant mismatch")
    return {"status": "PARTIAL_VALIDATED", "authority_granted": False, "activation": False,
            "contract_digest": expected_digest, "schema_digest": expected_schema_digest}


@dataclass(frozen=True)
class ContractBootstrapBinding:
    """Immutable candidate metadata, never a permission or execution token."""
    repository: str
    source_sha: str
    contract_digest: str
    schema_digest: str
    profile_bundle_digest: str

    def checkpoint_metadata(self):
        return {"schema": "CAPITAL_AI_CONTRACT_BOOTSTRAP@1",
                "repository": self.repository, "source_sha": self.source_sha,
                "contract_digest": self.contract_digest,
                "schema_digest": self.schema_digest,
                "profile_bundle_digest": self.profile_bundle_digest,
                "activation": False, "authority_granted": False}


def prepare_contract_bootstrap(root, *, expected_digest, expected_schema_digest,
                               expected_source, current_source_reader,
                               profile_bundle_digest, checkpoint_metadata=None):
    """Validate an inactive contract against independent host-provided pins.

    The trusted host must authenticate current_source_reader and profile metadata.
    No checkpoint, chat text or self-derived digest can grant execution authority.
    Legacy checkpoint migration is deliberately not automatic.
    """
    if not callable(current_source_reader):
        raise ValueError("trusted source reader required")
    if type(profile_bundle_digest) is not str or not DIGEST.fullmatch(profile_bundle_digest):
        raise ValueError("trusted profile digest required")
    if type(expected_source) is not dict:
        raise ValueError("trusted source required")
    expected = dict(expected_source)
    if current_source_reader() != expected:
        raise ValueError("current source mismatch")
    root = Path(root)
    contract = load_json(root / CONTRACT)
    schema = load_json(root / SCHEMA)
    validate_candidate(contract, schema, expected_digest=expected_digest,
                       expected_schema_digest=expected_schema_digest,
                       expected_source=expected)
    if current_source_reader() != expected:
        raise ValueError("source changed during bootstrap")
    binding = ContractBootstrapBinding(REPOSITORY, expected["base_sha"],
                                       expected_digest, expected_schema_digest,
                                       profile_bundle_digest)
    if checkpoint_metadata is not None and not _same(
            checkpoint_metadata, binding.checkpoint_metadata()):
        raise ValueError("checkpoint contract mismatch; explicit migration required")
    return binding


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    args = parser.parse_args()
    # CLI inspection never substitutes self-derived digests for trusted admission.
    try:
        contract, schema = load_json(args.root / CONTRACT), load_json(args.root / SCHEMA)
        _closed_validate(contract, schema, root=True)
        print(json.dumps({"status": "INSPECTION_ONLY", "contract_digest": digest(contract),
                          "schema_digest": digest(schema), "activation": False,
                          "authority_granted": False}, sort_keys=True))
    except (OSError, ValueError, TypeError, RecursionError):
        print('{"status":"BLOCKED","activation":false}', file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
