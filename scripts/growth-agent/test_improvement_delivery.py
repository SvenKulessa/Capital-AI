import hashlib
import hmac
import unittest
from improvement_delivery import canonical, evaluate, verify_review, rollback_entries, handoff

A, B, C = 'a'*40, 'b'*40, 'c'*40
S, Y = 'd'*64, 'e'*64
T, Q = b't'*32, b'q'*32
BATCH = 'f'*64
PATHS = ['scripts/growth-agent/auto_loop.py', 'docs/architecture/EXECUTION-FIRST-LANGGRAPH.md']
NOW = 1796176800


def envelope(**changes):
    p = dict(schema='CAPITAL_AI_IMPROVEMENT_REVIEW@1', repo='SvenKulessa/Capital-AI', scope=S, cycle=Y,
             base=A, candidate=B, baseline_sha=A, issued=NOW, cycle_day='20261202', mode='improve', rollback_authorized=False, public_source_only=True,
             baseline={}, benchmark={}, hygiene={}, hard_gates={}, paths=PATHS, batch_digest=BATCH)
    p.update(changes)
    return dict(payload=p, trust_mac=hmac.new(T,b'TRUST\0'+canonical(p),hashlib.sha256).hexdigest(),
                quality_mac=hmac.new(Q,b'QUALITY\0'+canonical(p),hashlib.sha256).hexdigest())


BIND = dict(trust_key=T, quality_key=Q, scope=S, cycle=Y, cycle_day='20261202', now=NOW, batch_digest=BATCH)


def compare(*args, **kwargs):
    return {'action':'PROPOSE_PR'}


class FakeApp:
    def __init__(self):
        self.ref = None
        self.pr = None
        self.writes = []
        self.main = A
    def __call__(self, method, path, body=None, missing_ok=False):
        if method == 'GET':
            if path == '/git/ref/heads/main': return {'object':{'sha':self.main}}
            if path.startswith('/git/commits/'): return {'sha':B,'parents':[{'sha':A}]}
            if path.startswith('/compare/'): return {'status':'ahead','ahead_by':1,'behind_by':0,'total_commits':1,'files':[{'filename':p,'status':'modified'} for p in PATHS]}
            if path.startswith('/pulls?'): return [self.pr] if self.pr else []
            if path.startswith('/git/ref/heads/'): return self.ref
            if path == '/pulls/1': return self.pr
        self.writes.append((method,path))
        if path == '/git/refs': self.ref = {'object':{'sha':body['sha']}}; return self.ref
        if path == '/pulls': self.pr = {'number':1,'head':{'sha':B},'base':{'ref':'main'},'draft':True}; return self.pr
        raise AssertionError(path)


class DeliveryTests(unittest.TestCase):
    def test_role_bound_review(self): self.assertEqual(verify_review(envelope(), **BIND)['candidate'], B)
    def test_tamper(self):
        e=envelope(); e['payload']['candidate']=C
        with self.assertRaises(ValueError): verify_review(e, **BIND)
    def test_same_keys(self):
        with self.assertRaises(ValueError): verify_review(envelope(), **{**BIND,'quality_key':T})
    def test_stale(self):
        with self.assertRaises(ValueError): verify_review(envelope(), **{**BIND,'now':NOW+301})
    def test_signed_batch_cannot_be_substituted(self):
        for review in (envelope(batch_digest='9'*64), {**envelope(), 'payload':{k:v for k,v in envelope()['payload'].items() if k != 'batch_digest'}}):
            app = FakeApp()
            with self.assertRaises(ValueError):
                handoff(review, api=app, compare=compare, **BIND)
            self.assertEqual(app.writes, [])

    def test_wrong_cycle(self):
        with self.assertRaises(ValueError): verify_review(envelope(), **{**BIND,'cycle':'f'*64})
    def test_governance_path_denied(self):
        with self.assertRaises(ValueError): verify_review(envelope(paths=['AGENTS.md',PATHS[1]]), **BIND)
    def test_generic_delivery_cannot_bypass_quant_comparison(self):
        app=FakeApp()
        r=envelope(baseline={'taskClass':'quant-research'}, benchmark={'taskClass':'quant-research'})
        self.assertEqual(handoff(r,api=app,compare=compare,**BIND)['status'],'HOLD')
        self.assertEqual(app.writes,[])

    def test_candidate_transfer_precedes_ref_and_preserves_sha(self):
        class MissingApp(FakeApp):
            available=False
            def __call__(self,method,path,body=None,missing_ok=False):
                if method=='GET' and path.startswith('/git/commits/') and not self.available:
                    return None
                return super().__call__(method,path,body,missing_ok)
        app=MissingApp()
        def transfer(api, plan):
            self.assertEqual(app.writes,[])
            self.assertEqual(plan['candidate'],B)
            app.available=True
            return B
        self.assertEqual(handoff(envelope(),api=app,compare=compare,candidate_transfer=transfer,**BIND)['status'],'DRAFT_PR_CREATED')
        app=MissingApp()
        with self.assertRaises(ValueError):
            handoff(envelope(),api=app,compare=compare,candidate_transfer=lambda *a:C,**BIND)
        self.assertEqual(app.writes,[])

    def test_hold(self):
        self.assertIsNone(evaluate(envelope(),compare=lambda *a,**k:{'action':'HOLD'},**BIND)['plan'])
    def test_get_first(self):
        app=FakeApp(); self.assertEqual(handoff(envelope(),api=app,compare=compare,**BIND)['status'],'DRAFT_PR_CREATED')
        self.assertEqual(handoff(envelope(),api=app,compare=compare,**BIND)['status'],'PR_EXISTS'); self.assertEqual(len(app.writes),2)
    def test_stale_main_no_write(self):
        app=FakeApp(); app.main=C
        with self.assertRaises(ValueError): handoff(envelope(),api=app,compare=compare,**BIND)
        self.assertEqual(app.writes,[])
    def test_recover_branch(self):
        app=FakeApp(); app.ref={'object':{'sha':B}}
        self.assertEqual(handoff(envelope(),api=app,compare=compare,**BIND)['status'],'DRAFT_PR_CREATED'); self.assertEqual(len(app.writes),1)
    def test_revert_exact(self):
        blob=lambda sha:{'mode':'100644','type':'blob','sha':sha}
        x={p:blob(A) for p in PATHS}; y={p:blob(B) for p in PATHS}
        self.assertEqual([e['sha'] for e in rollback_entries(x,y,y,PATHS)],[A,A])
        with self.assertRaises(ValueError): rollback_entries(x,y,x,PATHS)



