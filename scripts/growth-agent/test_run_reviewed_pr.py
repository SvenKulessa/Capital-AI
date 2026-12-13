"""Private, recent approval files are not inferred from PR content."""
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
import unittest
from dataclasses import replace
from unittest.mock import patch
import run_reviewed_pr as reviewed
from continuous_pr_supervisor import Candidate

sys.path.insert(0, str(Path(__file__).parent))
from run_reviewed_pr import assessment_from_private_file, checkpoint_task_id

def approval(expiration):
    return {"schema": "CAPITAL_AI_TRUSTED_PR_ASSESSMENT@1",
            "pr": 42, "head_sha": "a" * 40, "base_sha": "b" * 40,
            "expires_at": expiration.isoformat(),
            "review": {"scope_complete": True, "trust_boundaries_clear": True,
                       "no_active_hold": True, "applicable_checks_green": True}}

class TrustedApprovalTests(unittest.TestCase):
    def write(self, root, expiry):
        p = Path(root) / "assessment.json"
        p.write_text(json.dumps(approval(expiry)), encoding="utf8")
        p.chmod(0o600)
        return p

    def test_private_fresh_assessment_is_accepted(self):
        with tempfile.TemporaryDirectory() as root:
            p = self.write(root, datetime.now(timezone.utc) + timedelta(minutes=5))
            record, trusted = assessment_from_private_file(str(p), pr_number=42)
            self.assertTrue(trusted.approved())
            self.assertEqual(record["pr"], 42)

    def test_stale_too_long_wrong_scope_and_public_permissions_fail(self):
        with tempfile.TemporaryDirectory() as root:
            now = datetime.now(timezone.utc)
            for expiry in (now - timedelta(seconds=1), now + timedelta(hours=2)):
                with self.subTest(expiry=expiry):
                    p = self.write(root, expiry)
                    with self.assertRaises(ValueError):
                        assessment_from_private_file(str(p), pr_number=42)
            p = self.write(root, now + timedelta(minutes=5))
            with self.assertRaises(ValueError):
                assessment_from_private_file(str(p), pr_number=99)
            p.chmod(0o644)
            with self.assertRaises(ValueError):
                assessment_from_private_file(str(p), pr_number=42)

    def test_checkpoint_scope_prevents_cross_pr_and_cross_head_replay(self):
        head = "a" * 40
        current = checkpoint_task_id("same-job", 42, head, merge=True)
        self.assertEqual(current, checkpoint_task_id("same-job", 42, head, merge=True))
        self.assertNotEqual(current, checkpoint_task_id("same-job", 43, head, merge=True))
        self.assertNotEqual(current, checkpoint_task_id("same-job", 42, "b" * 40, merge=True))
        self.assertNotEqual(current, checkpoint_task_id("same-job", 42, head, merge=False))
        self.assertNotEqual(current, checkpoint_task_id("another-job", 42, head, merge=True))
        self.assertTrue(current.startswith("pr-42-"))
        self.assertNotIn("same-job", current)

    def test_checkpoint_scope_rejects_invalid_task_and_sha(self):
        for task_id, number, head in (
            ("../other", 42, "a" * 40),
            ("hidden/name", 42, "a" * 40),
            ("valid", True, "a" * 40),
            ("valid", 0, "a" * 40),
            ("valid", 42, "not-a-head"),
        ):
            with self.subTest(task=task_id, pr=number):
                with self.assertRaises(ValueError):
                    checkpoint_task_id(task_id, number, head, merge=True)

    def test_symlink_and_relative_paths_fail(self):
        with tempfile.TemporaryDirectory() as root:
            p = self.write(root, datetime.now(timezone.utc) + timedelta(minutes=5))
            alias = Path(root) / "link.json"
            alias.symlink_to(p)
            with self.assertRaises(ValueError):
                assessment_from_private_file(str(alias), pr_number=42)
            with self.assertRaises(ValueError):
                assessment_from_private_file("relative.json", pr_number=42)


