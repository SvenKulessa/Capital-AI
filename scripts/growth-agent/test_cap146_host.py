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
        self.tree = {p: host.git_blob_id(self.transport.raw[p]) for p in SOURCES}

    def inspect(self, **kw):
        args = dict(reader=host.ProfileSourceReader(self.transport), expected_main=MAIN,
                    expected_head=HEAD, verify_checkout=lambda sha: self.assertEqual(sha, HEAD),
                    verify_git_binding=lambda main, head: self.tree)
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
        self.tree[SOURCES[0]] = host.git_blob_id(self.transport.raw[SOURCES[0]])
        with self.assertRaisesRegex(ValueError, "CAP146_PROFILE_BYTES_MISMATCH"):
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

    def test_requires_main_ancestry_before_profile_reads(self):
        with patch.object(worker, "command", side_effect=ValueError("not an ancestor")) as call:
            with self.assertRaisesRegex(ValueError, "CAP146_MAIN_ANCESTRY_NOT_PROVEN"):
                self.inspect(verify_git_binding=worker.verify_cap146_git_binding)
            self.assertEqual(self.transport.mains, [MAIN])
            command_args = call.call_args.args[0]
            self.assertIn("--no-replace-objects", command_args)
            self.assertEqual(command_args[-4:], ["merge-base", "--is-ancestor", MAIN, HEAD])
            self.assertEqual(call.call_count, 1)

    def test_remote_blob_must_match_commit_tree(self):
        self.tree[SOURCES[0]] = "f" * 40
        with self.assertRaisesRegex(ValueError, "CAP146_PROFILE_TREE_MISMATCH"):
            self.inspect()

    def test_commit_tree_requires_all_exact_regular_paths(self):
        entries = [f"100644 blob {self.tree[p]}\t{p}" for p in SOURCES]
        with patch.object(worker, "command", side_effect=["", "\n".join(entries)]) as call:
            self.assertEqual(worker.verify_cap146_git_binding(MAIN, HEAD), self.tree)
            self.assertEqual(call.call_args.args[0][-len(SOURCES):], list(SOURCES))
        for bad in (entries[:-1], [entries[0].replace("100644", "120000"), *entries[1:]],
                    [*entries[:-1], entries[0]]):
            with self.subTest(entries=bad):
                with patch.object(worker, "command", side_effect=["", "\n".join(bad)]):
                    with self.assertRaisesRegex(ValueError, "CAP146_PROFILE_TREE_NOT_PROVEN"):
                        worker.verify_cap146_git_binding(MAIN, HEAD)


if __name__ == "__main__":
    unittest.main()
