"""Bounded, GET-only GitHub configuration audit. No credentials in output."""
import json, os, re, sys, urllib.request, urllib.error, urllib.parse
from pathlib import Path
REPO='SvenKulessa/Capital-AI'
ROOT='/repos/'+REPO
ORIGIN='https://api.github.com'
LIMIT=4_000_000
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
class AuditError(Exception): pass

def project(obj, keys):
    return {k:obj[k] for k in keys if k in obj}

def next_page(link, url):
    matches=re.findall(r'<([^>]+)>\s*;\s*rel="next"',link or '')
    if len(matches)>1: raise AuditError('PAGINATION_AMBIGUOUS')
    if not matches: return None
    u=urllib.parse.urlsplit(matches[0]); old=urllib.parse.urlsplit(url)
    if (u.scheme,u.netloc,u.path)!=(old.scheme,old.netloc,old.path) or u.fragment:
        raise AuditError('PAGINATION_SCOPE')
    return matches[0]

class Reader:
    def __init__(self, token, opener=None):
        if not token or '\n' in token or '\r' in token: raise AuditError('TOKEN_MISSING_OR_INVALID')
        self.token=token; self.opener=opener or urllib.request.build_opener(NoRedirect())
    def get(self,url):
        u=urllib.parse.urlsplit(url)
        if u.scheme!='https' or u.netloc!='api.github.com' or not (u.path==ROOT or u.path.startswith(ROOT+'/')) or u.fragment:
            raise AuditError('URL_SCOPE')
        req=urllib.request.Request(url,method='GET',headers={'Authorization':'Bearer '+self.token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'CAI-ruleset-audit'})
        try:
            with self.opener.open(req,timeout=15) as res:
                raw=res.read(LIMIT+1)
                if len(raw)>LIMIT: raise AuditError('RESPONSE_LIMIT')
                return json.loads(raw),res.headers.get('Link','')
        except urllib.error.HTTPError as e: raise AuditError('HTTP_'+str(e.code)) from None
        except (OSError,ValueError) as e: raise AuditError('TRANSPORT_OR_JSON') from None
    def one(self,path):
        v,link=self.get(ORIGIN+ROOT+path)
        if next_page(link,ORIGIN+ROOT+path): raise AuditError('UNEXPECTED_PAGINATION')
        return v
    def pages(self,path,key=None):
        url=ORIGIN+ROOT+path+('&' if '?' in path else '?')+'per_page=100&page=1'
        seen=set(); rows=[]; total=None
        while url:
            if url in seen or len(seen)>=100: raise AuditError('PAGINATION_LIMIT')
            seen.add(url); data,link=self.get(url)
            if key:
                if not isinstance(data,dict): raise AuditError('PAGE_SHAPE')
                n=data.get('total_count')
                if n is not None:
                    if type(n) is not int or n<0 or (total is not None and n!=total): raise AuditError('TOTAL_DRIFT')
                    total=n
                data=data.get(key)
            if not isinstance(data,list) or not all(isinstance(x,dict) for x in data): raise AuditError('PAGE_SHAPE')
            rows.extend(data); url=next_page(link,url)
        if total is not None and len(rows)!=total: raise AuditError('COUNT_MISMATCH')
        return rows

def validate_ruleset_id(value):
    if type(value) is not int or value<=0: raise AuditError('RULESET_ID_INVALID')
    return True

def ruleset(r):
    # Rules and parameters are structured configuration, not alert bodies.
    return project(r,['id','name','target','source_type','source','enforcement','conditions','rules','bypass_actors','updated_at'])
def counts(rows):
    out={}
    for r in rows:
        sev=r.get('severity') or (r.get('security_advisory') or {}).get('severity') or (r.get('rule') or {}).get('security_severity_level') or 'unknown'
        state=r.get('state','unknown'); key=(state if state in ('open','fixed','dismissed','resolved','auto_dismissed') else 'unknown')+'/'+(sev if sev in ('low','medium','moderate','high','critical','warning','error','note','unknown') else 'unknown')
        out[key]=out.get(key,0)+1
    return {'total':len(rows),'counts':out}

def policy_delta(declared, effective):
    """Compare complete parameters for the same ruleset; unknown differences fail closed."""
    def canon(rule):
        return json.dumps({'type':rule['type'],'parameters':rule.get('parameters') or {}},sort_keys=True,separators=(',',':'))
    from collections import Counter
    expected=Counter(canon(x) for x in declared)
    observed=Counter(canon(x) for x in effective)
    return {'missing_or_changed':sum((expected-observed).values()),'unexpected_or_changed':sum((observed-expected).values())}

def audit_status(sections):
    if any(x['status']!='READ' for x in sections.values()): return 'PARTIAL'
    drift=sections.get('drift',{}).get('data',{})
    if drift.get('missing_or_changed',0) or drift.get('unexpected_or_changed',0): return 'POLICY_DRIFT'
    return 'READ_COMPLETE'