class BoundReviewedExecutorTests(unittest.TestCase):
    """Real durable graph/filesystem; fixture host grants and provider responses."""
    def setUp(self):
        from test_durable_loop import FakeTransport
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve() / "state"
        self.root.mkdir(mode=0o700)
        for name in ("checkpoints", "approvals"):
            (self.root / name).mkdir(mode=0o700)
        self.boot = "11111111-2222-3333-4444-555555555555"
        self.addCleanup(patch.stopall)
        patch.object(reviewed, "_PRIVATE_ROOT", self.root).start()
        patch.object(reviewed, "_current_boot_id", return_value=self.boot).start()
        info = self.root.stat()
        self.binding = reviewed.TrustedHostBinding("SvenKulessa/Capital-AI", 1293009324,
                                                   self.boot, os.geteuid(), info.st_dev, info.st_ino)
        self.candidate = Candidate(42, "b" * 40)
        self.payload = approval(datetime.now(timezone.utc) + timedelta(minutes=5))
        self.payload.update(head_sha="b" * 40, base_sha="a" * 40)
        self.file = self.root / "approvals" / "42.json"
        self.write_approval()
        self.http = FakeTransport()
        self.grant = lambda candidate, base: reviewed.Authority(allow_changes=True, allow_merge=True)

    def write_approval(self):
        self.file.write_text(json.dumps(self.payload), encoding="utf8")
        self.file.chmod(0o600)

    def execute(self, **kwargs):
        return reviewed.execute_reviewed_candidate(
            self.candidate, http=self.http, host_binding=kwargs.get("binding", self.binding),
            authority_reader=kwargs.get("reader", self.grant))

    def test_exact_host_grant_uses_real_durable_graph_and_replays_without_second_put(self):
        first = self.execute()
        self.assertEqual(first["status"], "MERGED")
        self.assertEqual(self.http.mutations, 1)
        self.assertEqual(self.execute()["status"], "MERGED")
        self.assertEqual(self.http.mutations, 1)
        self.assertEqual(len(list((self.root / "checkpoints").glob("*.sqlite3"))), 1)

    def test_host_repository_uid_boot_or_state_identity_mismatch_never_mutates(self):
        for change in ({"repository": "other/repo"}, {"repository_id": 1},
                       {"uid": os.geteuid() + 1}, {"boot_id": "stale"},
                       {"state_inode": self.binding.state_inode + 1}):
            with self.subTest(change=change):
                self.assertEqual(self.execute(binding=replace(self.binding, **change))["status"], "BLOCKED")
                self.assertEqual(self.http.mutations, 0)
        self.assertEqual(list((self.root / "checkpoints").iterdir()), [])

    def test_missing_revoked_or_untyped_authority_cannot_create_checkpoint(self):
        for reader in (None, lambda *_: reviewed.Authority(read_only=True),
                       lambda *_: {"allow_merge": True},
                       lambda *_: reviewed.Authority(allow_changes=True),
                       lambda *_: reviewed.Authority(allow_changes=True, allow_merge=True, max_repairs=3)):
            with self.subTest(reader=reader):
                self.assertEqual(self.execute(reader=reader)["status"], "BLOCKED")
        self.assertEqual(self.http.mutations, 0)
        self.assertEqual(list((self.root / "checkpoints").iterdir()), [])

    def test_authority_revoked_after_ci_is_rechecked_before_effect(self):
        original = self.http.github
        revoked = [False]
        reads = [0]
        def github(path, **kwargs):
            result = original(path, **kwargs)
            if path.startswith("/commits/"):
                reads[0] += 1
                revoked[0] = reads[0] >= 2
            return result
        self.http.github = github
        reader = lambda *_: reviewed.Authority(read_only=True) if revoked[0] else self.grant(None, None)
        self.assertEqual(self.execute(reader=reader)["status"], "BLOCKED")
        self.assertTrue(revoked[0])
        self.assertEqual(self.http.mutations, 0)

    def test_provider_pr_identity_and_draft_are_checked_before_checkpoint(self):
        original = self.http.github
        for field in ("head", "base", "repo", "draft", "number"):
            def github(path, **kwargs):
                result = original(path, **kwargs)
                if path == "/pulls/42":
                    if field == "head": result["head"]["sha"] = "c" * 40
                    if field == "base": result["base"]["sha"] = "c" * 40
                    if field == "repo": result["head"]["repo"]["full_name"] = "other/repo"
                    if field == "draft": result["draft"] = True
                    if field == "number": result["number"] = 43
                return result
            self.http.github = github
            with self.subTest(field=field):
                self.assertEqual(self.execute()["status"], "BLOCKED")
                self.assertEqual(self.http.mutations, 0)
                self.assertEqual(list((self.root / "checkpoints").iterdir()), [])

    def test_assessment_expiry_after_ci_is_rechecked_before_effect(self):
        original = self.http.github
        def github(path, **kwargs):
            result = original(path, **kwargs)
            if path.startswith("/commits/"):
                self.payload["expires_at"] = (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat()
                self.write_approval()
            return result
        self.http.github = github
        self.assertEqual(self.execute()["status"], "BLOCKED")
        self.assertEqual(self.http.mutations, 0)

    def test_rights_revoked_during_final_provider_reads_prevent_put(self):
        original = self.http.github
        revoked, reads = [False], [0]
        def github(path, **kwargs):
            result = original(path, **kwargs)
            if path.startswith("/commits/"):
                reads[0] += 1
                revoked[0] = reads[0] >= 3
            return result
        self.http.github = github
        reader = lambda *_: reviewed.Authority(read_only=True) if revoked[0] else self.grant(None, None)
        self.assertEqual(self.execute(reader=reader)["status"], "BLOCKED")
        self.assertEqual(reads[0], 3)
        self.assertEqual(self.http.mutations, 0)

    def test_host_binding_is_rechecked_after_evidence_before_merge(self):
        original = self.http.github
        current_boot, reads = [self.boot], [0]
        def github(path, **kwargs):
            result = original(path, **kwargs)
            if path.startswith("/commits/"):
                reads[0] += 1
                if reads[0] >= 2:
                    current_boot[0] = "00000000-0000-0000-0000-000000000000"
            return result
        self.http.github = github
        with patch.object(reviewed, "_current_boot_id", side_effect=lambda: current_boot[0]):
            self.assertEqual(self.execute()["status"], "BLOCKED")
        self.assertEqual(self.http.mutations, 0)

    def test_real_repository_lock_contention_is_wait_then_resumes(self):
        import auto_loop
        with auto_loop._repository_write_scope(str(self.root / "checkpoints" / "other.sqlite3")):
            result = self.execute()
        self.assertEqual(result["status"], "WAIT")
        self.assertEqual(result["stop_reason"], "REPOSITORY_WRITE_BUSY")
        self.assertEqual(self.http.mutations, 0)
        self.assertEqual(list((self.root / "checkpoints").glob("*.sqlite3")), [])
        self.assertEqual(self.execute()["status"], "MERGED")
        self.assertEqual(self.http.mutations, 1)

    def test_wrong_assessment_scope_or_insecure_state_never_mutates(self):
        self.payload["head_sha"] = "c" * 40
        self.write_approval()
        self.assertEqual(self.execute()["status"], "BLOCKED")
        self.payload["head_sha"] = self.candidate.head_sha
        self.write_approval()
        (self.root / "approvals").chmod(0o755)
        self.assertEqual(self.execute()["status"], "BLOCKED")
        self.assertEqual(self.http.mutations, 0)

    def test_supervisor_default_is_read_only_and_enabled_binding_requires_capabilities(self):
        from trusted_ci_round_adapter import TrustedReviewedPRAdapter
        log = []
        adapter = TrustedReviewedPRAdapter(self.http, select_candidate=lambda _: None,
                                           record_result=lambda *args: log.append(args))
        self.assertEqual(adapter.execute_one(self.candidate), "READ_ONLY_COMPLETE")
        self.assertEqual(self.http.mutations, 0)
        with self.assertRaises(ValueError):
            adapter.record_cycle(self.candidate, "MERGED")
        with self.assertRaises(ValueError):
            TrustedReviewedPRAdapter(self.http, select_candidate=lambda _: None,
                                     record_result=lambda *_: None, enable_execution=True)
        self.assertEqual(log, [])

    def test_enabled_supervisor_uses_same_executor_and_requires_execution_before_receipt(self):
        from trusted_ci_round_adapter import TrustedReviewedPRAdapter
        log = []
        adapter = TrustedReviewedPRAdapter(self.http, select_candidate=lambda _: None,
                                           record_result=lambda *args: log.append(args),
                                           enable_execution=True, host_binding=self.binding,
                                           authority_reader=self.grant)
        with self.assertRaises(ValueError):
            adapter.record_cycle(self.candidate, "MERGED")
        self.assertEqual(adapter.execute_one(self.candidate), "MERGED")
        adapter.record_cycle(self.candidate, "MERGED")
        with self.assertRaises(ValueError):
            adapter.record_cycle(self.candidate, "MERGED")
        self.assertEqual(log, [(42, self.candidate.head_sha, "MERGED")])
        self.assertEqual(self.http.mutations, 1)

    def test_ci_becomes_pending_between_selection_and_execution_is_nonterminal(self):
        from continuous_pr_supervisor import CheckReadback
        from trusted_ci_round_adapter import TrustedReviewedPRAdapter
        adapter = TrustedReviewedPRAdapter(self.http, select_candidate=lambda _: None,
                                           record_result=lambda *_: self.fail("unexpected receipt"),
                                           enable_execution=True, host_binding=self.binding,
                                           authority_reader=self.grant)
        for state, expected in (("PENDING", "WAIT"), ("FAILED", "BLOCKED"),
                                ("NOT_PROVEN", "NOT_PROVEN")):
            with self.subTest(state=state), patch.object(adapter, "read_ci",
                    return_value=CheckReadback(self.candidate.head_sha, state)):
                self.assertEqual(adapter.execute_one(self.candidate), expected)
        self.assertEqual(self.http.mutations, 0)
        self.assertEqual(list((self.root / "checkpoints").iterdir()), [])


class DirectCliBoundaryTests(unittest.TestCase):
    def test_merge_stops_before_provider_or_assessment(self):
        from contextlib import redirect_stderr
        from io import StringIO
        for extra in ([], ["--observe-existing-deploy"]):
            with self.subTest(extra=extra), patch.object(sys, "argv", ["runner", "--pr", "42", "--task-id", "e11", "--merge", *extra]), patch.dict(os.environ, {"GITHUB_TOKEN": "fixture-only"}, clear=True), patch.object(reviewed, "SafeHTTP", side_effect=AssertionError("E11_UNBOUND_PROVIDER_REACHED")) as http, patch.object(reviewed, "assessment_from_private_file") as assessment, patch.object(reviewed, "execute_durable") as durable, redirect_stderr(StringIO()):
                with self.assertRaises(SystemExit) as exc:
                    reviewed.main()
                self.assertEqual(exc.exception.code, 2)
                http.assert_not_called()
                assessment.assert_not_called()
                durable.assert_not_called()

    def test_direct_cli_denies_deploy_observation_and_observer_before_provider(self):
        from contextlib import redirect_stderr
        from io import StringIO
        for extra, observer in ((["--observe-existing-deploy"], None), ([], lambda *_: None)):
            with self.subTest(extra=extra), patch.object(sys, "argv", ["runner", "--pr", "42", "--task-id", "e11", *extra]), patch.object(reviewed, "SafeHTTP") as http, patch.object(reviewed, "assessment_from_private_file") as assessment, patch.object(reviewed, "execute_durable") as durable, redirect_stderr(StringIO()):
                with self.assertRaises(SystemExit) as exc:
                    reviewed.main(improvement_observer=observer)
                self.assertEqual(exc.exception.code, 2)
                http.assert_not_called()
                assessment.assert_not_called()
                durable.assert_not_called()

    def test_readonly_does_not_grant_mutation(self):
        from contextlib import redirect_stdout
        from io import StringIO
        with patch.object(sys, "argv", ["runner", "--pr", "42", "--task-id", "e11"]), patch.dict(os.environ, {"GITHUB_TOKEN": "fixture-only"}, clear=True), patch.object(reviewed, "SafeHTTP") as http, patch.object(reviewed, "GitHubRenderActions") as adapter, patch.object(reviewed, "assessment_from_private_file") as assessment, patch.object(reviewed, "execute_durable", return_value={"status": "READ_ONLY_COMPLETE"}) as durable, redirect_stdout(StringIO()):
            http.return_value.github.return_value = {"head": {"sha": "b" * 40}}
            reviewed.main()
            authority = durable.call_args.args[1]
            self.assertTrue(authority.read_only)
            self.assertFalse(authority.allow_changes)
            self.assertFalse(authority.allow_merge)
            self.assertFalse(adapter.call_args.kwargs["enable_merge"])
            assessment.assert_not_called()

class SeoReadbackTests(unittest.TestCase):
    def test_existing_durable_store_replays_without_second_reader(self):
        from types import SimpleNamespace
        from unittest.mock import Mock
        with tempfile.TemporaryDirectory() as root:
            directory = Path(root)
            (directory / "checkpoints").mkdir(mode=0o700)
            http = Mock()
            http.github.return_value = {"number":42,"merged":True,"base":{"ref":"main"},
                "head":{"sha":"a"*40,"repo":{"full_name":reviewed.REPO}},"merge_commit_sha":"b"*40}
            reader = Mock(return_value={"markdown":{"status":"PASS"},"seoStatus":"PASS",
                "runtimeIdentity":{"sourceSha":"b"*40,"status":"RUNTIME_VERIFIED","evidence":"RENDER_DEPLOYMENT_ENVIRONMENT"}})
            with patch.object(reviewed,"_PRIVATE_ROOT",directory), patch.object(reviewed,"inspect_worker",return_value={"status":"LOCAL_PERMISSIONS_VERIFIED"}):
                first = reviewed.run_seo_readback(http,42,"test",reader=reader)
                second = reviewed.run_seo_readback(http,42,"test",reader=reader)
                self.assertEqual(first,second)
                self.assertEqual(first["seo_phases"]["E06"],"SOURCE_SHA_MATCH")
                reader.assert_called_once()
                self.assertEqual(len(list((directory/"checkpoints").glob("*.sqlite3"))),1)
                http.github.return_value["merged"] = False
                with self.assertRaises(ValueError):
                    reviewed.run_seo_readback(http,42,"test",reader=reader)
                reader.assert_called_once()

if __name__ == "__main__":
    unittest.main()
