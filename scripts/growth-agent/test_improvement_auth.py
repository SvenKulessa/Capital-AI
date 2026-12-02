import hashlib
import hmac
import sqlite3
import unittest
from improvement import setup, record_completed, acknowledge
from improvement_auth import SCHEMA, WEIGHTS, ImprovementVerifier, canonical, pending_batch, authenticated_observer

SCOPE, SHA = 'a'*64, 'b'*40
TRUST, QUALITY = b't'*32, b'q'*32
NOW = 1000


def signed(task='task-1', **changes):
    report = dict(schemaVersion='SOLO2_CHAT_BENCHMARK@1', coverage=100, taskClass='routing',
                  dimensions={k:dict(status='VERIFIED', maxScore=w, score=w, evidenceRefs=['fixture']) for k,w in WEIGHTS.items()})
    payload = dict(schema=SCHEMA, scope=SCOPE, task_id=task, source_sha=SHA, terminal_status='MERGED',
                   benchmark=report, cohort_digest='c'*64, method_digest='d'*64, issued_at=NOW)
    payload.update(changes)
    message=canonical(payload)
    return dict(payload, trust_mac=hmac.new(TRUST,b'TRUST\0'+message,hashlib.sha256).hexdigest(),
                quality_mac=hmac.new(QUALITY,b'QUALITY\0'+message,hashlib.sha256).hexdigest())


class AuthTests(unittest.TestCase):
    def verify(self, receipt, state=None):
        verifier=ImprovementVerifier(scope=SCOPE, trust_key=TRUST, quality_key=QUALITY,
                                     receipt_reader=lambda _: receipt, clock=lambda: NOW)
        return verifier(state or dict(status='MERGED', merge_sha=SHA, task_id='task-1'))

    def test_signed_and_resign_idempotent(self):
        first=self.verify(signed())
        self.assertTrue(first['evaluated'])
        self.assertEqual(first,self.verify(signed(issued_at=NOW-1)))

    def test_tamper_role_swap_and_missing_mac(self):
        for change in (dict(source_sha='e'*40), dict(quality_mac='0'*64), dict(cohort_digest='e'*64)):
            self.assertIsNone(self.verify({**signed(),**change}))
        p=signed(); p['trust_mac'],p['quality_mac']=p['quality_mac'],p['trust_mac']
        self.assertIsNone(self.verify(p))

    def test_scope_state_time_and_coverage(self):
        for proof in (signed(schema='CAPITAL_AI_IMPROVEMENT_REVIEW@1'),
                      signed(scope='e'*64),signed(task='other'),signed(issued_at=NOW-301),
                      signed(issued_at=NOW+1),signed(terminal_status='VERIFIED')):
            self.assertIsNone(self.verify(proof))
        self.assertIsNone(self.verify(signed(),dict(status='WAIT',merge_sha=SHA,task_id='task-1')))
        p=signed()['benchmark']; p['coverage']=99
        self.assertIsNone(self.verify(signed(benchmark=p)))

    def test_independent_keys_required(self):
        with self.assertRaises(ValueError):
            ImprovementVerifier(scope=SCOPE,trust_key=TRUST,quality_key=TRUST,receipt_reader=lambda _:None)

    def test_batch_exact_three_and_no_private_task_ids(self):
        with sqlite3.connect(':memory:') as db:
            setup(db)
            for i in range(1,4):
                task=f'task-{i}'
                p=self.verify(signed(task),dict(status='MERGED',merge_sha=SHA,task_id=task))
                cycle=record_completed(db,**{k:p[k] for k in ('scope','source_sha','receipt','evaluated')},run_id=task,state='COMPLETED')
            manifest=pending_batch(db,scope=SCOPE,cycle_id=cycle)
            self.assertEqual(len(manifest['source_receipts']),3)
            self.assertNotIn('task-',str(manifest))
            self.assertIsNone(pending_batch(db,scope='e'*64,cycle_id=cycle))
            acknowledge(db,SCOPE,cycle,readback_verified=True)
            self.assertIsNone(pending_batch(db,scope=SCOPE,cycle_id=cycle))

    def test_observer_uses_existing_handoff(self):
        with sqlite3.connect(':memory:') as db:
            verifier=ImprovementVerifier(scope=SCOPE, trust_key=TRUST, quality_key=QUALITY,
                                         receipt_reader=signed, clock=lambda: NOW)
            observe=authenticated_observer(db=db,verifier=verifier)
            for i in range(1,4):
                state=dict(status='MERGED', merge_sha=SHA, task_id=f'task-{i}')
                result=observe(state)
                self.assertEqual(result['status'],'IMPROVEMENT_DUE' if i==3 else 'RECORDED')
                self.assertEqual(result,observe(state))

    def test_expired_recorded_completion_resumes_same_batch_after_restart(self):
        import tempfile
        from pathlib import Path
        clock = [NOW]
        verifier = ImprovementVerifier(scope=SCOPE, trust_key=TRUST, quality_key=QUALITY,
                                       receipt_reader=signed, clock=lambda: clock[0])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'ledger.sqlite3'
            with sqlite3.connect(path) as db:
                observe = authenticated_observer(db=db, verifier=verifier)
                for i in range(3):
                    state = dict(status='MERGED', merge_sha=SHA, task_id=f'task-{i}')
                    result = observe(state)
                self.assertEqual(result['status'], 'IMPROVEMENT_DUE')
            db.close()
            clock[0] += 301
            with sqlite3.connect(path) as db:
                observe = authenticated_observer(db=db, verifier=verifier)
                self.assertEqual(observe(state), result)
                self.assertEqual(db.execute('SELECT COUNT(*) FROM improvement_runs_v1').fetchone()[0], 3)
                self.assertEqual(observe({**state, 'task_id':'unrecorded'})['status'], 'NOT_PROVEN')
                self.assertEqual(observe({**state, 'merge_sha':'e'*40})['status'], 'NOT_PROVEN')
                self.assertEqual(observe({**state, 'status':'WAIT'})['status'], 'NOT_PROVEN')
            db.close()

    def test_expired_replay_requires_original_signed_receipt(self):
        clock = [NOW]
        receipts = [signed('task-1')]
        verifier = ImprovementVerifier(scope=SCOPE, trust_key=TRUST, quality_key=QUALITY,
                                       receipt_reader=lambda _: receipts[0], clock=lambda: clock[0])
        state = dict(status='MERGED', merge_sha=SHA, task_id='task-1')
        with sqlite3.connect(':memory:') as db:
            observe = authenticated_observer(db=db, verifier=verifier)
            self.assertEqual(observe(state)['status'], 'RECORDED')
            clock[0] += 301
            for receipt in ({**signed('task-1'), 'quality_mac':'0'*64},
                            signed('task-1', cohort_digest='e'*64),
                            signed('task-1', issued_at=clock[0]+1), None):
                receipts[0] = receipt
                self.assertEqual(observe(state)['status'], 'NOT_PROVEN')
            self.assertEqual(db.execute('SELECT COUNT(*) FROM improvement_runs_v1').fetchone()[0], 1)

    def test_duplicate_batch_receipt_rejected(self):
        with sqlite3.connect(':memory:') as db:
            setup(db)
            for i in range(3):
                cycle=record_completed(db,scope=SCOPE,run_id=str(i),source_sha=SHA,receipt='f'*64,state='COMPLETED',evaluated=True)
            with self.assertRaises(ValueError):
                pending_batch(db,scope=SCOPE,cycle_id=cycle)

if __name__=='__main__': unittest.main()
