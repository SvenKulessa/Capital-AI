// Advisory source review only. Never an authorization or CI gate.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const sha=b=>createHash('sha256').update(b).digest('hex');
export const POLICY_REVIEW_SOURCES=Object.freeze({
 policy:'AGENTS.md',
 eif:'packages/eif-product/directives.mjs',
 ssr:'src/components/GrowthOwnerControlCenter.tsx',
 renderEntry:'src/main.tsx',
 ownerApi:'server/growth-owner-engine-readback.mjs',
 quality:'scripts/github-analysis-policy.mjs',
 graph:'scripts/growth-agent/auto_loop.py'
});
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const catalog=Object.freeze([
 {id:'POLICY_PRECEDENCE',domain:'TRUST',priority:'P0',source:'policy',reference:'https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets',recommendation:'KEEP_EXISTING_AUTHORITY',options:['KEEP_EXISTING_AUTHORITY','SIMULATE_SELECTIVE_OWNERS','INVESTIGATE'],text:'Root policy and active GitHub rules remain authoritative; advisory findings cannot grant permissions.'},
 {id:'SSR_INITIAL_TIME',domain:'PRODUCT',priority:'P1',source:'ssr',reference:'https://react.dev/reference/react-dom/client/hydrateRoot',recommendation:'CHECK_HYDRATION',options:['CHECK_HYDRATION','PLAN_DETERMINISTIC_INITIAL_STATE','DEFER'],text:'Compare actual render entry and deterministic initial state; a source signal is not a live SSR hydration result.'},
 {id:'OWNER_READBACK',domain:'TRUST',priority:'P0',source:'ownerApi',reference:'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',recommendation:'KEEP_SERVER_AUTHORIZATION',options:['KEEP_SERVER_AUTHORIZATION','INVESTIGATE'],text:'Owner-only server authorization and read-only method restrictions must remain in force.'},
 {id:'QUALITY_SCOPE',domain:'PLATFORM',priority:'P1',source:'quality',reference:'https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets',recommendation:'PLAN_PR_BOUND_EVIDENCE',options:['PLAN_PR_BOUND_EVIDENCE','DEFER'],text:'Main-only analysis evidence cannot establish the native PR-specific quality result.'},
 {id:'EIF_REFERENCE',domain:'TRUST',priority:'P1',source:'eif',reference:'https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners',recommendation:'REVALIDATE_LIVE_RULES',options:['REVALIDATE_LIVE_RULES','DEFER'],text:'EIF offline references must not override live policy or generate review authority.'},
 {id:'GRAPH_AUTHORITY',domain:'PLATFORM',priority:'P0',source:'graph',reference:'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',recommendation:'KEEP_EXISTING_AUTHORITY',options:['KEEP_EXISTING_AUTHORITY','INVESTIGATE'],text:'Graph status and advisory review must not confer merge authorization.'}
]);
const states=['SOURCE_SIGNAL','POTENTIAL_CONFLICT','NOT_PROVEN'];
const checks={
 POLICY_PRECEDENCE:s=>s.includes('SOLO_MAINTAINER_FLOW@2')&&s.includes('tatsächlich aktive GitHub-Rulesets')?'SOURCE_SIGNAL':'NOT_PROVEN',
 SSR_INITIAL_TIME:(s,sources)=>s.includes('useState(() => appendSnapshot([], initialRows(), new Date().toISOString()))')?'POTENTIAL_CONFLICT':s.includes('INITIAL_SNAPSHOT_AT')&&sources.renderEntry.toString('utf8').includes('createRoot(host)')?'SOURCE_SIGNAL':'NOT_PROVEN',
 OWNER_READBACK:s=>s.includes('await authorized?.(req,res)===true')&&s.includes("req.method!=='GET'")?'SOURCE_SIGNAL':'NOT_PROVEN',
 QUALITY_SCOPE:s=>s.includes("ruleSuite.ref === 'refs/heads/main'")?'POTENTIAL_CONFLICT':'NOT_PROVEN',
 EIF_REFERENCE:s=>s.includes('BASELINE_REFERENCE_ONLY')&&s.includes('permissionExpansion:false')?'SOURCE_SIGNAL':'NOT_PROVEN',
 GRAPH_AUTHORITY:s=>s.includes('authority.read_only or not authority.allow_merge')&&s.includes('merge_evidence_verified')?'SOURCE_SIGNAL':'NOT_PROVEN'
};
export function buildPolicyReview(sources){
 const sourceDigests={};
 for(const key of Object.keys(POLICY_REVIEW_SOURCES)){
  const value=sources?.[key];if(!Buffer.isBuffer(value)||value.length<1||value.length>1000000)throw Error('INVALID_POLICY_SOURCE');
  sourceDigests[key]=sha(value);
 }
 return {schema:'CAPITAL_AI_POLICY_CONFLICT_ADVISOR@1',authority:'ADVISORY_ONLY',scope:'BUILD_SOURCE_ONLY',runtime:'NOT_PROVEN',sourceDigests,
  findings:catalog.map(({id,source})=>({id,status:checks[id](sources[source].toString('utf8'),sources)})),
  sourceDigest:sha(JSON.stringify(sourceDigests)),permissionExpansion:false,executionAllowed:false};
}
export function validatePolicyReview(v){
 if(v?.schema!=='CAPITAL_AI_POLICY_CONFLICT_ADVISOR@1'||v.authority!=='ADVISORY_ONLY'||v.scope!=='BUILD_SOURCE_ONLY'||v.runtime!=='NOT_PROVEN'||v.permissionExpansion!==false||v.executionAllowed!==false||
  !v.sourceDigests||Object.keys(v.sourceDigests).length!==Object.keys(POLICY_REVIEW_SOURCES).length||
  !Array.isArray(v.findings)||v.findings.length!==catalog.length)throw Error('INVALID_POLICY_REVIEW');
 const sourceDigests=Object.fromEntries(Object.keys(POLICY_REVIEW_SOURCES).map(key=>[key,v.sourceDigests[key]]));
 if(!Object.values(sourceDigests).every(digest)||sha(JSON.stringify(sourceDigests))!==v.sourceDigest||
 !v.findings.every((f,i)=>f?.id===catalog[i].id&&states.includes(f.status)))throw Error('INVALID_POLICY_REVIEW');
 return {schema:v.schema,authority:v.authority,scope:v.scope,runtime:v.runtime,sourceDigests,findings:v.findings.map(({id,status})=>({id,status})),sourceDigest:v.sourceDigest,permissionExpansion:false,executionAllowed:false};
}
// Presentation metadata is controlled by code, not by imported source text.
export function projectPolicyReview(v){const clean=validatePolicyReview(v);return {...clean,findings:catalog.map((f,i)=>({...f,status:clean.findings[i].status,path:POLICY_REVIEW_SOURCES[f.source],digest:clean.sourceDigests[f.source]}))};}

