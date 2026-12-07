"""Replacement bootstrap boundaries; real directories, mocked provider calls."""
import contextlib
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import acodex_owner_worker as worker


class OwnerWorkerTests(unittest.TestCase):
    def test_prepare_is_idempotent_and_preserves_checkpoint_and_lock(self):
        with tempfile.TemporaryDirectory() as folder:
            state = Path(folder) / "agent"
            with patch.object(worker, "STATE", state):
                worker.prepare_state()
                lock = state / "repo-1293009324.write.lock"
                lock.write_text("existing")
                checkpoint = state / "checkpoints/existing.sqlite3"
                checkpoint.write_bytes(b"existing checkpoint")
                before = lock.stat().st_ino
                worker.prepare_state()
                self.assertEqual(lock.stat().st_ino, before)
                self.assertEqual(checkpoint.read_bytes(), b"existing checkpoint")
                self.assertEqual(worker.inspect_worker(state)["status"], "LOCAL_PERMISSIONS_VERIFIED")

    def test_insecure_existing_directory_is_rejected_without_chmod(self):
        with tempfile.TemporaryDirectory() as folder:
            state = Path(folder) / "agent"
            state.mkdir(mode=0o755)
            with patch.object(worker, "STATE", state), self.assertRaises((ValueError, RuntimeError)):
                worker.prepare_state()
            self.assertEqual(state.stat().st_mode & 0o777, 0o755)

    def test_symlink_state_is_rejected_without_takeover(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "target"
            target.mkdir(mode=0o700)
            state = Path(folder) / "agent"
            state.symlink_to(target)
            with patch.object(worker, "STATE", state), self.assertRaises(OSError):
                worker.prepare_state()
            self.assertTrue(state.is_symlink())
            self.assertEqual(list(target.iterdir()), [])

    def test_checkout_rejects_wrong_repository_sha_and_dirty_source(self):
        sha = "a" * 40
        for responses in (["https://github.com/other/game.git"],
                          [f"https://github.com/{worker.REPO}.git", "b" * 40],
                          [f"https://github.com/{worker.REPO}.git", sha, " M source.py"]):
            with patch.object(worker, "command", side_effect=responses), self.assertRaises(ValueError):
                worker.verify_checkout(sha)

    def owner_responses(self, owner=worker.OWNER, repo_id=1293009324):
        return ["--hostname --user --no-refresh", "test-owner-token", json.dumps({"login": owner}),
                json.dumps({"id": repo_id, "full_name": worker.REPO,
                            "owner": {"login": worker.OWNER}, "permissions": {"pull": True}})]

    def test_source_probe_does_not_inherit_git_or_provider_overrides(self):
        sha = "a" * 40
        with patch.dict(os.environ, {"GIT_DIR": "/game", "GH_TOKEN": "game-token",
                                     "PATH": "/untrusted", "GIT_CONFIG_COUNT": "1"}), \
             patch.object(worker, "command", side_effect=[f"https://github.com/{worker.REPO}.git", sha, ""]) as call:
            worker.verify_checkout(sha)
        for invocation in call.call_args_list:
            env = invocation.kwargs["env"]
            self.assertEqual(env["PATH"], worker.audit.SAFE_PATH)
            self.assertEqual(env["GIT_CONFIG_GLOBAL"], os.devnull)
            self.assertNotIn("game-token", str(env))
            self.assertNotIn("GIT_DIR", env)
            self.assertNotIn("GIT_CONFIG_COUNT", env)

    def test_explicit_owner_selection_and_no_inherited_game_credentials(self):
        with patch.object(worker.audit, "metadata", return_value="VERIFIED_METADATA"), \
             patch.dict(os.environ, {"GH_TOKEN": "game-token", "RENDER_API_KEY": "game-render",
                                     "PYTHONPATH": "/untrusted", "GH_CONFIG_DIR": "/game"}), \
             patch.object(worker, "command", side_effect=self.owner_responses()) as call:
            env = worker.owner_environment(Path("/private/owner"))
        self.assertIn("--no-refresh", call.call_args_list[1].args[0])
        self.assertEqual(call.call_args_list[1].args[0][-2], worker.OWNER)
        for invocation in call.call_args_list:
            self.assertNotIn("game-token", str(invocation))
            self.assertNotIn("test-owner-token", str(invocation.args))
        self.assertEqual(env["GITHUB_TOKEN"], "test-owner-token")
        for key in ("GH_TOKEN", "RENDER_API_KEY", "PYTHONPATH", "GH_CONFIG_DIR"):
            self.assertNotIn(key, env)

    def test_wrong_owner_and_repository_are_rejected(self):
        for responses in (self.owner_responses(owner="Agent007"), self.owner_responses(repo_id=1)):
            with patch.object(worker.audit, "metadata", return_value="VERIFIED_METADATA"), \
                 patch.object(worker, "command", side_effect=responses), self.assertRaises(ValueError):
                worker.owner_environment(Path("/private/owner"))

    def test_stable_legacy_cli_keeps_owner_binding_without_unsupported_flag(self):
        responses = self.owner_responses()
        responses[:1] = ["--hostname --user", "gh version 2.83.2 (2025-12-10)"]
        with patch.object(worker.audit, "metadata", return_value="VERIFIED_METADATA"), \
             patch.object(worker, "command", side_effect=responses) as call:
            env = worker.owner_environment(Path("/private/owner"))
        args = call.call_args_list[2].args[0]
        self.assertEqual(args, ["gh", "auth", "token", "--hostname", "github.com", "--user", worker.OWNER])
        self.assertEqual(env["GITHUB_TOKEN"], "test-owner-token")

    def test_unknown_or_refresh_capable_cli_without_flag_stops_before_token_read(self):
        versions = ["gh version 2.103.0 (2026-10-21)", "gh version 3.0.0",
                    "gh version 2.102.1-dev", "gh version 2.39.0", "unidentified build"]
        for version in versions:
            with self.subTest(version=version), \
                 patch.object(worker, "command", side_effect=["--hostname --user", version]) as call, \
                 self.assertRaises(ValueError):
                worker.owner_token_args({})
            self.assertEqual(call.call_count, 2)

    def test_missing_owner_selection_never_reads_active_account_token(self):
        with patch.object(worker, "command", return_value="--hostname") as call, self.assertRaises(ValueError):
            worker.owner_token_args({})
        self.assertEqual(call.call_count, 1)

    def test_failed_modern_token_read_is_not_retried_without_no_refresh(self):
        with patch.object(worker.audit, "metadata", return_value="VERIFIED_METADATA"), \
             patch.object(worker, "command", side_effect=["--hostname --user --no-refresh", ValueError("failure")]) as call, \
             self.assertRaises(ValueError):
            worker.owner_environment(Path("/private/owner"))
        self.assertEqual(call.call_count, 2)
        self.assertIn("--no-refresh", call.call_args.args[0])

    def test_readonly_reuses_existing_cli_without_merge_or_scheduler(self):
        with patch.object(worker.sys, "prefix", "existing-venv"), \
             patch.object(worker, "inspect_worker", return_value={"status": "LOCAL_PERMISSIONS_VERIFIED"}), \
             patch.object(worker.audit, "prepare_runner", return_value="VERIFIED_PRIVATE_DIRS_AND_ENV_PROBE"), \
             patch.object(worker, "owner_environment", return_value={"GITHUB_TOKEN": "test"}), \
             patch.object(worker, "command", return_value=json.dumps({"status": "READ_ONLY_COMPLETE"})) as call:
            result = worker.run_readonly(1108, Path("/private/owner"))
        self.assertEqual(result["cycleStatus"], "READ_ONLY_COMPLETE")
        argv = call.call_args.args[0]
        self.assertTrue(argv[2].endswith("scripts/growth-agent/run_reviewed_pr.py"))
        self.assertNotIn("--merge", argv)
        self.assertEqual(argv[-1], "owner-engineering:1108")

    def test_no_venv_stops_before_provider_access(self):
        with patch.object(worker.sys, "prefix", worker.sys.base_prefix), \
             patch.object(worker, "owner_environment") as owner, self.assertRaises(ValueError):
            worker.run_readonly(1108, Path("/private/owner"))
        owner.assert_not_called()

    def test_failure_output_never_contains_exception_secrets(self):
        output = io.StringIO()
        with patch.object(worker.sys, "argv", ["worker", "--expected-head", "a" * 40]), \
             patch.object(worker, "verify_checkout", side_effect=ValueError("SECRET-token")), \
             contextlib.redirect_stdout(output):
            self.assertEqual(worker.main(), 2)
        self.assertNotIn("SECRET", output.getvalue())
        self.assertEqual(json.loads(output.getvalue())["status"], "BLOCKED")


if __name__ == "__main__":
    unittest.main()