class MilestoneTests(unittest.TestCase):
    def test_native_milestone_get_first(self):
        from improvement_delivery import milestone_for_pr
        rows=[]; issue={'number':1,'state':'open','pull_request':{},'milestone':None}; writes=[]
        def api(method,path,body=None):
            if method == 'GET':
                if path.startswith('/milestones?'): return rows
                if path == '/milestones/2': return rows[0]
                if path == '/issues/1': return issue
            writes.append((method,path))
            if path == '/milestones': rows.append({'number':2,'title':body['title'],'state':'open'}); return rows[0]
            if path == '/issues/1': issue['milestone']=rows[0]; return issue
            raise AssertionError(path)
        self.assertEqual(milestone_for_pr(api,cycle=Y,number=1),2)
        self.assertEqual(milestone_for_pr(api,cycle=Y,number=1),2)
        self.assertEqual(len(writes),2)
        issue['milestone']={'number':3,'title':'other'}
        with self.assertRaises(ValueError): milestone_for_pr(api,cycle=Y,number=1)

    def test_transport_ref_and_merge_denial(self):
        from improvement_delivery import GitHubApp
        api=object.__new__(GitHubApp)
        api._request=lambda *a,**kw: self.fail('unexpected network')
        for method,path,body in [('PUT','/pulls/1/merge',{}),('POST','/git/refs',{'ref':'refs/heads/main','sha':A}),('DELETE','/milestones/1',None),('PATCH','/issues/1',{'state':'closed'})]:
            with self.assertRaises(ValueError): api(method,path,body)


class RevertTests(unittest.TestCase):
    def test_create_and_reconcile_sha_bound_revert(self):
        from improvement_delivery import _revert_candidate
        oldtree, badtree, outtree, outcommit = '1'*40, '2'*40, '3'*40, '4'*40
        oldblob, badblob = '5'*40, '6'*40
        class App(FakeApp):
            def __init__(self):
                super().__init__(); self.main=B; self.trees={}; self.commits={A:{'sha':A,'tree':{'sha':oldtree}},B:{'sha':B,'parents':[{'sha':A}],'tree':{'sha':badtree}}}
                self.trees[oldtree]=self.tree('1',oldblob); self.trees[badtree]=self.tree('2',badblob)
                self.trees[outtree]=self.tree('3',oldblob)
            def tree(self, digit, blob):
                # Build a small real tree shape for both paths; deterministic synthetic SHA IDs.
                paths={}; root=[]
                for path in PATHS:
                    parts=path.split('/'); parent=root
                    for i,part in enumerate(parts[:-1]):
                        key='/'.join(parts[:i+1]); entry=next((x for x in parent if x['path']==part),None)
                        if entry is None:
                            sha=hashlib.sha1((digit+key).encode()).hexdigest(); entry={'path':part,'type':'tree','mode':'040000','sha':sha}; parent.append(entry); paths[sha]=[]
                        parent=paths[entry['sha']]
                    parent.append({'path':parts[-1],'type':'blob','mode':'100644','sha':blob})
                for sha, entries in paths.items(): self.trees[sha]={'sha':sha,'truncated':False,'tree':entries}
                return {'sha':digit*40,'truncated':False,'tree':root}
            def __call__(self,method,path,body=None,missing_ok=False):
                if method=='GET' and path.startswith('/git/trees/'): return self.trees[path.rsplit('/',1)[1]]
                if method=='GET' and path.startswith('/git/commits/'): return self.commits[path.rsplit('/',1)[1]]
                if method=='POST' and path=='/git/trees':
                    self.writes.append((method,path)); assert body['base_tree']==badtree and all(e['sha']==oldblob for e in body['tree']); return {'sha':outtree}
                if method=='POST' and path=='/git/commits':
                    self.writes.append((method,path)); assert body['parents']==[B]; self.commits[outcommit]={'sha':outcommit,'parents':[{'sha':B}],'tree':{'sha':outtree}}; return {'sha':outcommit}
                return super().__call__(method,path,body,missing_ok)
        app=App(); p=envelope(mode='revert',base=B,baseline_sha=A,rollback_authorized=True)['payload']
        self.assertEqual(_revert_candidate(app,p),outcommit)
        self.assertEqual(_revert_candidate(app,p,outcommit),outcommit)
        self.assertEqual(len(app.writes),2)
        # Changed current bytes must fail closed even with a signed regression.
        app.commits[B]['tree']['sha']=oldtree
        with self.assertRaises(ValueError): _revert_candidate(app,p)
        self.assertEqual(len(app.writes),2)


