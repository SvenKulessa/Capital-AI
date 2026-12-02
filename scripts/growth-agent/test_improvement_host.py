import hashlib
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path
from improvement import setup, record_completed
from improvement_host import prepare_pending, bind_review


class HostTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.repo=Path(self.tmp.name).resolve()/'repo'; self.repo.mkdir()
        self.git('init','-q','-b','main'); self.git('config','user.name','fixture'); self.git('config','user.email','fixture@example.invalid')
        self.paths=['scripts/growth-agent/example.py','docs/architecture/example.md']
        for p in self.paths:
            f=self.repo/p; f.parent.mkdir(parents=True,exist_ok=True); f.write_text('before\n')
        self.git('add','--',*self.paths); self.git('commit','-qm','fixture')
        self.base=self.git('rev-parse','main'); self.dbpath=self.repo.parent/'private.sqlite3'; self.db=sqlite3.connect(self.dbpath); setup(self.db); self.scope='a'*64
        for i in range(3):
            self.cycle=record_completed(self.db,scope=self.scope,run_id=str(i),source_sha=self.base,receipt=hashlib.sha256(str(i).encode()).hexdigest(),state='COMPLETED',evaluated=True)
        self.proposal={'cycle_day':'20261202','base_sha':self.base,'replacements':{p:{'expected_blob':self.git('rev-parse',self.base+':'+p),'content':b'after\n'} for p in self.paths}}
    def tearDown(self): self.db.close(); self.tmp.cleanup()
    def git(self,*args): return subprocess.check_output(['git',*args],cwd=self.repo,text=True).strip()
    def prepare(self,source): return prepare_pending(self.repo,self.db,scope=self.scope,cycle_id=self.cycle,proposal_source=source)
    def test_persisted_plan_survives_restart_without_new_proposal(self):
        plan=self.prepare(lambda *_:self.proposal)
        self.db.close(); self.db=sqlite3.connect(self.dbpath)
        replay=self.prepare(lambda *_:self.fail('replayed proposal'))
        self.assertEqual(replay,plan)
        self.assertFalse(plan['authority_granted']); self.assertEqual(self.git('status','--porcelain'),'')
    def test_missing_proposal_does_not_consume_cycle(self):
        self.assertIsNone(self.prepare(lambda *_:None)); self.assertEqual(self.db.execute('SELECT COUNT(*) FROM improvement_candidate_plans_v1').fetchone()[0],0)
        self.assertIsNotNone(self.prepare(lambda *_:self.proposal))
    def test_review_bound_to_persisted_candidate_and_paths(self):
        plan=self.prepare(lambda *_:self.proposal)
        p=dict(mode='improve',base=plan['base'],baseline_sha=plan['base'],candidate=plan['candidate'],cycle=plan['cycle_id'],batch_digest=plan['batch_digest'],cycle_day=plan['cycle_day'],paths=plan['paths'])
        self.assertEqual(bind_review(plan,{'payload':p})[0],plan['cycle_day'])
        for change in ({'candidate':'f'*40},{'cycle_day':'20261203'},{'paths':['AGENTS.md']},{'batch_digest':'f'*64}):
            with self.assertRaises(ValueError): bind_review(plan,{'payload':{**p,**change}})

if __name__=='__main__': unittest.main()
