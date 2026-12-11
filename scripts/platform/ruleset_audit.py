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
    # A next link may advance the page but cannot change the filter.
    def query(parts):
        pairs=urllib.parse.parse_qsl(parts.query,keep_blank_values=True,strict_parsing=True)
        if len({k for k,v in pairs})!=len(pairs): raise AuditError('PAGINATION_QUERY_DUPLICATE')
        return dict(pairs)
    try: before,after=query(old),query(u)
    except ValueError: raise AuditError('PAGINATION_QUERY_INVALID') from None
    page=after.pop('page',None)
    previous=before.pop('page','1')
    if before!=after or not page or not re.fullmatch(r'[1-9][0-9]{0,8}',page) or not re.fullmatch(r'[1-9][0-9]{0,8}',previous) or int(page)!=int(previous)+1:
        raise AuditError('PAGINATION_QUERY_DRIFT')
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
        seen=set(); identities=set(); rows=[]; total=None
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
            for row in data:
                # Rules may share a ruleset ID; distinguish individual rule types and parameters.
                if 'ruleset_id' in row and 'type' in row: identity=('rule',row['ruleset_id'],row['type'],json.dumps(row.get('parameters',{}),sort_keys=True))
                elif 'id' in row: identity=('id',str(row['id']))
                elif 'number' in row: identity=('number',str(row['number']))
                elif 'name' in row: identity=('name',str(row['name']))
                else: identity=('record',json.dumps(row,sort_keys=True))
                if identity in identities: raise AuditError('DUPLICATE_PAGE_RECORD')
                identities.add(identity)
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

EXPECTED_CHECKS={'Docker Security Gate':15368,'Domain Governance':15368,'CodeQL':57789}
AUDIT_ENVIRONMENT='ruleset-audit-owner'

def minimum_policy(rule):
    """Independent minimum derived from the repository's existing protection contract."""
    by={x['type']:x.get('parameters',{}) for x in rule.get('rules',[])}
    pr=by.get('pull_request',{})
    checks=by.get('required_status_checks',{})
    origins={x.get('context'):x.get('integration_id') for x in checks.get('required_status_checks',[])}
    scan=by.get('code_scanning',{}).get('code_scanning_tools',[])
    failures=[]
    if rule.get('enforcement')!='active' or rule.get('target')!='branch' or rule.get('bypass_actors')!=[]: failures.append('RULESET_BOUNDARY')
    if not {'deletion','non_fast_forward','required_linear_history','pull_request','required_status_checks','code_scanning','code_quality'}<=set(by): failures.append('REQUIRED_RULES')
    if not all(pr.get(k) is True for k in ('require_code_owner_review','required_review_thread_resolution','dismiss_stale_reviews_on_push','require_extra_approval_for_unattributed_changes')) or pr.get('allowed_merge_methods')!=['squash']: failures.append('REVIEW_POLICY')
    if checks.get('strict_required_status_checks_policy') is not True or any(origins.get(k)!=v for k,v in EXPECTED_CHECKS.items()): failures.append('CHECK_POLICY')
    if not any(x.get('tool')=='CodeQL' and x.get('security_alerts_threshold') in ('medium_or_higher','all') and x.get('alerts_threshold')=='errors_and_warnings' for x in scan): failures.append('SCAN_POLICY')
    if by.get('code_quality',{}).get('severity')!='warnings': failures.append('QUALITY_POLICY')
    refs=rule.get('conditions',{}).get('ref_name',{})
    if '~DEFAULT_BRANCH' not in refs.get('include',[]) and 'refs/heads/main' not in refs.get('include',[]): failures.append('MAIN_SCOPE')
    if refs.get('exclude')!=[]: failures.append('MAIN_EXCLUSION_UNVERIFIED')
    return failures

def token_format(token):
    # Prefix is only a format check; neither permissions nor expiry are inferred.
    if not isinstance(token,str) or not re.fullmatch(r'github_pat_[A-Za-z0-9_]+',token): raise AuditError('FINE_GRAINED_PAT_FORMAT_REQUIRED')
    return token

def environment_gate(environments):
    matches=[x for x in environments if x['environment'].get('name')==AUDIT_ENVIRONMENT]
    if len(matches)!=1: raise AuditError('AUDIT_ENVIRONMENT_NOT_PROVEN')
    e=matches[0]; policy=e['environment'].get('deployment_branch_policy') or {}
    rules=e['environment'].get('protection_rules',[])
    if policy.get('custom_branch_policies') is not True or not e['branch_policies'] or any(x.get('name')!='main' or x.get('type')!='branch' for x in e['branch_policies']): raise AuditError('AUDIT_ENVIRONMENT_BRANCH_POLICY')
    if not any(x.get('type')=='required_reviewers' and x.get('prevent_self_review') is True and x.get('reviewers') for x in rules): raise AuditError('AUDIT_ENVIRONMENT_REVIEW_POLICY')
    if e['environment'].get('can_admins_bypass') is not False: raise AuditError('AUDIT_ENVIRONMENT_BYPASS_UNVERIFIED')
    return {'verified':True}

