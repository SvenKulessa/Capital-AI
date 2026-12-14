import errno
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import acodex_architecture_inventory as i

class PartialReviewTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        for n in ("old.patch", "denied.patch"):
            (self.root/n).write_bytes(b"abc")
        self.ctx = dict(source_sha="a"*40, pr_heads={1182:"b"*40})
    def scan(self, code=errno.EPERM, **kw):
        real = os.stat
        def guarded(path, *args, **kwargs):
            if path == "denied.patch":
                raise OSError(code, "fixture")
            return real(path,*args,**kwargs)
        with patch.object(i.os,"stat",side_effect=guarded):
            return i.inventory(str(self.root), allowed=(str(self.root),), **self.ctx, **kw)
    def test_strict_default(self):
        body,s = self.scan()
        self.assertFalse(body["complete"])
        self.assertEqual(body["candidates"],[])
    def test_partial_eperm(self):
        body,s = self.scan(partial_review=True)
        self.assertFalse(body["complete"])
        self.assertTrue(s["partial_review_only"])
        self.assertEqual(s["excluded_eperm"],1)
        self.assertEqual(s["candidate_bytes"],3)
        self.assertEqual(body["schema"],"CAPITAL_AI_ARCHITECTURE_PARTIAL_REVIEW@1")
        self.assertFalse(body["collector_allowed"])
        self.assertFalse(body["deletion_authorized"])
        self.assertEqual([x["name"] for x in body["candidates"]],["old.patch"])
    def test_other_errno_denied(self):
        body,s = self.scan(code=errno.EIO,partial_review=True)
        self.assertFalse(s["partial_review_only"])
        self.assertEqual(body["candidates"],[])
    def test_limit_denied(self):
        body,s = self.scan(partial_review=True,max_entries=1)
        self.assertFalse(s["partial_review_only"])
        self.assertEqual(body["candidates"],[])
    def test_handoff_denied(self):
        body,s = self.scan(partial_review=True)
        with patch.object(i,"collect",side_effect=AssertionError("collector called")):
            with self.assertRaisesRegex(ValueError,"SELECTION_SCHEMA"):
                i.reviewed_collect(body,selection_sha256=i.digest(body),names=["old.patch"],
                                   reference={},reference_sha256="0"*64,**self.ctx)
    def test_schema_even_if_complete_forged(self):
        body,s = self.scan(partial_review=True)
        body["complete"]=True
        with self.assertRaisesRegex(ValueError,"SELECTION_SCHEMA"):
            i.reviewed_collect(body,selection_sha256=i.digest(body),names=["old.patch"],
                               reference={},reference_sha256="0"*64,**self.ctx)
    def test_private_summary(self):
        body,s = self.scan(partial_review=True)
        self.assertNotIn("old.patch",str(s))
        self.assertNotIn("denied.patch",str(body))
        self.assertEqual(s["contents_read"],0)
        self.assertEqual(s["observed_regular_bytes"],3)
    def test_private_persistence(self):
        body,s = self.scan(partial_review=True)
        with tempfile.TemporaryDirectory() as private:
            self.assertEqual(i.persist_private(body,root=private),s["selection_sha256"])
            p=next(Path(private).iterdir())
            self.assertEqual(p.stat().st_mode & 0o777,0o600)
            self.assertEqual(p.read_bytes(),i.canonical(body))
    def test_invalid_mode(self):
        with self.assertRaisesRegex(ValueError,"PARTIAL_MODE"):
            self.scan(partial_review=1)

if __name__ == "__main__":
    unittest.main()
