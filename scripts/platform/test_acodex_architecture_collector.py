import hashlib
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import acodex_architecture_collector as c
from acodex_architecture_classifier import persist_private, canonical

class CollectorTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
    def put(self, name, data=b"abc"):
        p = self.root / name
        p.write_bytes(data)
        return p
    def scan(self, names, **kw):
        return c.collect(str(self.root), names, source_sha="a"*40,
                         pr_heads={1182:"b"*40}, allowed=(str(self.root),), **kw)
    def test_hash_and_hold(self):
        self.put("old.patch")
        body, summary = self.scan(["old.patch"])
        self.assertEqual(body["entries"][0]["sha256"], hashlib.sha256(b"abc").hexdigest())
        self.assertEqual(summary["counts"]["REVIEW_REQUIRED"]["files"], 1)
        self.assertFalse(summary["authority_granted"])
    def test_redaction(self):
        self.put("private-report.pdf")
        _, summary = self.scan(["private-report.pdf"])
        self.assertNotIn("private-report", str(summary))
        self.assertNotIn(str(self.root), str(summary))
    def test_protected(self):
        for name in ("startup.patch", "recovery.zip", "credential.txt", "old.py"):
            self.put(name)
        _, summary = self.scan(["startup.patch","recovery.zip","credential.txt","old.py"])
        self.assertEqual(summary["skipped"],4)
        self.assertEqual(summary["bytes_read"],0)
    def test_symlink(self):
        self.put("a.patch")
        (self.root/"b.patch").symlink_to(self.root/"a.patch")
        self.assertEqual(self.scan(["b.patch"])[1]["skipped"],1)
    def test_hardlink(self):
        self.put("a.patch")
        os.link(self.root/"a.patch", self.root/"b.patch")
        self.assertEqual(self.scan(["a.patch"])[1]["skipped"],1)
    def test_executable(self):
        self.put("a.patch").chmod(0o700)
        self.assertEqual(self.scan(["a.patch"])[1]["skipped"],1)
    def test_unselected(self):
        self.put("a.patch")
        self.put("b.patch")
        self.assertEqual(self.scan(["a.patch"])[1]["bytes_read"],3)
    def test_traversal(self):
        with self.assertRaises(ValueError): self.scan(["../a.patch"])
    def test_duplicate(self):
        with self.assertRaises(ValueError): self.scan(["a.patch","a.patch"])
    def test_scope(self):
        with self.assertRaises(ValueError):
            c.collect(str(self.root), [], source_sha="a"*40, pr_heads={})
    def test_limit(self):
        with self.assertRaises(ValueError): self.scan(["a.patch"]*101)
    def test_byte_limit(self):
        self.put("a.patch")
        with self.assertRaises(ValueError): self.scan(["a.patch"], max_bytes=2)
    def test_deadline(self):
        with patch.object(c.time,"monotonic",side_effect=[0,20]):
            with self.assertRaises(ValueError): self.scan(["a.patch"])
    def test_private_manifest(self):
        self.put("a.patch")
        body, summary = self.scan(["a.patch"])
        with tempfile.TemporaryDirectory() as private:
            self.assertEqual(persist_private(body,root=private),summary["manifest_sha256"])
            p = next(Path(private).iterdir())
            self.assertEqual(p.stat().st_mode & 0o777,0o600)
            self.assertEqual(p.read_bytes(),canonical(body))
    def test_no_user_mutation(self):
        p = self.put("a.patch")
        before = p.stat()
        self.scan(["a.patch"])
        self.assertEqual(p.read_bytes(),b"abc")
        self.assertEqual(p.stat().st_mtime_ns,before.st_mtime_ns)

if __name__ == "__main__":
    unittest.main()
