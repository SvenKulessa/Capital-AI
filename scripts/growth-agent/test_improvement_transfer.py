import hashlib
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path
from improvement import setup, record_completed
from improvement_candidate import build_candidate
from improvement_transfer import transfer_candidate


class TransferTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.repo=Path(self.tmp.name).resolve()
        self.git('init','-q','-b','main'); self.git('config','user.name','fixture'); self.git('config','user.email','fixture@example.invalid')
        self.paths=['scripts/growth-agent/example.py','docs/architecture/example.md']
        for p in self.paths:
            f=self.repo/p; f.parent.mkdir(parents=True,exist_ok=True); f.write_text('before\n')
        self.git('add','--',*self.paths); self.git('commit','-qm','fixture')
        self.base=self.git('rev-parse','main'); self.db=sqlite3.connect(':memory:'); setup(self.db); self.scope='a'*64
        for i in range(3):
            cycle=record_completed(self.db,scope=self.scope,run_id=str(i),source_sha=self.base,receipt=hashlib.sha256(str(i).encode()).hexdigest(),state='COMPLETED',evaluated=True)
        changes={p:{'expected_blob':self.git('rev-parse',self.base+':'+p),'content':b'after\n'} for p in self.paths}
        local=build_candidate(self.repo,self.db,scope=self.scope,cycle_id=cycle,cycle_day='20261202',base_sha=self.base,replacements=changes)
        self.plan={**local,'cycle':cycle,'mode':'improve','public_source_only':True}; self.head=local['candidate']
        self.tree=self.git('rev-parse',self.head+'^{tree}'); self.base_tree=self.git('rev-parse',self.base+'^{tree}')
        self.writes=[]; self.remote=None; self.bad=False; self.main=self.base; self.calls=0
    def tearDown(self): self.db.close(); self.tmp.cleanup()
    def git(self,*args): return subprocess.check_output(['git',*args],cwd=self.repo,text=True).strip()
    def api(self,method,path,body=None,missing_ok=False):
        import base64
        self.calls+=1
        if method=='GET':
            if path=='/git/ref/heads/main': return {'object':{'sha':self.main}}
            if path=='/git/commits/'+self.base: return {'sha':self.base,'tree':{'sha':self.base_tree}}
            if path=='/git/commits/'+self.head: return self.remote
            if path.startswith(('/git/blobs/','/git/trees/')): return None
        self.writes.append(path)
        if path=='/git/blobs':
            data=base64.b64decode(body['content'],validate=True)
            return {'sha':hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()}
        if path=='/git/trees': return {'sha':self.tree}
        if path=='/git/commits':
            self.remote={'sha':'f'*40 if self.bad else self.head,'tree':{'sha':self.tree},'parents':[{'sha':self.base}]}; return self.remote
        raise AssertionError(path)
    def test_exact_transfer_and_retry(self):
        self.assertEqual(transfer_candidate(self.repo,self.api,self.plan),self.head)
        self.assertEqual(self.writes,['/git/blobs','/git/trees','/git/commits'])
        self.assertEqual(transfer_candidate(self.repo,self.api,self.plan),self.head)
        self.assertEqual(len(self.writes),3)
        self.assertEqual(self.git('rev-parse','main'),self.base)
        self.assertEqual(self.git('status','--porcelain'),'')
    def test_wrong_local_review_no_provider_calls(self):
        for changes in ({'batch_digest':'f'*64},{'paths':self.paths+['docs/architecture/other.md']},{'public_source_only':False}):
            with self.assertRaises(ValueError): transfer_candidate(self.repo,self.api,{**self.plan,**changes})
        self.assertEqual(self.calls,0)
    def test_remote_main_or_commit_mismatch(self):
        self.main='f'*40
        with self.assertRaises(ValueError): transfer_candidate(self.repo,self.api,self.plan)
        self.assertEqual(self.writes,[])
        self.main=self.base; self.bad=True
        with self.assertRaises(ValueError): transfer_candidate(self.repo,self.api,self.plan)
        self.assertNotIn('/git/refs',self.writes)

if __name__=='__main__': unittest.main()
