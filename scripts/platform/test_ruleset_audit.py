import unittest, json, os
from unittest.mock import MagicMock, Mock, patch
from pathlib import Path
from ruleset_audit import collection_status, COLLECTION_SECTIONS, REQUIRED_SECTIONS, minimum_policy, token_format, environment_gate, environment_inventory, owner_inventory, check_origin_status, public_status, policy_delta, audit_status, validate_ruleset_id, Reader, AuditError, next_page, counts, audit, main, ORIGIN, ROOT
class Fake:
    def __init__(self, pages): self.data=iter(pages);self.urls=[]
    def get(self,u): self.urls.append(u);return next(self.data)
class Tests(unittest.TestCase):
    def reader(self,pages):
        r=Reader('fixture', opener=Mock());f=Fake(pages);r.get=f.get;return r,f
    def test_pagination(self):
        url=ORIGIN+ROOT+'/actions/secrets?per_page=100&page=2'
        r,f=self.reader([({'total_count':2,'secrets':[{'id':1}]},f'<{url}>; rel="next"'),({'total_count':2,'secrets':[{'id':2}]},'')]);self.assertEqual(len(r.pages('/actions/secrets','secrets')),2)
    def test_cross_origin(self):
        with self.assertRaises(AuditError): next_page('<https://evil.invalid/x>; rel="next"',ORIGIN+ROOT+'/x')
    def test_cross_path(self):
        with self.assertRaises(AuditError): next_page('<'+ORIGIN+ROOT+'/y>; rel="next"',ORIGIN+ROOT+'/x')
    def test_cycle(self):
        url=ORIGIN+ROOT+'/x?per_page=100&page=1';r,f=self.reader([([],f'<{url}>; rel="next"')]);self.assertRaises(AuditError,r.pages,'/x')
    def test_count(self):
        r,f=self.reader([({'total_count':2,'items':[{}]},'')]);self.assertRaises(AuditError,r.pages,'/x','items')
    def test_shape(self):
        r,f=self.reader([({'oops':1},'')]);self.assertRaises(AuditError,r.pages,'/x')
    def test_token_missing(self): self.assertRaises(AuditError,Reader,'')
    def test_token_newline(self): self.assertRaises(AuditError,Reader,'x\ny')
    def test_url_scope(self): self.assertRaises(AuditError,Reader('fixture', opener=Mock()).get,'https://evil.invalid/')
    def test_alert_redaction(self):
        self.assertEqual(counts([{'state':'open','secret':'sensitive','severity':'critical'}]),{'total':1,'counts':{'open/critical':1}})
    def test_runner_gate(self):
        with patch.dict(os.environ,{},clear=True): self.assertRaises(AuditError,main)
    def test_repo_binding(self):
        class R:
            def one(self,p): return {'id':1}
        self.assertRaises(AuditError,audit,R())
    def test_parameter_drift(self):
        a=[{'type':'pull_request','parameters':{'required_approving_review_count':1}}]
        b=[{'type':'pull_request','parameters':{'required_approving_review_count':0}}]
        self.assertEqual(policy_delta(a,b),{'missing_or_changed':1,'unexpected_or_changed':1})
    def test_parameter_match(self):
        a=[{'type':'deletion'},{'type':'pull_request','parameters':{'x':True}}]
        self.assertEqual(policy_delta(a,list(reversed(a))),{'missing_or_changed':0,'unexpected_or_changed':0})
    def test_drift_not_complete(self):
        self.assertEqual(audit_status({'drift':{'status':'READ','data':{'missing_or_changed':1}}}),'POLICY_DRIFT')
    def test_partial_not_complete(self):
        self.assertEqual(audit_status({'x':{'status':'NOT_PROVEN'}}),'PARTIAL')
    def test_invalid_ruleset_id(self):
        for value in (True,0,-1,'1'):
            self.assertRaises(AuditError,validate_ruleset_id,value)
    def test_environment_empty(self):
        class R:
            def pages(self,p,k): return []
        self.assertEqual(environment_inventory(R()),[])
    def test_environment_binding(self):
        class R:
            def pages(self,p,k): return [{'name':'production'}]
            def one(self,p): return {'name':'wrong'}
        self.assertRaises(AuditError,environment_inventory,R())
    def test_environment_nested(self):
        class R:
            def pages(self,p,k):
                return [{'name':'prod'}] if p=='/environments' else [{'id':1}]
            def one(self,p): return {'name':'prod','protection_rules':[],'deployment_branch_policy':{'custom_branch_policies':True}}
        result=environment_inventory(R())[0]
        self.assertEqual(result['branch_policies'],[{'id':1}])
        self.assertEqual(result['custom_protection_rules'],[{'id':1}])
    def test_codeowners_absent(self):
        class R:
            def one(self,p): raise AuditError('HTTP_404')
        self.assertRaisesRegex(AuditError,'CODEOWNERS_NOT_FOUND',owner_inventory,R(),'a'*40)
    def test_codeowners_provider_error(self):
        class R:
            def one(self,p):
                if p.startswith('/codeowners/errors'): return {'errors':[{'message':'private'}]}
                return {'type':'file','encoding':'base64','size':8,'content':'KiBAb3duZXI='}
        self.assertRaisesRegex(AuditError,'CODEOWNERS_PROVIDER_ERRORS',owner_inventory,R(),'a'*40)
    def test_check_origin_unbound(self):
        self.assertRaisesRegex(AuditError,'CHECK_ORIGIN_UNBOUND',check_origin_status,[{'context':'CI'}],[],'a'*40)
    def test_check_origin_match(self):
        sha='a'*40
        check={'name':'CI','app_id':1,'head_sha':sha,'status':'completed','conclusion':'success'}
        self.assertEqual(check_origin_status([{'context':'CI','integration_id':1}],[check],sha),{'verified':1})
        self.assertRaisesRegex(AuditError,'CHECK_CONTEXT_AMBIGUOUS',check_origin_status,[{'context':'CI','integration_id':1}],[check,check],sha)
        self.assertRaisesRegex(AuditError,'CHECK_ORIGIN_MISMATCH',check_origin_status,[{'context':'CI','integration_id':2}],[check],sha)
    def test_public_redaction(self):
        self.assertEqual(public_status({'status':'NOT_PROVEN','reason':'private token value','data':{'secret':'private'}}),{'status':'NOT_PROVEN','reason':'REDACTED'})
    def test_drift_priority(self):
        self.assertEqual(audit_status({'drift':{'status':'READ','data':{'minimum_failures':['CHECK_POLICY']}},'other':{'status':'NOT_PROVEN'}}),'POLICY_DRIFT')
    def test_duplicate_page_record(self):
        r,f=self.reader([([{'id':1},{'id':1}],'')])
        self.assertRaisesRegex(AuditError,'DUPLICATE_PAGE_RECORD',r.pages,'/x')
    def test_minimum_policy_missing(self):
        self.assertIn('CHECK_POLICY',minimum_policy({'rules':[]}))
    def test_token_format(self):
        self.assertEqual(token_format('github_pat_fixture'),'github_pat_fixture')
        self.assertRaises(AuditError,token_format,'ghp_fixture')
    def test_environment_gate_missing(self):
        self.assertRaisesRegex(AuditError,'AUDIT_ENVIRONMENT_NOT_PROVEN',environment_gate,[])
    def test_environment_gate_protected(self):
        e={'environment':{'name':'ruleset-audit-owner','can_admins_bypass':False,'deployment_branch_policy':{'custom_branch_policies':True},'protection_rules':[{'type':'required_reviewers','prevent_self_review':True,'reviewers':[{'id':1}]}]},'branch_policies':[{'name':'main','type':'branch'}]}
        self.assertEqual(environment_gate([e]),{'verified':True})
        e['environment']['can_admins_bypass']=True
        self.assertRaises(AuditError,environment_gate,[e])
    def test_collection_complete_not_admission(self):
        sections={k:{'status':'READ'} for k in COLLECTION_SECTIONS}
        self.assertEqual(collection_status(sections),'READ_COMPLETE')
        self.assertEqual(audit_status(sections),'PARTIAL')
    def test_empty_not_complete(self):
        self.assertEqual(collection_status({}),'PARTIAL')
        self.assertEqual(audit_status({}),'PARTIAL')
    def test_forged_evidence_not_admission(self):
        sections={k:{'status':'READ'} for k in REQUIRED_SECTIONS}
        sections['codeowners']['data']={'coverage':'VERIFIED'}
        self.assertEqual(audit_status(sections),'PARTIAL')
    def test_pagination_filter_drift(self):
        start=ORIGIN+ROOT+'/checks?filter=all&per_page=100&page=1'
        for tail in ('filter=latest&per_page=100&page=2','per_page=100&page=2','filter=all&per_page=100&page=3','filter=all&filter=latest&per_page=100&page=2'):
            with self.assertRaises(AuditError):
                next_page('<'+ORIGIN+ROOT+'/checks?'+tail+'>; rel="next"',start)
    def test_pagination_filter_preserved(self):
        start=ORIGIN+ROOT+'/checks?filter=all&per_page=100&page=1'
        end=ORIGIN+ROOT+'/checks?page=2&per_page=100&filter=all'
        self.assertEqual(next_page('<'+end+'>; rel="next"',start),end)
    def test_default_transport_disabled(self):
        with patch('urllib.request.build_opener') as build:
            self.assertRaisesRegex(AuditError,'LIVE_PAT_DISABLED',Reader,'fixture')
            build.assert_not_called()
    def test_live_entrypoint_denies_even_matching_owner_context(self):
        env={'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_REPOSITORY':'SvenKulessa/Capital-AI','GITHUB_REF':'refs/heads/main','GITHUB_ACTOR':'SvenKulessa','GITHUB_TRIGGERING_ACTOR':'SvenKulessa','GITHUB_SHA':'a'*40,'RULESET_TOKEN':'github_pat_fixture'}
        with patch.dict(os.environ,env,clear=True), patch('ruleset_audit.Reader') as reader, patch('ruleset_audit.audit') as audit_call, patch('ruleset_audit.token_format') as token:
            self.assertRaisesRegex(AuditError,'LIVE_PAT_DISABLED',main)
            reader.assert_not_called(); audit_call.assert_not_called(); token.assert_not_called()
    def test_injected_fixture_transport_retains_get_only(self):
        opener=MagicMock(); response=opener.open.return_value.__enter__.return_value
        response.read.return_value=b'{"id": 1293009324}'; response.headers={}
        self.assertEqual(Reader('fixture',opener=opener).one(''),{'id':1293009324})
        request=opener.open.call_args.args[0]
        self.assertEqual(request.get_method(),'GET'); self.assertEqual(request.full_url,ORIGIN+ROOT)
    def test_workflow_has_no_privileged_entrypoint(self):
        workflow=(Path(__file__).resolve().parents[2]/'.github/workflows/ruleset-pat-audit.yml').read_text(encoding='utf-8')
        self.assertIn('  pull_request:',workflow); self.assertIn('  regression:',workflow)
        for forbidden in ('workflow_dispatch:', 'secrets.', 'RULESET_TOKEN', 'environment:', '  audit:', 'pull_request_target:', 'workflow_call:', 'schedule:'):
            self.assertNotIn(forbidden,workflow)
        self.assertIn('persist-credentials: false',workflow)
if __name__=='__main__':unittest.main()

