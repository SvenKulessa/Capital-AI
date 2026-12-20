"""SQLite restart/recovery and fail-closed filesystem tests."""
import importlib.util
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch
from checkpoint_store import Checkpoint, open_checkpoint

root = Path(__file__).parent
for name in ("auto_loop", "provider_adapters"):
    if name not in sys.modules:
        spec = importlib.util.spec_from_file_location(name, root / (name + ".py"))
        module = importlib.util.module_from_spec(spec)
        sys.modules[name] = module
        spec.loader.exec_module(module)
from auto_loop import Authority, execute_durable
from provider_adapters import GitHubRenderActions, TrustedAssessment

A, B, C = "a" * 40, "b" * 40, "c" * 40
OK = TrustedAssessment(True, True, True, True)


class FakeTransport:
    def __init__(self):
        self.mutations = 0
        self.merged = False

    def github(self, path, *, method="GET", body=None):
        if method == "PUT":
            self.mutations += 1
            self.merged = True
            return {"merged": True, "sha": C}
        if path == "/pulls/42":
            return {"number": 42, "title": "[CAPITAL-AI-PLATFORM] Example",
                    "state": "closed" if self.merged else "open",
                    "draft": False, "merged": self.merged,
                    "merge_commit_sha": C if self.merged else None,
                    "head": {"sha": B, "ref": "capital-ai-platform/checkpoint-20261115",
                             "repo": {"full_name": "SvenKulessa/Capital-AI", "id": 1293009324}},
                    "base": {"sha": A, "ref": "main", "repo": {"id": 1293009324}},
                    "mergeable": True, "mergeable_state": "clean",
                    "changed_files": 1}
        if path == "/branches/main":
            return {"commit": {"sha": A}}
        if path in ("/actions/runs/100", "/actions/runs/101"):
            run_id = int(path.rsplit("/", 1)[-1])
            workflow_id, file = ((370506106, "build-security") if run_id == 100 else (371617040, "domain-governance"))
            return {"id": run_id, "workflow_id": workflow_id, "path": f".github/workflows/{file}.yml",
                    "head_sha": B, "event": "pull_request", "status": "completed", "conclusion": "success"}
        if path.startswith("/commits/"):
            checks = [
                {"id": 10, "name": "Docker Security Gate", "status": "completed",
                 "details_url": "https://github.com/SvenKulessa/Capital-AI/actions/runs/100/job/10",
                 "conclusion": "success", "head_sha": B, "app": {"slug": "github-actions", "id": 15368}},
                {"id": 11, "name": "Domain Governance", "status": "completed",
                 "details_url": "https://github.com/SvenKulessa/Capital-AI/actions/runs/101/job/11",
                 "conclusion": "success", "head_sha": B, "app": {"slug": "github-actions", "id": 15368}},
                {"id": 12, "name": "CodeQL", "status": "completed",
                 "conclusion": "success", "head_sha": B, "app": {"slug": "github-advanced-security", "id": 57789}},
            ]
            identity = {"number": 42, "head": {"sha": B, "ref": "capital-ai-platform/checkpoint-20261115", "repo": {"id": 1293009324}}, "base": {"sha": A, "ref": "main", "repo": {"id": 1293009324}}}
            for run in checks:
                run["pull_requests"] = [identity]
            return {"total_count": len(checks), "check_runs": checks}
        raise ValueError(path)

    def render(self, path):
        return [{"deploy": {"status": "live", "commit": {"id": C}}}]

    def health(self):
        return {"status": "ok", "ingress": "fail_closed",
                "runtimeIdentity": {"sourceSha": C}}


def interrupt_before(actions, authority, task, db, phase):
    """Stop only after a real SQLite commit, then reopen via the normal lock."""
    class Interrupted(Exception):
        pass

    save = Checkpoint.save

    def stop_after_commit(checkpoint, next_phase, state):
        save(checkpoint, next_phase, state)
        if next_phase == phase:
            raise Interrupted

    with patch.object(Checkpoint, "save", stop_after_commit):
        try:
            execute_durable(actions, authority, task, db)
        except Interrupted:
            pass
        else:
            raise AssertionError("checkpoint not reached")
    with open_checkpoint(db, task, "review") as snapshot:
        pending, state = snapshot.load()
        if pending != phase:
            raise AssertionError("incorrect resume phase")
        return state


