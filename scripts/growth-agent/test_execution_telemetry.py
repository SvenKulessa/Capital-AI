"""Native tests for optional non-authorizing execution telemetry."""
import tempfile
import unittest
from pathlib import Path
from auto_loop import Authority, execute, execute_durable
from execution_telemetry import ExecutionTelemetry


class Actions:
    def analyze(self, state):
        return {"ok": True}

    def evidence(self, state):
        return {"private": "never-export-this"}


class TelemetryTests(unittest.TestCase):
    def test_default_off_and_explicit_off(self):
        events = []
        for observer in (ExecutionTelemetry(sink=events.append),
                         ExecutionTelemetry(enabled=False, sink=events.append)):
            result = execute(Actions(), Authority(read_only=True), "test-off", telemetry=observer)
            self.assertEqual(result["status"], "READ_ONLY_COMPLETE")
        self.assertEqual(events, [])

    def test_on_projects_actual_transitions_without_authority(self):
        events = []
        result = execute(Actions(), Authority(read_only=True), "private-task",
                         telemetry=ExecutionTelemetry(enabled=True, sink=events.append))
        self.assertEqual([e["step"] for e in events], result["history"])
        self.assertEqual([e["sequence"] for e in events], list(range(1, len(events)+1)))
        self.assertEqual([e["previous_step"] for e in events], [None]+result["history"][:-1])
        self.assertTrue(all(e["authority_granted"] is False for e in events))
        self.assertNotIn("private-task", str(events))
        self.assertNotIn("never-export-this", str(events))

    def test_sink_error_does_not_change_graph(self):
        def broken(event):
            raise RuntimeError("private-secret")
        observer = ExecutionTelemetry(enabled=True, sink=broken)
        result = execute(Actions(), Authority(read_only=True), "test-error", telemetry=observer)
        self.assertEqual(result["status"], "READ_ONLY_COMPLETE")
        self.assertTrue(observer.failed)
        self.assertNotIn("private-secret", str(result))

    def test_completed_checkpoint_does_not_emit_again(self):
        events = []
        with tempfile.TemporaryDirectory() as directory:
            path = str(Path(directory) / "task.sqlite3")
            first = execute_durable(Actions(), Authority(read_only=True), "test-resume", path,
                                    telemetry=ExecutionTelemetry(enabled=True, sink=events.append))
            count = len(events)
            self.assertGreater(count, 0)
            second = execute_durable(Actions(), Authority(read_only=True), "test-resume", path,
                                     telemetry=ExecutionTelemetry(enabled=True, sink=events.append))
            self.assertEqual(first, second)
            self.assertEqual(len(events), count)

    def test_allowlist_and_limit(self):
        events = []
        observer = ExecutionTelemetry(enabled=True, sink=events.append)
        for _ in range(257):
            observer.observe({"domain":"private-secret", "query":"private-query"}, "analyze",
                             {"status":"private-status", "evidence":{"secret":"private-token"}})
        self.assertEqual(len(events), 256)
        self.assertTrue(observer.failed)
        self.assertEqual(events[0]["status"], "NOT_PROVEN")
        self.assertIsNone(events[0]["domain"])
        self.assertNotIn("private-", str(events))

    def test_unknown_step_fails_closed(self):
        events = []
        observer = ExecutionTelemetry(enabled=True, sink=events.append)
        observer.observe({}, "private-step", {})
        self.assertEqual(events, [])
        self.assertTrue(observer.failed)


if __name__ == "__main__":
    unittest.main()
