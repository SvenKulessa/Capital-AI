import hashlib
import hmac
import sqlite3
import unittest
from improvement_auth import SCHEMA as COMPLETION, canonical, authenticated_observer
from improvement_handoff import WEIGHTS
from improvement_quant import SCHEMA, SUITES, METHOD, TASK_CLASS, quant_scope, quant_verifier, valid_quant_report, comparable_quant_review

OWNER, SOURCE, OTHER = 'a'*64, 'b'*40, 'c'*40
T, Q, NOW = b't'*32, b'q'*32, 1000


def report(source=SOURCE):
    return dict(schemaVersion='SOLO2_CHAT_BENCHMARK@1', coverage=100, taskClass=TASK_CLASS,
                dimensions={k:dict(status='VERIFIED', maxScore=w, score=w, evidenceRefs=['synthetic']) for k,w in WEIGHTS.items()},
                quantEvidence=dict(schema=SCHEMA, source_sha=source, method_digest=METHOD, fixture_digest='d'*64,
                    mode='OFFLINE_SYNTHETIC', suites={s:dict(passed=3,failed=0,skipped=0,output_digest='e'*64) for s in SUITES},
                    productionEligible=False, decisionEligible=False, scoreEligible=False, externalProviderRequests=False))


def receipt(task, r=None):
    p = dict(schema=COMPLETION, scope=quant_scope(OWNER), task_id=task, source_sha=SOURCE, terminal_status='MERGED',
             benchmark=report() if r is None else r, cohort_digest='d'*64, method_digest=METHOD, issued_at=NOW)
    msg = canonical(p)
    return dict(p, trust_mac=hmac.new(T,b'TRUST\0'+msg,hashlib.sha256).hexdigest(),
                quality_mac=hmac.new(Q,b'QUALITY\0'+msg,hashlib.sha256).hexdigest())


class QuantTests(unittest.TestCase):
    def verifier(self, reader=receipt):
        return quant_verifier(owner_scope=OWNER, receipt_reader=reader, trust_key=T, quality_key=Q, clock=lambda:NOW)
    def test_three_distinct_quant_completions_in_existing_ledger(self):
        with sqlite3.connect(':memory:') as db:
            observer = authenticated_observer(db=db, verifier=self.verifier())
            for i in range(3):
                state = dict(status='MERGED',merge_sha=SOURCE,task_id=str(i))
                outcome = observer(state)
                self.assertEqual(outcome['status'],'IMPROVEMENT_DUE' if i==2 else 'RECORDED')
                self.assertEqual(observer(state),outcome)
            self.assertNotEqual(quant_scope(OWNER),OWNER)
    def test_wrong_source_and_nonquant_denied(self):
        for r in (report(OTHER), {**report(),'taskClass':'routing'}):
            self.assertIsNone(self.verifier(lambda t:receipt(t,r))(dict(status='MERGED',merge_sha=SOURCE,task_id='x')))
    def test_missing_failed_skipped_or_live_evidence_denied(self):
        for key,value in [('productionEligible',True),('decisionEligible',True),('scoreEligible',True),('externalProviderRequests',True),('mode','LIVE')]:
            r=report();r['quantEvidence'][key]=value;self.assertFalse(valid_quant_report(r,SOURCE))
        for key,value in [('failed',1),('skipped',1),('passed',0),('passed',True)]:
            r=report();r['quantEvidence']['suites'][SUITES[0]][key]=value;self.assertFalse(valid_quant_report(r,SOURCE))
        r=report();del r['quantEvidence']['suites'][SUITES[0]];self.assertFalse(valid_quant_report(r,SOURCE))
    def test_pair_requires_same_fixtures_and_counts(self):
        p=dict(baseline=report(),benchmark=report(OTHER),baseline_sha=SOURCE,candidate=OTHER)
        self.assertTrue(comparable_quant_review({'payload':p}))
        for field,value in [('fixture_digest','9'*64),('method_digest','9'*64)]:
            r=report(OTHER);r['quantEvidence'][field]=value
            self.assertFalse(comparable_quant_review({'payload':{**p,'benchmark':r}}))
        r=report(OTHER);r['quantEvidence']['suites'][SUITES[0]]['passed']=4
        self.assertFalse(comparable_quant_review({'payload':{**p,'benchmark':r}}))
    def test_signed_receipt_tampering_denied(self):
        p=receipt('x');p['benchmark']['quantEvidence']['suites'][SUITES[0]]['output_digest']='9'*64
        self.assertIsNone(self.verifier(lambda _:p)(dict(status='MERGED',merge_sha=SOURCE,task_id='x')))

if __name__=='__main__': unittest.main()
