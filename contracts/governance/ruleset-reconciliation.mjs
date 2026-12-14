import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const configs=Object.freeze({
 PocketDefend:{id:1463206186,rulesetId:27776946,rootBlob:'4176187cee7d1516754e1459783094c3990aa5de',file:'pocketdefend-main-ruleset.json'},
 NEXAFORGE:{id:1477207733,rulesetId:null,rootBlob:'426fd22fc0f034a41671cebf0c6ac121e080a7a2',file:'nexaforge-main-ruleset.json'}
});
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const digest=x=>createHash('sha256').update(JSON.stringify(canon(x))).digest('hex');
export function targetConfig(name){
 if(!Object.hasOwn(configs,name))throw Error('REPOSITORY_NOT_ALLOWLISTED');
 const c=configs[name],desired=JSON.parse(readFileSync(new URL(c.file,import.meta.url),'utf8'));
 return {...c,repository:'SvenKulessa/'+name,desired};
}
function normalizedRule(r){
 const p={...(r.parameters??{})};
 if(r.type==='pull_request'){if(same(p.required_reviewers,[]))delete p.required_reviewers;if(p.require_extra_approval_for_unattributed_changes===false)delete p.require_extra_approval_for_unattributed_changes;}
 if(r.type==='required_status_checks'&&Array.isArray(p.required_status_checks))p.required_status_checks=[...p.required_status_checks].sort((a,b)=>a.context.localeCompare(b.context));
 return Object.keys(p).length?{type:r.type,parameters:p}:{type:r.type};
}
function policy(r){return {name:r.name,target:r.target,enforcement:r.enforcement,bypass_actors:r.bypass_actors,conditions:r.conditions,rules:r.rules?.map(normalizedRule).sort((a,b)=>a.type.localeCompare(b.type))};}
const blocked=reason=>Object.freeze({status:'BLOCKED',reason,action:'NONE',authorityGranted:false});
// Only trusted provider reads may supply e. This is a deterministic planner, not authorization.
export function planReconciliation(name,e){
 const c=targetConfig(name),d=c.desired;
 if(e?.appSlug!=='capital-ai-milestone-pr'||!Number.isSafeInteger(e.installationId)||e.installationId<=0||!same(e.installationRepositoryIds,[c.id])||!sha(e.policySha))return blocked('APP_OR_SCOPE_NOT_PROVEN');
 if(e.repo?.id!==c.id||e.repo?.full_name!==c.repository||e.repo?.private!==false||e.repo?.default_branch!=='main'||e.repo?.allow_squash_merge!==true||e.rootBlob!==c.rootBlob||e.branch?.name!=='main'||!sha(e.branch?.commit?.sha))return blocked('REPOSITORY_OR_LOCAL_POLICY_CHANGED');
 if(!Array.isArray(e.rulesets)||!Array.isArray(e.effectiveRules)||e.rulesets.length>=100||e.effectiveRules.length>=100)return blocked('INCOMPLETE_PROTECTION_READBACK');
 const required=d.rules.find(r=>r.type==='required_status_checks').parameters.required_status_checks;
 if(!sha(e.checkHead)||e.checkBase!==e.branch.commit.sha||!Array.isArray(e.checkRuns)||!required.every(c=>e.checkRuns.some(r=>r.name===c.context&&r.app?.id===c.integration_id&&r.head_sha===e.checkHead&&r.status==='completed'&&r.conclusion==='success')))return blocked('REQUIRED_CHECK_ORIGIN_NOT_PROVEN');
 let action,id=null,current=null;
 if(e.rulesets.length===0&&name==='NEXAFORGE'&&e.branch.protected===false&&e.effectiveRules.length===0){action='CREATE';}
 else if(e.rulesets.length===1){
  const r=e.rulesets[0];
  if(r.source_type!=='Repository'||r.source!==c.repository||!Number.isSafeInteger(r.id)||r.id<=0||(c.rulesetId!==null&&r.id!==c.rulesetId)||r.name!==d.name||!Array.isArray(r.bypass_actors)||!Array.isArray(r.rules))return blocked('UNEXPECTED_RULESET_IDENTITY');
  id=r.id;current=policy(r);
  if(same(current,policy(d))){
   if(e.branch.protected!==true||!d.rules.every(x=>e.effectiveRules.some(y=>y.type===x.type&&y.ruleset_id===id)))return blocked('EFFECTIVE_READBACK_MISMATCH');
   action='NOOP';
  } else if(name==='PocketDefend'&&r.id===27776946&&r.enforcement==='active'&&r.target==='branch'&&same(r.bypass_actors,[])&&same(r.conditions,{ref_name:{exclude:[],include:[]}})&&same(r.rules,[{type:'deletion'}])&&e.branch.protected===false&&e.effectiveRules.length===0){action='UPDATE';}
  else return blocked('UNKNOWN_DRIFT_PRESERVE_EXISTING_RULES');
 } else return blocked('UNKNOWN_OR_INHERITED_RULESET_PRESERVE');
 const payload={schema:'CAPITAL_AI_RULESET_PLAN@1',repository:c.repository,repositoryId:c.id,installationId:e.installationId,appSlug:e.appSlug,policySha:e.policySha,mainSha:e.branch.commit.sha,rootBlob:e.rootBlob,checkHead:e.checkHead,action,rulesetId:id,current,desired:d};
 return Object.freeze({status:action==='NOOP'?'MATCH':'PLAN',action,planDigest:digest(payload),payload,authorityGranted:false});
}
export async function reconcile({name,read,write,mode='plan',approvedDigest}){
 if(!['plan','apply'].includes(mode))throw Error('MODE_INVALID');
 const initial=planReconciliation(name,await read());
 if(mode==='plan'||initial.status==='BLOCKED'||initial.action==='NOOP')return initial;
 if(typeof approvedDigest!=='string'||approvedDigest!==initial.planDigest)throw Error('APPROVED_PLAN_MISMATCH');
 const fresh=planReconciliation(name,await read());
 if(fresh.planDigest!==initial.planDigest||fresh.action!==initial.action)throw Error('PLAN_DRIFT_BEFORE_WRITE');
 // Provider API has no documented compare-and-swap. Never retry a write.
 await write(fresh.action,fresh.payload.rulesetId,fresh.payload.desired);
 const after=planReconciliation(name,await read());
 if(after.status!=='MATCH'||after.action!=='NOOP'||after.payload.mainSha!==fresh.payload.mainSha||after.payload.installationId!==fresh.payload.installationId)throw Error('POST_WRITE_READBACK_NOT_PROVEN');
 return Object.freeze({status:'VERIFIED',action:fresh.action,planDigest:fresh.planDigest,readbackDigest:after.planDigest,repository:after.payload.repository,rulesetId:after.payload.rulesetId,authorityGranted:false});
}
