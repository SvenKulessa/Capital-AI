import errno
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import acodex_script_naming_review as n
import acodex_architecture_inventory as inv
from acodex_architecture_policy import name_conforms, architecture_keep

CONTRACT = json.loads((Path(__file__).resolve().parents[2] / ".agents/contracts/acode-shared-delivery.json").read_text())
CTX = dict(source_sha="a"*40, pr_heads={1182:"b"*40})
class NamingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
    def put(self,name):
        p=self.root/name
        p.write_bytes(b"abc")
        return p
    def scan(self,**kw):
        return n.review(str(self.root),contract=CONTRACT,allowed=(str(self.root),),**CTX,**kw)
    def test_valid(self):
        self.assertTrue(name_conforms("2026-12-10_TRUST_CHATGPT_CLEANER_v1.py",CONTRACT))
    def test_invalid_date(self):
        self.assertFalse(name_conforms("2026-02-30_TRUST_CHATGPT_CLEANER_v1.py",CONTRACT))
    def test_invalid_origin(self):
        self.assertFalse(name_conforms("2026-12-10_TRUST_OTHER_CLEANER_v1.py",CONTRACT))
    def test_invalid_version(self):
        self.assertFalse(name_conforms("2026-12-10_TRUST_CHATGPT_CLEANER_v0.py",CONTRACT))
    def test_runner_keep(self):
        for x in ("agent-runner-007.sh","AGENT_RUNNER_007.zip","ghcr.py","rusti.patch","startup.sh","recovery.txt"):
            self.put(x)
            self.assertTrue(architecture_keep(x))
        self.assertEqual(self.scan()[1]["candidate_count"],0)
    def test_nonconforming(self):
        self.put("obsolete.py").chmod(0o700)
        body,s=self.scan()
        self.assertEqual(s["candidate_bytes"],3)
        self.assertFalse(body["deletion_authorized"])
        self.assertFalse(body["collector_allowed"])
    def test_redaction(self):
        self.put("private-report.py")
        _,s=self.scan()
        self.assertNotIn("private-report",str(s))
    def test_symlink(self):
        (self.root/"alias.py").symlink_to(self.put("real.txt"))
        self.assertEqual(self.scan()[1]["candidate_count"],0)
    def test_hardlink(self):
        os.link(self.put("old.py"),self.root/"alias.py")
        self.assertEqual(self.scan()[1]["candidate_count"],0)
    def test_eperm(self):
        self.put("old.py");self.put("denied.py")
        real=os.stat
        def guarded(path,*args,**kw):
            if path=="denied.py": raise OSError(errno.EPERM,"fixture")
            return real(path,*args,**kw)
        with patch.object(n.os,"stat",side_effect=guarded):
            body,s=self.scan()
        self.assertEqual(body["mode"],"PARTIAL_REVIEW_ONLY")
        self.assertEqual(s["counts"]["EPERM"]["files"],1)
        self.assertEqual(s["candidate_count"],1)
    def test_no_content(self):
        self.put("old.py")
        with patch("os.fdopen",side_effect=AssertionError("content")):
            self.assertEqual(self.scan()[1]["contents_read"],0)
    def test_handoff_denied(self):
        self.put("old.py")
        body,s=self.scan()
        with self.assertRaisesRegex(ValueError,"SELECTION_SCHEMA"):
            inv.reviewed_collect(body,selection_sha256=s["manifest_sha256"],names=["old.py"],
                                 reference={},reference_sha256="0"*64,**CTX)
    def test_limit(self):
        self.put("a.py");self.put("b.py")
        with self.assertRaisesRegex(ValueError,"INCOMPLETE"): self.scan(max_entries=1)
    def test_classifier_keep(self):
        from acodex_architecture_classifier import classify
        row=dict(scope="/public",name="agent-runner-007.zip",sha256="c"*64,size=3,device=1,inode=2,
                 **CTX,active=False,superseded=True,restore_verified=True,sync_excluded=True,
                 handles_excluded=True,pins_verified=True)
        self.assertEqual(classify([row],**CTX)[0]["entries"][0]["classification"],"KEEP")
    def test_private(self):
        self.put("old.py")
        body,s=self.scan()
        with tempfile.TemporaryDirectory() as root:
            self.assertEqual(n.persist_private(body,root=root),s["manifest_sha256"])
            self.assertEqual(next(Path(root).iterdir()).stat().st_mode & 0o777,0o600)
if __name__=="__main__": unittest.main()