class LedgerIntegrationTests(unittest.TestCase):
    def test_existing_ledger_and_comparator_handoff(self):
        import sqlite3
        from improvement import setup, record_completed, next_pending
        from improvement_handoff import WEIGHTS
        from improvement_delivery import deliver_pending
        from improvement_auth import pending_batch_digest
        db=sqlite3.connect(':memory:'); setup(db)
        for i in range(3):
            cycle=record_completed(db,scope=S,run_id=str(i),source_sha=A,receipt=hashlib.sha256(str(i).encode()).hexdigest(),state='COMPLETED',evaluated=True)
        self.assertEqual(next_pending(db,S),cycle)
        def report(n):
            return {'schemaVersion':'SOLO2_CHAT_BENCHMARK@1','coverage':100,'taskClass':'routing',
                    'dimensions':{k:{'status':'VERIFIED','maxScore':w,'score':n*w/100,'evidenceRefs':['synthetic-fixture']} for k,w in WEIGHTS.items()}}
        reviewed=envelope(cycle=cycle,batch_digest=pending_batch_digest(db,scope=S,cycle_id=cycle),baseline=report(80),benchmark=report(85),
                          hygiene={'schema':'CAPITAL_AI_HYGIENE_LIFECYCLE@1','readbackMatch':True,'comparable':True,'regression':False},
                          hard_gates=dict.fromkeys(('security','rights','data_integrity','cost','compatibility'),True))
        class App(FakeApp):
            def __init__(self): super().__init__(); self.rows=[]; self.issue={'number':1,'state':'open','pull_request':{},'milestone':None}
            def __call__(self,method,path,body=None,missing_ok=False):
                if method=='GET' and path.startswith('/milestones?'): return self.rows
                if method=='GET' and path=='/milestones/2': return self.rows[0]
                if method=='GET' and path=='/issues/1': return self.issue
                if method=='POST' and path=='/milestones': self.writes.append((method,path)); self.rows.append({'number':2,'title':body['title'],'state':'open'}); return self.rows[0]
                if method=='PATCH' and path=='/issues/1': self.writes.append((method,path)); self.issue['milestone']=self.rows[0]; return self.issue
                return super().__call__(method,path,body,missing_ok)
        app=App(); kw=dict(api=app,trust_key=T,quality_key=Q,scope=S,cycle_day='20261202',now=NOW)
        wrong=envelope(**{**reviewed['payload'],'batch_digest':'9'*64})
        with self.assertRaises(ValueError):
            deliver_pending(db,wrong,**kw)
        self.assertEqual(app.writes,[])
        self.assertEqual(next_pending(db,S),cycle)
        self.assertEqual(deliver_pending(db,reviewed,**kw),{'status':'DRAFT_PR_CREATED','pr':1,'milestone':2})
        self.assertIsNone(next_pending(db,S)); self.assertEqual(deliver_pending(db,reviewed,**kw)['status'],'NO_PENDING_CYCLE')
        self.assertEqual(len(app.writes),4); db.close()

    def test_no_candidate_no_app_resolution(self):
        import sqlite3
        from improvement_delivery import make_observer
        db=sqlite3.connect(':memory:')
        def verifier(state): return {'scope':S,'task_id':state['task_id'],'source_sha':A,'receipt':hashlib.sha256(state['task_id'].encode()).hexdigest(),'evaluated':True}
        observer=make_observer(db,scope=S,completion_verifier=verifier,review_source=lambda _:None,
                               api_factory=lambda:self.fail('unexpected app access'),trust_key=T,quality_key=Q,clock=lambda:NOW)
        for i in range(3): result=observer({'status':'MERGED','merge_sha':A,'task_id':str(i)})
        self.assertEqual(result['status'],'IMPROVEMENT_DUE'); db.close()
