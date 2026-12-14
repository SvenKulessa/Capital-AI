import hashlib
import os
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path
from improvement import setup, record_completed
from improvement_candidate import build_candidate


class CandidateTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.repo=Path(self.tmp.name).resolve()
        self.git('init','-q','-b','main'); self.git('config','user.name','fixture'); self.git('config','user.email','fixture@example.invalid')
        self.paths=['scripts/growth-agent/example.py','docs/architecture/example.md']
        for p in self.paths:
            target=self.repo/p; target.parent.mkdir(parents=True,exist_ok=True); target.write_text('before\n')
        self.git('add','--',*self.paths); self.git('commit','-qm','fixture')
        self.base=self.git('rev-parse','main'); self.db=sqlite3.connect(':memory:'); setup(self.db); self.scope='a'*64
        for i in range(3):
            self.cycle=record_completed(self.db,scope=self.scope,run_id=str(i),source_sha=self.base,receipt=hashlib.sha256(str(i).encode()).hexdigest(),state='COMPLETED',evaluated=True)
        self.changes={p:{'expected_blob':self.git('rev-parse',self.base+':'+p),'content':b'after\n'} for p in self.paths}
    def tearDown(self): self.db.close(); self.tmp.cleanup()
    def git(self,*args): return subprocess.check_output(['git',*args],cwd=self.repo,text=True).strip()
    def candidate(self,**changes):
        kwargs=dict(scope=self.scope,cycle_id=self.cycle,cycle_day='20261202',base_sha=self.base,replacements=self.changes); kwargs.update(changes)
        return build_candidate(self.repo,self.db,**kwargs)
    def test_exact_repeatable_candidate_without_ref_or_worktree_change(self):
        before=self.git('show-ref'); result=self.candidate(); self.assertEqual(result,self.candidate())
        self.assertEqual(self.git('show-ref'),before); self.assertEqual(self.git('status','--porcelain'),'')
        self.assertEqual(self.git('rev-parse','main'),self.base); self.assertFalse(result['authority_granted'])
        for p in self.paths: self.assertEqual(self.git('show',result['candidate']+':'+p),'after')
    def test_wrong_blob_and_no_op_denied(self):
        for entry in ({'expected_blob':'f'*40,'content':b'after\n'}, {'expected_blob':self.changes[self.paths[0]]['expected_blob'],'content':b'before\n'}):
            with self.assertRaises(ValueError): self.candidate(replacements={**self.changes,self.paths[0]:entry})
    def test_unsafe_path_and_missing_document_denied(self):
        for path in ('AGENTS.md','docs/architecture/../secret.md','docs/architecture/.git/config','scripts/growth-agent/other.py'):
            with self.assertRaises(ValueError): self.candidate(replacements={self.paths[0]:self.changes[self.paths[0]],path:self.changes[self.paths[1]]})
    def test_wrong_cycle_and_stale_main_denied(self):
        with self.assertRaises(ValueError): self.candidate(cycle_id='f'*64)
        self.git('commit','--allow-empty','-qm','new main')
        with self.assertRaises(ValueError): self.candidate()

if __name__=='__main__': unittest.main()
