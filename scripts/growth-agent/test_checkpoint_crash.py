"""Real process death during slow SQLite checkpoint I/O; no provider actions."""
from __future__ import annotations

import fcntl
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

# Persist results slowly to expose the crash window deterministically. Both the
# intent and completed checkpoint must hit disk before the next action.
WORKER = r'''
import json
import os
from pathlib import Path
import sys
import time
from unittest.mock import patch
from checkpoint_store import Checkpoint
from auto_loop import Authority, execute_durable
from test_durable_loop import interrupt_before

stage, folder = sys.argv[1:]
root = Path(folder)
db, audit = root / "state.sqlite3", root / "mutations.txt"
task = "swe001-crash-recovery"

save = Checkpoint.save

def slow_save(checkpoint, phase, state):
    if state.get("status") == "IMPLEMENTED":
        time.sleep(0.3)
    save(checkpoint, phase, state)

class Actions:
    def analyze(self, state): return {"ok": True}
    def implement(self, state):
        with audit.open("a", encoding="ascii") as handle:
            handle.write("implemented\n")
        if stage == "inside-effect":
            os._exit(74)
        return {"ok": True}
    def test(self, state):
        if stage == "crash":
            os._exit(73)
        return {"passed": True}
    def evidence(self, state): return {}

if stage == "prepare":
    state = interrupt_before(Actions(), Authority(allow_changes=True), task, str(db), "implement")
    print(json.dumps({"status": state["status"]}))
    sys.exit(0)

with patch.object(Checkpoint, "save", slow_save):
    state = execute_durable(Actions(), Authority(allow_changes=True), task, str(db))
print(json.dumps({"status": state["status"], "mutations": len(audit.read_text().splitlines()), "history": state.get("history", [])}))
'''


def run_worker(stage, root):
    env = {key: value for key, value in os.environ.items()
           if key not in {"GITHUB_TOKEN", "GH_TOKEN", "RENDER_API_KEY", "SUPABASE_SERVICE_ROLE_KEY"}}
    env["PYTHONPATH"] = str(Path(__file__).parent)
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    env["LANGSMITH_TRACING"] = env["LANGCHAIN_TRACING_V2"] = "false"
    return subprocess.run([sys.executable, "-c", WORKER, stage, str(root)],
                          env=env, capture_output=True, text=True, timeout=30)


class CheckpointCrashTests(unittest.TestCase):
    def assert_crash_recovery(self, *, prepare):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            root.chmod(0o700)
            if prepare:
                prepared = run_worker("prepare", root)
                self.assertEqual(prepared.returncode, 0, prepared.stderr[-500:])
                self.assertEqual(json.loads(prepared.stdout)["status"], "ANALYZED")
            crashed = run_worker("crash", root)
            self.assertEqual(crashed.returncode, 73, crashed.stderr[-500:])
            self.assertEqual((root / "mutations.txt").read_text().splitlines(), ["implemented"])
            resumed = run_worker("resume", root)
            self.assertEqual(resumed.returncode, 0, resumed.stderr[-500:])
            state = json.loads(resumed.stdout)
            self.assertEqual(state["mutations"], 1, "implementation repeated after checkpoint crash")
            # Missing merge evidence is intentional: recovery must reach testing
            # and stop at the existing merge boundary, never claim a real merge.
            self.assertEqual(state["status"], "MERGE_NOT_PROVEN")
            self.assertEqual(state["history"].count("implement"), 1)
            self.assertEqual(state["history"].count("test"), 1)

    def test_crash_inside_mutation_never_reissues_ambiguous_effect(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            self.assertEqual(run_worker("inside-effect", root).returncode, 74)
            for _ in range(2):
                resumed = run_worker("resume", root)
                self.assertEqual(resumed.returncode, 0, resumed.stderr[-500:])
                self.assertEqual(json.loads(resumed.stdout)["status"], "BLOCKED")
                self.assertEqual((root / "mutations.txt").read_text().splitlines(), ["implemented"])

    def test_competing_process_cannot_enter_held_checkpoint(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            root.chmod(0o700)
            lock = root / "state.sqlite3.lock"
            fd = os.open(lock, os.O_CREAT | os.O_RDWR, 0o600)
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                denied = run_worker("resume", root)
                self.assertNotEqual(denied.returncode, 0)
                self.assertIn("BlockingIOError", denied.stderr)
                self.assertFalse((root / "mutations.txt").exists())
                self.assertFalse((root / "state.sqlite3").exists())
            finally:
                fcntl.flock(fd, fcntl.LOCK_UN)
                os.close(fd)
            # Releasing the existing lock permits exactly one local execution.
            allowed = run_worker("resume", root)
            self.assertEqual(allowed.returncode, 0, allowed.stderr[-500:])
            self.assertEqual(json.loads(allowed.stdout)["mutations"], 1)

    def test_initial_run_commits_implementation_before_next_node_dies(self):
        self.assert_crash_recovery(prepare=False)

    def test_resumed_run_commits_implementation_before_next_node_dies(self):
        self.assert_crash_recovery(prepare=True)


if __name__ == "__main__":
    unittest.main()