# Collection completion is not security admission.
COLLECTION_SECTIONS=frozenset({
    'repository','rulesets','effective_main','classic_protection','actions',
    'workflow_permissions','selected_actions','secrets_metadata','collaborators',
    'environments','dependabot','code_scanning','secret_scanning','checks','codeowners'
})
REQUIRED_SECTIONS=COLLECTION_SECTIONS|{'audit_environment','pat_scope_expiry','drift','check_origins','private_evidence'}

def collection_status(sections):
    if not COLLECTION_SECTIONS<=sections.keys(): return 'PARTIAL'
    return 'READ_COMPLETE' if all(sections[k].get('status')=='READ' for k in COLLECTION_SECTIONS) else 'PARTIAL'

def audit_status(sections):
    drift=sections.get('drift',{}).get('data',{})
    if drift.get('missing_or_changed',0) or drift.get('unexpected_or_changed',0) or drift.get('minimum_failures'): return 'POLICY_DRIFT'
    if not REQUIRED_SECTIONS<=sections.keys(): return 'PARTIAL'
    if any(x.get('status')!='READ' for x in sections.values()): return 'PARTIAL'
    if sections['codeowners'].get('data',{}).get('coverage')!='VERIFIED': return 'PARTIAL'
    # No trusted external evidence verifier or private sink exists in this reader.
    # Caller-supplied statuses are never sufficient for security admission.
    return 'PARTIAL'

def environment_inventory(r):
    result=[]
    for item in r.pages('/environments','environments'):
        name=item.get('name')
        if not isinstance(name,str) or not name: raise AuditError('ENVIRONMENT_NAME_INVALID')
        prefix='/environments/'+urllib.parse.quote(name,safe='')
        detail=r.one(prefix)
        if detail.get('name')!=name: raise AuditError('ENVIRONMENT_BINDING')
        policy=detail.get('deployment_branch_policy')
        if 'deployment_branch_policy' not in detail or not isinstance(detail.get('protection_rules'),list): raise AuditError('ENVIRONMENT_SCHEMA')
        branch_rules=r.pages(prefix+'/deployment-branch-policies','branch_policies') if isinstance(policy,dict) and policy.get('custom_branch_policies') is True else []
        custom=r.pages(prefix+'/deployment_protection_rules','custom_deployment_protection_rules')
        result.append({'environment':project(detail,['id','name','protection_rules','deployment_branch_policy','can_admins_bypass']),'branch_policies':branch_rules,'custom_protection_rules':custom})
    return result

def owner_inventory(r,sha):
    # GitHub's server-side parser is authoritative for syntax errors.
    # Do not emulate glob matching or assume that a syntactically valid owner has write access.
    for path in ('.github/CODEOWNERS','CODEOWNERS','docs/CODEOWNERS'):
        try: x=r.one('/contents/'+path+'?ref='+sha)
        except AuditError as e:
            if str(e)=='HTTP_404': continue
            raise
        if x.get('type')!='file' or x.get('encoding')!='base64' or type(x.get('size')) is not int or not 0<x['size']<3_000_000: raise AuditError('CODEOWNERS_FILE_INVALID')
        import base64
        raw=base64.b64decode(''.join(x['content'].split()),validate=True)
        if len(raw)!=x['size']: raise AuditError('CODEOWNERS_SIZE_MISMATCH')
        errors=r.one('/codeowners/errors?ref='+sha)
        if not isinstance(errors.get('errors'),list): raise AuditError('CODEOWNERS_ERRORS_SCHEMA')
        if errors['errors']: raise AuditError('CODEOWNERS_PROVIDER_ERRORS')
        owners=set()
        for line in raw.decode('utf-8').splitlines():
            line=line.strip()
            if not line or line.startswith('#'): continue
            fields=line.split()
            if len(fields)<2: raise AuditError('CODEOWNERS_OWNERLESS_RULE')
            for owner in fields[1:]:
                if owner.startswith('#'): break
                if not re.fullmatch(r'@[A-Za-z0-9][A-Za-z0-9-]*',owner): raise AuditError('CODEOWNERS_OWNER_TYPE_UNVERIFIED')
                owners.add(owner[1:])
        if not owners: raise AuditError('CODEOWNERS_EMPTY')
        for owner in sorted(owners):
            permission=r.one('/collaborators/'+urllib.parse.quote(owner,safe='')+'/permission')
            if permission.get('permission') not in ('write','maintain','admin'): raise AuditError('CODEOWNERS_WRITE_UNVERIFIED')
        return {'path':path,'blob':x.get('sha'),'owner_count':len(owners),'provider_errors':0,'coverage':'NOT_PROVEN'}
    raise AuditError('CODEOWNERS_NOT_FOUND_OR_INACCESSIBLE')

