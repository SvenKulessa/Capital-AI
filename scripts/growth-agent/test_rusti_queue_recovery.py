"""Synthetic CI only: real pinned graph, process crash, lease recovery and replay."""
from pathlib import Path
import json
from contextlib import closing
import os
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import agent_platform
from domain_profile_binding import bind_domain_task
from langgraph.checkpoint.sqlite import SqliteSaver
import rusti_job_queue as queue
from rusti_queue_tick import tick
import worker_service

SOURCE = 'a' * 40
REPO = Path(__file__).resolve().parents[2]
TASK = {'schema': 'CAPITAL_AI_OFFLINE_RESEARCH@1', 'task_id': 'ssr05-ci-recovery',
        'domain': 'PLATFORM', 'query': 'LangGraph checkpoint'}


def run_tick(root):
    return tick(root=root, repo_root=REPO, source_sha=SOURCE,
                load_task=worker_service.load_task, bind_task=bind_domain_task,
                process=worker_service.process, check_root=worker_service.check_root,
                require_mount=False)


def rows(root):
    with closing(sqlite3.connect(root / 'rusti-jobs.sqlite3')) as db:
        return db.execute('SELECT state,attempts,lease_until_epoch,result_sha256 FROM rusti_job_v1').fetchall()


def crash(root):
    # The real route node has completed. Kill inside the real graph's retriever
    # before it can return a result; the persisted route checkpoint must resume.
    with patch.object(agent_platform, 'retrieve', side_effect=lambda *a, **k: os._exit(73)):
        run_tick(root)
    raise SystemExit(1)


class RealRecovery(unittest.TestCase):
    def test_interrupted_graph_and_queue_resume(self):
        with tempfile.TemporaryDirectory(prefix='ssr05-') as name:
            root = Path(name)
            for d in ('checkpoints', 'inbox', 'approvals'):
                (root / d).mkdir(mode=0o700)
            p = root / 'inbox' / 'task.json'
            p.write_text(json.dumps(TASK), encoding='utf-8')
            p.chmod(0o600)
            child = subprocess.run([sys.executable, __file__, '--crash', str(root)],
                                   capture_output=True, timeout=60)
            self.assertEqual(child.returncode, 73, 'actual graph did not reach crash point')
            before = rows(root)
            self.assertEqual(len(before), 1)
            self.assertEqual(before[0][:2], ('RUNNING', 1))
            expiry = before[0][2]
            binding = bind_domain_task(REPO, tenant='owner-local', repository='SvenKulessa/Capital-AI', task=TASK)
            path = root / 'checkpoints' / (binding.thread_id + '.sqlite3')
            self.assertTrue(path.is_file())
            config = {'configurable': {'thread_id': binding.thread_id}}
            with closing(sqlite3.connect(path, check_same_thread=False)) as db:
                graph = agent_platform.build_research_graph(REPO, checkpointer=SqliteSaver(db),
                            expected_bundle_sha256=binding.bundle_sha256)
                snap = graph.get_state(config)
                self.assertIn('retrieve', snap.next)
                self.assertEqual(snap.values['agent_route'], ['supervisor'])
            self.assertEqual(run_tick(root), 'IDLE')
            # Test-only time advance: no editing of the queue, no real 300s wait.
            with patch.object(queue.time, 'time', return_value=expiry + 1):
                self.assertEqual(run_tick(root), 'DONE')
                done = rows(root)
                self.assertEqual(done[0][:3], ('DONE', 2, None))
                self.assertRegex(done[0][3], r'^[0-9a-f]{64}$')
                with closing(sqlite3.connect(path)) as db:
                    count = db.execute('SELECT count(*) FROM checkpoints').fetchone()[0]
                self.assertEqual(run_tick(root), 'IDLE')
                self.assertEqual(rows(root), done)
                with closing(sqlite3.connect(path)) as db:
                    self.assertEqual(db.execute('SELECT count(*) FROM checkpoints').fetchone()[0], count)
            self.assertEqual(len(list((root / 'checkpoints').glob('*.sqlite3'))), 1)


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--crash':
        crash(Path(sys.argv[2]))
    unittest.main(verbosity=2)
