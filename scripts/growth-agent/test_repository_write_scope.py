"""Synthetic inputs, real Linux process/file-lock behavior; no provider credentials."""
import fcntl
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import auto_loop as loop


class RepositoryWriteScopeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.first = str(self.root / "pr-904.sqlite3")
        self.second = str(self.root / "pr-1048.sqlite3")
        self.lock = self.root / loop._REPOSITORY_WRITE_LOCK
        self.auth = loop.Authority(allow_changes=True, allow_merge=True)

    def child(self, path, *, hold=False):
        # Import the same implementation in a separate process, not a mocked flock.
        code = '''import sys, os
from auto_loop import _repository_write_scope, RepositoryWriteBusy
try:
    with _repository_write_scope(sys.argv[1]):
        print("ACQUIRED", flush=True)
        if sys.argv[2] == "hold":
            sys.stdin.readline()
            os._exit(73)
except RepositoryWriteBusy:
    print("BUSY", flush=True)
    sys.exit(17)
'''
        env = dict(os.environ)
        env["PYTHONPATH"] = str(Path(loop.__file__).resolve().parent)
        return subprocess.Popen([sys.executable, "-B", "-c", code, path, "hold" if hold else "once"],
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                text=True, env=env)

    def test_baseline_thread_locks_do_not_exclude_other_prs(self):
        with open(self.first + ".lock", "w") as a, open(self.second + ".lock", "w") as b:
            fcntl.flock(a, fcntl.LOCK_EX | fcntl.LOCK_NB)
            fcntl.flock(b, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_cross_process_different_pr_excluded_and_crash_released(self):
        p = self.child(self.first, hold=True)
        try:
            self.assertEqual(p.stdout.readline().strip(), "ACQUIRED")
            q = self.child(self.second)
            out, err = q.communicate(timeout=10)
            self.assertEqual((q.returncode, out.strip()), (17, "BUSY"), err)
            p.stdin.write("crash\n")
            p.stdin.flush()
            _, err = p.communicate(timeout=10)
            self.assertEqual(p.returncode, 73, err)
            q = self.child(self.second)
            out, err = q.communicate(timeout=10)
            self.assertEqual((q.returncode, out.strip()), (0, "ACQUIRED"), err)
            self.assertTrue(self.lock.exists(), "never unlink a shared lock inode")
        finally:
            if p.poll() is None:
                p.kill()
                p.communicate(timeout=10)

    def test_busy_returns_wait_without_entering_thread_or_creating_checkpoint(self):
        with loop._repository_write_scope(self.first):
            with patch.object(loop, "_execute_durable_thread") as run:
                result = loop.execute_durable(object(), self.auth, "pr-1048", self.second)
            run.assert_not_called()
            self.assertEqual(result["status"], "WAIT")
            self.assertEqual(result["stop_reason"], "REPOSITORY_WRITE_BUSY")
            self.assertFalse(Path(self.second).exists())

    def test_read_only_can_continue_during_write_scope(self):
        with loop._repository_write_scope(self.first):
            with patch.object(loop, "_execute_durable_thread", return_value={"status": "READ_ONLY_COMPLETE"}) as run:
                result = loop.execute_durable(object(), loop.Authority(read_only=True), "read-1048", self.second)
            self.assertEqual(result["status"], "READ_ONLY_COMPLETE")
            run.assert_called_once()

    def test_read_only_does_not_create_repository_lock(self):
        with patch.object(loop, "_execute_durable_thread", return_value={"status": "READ_ONLY_COMPLETE"}):
            loop.execute_durable(object(), loop.Authority(read_only=True), "read", self.second)
        self.assertFalse(self.lock.exists())

    def test_scope_covers_graph_and_observer_and_releases_after_wait(self):
        def observer(_):
            with self.assertRaises(loop.RepositoryWriteBusy):
                with loop._repository_write_scope(self.second):
                    self.fail("second writer entered")
        def thread(*args, **kwargs):
            observer(None)
            self.assertIs(kwargs["improvement_observer"], observer)
            kwargs["improvement_observer"]({})
            return {"status": "WAIT"}
        with patch.object(loop, "_execute_durable_thread", side_effect=thread):
            self.assertEqual(loop.execute_durable(object(), self.auth, "pr-904", self.first,
                                                 improvement_observer=observer)["status"], "WAIT")
        with loop._repository_write_scope(self.second):
            pass

    def test_graph_exception_is_not_swallowed_and_lock_released(self):
        with patch.object(loop, "_execute_durable_thread", side_effect=RuntimeError("fixture")):
            with self.assertRaisesRegex(RuntimeError, "fixture"):
                loop.execute_durable(object(), self.auth, "pr-904", self.first)
        with loop._repository_write_scope(self.second):
            pass

    def test_symlink_lock_rejected_before_graph(self):
        target = self.root / "target"
        target.write_text("untouched")
        self.lock.symlink_to(target)
        with patch.object(loop, "_execute_durable_thread") as run:
            with self.assertRaises(OSError):
                loop.execute_durable(object(), self.auth, "pr-904", self.first)
        run.assert_not_called()
        self.assertEqual(target.read_text(), "untouched")

    def test_hardlinked_lock_rejected(self):
        target = self.root / "target"
        target.touch(mode=0o600)
        os.link(target, self.lock)
        with self.assertRaises(ValueError):
            with loop._repository_write_scope(self.first):
                self.fail("hardlink accepted")

    def test_insecure_lock_mode_rejected(self):
        self.lock.touch(mode=0o600)
        self.lock.chmod(0o644)
        with self.assertRaises(ValueError):
            with loop._repository_write_scope(self.first):
                self.fail("public lock accepted")

    def test_insecure_directory_rejected(self):
        self.root.chmod(0o755)
        with self.assertRaises(ValueError):
            with loop._repository_write_scope(self.first):
                self.fail("public directory accepted")
        self.assertFalse(self.lock.exists())

    def test_alias_directory_rejected(self):
        folder = self.root / "actual"
        folder.mkdir(mode=0o700)
        alias = self.root / "alias"
        alias.symlink_to(folder, target_is_directory=True)
        with self.assertRaises(ValueError):
            with loop._repository_write_scope(str(alias / "pr.sqlite3")):
                self.fail("alias accepted")

    def test_fifo_rejected_without_blocking(self):
        os.mkfifo(self.lock, 0o600)
        with self.assertRaises(ValueError):
            with loop._repository_write_scope(self.first):
                self.fail("FIFO accepted")

    def test_invalid_task_rejected_before_lock_creation(self):
        with self.assertRaises(ValueError):
            loop.execute_durable(object(), self.auth, "../invalid", self.first)
        self.assertFalse(self.lock.exists())


if __name__ == "__main__":
    unittest.main()
