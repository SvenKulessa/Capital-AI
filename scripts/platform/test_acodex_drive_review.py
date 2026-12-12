import json
import tempfile
import unittest
from pathlib import Path
from acodex_drive_review import inventory, save_review, retirement_review
C=json.loads((Path(__file__).resolve().parents[2]/".agents/contracts/acode-shared-delivery.json").read_text())
F=C["driveFolderId"]
CTX=dict(folder=F,contract=C,source_sha="a"*40,pr_heads={9:"b"*40,1182:"c"*40})
def row(i,name):
    return dict(id="file_identifier_"+str(i),name=name,version="1",parents=[F],trashed=False,mimeType="text/plain")
class Provider:
    def __init__(self):
        self.rows=[row(1,"rusti-old.py"),row(2,"nats-old.py"),row(3,"ghcr.py"),row(4,"old.py")]
        self.authorized=True
        self.cycle=False
        self.incomplete=False
        self.drift=False
    def assert_read_authorized(self,folder): return self.authorized
    def get_metadata(self,key):
        if key==F: return dict(id=F,version="1",mimeType="application/vnd.google-apps.folder",trashed=False)
        r=next(r for r in self.rows if r["id"]==key)
        return dict(r,version="2") if self.drift else dict(r)
    def list_page(self,folder,token):
        return dict(files=self.rows[:2] if token is None else self.rows[2:],
                    nextPageToken="opaque" if token is None or self.cycle else None,
                    incompleteSearch=self.incomplete)
class DriveTests(unittest.TestCase):
    def setUp(self): self.p=Provider()
    def run_review(self): return inventory(self.p,**CTX)
    def test_pagination(self):
        b,s=self.run_review()
        self.assertEqual(len(b["entries"]),4)
        self.assertEqual(s["counts"],dict(KEEP=1,RETIREMENT_REVIEW=2,HOLD_EVIDENCE=1))
    def test_authority(self):
        self.p.authorized=False
        with self.assertRaisesRegex(ValueError,"READ_AUTHORITY"): self.run_review()
    def test_folder_scope(self):
        with self.assertRaisesRegex(ValueError,"FOLDER_SCOPE"): inventory(self.p,**dict(CTX,folder="another_folder"))
    def test_cycle(self):
        self.p.cycle=True
        with self.assertRaises(ValueError): self.run_review()
    def test_duplicate(self):
        self.p.rows[2]=self.p.rows[0]
        with self.assertRaisesRegex(ValueError,"DUPLICATE_ID"): self.run_review()
    def test_version_drift(self):
        self.p.drift=True
        with self.assertRaisesRegex(ValueError,"VERSION_OR_ID_DRIFT"): self.run_review()
    def test_missing_version(self):
        del self.p.rows[0]["version"]
        with self.assertRaisesRegex(ValueError,"VERSION"): self.run_review()
    def test_wrong_parent(self):
        self.p.rows[0]["parents"]=["other_folder"]
        with self.assertRaisesRegex(ValueError,"PARENT"): self.run_review()
    def test_incomplete(self):
        self.p.incomplete=True
        with self.assertRaisesRegex(ValueError,"PAGE"): self.run_review()
    def test_shared_policy(self):
        self.assertEqual(retirement_review("2026-12-10_TRUST_CHATGPT_TEST_v1.py",C),"KEEP")
        for n in ("rusti-recovery.py","nats-startup.sh","agent-runner-007.sh","ghcr.py","langgraph.py"):
            self.assertEqual(retirement_review(n,C),"KEEP")
    def test_private_readback(self):
        b,s=self.run_review()
        with tempfile.TemporaryDirectory() as root:
            self.assertEqual(save_review(b,root=root),s["manifest_sha256"])
    def test_no_authority_no_names(self):
        b,s=self.run_review()
        self.assertFalse(b["deletion_authorized"])
        self.assertFalse(b["authority_granted"])
        self.assertEqual(s["drive_mutations"],0)
        self.assertEqual(s["contents_read"],0)
        self.assertNotIn("rusti-old.py",str(s))
        self.assertNotIn("file_identifier",str(s))
if __name__=="__main__": unittest.main()