class DurableTests(unittest.TestCase):
    def actions(self, http):
        return GitHubRenderActions(http, pr_number=42, assessment=OK,
                                   enable_merge=True, approved_head_sha=B,
                                   approved_base_sha=A)

    def test_completed_thread_is_not_replayed_after_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "state.sqlite3")
            http = FakeTransport()
            auth = Authority(allow_changes=True, allow_merge=True, observe_existing_deploy=True)
            first = execute_durable(self.actions(http), auth, "durable42", db)
            second = execute_durable(self.actions(http), auth, "durable42", db)
            self.assertEqual(first["status"], "VERIFIED")
            self.assertEqual(second["status"], "VERIFIED")
            self.assertEqual(http.mutations, 1)
            self.assertEqual(os.stat(db).st_mode & 0o077, 0)
            self.assertNotIn("PRIVATE_SECRET", Path(db).read_bytes().decode("latin1"))

    def test_improvement_observer_counts_three_durable_completions_once(self):
        from improvement_handoff import observe_terminal
        from hashlib import sha256
        with tempfile.TemporaryDirectory() as folder, sqlite3.connect(":memory:") as ledger:
            scope = "a" * 64
            auth = Authority(allow_changes=True, allow_merge=True, observe_existing_deploy=True)
            def verifier(state):
                return {"scope": scope, "task_id": state["task_id"],
                        "source_sha": state["merge_sha"],
                        "receipt": sha256(state["task_id"].encode()).hexdigest(),
                        "evaluated": True}
            def observer(state):
                return observe_terminal(state, scope=scope, db=ledger, verifier=verifier)
            for number in range(1, 4):
                db = str(Path(folder) / f"improvement-{number}.sqlite3")
                http = FakeTransport()
                first = execute_durable(self.actions(http), auth, f"run-{number}", db,
                                        improvement_observer=observer)
                replay = execute_durable(self.actions(http), auth, f"run-{number}", db,
                                         improvement_observer=observer)
                self.assertEqual(first["status"], "VERIFIED")
                self.assertEqual(first["improvement_handoff"], replay["improvement_handoff"])
                self.assertEqual(first["improvement_handoff"]["status"],
                                 "IMPROVEMENT_DUE" if number == 3 else "RECORDED")
                self.assertEqual(http.mutations, 1)
            denied = execute_durable(self.actions(FakeTransport()), Authority(read_only=True),
                                      "readonly", str(Path(folder) / "readonly.sqlite3"),
                                      improvement_observer=lambda _: self.fail("read-only observer"))
            self.assertNotIn("improvement_handoff", denied)

    def test_interrupt_checkpoint_resumes_at_next_node(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "state.sqlite3")
            auth = Authority(allow_changes=True, allow_merge=True)
            http = FakeTransport()
            first = interrupt_before(self.actions(http), auth, "interrupted42", db, "evidence")
            self.assertEqual(first["status"], "TESTED")
            result = execute_durable(self.actions(http), auth, "interrupted42", db)
            self.assertEqual(result["status"], "MERGED")
            self.assertEqual(http.mutations, 1)
            self.assertEqual(result["history"].count("analyze"), 1)
            self.assertEqual(result["history"].count("implement"), 1)

    def test_revoked_merge_authority_after_checkpoint_never_calls_provider(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "revoke.sqlite3")
            http = FakeTransport()
            prior = interrupt_before(self.actions(http), Authority(allow_changes=True, allow_merge=True),
                                     "revoked42", db, "merge")
            self.assertEqual(prior["status"], "MERGE_READY")
            result = execute_durable(self.actions(http),
                                     Authority(read_only=True, allow_changes=False,
                                               allow_merge=False),
                                     "revoked42", db)
            self.assertEqual(result["status"], "BLOCKED")
            self.assertEqual(http.mutations, 0)
            self.assertIn("merge_denied", result["history"])

    def test_pending_repair_rechecks_current_authority_and_budget(self):
        from test_auto_loop import Adapter
        cases = (
            (Authority(read_only=True), "repair_denied"),
            (Authority(allow_changes=False), "repair_denied"),
            (Authority(allow_changes=True, max_repairs=0), "repair_budget_exhausted"),
        )
        for resumed_authority, expected_event in cases:
            with self.subTest(authority=resumed_authority):
                with tempfile.TemporaryDirectory() as folder:
                    db = str(Path(folder) / "repair.sqlite3")
                    adapter = Adapter(failures=1)
                    prior = interrupt_before(adapter, Authority(allow_changes=True),
                                             "repair42", db, "repair")
                    self.assertEqual(prior["status"], "TEST_FAILED")
                    result = execute_durable(adapter, resumed_authority, "repair42", db)
                    self.assertEqual(result["status"], "BLOCKED")
                    self.assertIn(expected_event, result["history"])
                    self.assertNotIn("repair", adapter.calls)
                    self.assertNotIn("merge", adapter.calls)
                    self.assertEqual(result["attempts"], 0)

    def test_wait_checkpoint_resumes_without_repeating_writes_or_repair(self):
        from test_auto_loop import Adapter
        class WaitingAdapter(Adapter):
            pending = True
            def test(self, state):
                self.calls.append("test")
                if self.pending:
                    return {"passed": False, "status": "WAIT", "failure_class": "CI_PENDING"}
                return {"passed": True}
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "wait.sqlite3")
            auth = Authority(allow_changes=True, allow_merge=True, observe_existing_deploy=True)
            a = WaitingAdapter()
            first = execute_durable(a, auth, "wait42", db)
            self.assertEqual(first["status"], "WAIT")
            self.assertEqual(first["attempts"], 0)
            again = execute_durable(a, auth, "wait42", db)
            self.assertEqual(again["status"], "WAIT")
            a.pending = False
            final = execute_durable(a, auth, "wait42", db)
            self.assertEqual(final["status"], "VERIFIED")
            self.assertEqual(a.calls.count("analyze"), 1)
            self.assertEqual(a.calls.count("implement"), 1)
            self.assertEqual(a.calls.count("repair"), 0)
            self.assertEqual(a.calls.count("merge"), 1)
            self.assertEqual(a.calls.count("test"), 3)

    def test_wait_resume_denies_revoked_authority(self):
        from test_auto_loop import Adapter
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "wait-revoked.sqlite3")
            a = Adapter()
            a.test = lambda state: {"status": "WAIT", "failure_class": "CI_PENDING"}
            first = execute_durable(a, Authority(allow_changes=True), "wait-revoke", db)
            self.assertEqual(first["status"], "WAIT")
            count = len(a.calls)
            final = execute_durable(a, Authority(read_only=True), "wait-revoke", db)
            self.assertEqual(final["status"], "BLOCKED")
            self.assertEqual(final["stop_reason"], "PERMISSION_STOP")
            self.assertEqual(len(a.calls), count)

    def test_deployment_wait_does_not_repeat_merge(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "deploy-wait.sqlite3")
            class WaitingTransport(FakeTransport):
                deploying = True
                def render(self, path):
                    if self.deploying:
                        return [{"deploy": {"status": "build_in_progress", "commit": {"id": C}}}]
                    return super().render(path)
            http = WaitingTransport()
            auth = Authority(allow_changes=True, allow_merge=True, observe_existing_deploy=True)
            first = execute_durable(self.actions(http), auth, "deploy-wait", db)
            self.assertEqual(first["status"], "WAIT")
            self.assertEqual(first["wait_phase"], "observe")
            self.assertEqual(http.mutations, 1)
            http.deploying = False
            final = execute_durable(self.actions(http), auth, "deploy-wait", db)
            self.assertEqual(final["status"], "VERIFIED")
            self.assertEqual(http.mutations, 1)
            self.assertEqual(final["attempts"], 0)

    def test_read_only_checkpoint_never_writes_to_github(self):
        with tempfile.TemporaryDirectory() as folder:
            http = FakeTransport()
            result = execute_durable(self.actions(http), Authority(read_only=True,
                 allow_changes=True, allow_merge=True), "readonly", str(Path(folder)/"readonly.sqlite3"))
            self.assertEqual(result["status"], "READ_ONLY_COMPLETE")
            self.assertEqual(http.mutations, 0)

    def test_legacy_checkpoint_is_never_restarted_or_rewritten(self):
        with tempfile.TemporaryDirectory() as folder:
            db = Path(folder) / "legacy.sqlite3"
            with sqlite3.connect(db) as conn:
                conn.execute("CREATE TABLE checkpoints(thread_id TEXT, checkpoint BLOB)")
                conn.execute("INSERT INTO checkpoints VALUES (?, ?)", ("legacy", b"history"))
            db.chmod(0o600)
            before = db.read_bytes()
            http = FakeTransport()
            with self.assertRaisesRegex(ValueError, "legacy or foreign"):
                execute_durable(self.actions(http), Authority(allow_changes=True, allow_merge=True),
                                "legacy", str(db))
            self.assertEqual(http.mutations, 0)
            self.assertEqual(db.read_bytes(), before)

    def test_corrupt_pending_phase_cannot_trigger_mutation(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "tamper.sqlite3")
            http = FakeTransport()
            authority = Authority(allow_changes=True, allow_merge=True)
            interrupt_before(self.actions(http), authority, "tamper", db, "merge")
            with sqlite3.connect(db) as conn:
                conn.execute("UPDATE local_checkpoints SET phase='implement'")
            with self.assertRaisesRegex(ValueError, "checkpoint digest"):
                execute_durable(self.actions(http), authority, "tamper", db)
            self.assertEqual(http.mutations, 0)

    def test_revoked_write_permission_cannot_resume_merge(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder) / "write-revoked.sqlite3")
            http = FakeTransport()
            interrupt_before(self.actions(http), Authority(allow_changes=True, allow_merge=True),
                             "write-revoked", db, "merge")
            result = execute_durable(self.actions(http), Authority(allow_merge=True),
                                     "write-revoked", db)
            self.assertEqual(result["status"], "BLOCKED")
            self.assertEqual(http.mutations, 0)

    def test_hardlinked_file_and_symlinked_parent_denied(self):
        with tempfile.TemporaryDirectory() as folder:
            real = Path(folder) / "real"
            real.mkdir(mode=0o700)
            target = real / "existing"
            target.write_bytes(b"untouched")
            target.chmod(0o600)
            os.link(target, real / "state.sqlite3")
            alias = Path(folder) / "alias"
            alias.symlink_to(real, target_is_directory=True)
            for db in (alias / "new.sqlite3", real / "state.sqlite3"):
                with self.subTest(path=db), self.assertRaises(ValueError):
                    execute_durable(self.actions(FakeTransport()), Authority(), "test", str(db))
            self.assertEqual(target.read_bytes(), b"untouched")
            self.assertFalse((real / "new.sqlite3").exists())

    def test_unsafe_database_path_permissions_and_symlinks_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            http = FakeTransport()
            db = Path(folder) / "state.sqlite3"
            with self.assertRaises(ValueError):
                execute_durable(self.actions(http), Authority(), "a", "relative.sqlite3")
            unsafe = Path(folder) / "shared"
            unsafe.mkdir(mode=0o777)
            unsafe.chmod(0o777)
            with self.assertRaises(ValueError):
                execute_durable(self.actions(http), Authority(), "a", str(unsafe/"db.sqlite3"))
            db.symlink_to(Path(folder) / "other.sqlite3")
            with self.assertRaises(ValueError):
                execute_durable(self.actions(http), Authority(), "a", str(db))


if __name__ == "__main__":
    unittest.main()
