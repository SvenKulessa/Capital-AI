import hashlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import acodex_architecture_inventory as i

class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.context = dict(source_sha="a"*40, pr_heads={1182:"b"*40})
        self.allowed = (str(self.root),)
    def put(self, name, data=b"abc"):
        p = self.root/name
        p.write_bytes(data)
        return p
    def scan(self, **kw):
        return i.inventory(str(self.root), allowed=self.allowed, **self.context, **kw)
    def ref(self, blob="d"*40):
        return dict(schema="CAPITAL_AI_ARCHITECTURE_REFERENCE@1", repository="SvenKulessa/Capital-AI",
                    coverage="SELECTED_POSITIVE_RETENTION_ONLY", references=[{"blob":blob}])
    def handoff(self, body, names, ref=None, **kw):
        ref = self.ref() if ref is None else ref
        args = dict(selection_sha256=i.digest(body), names=names, reference=ref,
                    reference_sha256=i.digest(ref), allowed=self.allowed, **self.context)
        args.update(kw)
        return i.reviewed_collect(body, **args)
    def test_metadata_only(self):
        self.put("old.patch")
        with patch("os.fdopen", side_effect=AssertionError("content open")):
            body, summary = self.scan()
        self.assertEqual(summary["contents_read"],0)
        self.assertEqual(body["candidates"][0]["size"],3)
    def test_protected(self):
        for n in ("startup.patch","acopy.txt","recovery.zip","secret.txt","script.py"):
            self.put(n)
        self.assertEqual(self.scan()[1]["candidate_count"],0)
    def test_no_recursion(self):
        (self.root/"sub").mkdir()
        (self.root/"sub"/"old.patch").write_bytes(b"abc")
        self.assertEqual(self.scan()[1]["candidate_count"],0)
    def test_symlink(self):
        self.put("old.patch")
        (self.root/"link.patch").symlink_to(self.root/"old.patch")
        self.assertEqual(self.scan()[1]["candidate_count"],1)
    def test_limit(self):
        self.put("a.patch"); self.put("b.patch")
        body, summary = self.scan(max_entries=1)
        self.assertFalse(summary["complete"])
        self.assertEqual(body["candidates"],[])
    def test_summary_private(self):
        self.put("private-report.pdf")
        _, summary = self.scan()
        self.assertNotIn("private-report",str(summary))
        self.assertNotIn(str(self.root),str(summary))
    def test_scope_denied(self):
        with self.assertRaises(ValueError):
            i.inventory(str(self.root), **self.context)
    def test_handoff_unknown(self):
        self.put("old.patch")
        body,_ = self.scan()
        _, summary = self.handoff(body,["old.patch"])
        self.assertEqual(summary["counts"]["REVIEW_REQUIRED"]["files"],1)
        self.assertEqual(summary["counts"]["DELETE_CANDIDATE"]["files"],0)
    def test_reference_keep(self):
        self.put("old.patch")
        body,_ = self.scan()
        blob = hashlib.sha1(b"blob 3"+bytes(1)+b"abc",usedforsecurity=False).hexdigest()
        _, summary = self.handoff(body,["old.patch"],self.ref(blob))
        self.assertEqual(summary["reference_matches"],1)
        self.assertEqual(summary["counts"]["KEEP"]["files"],1)
    def test_selection_drift(self):
        p = self.put("old.patch")
        body,_ = self.scan()
        p.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError,"SELECTION_CHANGED"):
            self.handoff(body,["old.patch"])
    def test_hash_denial(self):
        self.put("old.patch")
        body,_ = self.scan()
        with self.assertRaisesRegex(ValueError,"SELECTION_HASH"):
            self.handoff(body,["old.patch"],selection_sha256="0"*64)
    def test_reference_denial(self):
        self.put("old.patch")
        body,_ = self.scan()
        with self.assertRaisesRegex(ValueError,"REFERENCE_HASH"):
            self.handoff(body,["old.patch"],reference_sha256="0"*64)
    def test_unselected(self):
        self.put("old.patch")
        body,_ = self.scan()
        with self.assertRaisesRegex(ValueError,"UNSELECTED"):
            self.handoff(body,["other.patch"])
    def test_context_drift(self):
        self.put("old.patch")
        body,_ = self.scan()
        with self.assertRaisesRegex(ValueError,"CONTEXT_DRIFT"):
            self.handoff(body,["old.patch"],source_sha="c"*40)
    def test_private_selection(self):
        self.put("old.patch")
        body,summary = self.scan()
        with tempfile.TemporaryDirectory() as root:
            self.assertEqual(i.persist_private(body,root=root),summary["selection_sha256"])
            p=next(Path(root).iterdir())
            self.assertEqual(p.stat().st_mode & 0o777,0o600)
            self.assertEqual(p.read_bytes(),i.canonical(body))

if __name__ == "__main__":
    unittest.main()