// Narrow simulation of the proposed selective paths, not a general CODEOWNERS parser.
// Independent eligibility must come from a trusted caller, not a username in a draft.
const selectivePaths=['AGENTS.md','.github/CODEOWNERS','.github/workflows/','server/security/','packages/eif-product/'];
export function simulateSelectiveOwners({paths,author,reviewers=[],required=true}={}){
 if(!Array.isArray(paths)||paths.length>3000||paths.some(x=>typeof x!=='string'||x.length>512||x.startsWith('/')||x.split('/').some(s=>s==='..'||s==='.'||s===''))||
 typeof author!=='string'||!/^[a-zA-Z0-9-]{1,39}$/.test(author)||!Array.isArray(reviewers)||reviewers.length>100||typeof required!=='boolean')throw Error('INVALID_SIMULATION');
 const matched=[...new Set(paths)].filter(path=>selectivePaths.some(p=>p.endsWith('/')?path.startsWith(p):path===p));
 const eligible=reviewers.some(r=>r?.eligible===true&&typeof r.login==='string'&&/^[a-zA-Z0-9-]{1,39}$/.test(r.login)&&r.login.toLowerCase()!==author.toLowerCase());
 return {schema:'CAPITAL_AI_CODEOWNERS_SIMULATION@1',scope:'PROPOSED_SELECTIVE_PATHS_ONLY',matched,required,independentReviewerReported:eligible,status:!required||!matched.length?'NO_SIMULATED_BLOCK':eligible?'INDEPENDENT_REVIEW_REQUIRED':'SELF_BLOCKADE_RISK',authority:'ADVISORY_ONLY',activationAllowed:false};
}
const gitSha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const REPO='SvenKulessa/Capital-AI';
const API='https://api.github.com/repos/'+REPO+'/';
const Q_NAMES=new Set(['CodeQL - Code Quality / Analyze','CodeQL - Code Quality']);
export function projectLivePolicyEvidence({expected,pr,main,ruleset,checks,complete=false}={}){
 const unknown={schema:'CAPITAL_AI_PR_POLICY_EVIDENCE@1',status:'NOT_PROVEN',quality:'NOT_PROVEN',authority:'ADVISORY_ONLY',executionAllowed:false};
 if(!expected||!Number.isSafeInteger(expected.pr)||expected.pr<1||!gitSha(expected.head)||!gitSha(expected.main)||
 complete!==true||pr?.number!==expected.pr||pr?.head?.repo?.full_name!==REPO||pr?.base?.repo?.full_name!==REPO||pr?.base?.ref!=='main'||main?.object?.sha!==expected.main||pr?.head?.sha!==expected.head||pr?.base?.sha!==expected.main||
 ruleset?.id!==24259174||ruleset.enforcement!=='active'||ruleset.target!=='branch'||!ruleset.conditions?.ref_name?.include?.some(x=>x==='~DEFAULT_BRANCH'||x==='refs/heads/main')||ruleset.conditions?.ref_name?.exclude?.length!==0||!Array.isArray(ruleset.rules)||!Array.isArray(checks)||checks.length>1000)return unknown;
 const qualityRules=ruleset.rules.filter(x=>x.type==='code_quality');
 const matches=checks.filter(c=>Q_NAMES.has(c.name)&&c.head_sha===expected.head&&c.app?.owner?.login==='github'&&['github-code-quality','github-advanced-security'].includes(c.app?.slug)&&Number.isSafeInteger(c.id)&&c.id>0);
 const q=matches.length===1?matches[0]:null;
 const quality=qualityRules.length===1&&q?.status==='completed'&&q.conclusion==='success'?'NATIVE_CHECK_SUCCESS':qualityRules.length===1&&q?.status==='completed'&&q.conclusion==='failure'?'NATIVE_CHECK_FAILURE':'NOT_PROVEN';
 const ruleProjection=ruleset.rules.map(x=>({type:x.type,parameters:x.parameters??null}));
 return {...unknown,status:'SOURCE_CORRELATED',repository:REPO,pr:expected.pr,head:expected.head,main:expected.main,ruleset:24259174,
 rulesDigest:sha(JSON.stringify(ruleProjection)),quality,qualityRuleEvaluation:'NOT_PROVEN',qualityCheckId:q?.id??null};
}
// Explicit trusted-host GET adapter; no token discovery, scheduler or automatic invocation.
export async function collectLivePolicyEvidence({expected,token,fetchImpl=globalThis.fetch}={}){
 const fail=()=>projectLivePolicyEvidence();
 if(!expected||!Number.isSafeInteger(expected.pr)||expected.pr<1||!gitSha(expected.head)||!gitSha(expected.main)||typeof token!=='string'||!token||typeof fetchImpl!=='function')return fail();
 try{
  const get=async path=>{const res=await fetchImpl(API+path,{method:'GET',redirect:'error',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2026-03-10'},signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('READ_FAILED');return res.json();};
  const [pr,main,ruleset]=await Promise.all([get('pulls/'+expected.pr),get('git/ref/heads/main'),get('rulesets/24259174')]);
  const checks=[];let total=null;
  for(let page=1;page<=10;page++){
   const body=await get('commits/'+expected.head+'/check-runs?filter=latest&per_page=100&page='+page);
   if(!Array.isArray(body.check_runs)||!Number.isSafeInteger(body.total_count)||body.total_count<0||body.total_count>1000||body.check_runs.length>100||(total!==null&&total!==body.total_count))return fail();
   total=body.total_count;checks.push(...body.check_runs);
   if(checks.length===total)break;if(!body.check_runs.length||checks.length>total)return fail();
  }
  if(checks.length!==total||new Set(checks.map(c=>c.id)).size!==checks.length)return fail();
  const [prAfter,mainAfter,rulesAfter]=await Promise.all([get('pulls/'+expected.pr),get('git/ref/heads/main'),get('rulesets/24259174')]);
  if(prAfter.head?.sha!==pr.head?.sha||prAfter.base?.sha!==pr.base?.sha||mainAfter.object?.sha!==main.object?.sha||JSON.stringify(rulesAfter)!==JSON.stringify(ruleset))return fail();
  return projectLivePolicyEvidence({expected,pr,main,ruleset,checks,complete:true});
 }catch{return fail();}
}

export async function resumePolicyReadback(expected,read=collectLivePolicyEvidence,token){
 try{const result=await read({expected,token});if(result?.status!=='SOURCE_CORRELATED'||result.head!==expected.head||result.main!==expected.main||result.pr!==expected.pr||result.repository!==REPO||result.executionAllowed!==false||result.authority!=='ADVISORY_ONLY'||!digest(result.rulesDigest)||!['NATIVE_CHECK_SUCCESS','NATIVE_CHECK_FAILURE','NOT_PROVEN'].includes(result.quality))return projectLivePolicyEvidence();return {schema:'CAPITAL_AI_PR_POLICY_EVIDENCE@1',status:result.status,repository:REPO,pr:result.pr,head:result.head,main:result.main,ruleset:24259174,rulesDigest:result.rulesDigest,quality:result.quality,qualityRuleEvaluation:'NOT_PROVEN',qualityCheckId:Number.isSafeInteger(result.qualityCheckId)?result.qualityCheckId:null,authority:'ADVISORY_ONLY',executionAllowed:false};}catch{return projectLivePolicyEvidence();}
}
// Explicit owner-host CLI, uses existing gh authentication only; never prints credentials.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [pr,head,main]=process.argv.slice(2);const expected={pr:Number(pr),head,main};
 let result=projectLivePolicyEvidence();
 if(/^\d+$/.test(pr??'')&&Number.isSafeInteger(expected.pr)&&expected.pr>0&&gitSha(head)&&gitSha(main)){
  try{const token=execFileSync('gh',['auth','token','--hostname','github.com'],{encoding:'utf8',timeout:5000,stdio:['ignore','pipe','ignore'],maxBuffer:4096}).trim();result=await resumePolicyReadback(expected,collectLivePolicyEvidence,token);}catch{}
 }
 process.stdout.write(JSON.stringify(result)+'\n');if(result.status!=='SOURCE_CORRELATED'||result.quality!=='NATIVE_CHECK_SUCCESS')process.exitCode=2;
}