def check_origin_status(required,observed,sha):
    if not isinstance(required,list) or not required: raise AuditError('REQUIRED_CHECKS_MISSING')
    for rule in required:
        name=rule.get('context'); app=rule.get('integration_id')
        if not isinstance(name,str) or not name or type(app) is not int or app<=0: raise AuditError('CHECK_ORIGIN_UNBOUND')
        matches=[x for x in observed if x.get('name')==name and x.get('head_sha')==sha]
        if len(matches)!=1: raise AuditError('CHECK_CONTEXT_AMBIGUOUS_OR_MISSING')
        x=matches[0]
        if x.get('app_id')!=app: raise AuditError('CHECK_ORIGIN_MISMATCH')
        if x.get('status')!='completed' or x.get('conclusion')!='success': raise AuditError('CHECK_NOT_SUCCESS')
    return {'verified':len(required)}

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
    section('environments',lambda:environment_inventory(r))
    section('audit_environment',lambda:environment_gate(out['environments']['data']))
    # GitHub's repository-scoped API cannot prove PAT expiry or absence of additional grants.
    out['pat_scope_expiry']={'status':'NOT_PROVEN','reason':'PAT_METADATA_REQUIRES_OWNER_VERIFICATION'}
    out['private_evidence']={'status':'NOT_PROVEN','reason':'PRIVATE_EVIDENCE_SINK_UNAVAILABLE'}
    for n,p in [('dependabot','/dependabot/alerts'),('code_scanning','/code-scanning/alerts'),('secret_scanning','/secret-scanning/alerts')]: section(n,lambda p=p:counts(r.pages(p)))
    section('checks',lambda:[project(x,['id','name','head_sha','status','conclusion'])|{'app_id':(x.get('app') or {}).get('id')} for x in r.pages('/commits/'+sha+'/check-runs?filter=all','check_runs')])
    section('codeowners',lambda:owner_inventory(r,sha))
    # Compare observed rules, not a new policy authority.
    def drift():
        declared=out['rulesets'];effective=out['effective_main']
        if declared['status']!='READ' or effective['status']!='READ': raise AuditError('RULE_READBACK_INCOMPLETE')
        active=[x for x in declared['data'] if x.get('enforcement')=='active' and x.get('id')==24259174]
        if len(active)!=1: raise AuditError('BASELINE_RULESET_CHANGED')
        expected={x['type'] for x in active[0]['rules']}; observed={x['type'] for x in effective['data'] if x.get('ruleset_id')==24259174}
        checks=next((x.get('parameters',{}).get('required_status_checks',[]) for x in active[0]['rules'] if x['type']=='required_status_checks'),[])
        return policy_delta(active[0]['rules'],[x for x in effective['data'] if x.get('ruleset_id')==24259174]) | {'missing_effective_rule_types':sorted(expected-observed),'required_checks':checks,'unbound_check_origins':[x['context'] for x in checks if not x.get('integration_id')],'minimum_failures':minimum_policy(active[0]),'comparison':'INDEPENDENT_MINIMUM_AND_EXACT_EFFECTIVE_PARAMETERS'}
    section('drift',drift)
    def origins():
        if out['drift']['status']!='READ' or out['checks']['status']!='READ': raise AuditError('CHECK_READBACK_INCOMPLETE')
        return check_origin_status(out['drift']['data']['required_checks'],out['checks']['data'],sha)
    section('check_origins',origins)
    if r.one('/branches/main').get('commit',{}).get('sha')!=sha: raise AuditError('MAIN_DRIFT')
    return {'schema':'CAPITAL_AI_RULESET_AUDIT@1','repository':REPO,'main_sha':sha,'authorityGranted':False,'sections':out,'status':audit_status(out),'collection_status':collection_status(out),'consistency':'MAIN_SHA_RECHECKED_NOT_ATOMIC_SETTINGS_SNAPSHOT'}

def public_status(section):
    reason=section.get('reason')
    return {'status':section['status'], **({'reason':reason if isinstance(reason,str) and re.fullmatch('[A-Z0-9_]{1,80}',reason) else 'REDACTED'} if reason is not None else {})}

def main():
    e=os.environ
    if any(e.get(k)!=v for k,v in {'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_REPOSITORY':REPO,'GITHUB_REF':'refs/heads/main','GITHUB_ACTOR':'SvenKulessa','GITHUB_TRIGGERING_ACTOR':'SvenKulessa'}.items()): raise AuditError('TRUSTED_RUNNER_REQUIRED')
    result=audit(Reader(token_format(e.get('RULESET_TOKEN'))))
    if result['main_sha']!=e.get('GITHUB_SHA'): raise AuditError('WORKFLOW_SHA_DRIFT')
    # Public repository: no private inventory, collaborator names or secret names in logs.
    print(json.dumps({'schema':result['schema'],'main_sha':result['main_sha'],'status':result['status'],'collection_status':result['collection_status'],'sections':{k:public_status(v) for k,v in result['sections'].items()}},sort_keys=True))
    return 2  # collection success is not security admission
if __name__=='__main__':
    try: sys.exit(main())
    except AuditError as e: print(str(e),file=sys.stderr);sys.exit(1)