def audit(r):
    out={}; start=r.one(''); branch=r.one('/branches/main'); sha=branch.get('commit',{}).get('sha')
    if start.get('id')!=1293009324 or start.get('full_name')!=REPO or start.get('default_branch')!='main' or not isinstance(sha,str) or not re.fullmatch('[a-f0-9]{40}',sha): raise AuditError('REPO_BINDING')
    def section(name,fn):
        try: out[name]={'status':'READ','data':fn()}
        except AuditError as e: out[name]={'status':'NOT_PROVEN','reason':str(e)}
        except (TypeError,KeyError,AttributeError,ValueError): out[name]={'status':'NOT_PROVEN','reason':'SCHEMA_INVALID'}
    section('repository',lambda:project(start,['id','full_name','visibility','archived','disabled','default_branch','allow_squash_merge','allow_merge_commit','allow_rebase_merge','allow_auto_merge','allow_update_branch','delete_branch_on_merge','security_and_analysis','permissions','has_issues','has_projects','has_wiki','has_discussions','forking_allowed','allow_forking','web_commit_signoff_required']))
    section('rulesets',lambda:[ruleset(r.one('/rulesets/'+str(x['id']))) for x in r.pages('/rulesets?includes_parents=true') if validate_ruleset_id(x['id'])])
    section('effective_main',lambda:[ruleset(x)|project(x,['type','parameters','ruleset_id','ruleset_source_type','ruleset_source']) for x in r.pages('/rules/branches/main')])
    section('classic_protection',lambda:project(r.one('/branches/main/protection'),['required_status_checks','required_pull_request_reviews','enforce_admins','restrictions','required_linear_history','allow_force_pushes','allow_deletions','block_creations','required_conversation_resolution','lock_branch','allow_fork_syncing']))
    for name,path,keys in [('actions','/actions/permissions',['enabled','allowed_actions','sha_pinning_required']),('workflow_permissions','/actions/permissions/workflow',['default_workflow_permissions','can_approve_pull_request_reviews']),('selected_actions','/actions/permissions/selected-actions',['github_owned_allowed','verified_allowed','patterns_allowed'])]:
        section(name,lambda p=path,k=keys:project(r.one(p),k))
    section('secrets_metadata',lambda:[project(x,['name','created_at','updated_at']) for x in r.pages('/actions/secrets','secrets')])
    section('collaborators',lambda:[project(x,['login','id','role_name','permissions']) for x in r.pages('/collaborators?affiliation=all')])
    section('environments',lambda:[project(x,['id','name','protection_rules','deployment_branch_policy']) for x in r.pages('/environments','environments')])
    for n,p in [('dependabot','/dependabot/alerts'),('code_scanning','/code-scanning/alerts'),('secret_scanning','/secret-scanning/alerts')]: section(n,lambda p=p:counts(r.pages(p)))
    section('checks',lambda:[project(x,['id','name','head_sha','status','conclusion'])|{'app_id':(x.get('app') or {}).get('id')} for x in r.pages('/commits/'+sha+'/check-runs?filter=all','check_runs')])
    def owners():
        result={}
        for path in ('.github/CODEOWNERS','CODEOWNERS','docs/CODEOWNERS'):
            try:
                x=r.one('/contents/'+path+'?ref='+sha);result[path]=project(x,['sha','size','type'])
            except AuditError as e: result[path]={'status':'NOT_FOUND_OR_INACCESSIBLE' if str(e)=='HTTP_404' else 'NOT_PROVEN','reason':str(e)}
        return result
    section('codeowners',owners)
    # Compare observed rules, not a new policy authority.
    def drift():
        declared=out['rulesets'];effective=out['effective_main']
        if declared['status']!='READ' or effective['status']!='READ': raise AuditError('RULE_READBACK_INCOMPLETE')
        active=[x for x in declared['data'] if x.get('enforcement')=='active' and x.get('id')==24259174]
        if len(active)!=1: raise AuditError('BASELINE_RULESET_CHANGED')
        expected={x['type'] for x in active[0]['rules']}; observed={x['type'] for x in effective['data'] if x.get('ruleset_id')==24259174}
        checks=next((x.get('parameters',{}).get('required_status_checks',[]) for x in active[0]['rules'] if x['type']=='required_status_checks'),[])
        return policy_delta(active[0]['rules'],[x for x in effective['data'] if x.get('ruleset_id')==24259174]) | {'missing_effective_rule_types':sorted(expected-observed),'required_checks':checks,'unbound_check_origins':[x['context'] for x in checks if not x.get('integration_id')],'comparison':'EXACT_PARAMETERS_CONSERVATIVE'}
    section('drift',drift)
    if r.one('/branches/main').get('commit',{}).get('sha')!=sha: raise AuditError('MAIN_DRIFT')
    return {'schema':'CAPITAL_AI_RULESET_AUDIT@1','repository':REPO,'main_sha':sha,'authorityGranted':False,'sections':out,'status':audit_status(out),'consistency':'MAIN_SHA_RECHECKED_NOT_ATOMIC_SETTINGS_SNAPSHOT'}

def main():
    e=os.environ
    if any(e.get(k)!=v for k,v in {'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_REPOSITORY':REPO,'GITHUB_REF':'refs/heads/main','GITHUB_ACTOR':'SvenKulessa','GITHUB_TRIGGERING_ACTOR':'SvenKulessa'}.items()): raise AuditError('TRUSTED_RUNNER_REQUIRED')
    result=audit(Reader(e.get('RULESET_TOKEN')))
    if result['main_sha']!=e.get('GITHUB_SHA'): raise AuditError('WORKFLOW_SHA_DRIFT')
    # Public repository: no private inventory, collaborator names or secret names in logs.
    print(json.dumps({'schema':result['schema'],'main_sha':result['main_sha'],'status':result['status'],'sections':{k:project(v,['status','reason']) for k,v in result['sections'].items()}},sort_keys=True))
    return 0 if result['status']=='READ_COMPLETE' else 2
if __name__=='__main__':
    try: sys.exit(main())
    except AuditError as e: print(str(e),file=sys.stderr);sys.exit(1)
