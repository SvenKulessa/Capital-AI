import hashlib
import tempfile
import unittest
from pathlib import Path
from acodex_architecture_classifier import canonical,persist_private
import acodex_owner_review as o
import acodex_script_naming_review as n
import json
C=json.loads((Path(__file__).resolve().parents[2]/".agents/contracts/acode-shared-delivery.json").read_text())
CTX=dict(source_sha="a"*40,pr_heads={9:"d"*40,100:"e"*40,1182:"b"*40})
class OwnerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.roots=[str(Path(self.tmp.name)/x) for x in ("a","b")]
        for root in self.roots:
            Path(root).mkdir()
            (Path(root)/"old.py").write_bytes(b"abc")
        self.inputs=[]
        for root in self.roots:
            body,s=n.review(root,contract=C,allowed=tuple(self.roots),**CTX)
            self.inputs.append((s["manifest_sha256"],body))
    def run_review(self):
        return o.prepare(self.inputs,contract=C,reviewed_head="c"*40,allowed=tuple(self.roots),**CTX)
    def test_hold(self):
        body,s=self.run_review()
        self.assertEqual(s["counts"]["HOLD_EVIDENCE"]["files"],2)
        self.assertEqual(s["eligible_count"],0)
        self.assertEqual(body["approved_entries"],[])
    def test_changed(self):
        (Path(self.roots[0])/"old.py").write_bytes(b"changed")
        self.assertEqual(self.run_review()[1]["counts"]["CHANGED_OR_UNAVAILABLE"]["files"],1)
    def test_missing(self):
        (Path(self.roots[0])/"old.py").unlink()
        self.assertEqual(self.run_review()[1]["counts"]["CHANGED_OR_UNAVAILABLE"]["files"],1)
    def test_tamper(self):
        self.inputs[0][1]["deletion_authorized"]=True
        with self.assertRaisesRegex(ValueError,"INPUT_HASH"): self.run_review()
    def test_forged_schema(self):
        body=self.inputs[0][1]
        body["collector_allowed"]=True
        self.inputs[0]=(hashlib.sha256(canonical(body)).hexdigest(),body)
        with self.assertRaisesRegex(ValueError,"INPUT_SCHEMA"): self.run_review()
    def test_private_read(self):
        with tempfile.TemporaryDirectory() as root:
            body=self.inputs[0][1]
            pin=persist_private(body,root=root)
            self.assertEqual(o.load_private(pin,root=root),body)
    def test_private_tamper(self):
        with tempfile.TemporaryDirectory() as root:
            pin=persist_private(self.inputs[0][1],root=root)
            next(Path(root).iterdir()).write_bytes(b"bad")
            with self.assertRaisesRegex(ValueError,"MANIFEST_HASH"): o.load_private(pin,root=root)
    def test_no_names_in_summary(self):
        self.assertNotIn("old.py",str(self.run_review()[1]))
    def test_no_authority(self):
        body,s=self.run_review()
        self.assertFalse(body["deletion_authorized"])
        self.assertFalse(body["collector_allowed"])
        self.assertEqual(s["contents_read"],0)
    def test_numeric_roundtrip(self):
        body=self.inputs[0][1]
        data=canonical(body)
        self.assertNotEqual(canonical(json.loads(data)),data)
        self.assertEqual(o.decode_manifest(data),body)
    def test_invalid_pr_keys(self):
        for key in ("01","0","-1","+1","1.0","", "1"*21, "\\u0661"):
            with self.subTest(key=key):
                body=dict(self.inputs[0][1],pr_heads={key:"b"*40})
                with self.assertRaisesRegex(ValueError,"PR_HEADS"):
                    o.decode_manifest(canonical(body))
    def test_duplicate_pr_key(self):
        data=canonical(self.inputs[0][1])
        token=b'"9":"'+b'd'*40+b'"'
        self.assertIn(token,data)
        with self.assertRaisesRegex(ValueError,"DUPLICATE_JSON_KEY"):
            o.decode_manifest(data.replace(token,token+b','+token,1))
    def test_duplicate_root_key(self):
        data=canonical(self.inputs[0][1])
        with self.assertRaisesRegex(ValueError,"DUPLICATE_JSON_KEY"):
            o.decode_manifest(b'{"complete":false,'+data[1:])
    def test_noncanonical_rejected(self):
        with self.assertRaisesRegex(ValueError,"CANONICAL"):
            o.decode_manifest(canonical(self.inputs[0][1])+b" ")
    def test_invalid_pr_sha(self):
        body=dict(self.inputs[0][1],pr_heads={9:"invalid"})
        with self.assertRaisesRegex(ValueError,"PR_HEADS"):
            o.decode_manifest(canonical(body))
    def test_owner_output_roundtrip(self):
        body,s=self.run_review()
        with tempfile.TemporaryDirectory() as root:
            pin=persist_private(body,root=root)
            self.assertEqual(pin,s["manifest_sha256"])
            self.assertEqual(o.load_private(pin,root=root),body)
if __name__=="__main__": unittest.main()
