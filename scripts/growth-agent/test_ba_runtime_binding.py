"""Native offline graph and private handoff regressions."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import fcntl

from auto_loop import Authority, execute_durable
from ba_runtime_binding import FLAG, SNAPSHOT, execute_with_telemetry, publish_snapshot
from ba_telemetry_sink import FILE, PrivateTelemetrySink
from test_execution_telemetry import Actions


class RuntimeBindingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.root.chmod(0o700)

    def run_graph(self, env, task="runtime-test"):
        return execute_with_telemetry(execute_durable, Actions(), Authority(read_only=True),
                                      task, str(self.root / (task + ".sqlite3")), env=env)

    def test_default_off_and_non_exact_flags(self):
        for i, env in enumerate(({}, {FLAG: "false"}, {FLAG: "TRUE"}, {FLAG: True})):
            self.assertEqual(self.run_graph(env, "off-" + str(i))["status"], "READ_ONLY_COMPLETE")
        self.assertFalse((self.root / FILE).exists())
        self.assertFalse((self.root / SNAPSHOT).exists())

    def test_actual_graph_snapshot_and_replay(self):
        first = self.run_graph({FLAG: "true"})
        path = self.root / SNAPSHOT
        raw = path.read_bytes()
        report = json.loads(raw)
        self.assertEqual(first["status"], "READ_ONLY_COMPLETE")
        self.assertEqual([e["step"] for e in report["events"]], first["history"])
        self.assertEqual(report["evidence_status"], "REVIEW_REQUIRED")
        self.assertIs(report["authority_granted"], False)
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        self.assertNotIn(b"runtime-test", raw)
        self.assertNotIn(b"never-export-this", raw)
        self.assertEqual(self.run_graph({FLAG: "true"}), first)
        self.assertEqual(path.read_bytes(), raw)
        self.run_graph({FLAG: "false"}, "off-later")
        self.assertEqual(path.read_bytes(), raw)

    def test_unsafe_target_does_not_change_graph_or_overwrite(self):
        victim = self.root / "victim"
        victim.write_text("unchanged")
        victim.chmod(0o600)
        (self.root / SNAPSHOT).symlink_to(victim)
        self.assertEqual(self.run_graph({FLAG: "true"})["status"], "READ_ONLY_COMPLETE")
        self.assertEqual(victim.read_text(), "unchanged")
        self.assertTrue((self.root / SNAPSHOT).is_symlink())

    def test_lock_contention_never_blocks_graph(self):
        lock = self.root / (FILE + ".lock")
        with lock.open("w") as stream:
            lock.chmod(0o600)
            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.assertEqual(self.run_graph({FLAG: "true"})["status"], "READ_ONLY_COMPLETE")
            self.assertFalse((self.root / SNAPSHOT).exists())

    def test_export_failure_does_not_retry_effects(self):
        with patch("ba_runtime_binding.publish_snapshot", side_effect=RuntimeError("secret")):
            result = self.run_graph({FLAG: "true"})
        self.assertEqual(result["status"], "READ_ONLY_COMPLETE")
        self.assertNotIn("secret", str(result))
        self.assertFalse((self.root / SNAPSHOT).exists())
        self.assertEqual(self.run_graph({FLAG: "true"}), result)

    def test_export_lock_is_private_and_nonblocking(self):
        self.run_graph({FLAG: "true"})
        lock = self.root / (SNAPSHOT + ".lock")
        with lock.open("r+") as stream:
            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with self.assertRaises(BlockingIOError):
                publish_snapshot(PrivateTelemetrySink(self.root, enabled=True))


if __name__ == "__main__":
    unittest.main()
