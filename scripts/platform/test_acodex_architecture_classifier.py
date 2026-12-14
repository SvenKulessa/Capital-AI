import os
import tempfile
import unittest
from pathlib import Path
import acodex_architecture_classifier as c

M = "a"*40
P = {1171:"b"*40}

def row(**kw):
    data = dict(scope="/public", name="obsolete.patch", sha256="c"*64,
                size=42, device=1, inode=2, source_sha=M, pr_heads=P,
                active=False, superseded=True, restore_verified=True,
                sync_excluded=True, handles_excluded=True, pins_verified=True)
    data.update(kw)
    return data

class ClassifierTests(unittest.TestCase):
    def classify(self, **kw):
        return c.classify([row(**kw)], source_sha=M, pr_heads=P)
    def status(self, **kw):
        return self.classify(**kw)[0]["entries"][0]["classification"]
    def test_candidate(self):
        self.assertEqual(self.status(), "DELETE_CANDIDATE")
        self.assertFalse(self.classify()[0]["entries"][0]["deletion_authorized"])
    def test_active(self):
        self.assertEqual(self.status(active=True), "KEEP")
    def test_protected(self):
        self.assertEqual(self.status(name="startup-token.zip"), "KEEP")
    def test_executable(self):
        self.assertEqual(self.status(name="old.py"), "KEEP")
    def test_unknown(self):
        self.assertEqual(self.status(active=None), "REVIEW_REQUIRED")
    def test_stale(self):
        self.assertEqual(self.status(source_sha="d"*40), "REVIEW_REQUIRED")
    def test_pr_drift(self):
        self.assertEqual(self.status(pr_heads={}), "REVIEW_REQUIRED")
    def test_recovery(self):
        self.assertEqual(self.status(restore_verified=False), "ARCHIVE")
    def test_sync(self):
        self.assertEqual(self.status(sync_excluded=None), "ARCHIVE")
    def test_handles(self):
        self.assertEqual(self.status(handles_excluded=False), "ARCHIVE")
    def test_pins(self):
        self.assertEqual(self.status(pins_verified=False), "REVIEW_REQUIRED")
    def test_scope(self):
        with self.assertRaises(ValueError): self.status(scope="/public/work")
    def test_traversal(self):
        with self.assertRaises(ValueError): self.status(name="../a.patch")
    def test_bool(self):
        with self.assertRaises(ValueError): self.status(active=0)
    def test_limit(self):
        with self.assertRaises(ValueError):
            c.classify([row()]*1001, source_sha=M, pr_heads=P)
    def test_duplicate_path(self):
        with self.assertRaises(ValueError):
            c.classify([row(),row()], source_sha=M, pr_heads=P)
    def test_redaction(self):
        body, summary = self.classify()
        self.assertNotIn("obsolete.patch", str(summary))
        self.assertEqual(summary["counts"]["DELETE_CANDIDATE"]["bytes"],42)
    def test_private_create_only(self):
        body, summary = self.classify()
        with tempfile.TemporaryDirectory() as root:
            digest = c.persist_private(body,root=root)
            self.assertEqual(digest, summary["manifest_sha256"])
            p = next(Path(root).iterdir())
            self.assertEqual(p.stat().st_mode & 0o777, 0o600)
            self.assertEqual(p.read_bytes(),c.canonical(body))
            with self.assertRaises(FileExistsError): c.persist_private(body,root=root)
    def test_unsafe_root(self):
        with tempfile.TemporaryDirectory() as root:
            os.chmod(root,0o755)
            with self.assertRaises(ValueError): c.persist_private(self.classify()[0],root=root)
    def test_hash_binding(self):
        self.assertNotEqual(self.classify()[1]["manifest_sha256"],
                            self.classify(size=43)[1]["manifest_sha256"])

if __name__ == "__main__":
    unittest.main()
