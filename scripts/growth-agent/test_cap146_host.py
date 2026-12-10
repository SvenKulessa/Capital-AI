"""CAP146 host admission: synthetic authenticated transport, never live credentials."""
import base64
import copy
from pathlib import Path
import unittest
from unittest.mock import patch

import cap146_host as host
import acodex_owner_worker as worker
from domain_profile_binding import SOURCES, _read_source
from provider_adapters import SafeHTTP

ROOT = Path(__file__).resolve().parents[2]
MAIN = "a" * 40
HEAD = "b" * 40


class Transport:
    def __init__(self):
        self.raw = {p: _read_source(ROOT, p) for p in SOURCES}
        self.mains = [MAIN, MAIN]

    def github_profile(self, path):
        if path == "/branches/main":
            return {"name": "main", "commit": {"sha": self.mains.pop(0)}}
        name, ref = path.removeprefix("/contents/").split("?ref=")
        if ref != HEAD:
            raise ValueError("wrong ref")
        raw = self.raw[name]
        return {"path": name, "type": "file", "encoding": "base64",
                "size": len(raw), "sha": host.git_blob_id(raw),
                "content": base64.b64encode(raw).decode()}


class HostTests(unittest.TestCase):
    def setUp(self):
        self.transport = Transport()

    def inspect(self, **kw):
        args = dict(reader=host.ProfileSourceReader(self.transport), expected_main=MAIN,
                    expected_head=HEAD, verify_checkout=lambda sha: self.assertEqual(sha, HEAD))
        args.update(kw)
        return host.inspect_host(ROOT, **args)

    def test_h01_wrong_owner(self):
        self.owner_failure("other", host.REPO_ID)

    def test_h02_wrong_repo(self):
        self.owner_failure(worker.OWNER, 1)

    def owner_failure(self, owner, repo_id):
        import json
        responses = ["--hostname --user --no-refresh", "synthetic-token",
                     json.dumps({"login": owner}), json.dumps({"id": repo_id,
                     "full_name": worker.REPO, "owner": {"login": worker.OWNER},
                     "permissions": {"pull": True}})]
        with patch.object(worker.audit, "metadata", return_value="VERIFIED_METADATA"), \
             patch.object(worker, "command", side_effect=responses), self.assertRaises(ValueError):
            worker.owner_environment(ROOT)

    def test_h03_wrong_main(self):
        self.transport.mains = ["c" * 40]
        with self.assertRaises(ValueError):
            self.inspect()

    def test_h04_historical_pin(self):
        with patch.object(host, "HISTORICAL", {**host.HISTORICAL, "base_sha": "0"*40}), self.assertRaises(ValueError):
            self.inspect()

    def test_h05_contract_digest(self):
        with patch.object(host, "CONTRACT_DIGEST", "0"*64), self.assertRaises(ValueError):
            self.inspect()

    def test_h06_schema_digest(self):
        with patch.object(host, "SCHEMA_DIGEST", "0"*64), self.assertRaises(ValueError):
            self.inspect()

    def test_h07_bundle_drift(self):
        self.transport.raw[SOURCES[0]] += b" "
        with self.assertRaises(ValueError):
            self.inspect()

    def test_h08_source_drift(self):
        self.transport.mains = [MAIN, "c"*40]
        with self.assertRaises(ValueError):
            self.inspect()

    def test_h09_checkpoint_authority(self):
        result = self.inspect()
        self.transport = Transport()
        result["authority_granted"] = True
        with self.assertRaises(ValueError):
            self.inspect(checkpoint_metadata=result)

    def test_h10_unauthenticated_and_path_scope(self):
        with self.assertRaises(ValueError):
            SafeHTTP().github_profile("/branches/main")
        with self.assertRaises(ValueError):
            SafeHTTP(github_token="synthetic").github_profile("/contents/secret?ref="+HEAD)
        with self.assertRaises(ValueError):
            self.inspect(reader=lambda: {})

    def test_h11_valid(self):
        result = self.inspect()
        self.assertEqual(result["historical_sha"], host.HISTORICAL["base_sha"])
        self.assertEqual(result["main_sha"], MAIN)
        self.assertEqual(result["checkout_sha"], HEAD)
        self.assertEqual(set(result["profile_blobs"]), set(SOURCES))

    def test_h12_no_activation(self):
        result = self.inspect()
        self.assertIs(result["activation"], False)
        self.assertIs(result["authority_granted"], False)
        self.assertEqual(result["status"], "HOST_INSPECTION_ONLY")

    def test_invalid_blob_hash(self):
        original = self.transport.github_profile
        def tampered(path):
            result = original(path)
            if path != "/branches/main":
                result["sha"] = "0"*40
            return result
        self.transport.github_profile = tampered
        with self.assertRaises(ValueError):
            self.inspect()


if __name__ == "__main__":
    unittest.main()
