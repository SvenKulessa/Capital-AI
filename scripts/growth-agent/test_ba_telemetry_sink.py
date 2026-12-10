"""Native consumer regressions; temporary synthetic fixtures only."""
import os
from pathlib import Path
import tempfile
import unittest

from ba_telemetry_sink import FILE, PrivateTelemetrySink
from execution_telemetry import ExecutionTelemetry


class SinkTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name).resolve()
        self.directory.chmod(0o700)
        self.sink = PrivateTelemetrySink(self.directory, enabled=True)
        self.events = []
        observer = ExecutionTelemetry(enabled=True, sink=self.events.append)
        observer.observe({}, "analyze", {"status": "ANALYZED"})
        observer.observe({}, "evidence", {"status": "READ_ONLY_COMPLETE"})

    def test_roundtrip_and_restart_deduplication(self):
        self.assertEqual(self.sink(self.events[0]), "RECORDED")
        self.assertEqual(self.sink(self.events[1]), "RECORDED")
        reopened = PrivateTelemetrySink(self.directory, enabled=True)
        self.assertEqual(reopened(self.events[0]), "DUPLICATE")
        report = reopened.snapshot()
        self.assertEqual(report["events"], self.events)
        self.assertIs(report["authority_granted"], False)
        self.assertEqual(report["evidence_status"], "REVIEW_REQUIRED")
        self.assertEqual((self.directory / FILE).stat().st_mode & 0o777, 0o600)

    def test_conflicting_duplicate(self):
        self.sink(self.events[0])
        with self.assertRaises(ValueError):
            self.sink(dict(self.events[0], status="BLOCKED"))
        self.assertEqual(self.sink.snapshot()["events"], self.events[:1])

    def test_closed_contract(self):
        for changes in ({"raw_prompt": "forbidden"}, {"authority_granted": True},
                        {"sequence": True}, {"step": "arbitrary"}, {"timestamp": "invalid"},
                        {"domain": "secret"}, {"run_id": "bad"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.sink(dict(self.events[0], **changes))
        self.assertFalse((self.directory / FILE).exists())

    def test_missing_and_wrong_predecessor(self):
        with self.assertRaises(ValueError):
            self.sink(self.events[1])
        self.sink(self.events[0])
        with self.assertRaises(ValueError):
            self.sink(dict(self.events[1], previous_step="repair"))
        self.assertEqual(self.sink.snapshot()["events"], self.events[:1])

    def test_disabled_and_public_directory(self):
        with self.assertRaises(ValueError):
            PrivateTelemetrySink(self.directory)
        self.directory.chmod(0o755)
        try:
            with self.assertRaises(ValueError):
                self.sink(self.events[0])
        finally:
            self.directory.chmod(0o700)

    def test_symlink_and_hardlink_rejected(self):
        target = self.directory / "target"
        target.write_bytes(b"untouched")
        target.chmod(0o600)
        database = self.directory / FILE
        database.symlink_to(target)
        with self.assertRaises(OSError):
            self.sink(self.events[0])
        database.unlink()
        os.link(target, database)
        with self.assertRaises(ValueError):
            self.sink(self.events[0])
        self.assertEqual(target.read_bytes(), b"untouched")

    def test_actual_observer_to_sink(self):
        observer = ExecutionTelemetry(enabled=True, sink=self.sink)
        observer.observe({}, "analyze", {"status": "ANALYZED"})
        observer.observe({}, "evidence", {"status": "READ_ONLY_COMPLETE"})
        self.assertFalse(observer.failed)
        self.assertEqual(len(self.sink.snapshot()["events"]), 2)


if __name__ == "__main__":
    unittest.main()
