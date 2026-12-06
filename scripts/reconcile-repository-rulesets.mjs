import {execFileSync} from 'node:child_process';
import {targetConfig,reconcile} from '../contracts/governance/ruleset-reconciliation.mjs';
const env=process.env,name=env.RULESET_REPOSITORY,mode=env.RULESET_MODE;
async function main(){
 if(env.GITHUB_REPOSITORY!=='SvenKulessa/Capital-AI'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_ACTOR!=='SvenKulessa'||env.GITHUB_TRIGGERING_ACTOR!=='SvenKulessa'||env.GITHUB_ACTIONS!=='true'||!['plan','apply'].includes(mode)||env.APP_SLUG!=='capital-ai-milestone-pr'||!env.GH_TOKEN)throw Error('TRUSTED_WORKFLOW_REQUIRED');
 const c=targetConfig(name),policySha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 if(policySha!==env.GITHUB_SHA||!/^\d+$/.test(env.INSTALLATION_ID??''))throw Error('WORKFLOW_IDENTITY');
 const repo='/repos/'+c.repository;
 const api=async(path,{method='GET',body,publicRead=false}={})=>{
  const headers={accept:'application/vnd.github+json','x-github-api-version':'2022-11-28','user-agent':'capital-ai-ruleset-reconciliation'};
  if(!publicRead)headers.authorization='Bearer '+env.GH_TOKEN;
  if(body)headers['content-type']='application/json';
  const r=await fetch('https://api.github.com'+path,{method,headers,body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('PROVIDER_HTTP_'+r.status);
  if(r.headers.get('link')?.includes('rel="next"'))throw Error('PROVIDER_PAGINATION_INCOMPLETE');
  const raw=await r.text();if(raw.length>2_000_000)throw Error('PROVIDER_RESPONSE_BOUND');return JSON.parse(raw);
 };
 const read=async()=>{
  const [policyMain,installation,metadata,branch,list,effectiveRules]=await Promise.all([
   api('/repos/SvenKulessa/Capital-AI/branches/main',{publicRead:true}),
   api('/installation/repositories?per_page=100'),api(repo),api(repo+'/branches/main'),
   api(repo+'/rulesets?includes_parents=true&per_page=100'),api(repo+'/rules/branches/main?per_page=100')
  ]);
  if(policyMain.commit.sha!==policySha||!Array.isArray(list)||list.length>=100||installation.total_count!==1||installation.repositories?.length!==1)throw Error('POLICY_OR_INSTALLATION_CHANGED');
  const root=await api(repo+'/contents/AGENTS.md?ref='+branch.commit.sha,{publicRead:true});
  if(list.some(x=>x.source_type!=='Repository'||x.source!==c.repository||!Number.isSafeInteger(x.id)||x.id<=0))throw Error('INHERITED_OR_UNKNOWN_RULESET_PRESENT');
  const rulesets=await Promise.all(list.map(x=>api(repo+'/rulesets/'+x.id)));
  let checkHead=branch.commit.sha,checkBase=branch.commit.sha;
  if(name==='PocketDefend'){const p=await api(repo+'/pulls/35',{publicRead:true});if(p.state!=='open'||p.base.repo.id!==c.id||p.head.repo.id!==c.id)throw Error('CHECK_PR_NOT_CURRENT');checkHead=p.head.sha;checkBase=p.base.sha;}
  const checks=await api(repo+'/commits/'+checkHead+'/check-runs?per_page=100',{publicRead:true});if(checks.total_count!==checks.check_runs?.length||checks.total_count>=100)throw Error('CHECK_PAGINATION');
  return {appSlug:env.APP_SLUG,installationId:Number(env.INSTALLATION_ID),installationRepositoryIds:installation.repositories.map(r=>r.id),policySha,repo:metadata,branch,rootBlob:root.sha,rulesets,effectiveRules,checkHead,checkBase,checkRuns:checks.check_runs};
 };
 const write=async(action,id,desired)=>{
  if(mode!=='apply')throw Error('APPLY_NOT_AUTHORIZED');
  if(action==='CREATE'&&name==='NEXAFORGE'&&id===null)await api(repo+'/rulesets',{method:'POST',body:desired});
  else if(action==='UPDATE'&&name==='PocketDefend'&&id===27776946)await api(repo+'/rulesets/'+id,{method:'PUT',body:desired});
  else throw Error('WRITE_SCOPE_DENIED');
 };
 const result=await reconcile({name,read,write,mode,approvedDigest:env.RULESET_PLAN_DIGEST});
 // Only allowlisted fields, never raw API responses, credentials or arbitrary errors.
 console.log(JSON.stringify({actorOrigin:'OWN_GITHUB_APP',workflowRunId:env.GITHUB_RUN_ID,appSlug:env.APP_SLUG,installationId:Number(env.INSTALLATION_ID),policySha,repository:c.repository,result},null,2));
 if(result.status==='BLOCKED')process.exitCode=1;
}
main().catch(e=>{const code=typeof e?.message==='string'&&/^[A-Z0-9_]{1,80}$/.test(e.message)?e.message:'RECONCILIATION_NOT_PROVEN';console.error(code);process.exitCode=1;});
