import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const configs = Object.freeze({
  'SvenKulessa/PocketDefend': { id:1463206186, rulesetId:27776946, file:'../contracts/governance/pocketdefend-main-ruleset.json' },
  'SvenKulessa/NEXAFORGE': { id:1477207733, rulesetId:null, file:'../contracts/governance/nexaforge-main-ruleset.json' },
});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function verifyRepositoryRuleset(repository,evidence){
 const c=Object.hasOwn(configs,repository)?configs[repository]:null;
 if(!c)throw Error('REPOSITORY_NOT_ALLOWLISTED');
 const want=JSON.parse(readFileSync(new URL(c.file,import.meta.url),'utf8'));
 const {repo,branch,ruleset,effectiveRules,checkRuns,sourceSha}=evidence??{};
 const findings=[];
 if(repo?.full_name!==repository||String(repo?.id)!==String(c.id)||repo?.default_branch!=='main'||repo?.allow_squash_merge!==true)findings.push('repository_identity_or_merge_method');
 if(branch?.name!=='main'||branch?.protected!==true||! /^[a-f0-9]{40}$/.test(branch?.commit?.sha??''))findings.push('main_not_protected');
 if(!ruleset||!Number.isSafeInteger(ruleset.id)||ruleset.id<=0||(c.rulesetId!==null&&ruleset.id!==c.rulesetId)||ruleset.source!==repository||ruleset.name!==want.name||ruleset.target!=='branch'||ruleset.enforcement!=='active')findings.push('ruleset_identity_or_enforcement');
 if(!same(ruleset?.bypass_actors,[])||!same(ruleset?.conditions?.ref_name?.include,['refs/heads/main'])||!same(ruleset?.conditions?.ref_name?.exclude,[]))findings.push('bypass_or_target_drift');
 const observed=Array.isArray(ruleset?.rules)?ruleset.rules:[],effective=Array.isArray(effectiveRules)?effectiveRules:[];
 for(const rule of want.rules){
  const actual=observed.find(r=>r.type===rule.type);
  if(!actual||!effective.some(r=>r.type===rule.type&&r.ruleset_id===ruleset?.id)){findings.push('missing_or_ineffective:'+rule.type);continue;}
  for(const [k,v] of Object.entries(rule.parameters??{})){
   if(k==='required_status_checks'){if(!Array.isArray(actual.parameters?.[k])||actual.parameters[k].length!==v.length||!v.every(x=>actual.parameters[k].some(y=>y.context===x.context&&y.integration_id===x.integration_id)))findings.push('check_context_or_app_drift');}
   else if(!same(actual.parameters?.[k],v))findings.push('parameter_drift:'+rule.type+':'+k);
  }
 }
 const extras=observed.filter(r=>!want.rules.some(w=>w.type===r.type)).map(r=>r.type);if(extras.length)findings.push('additional_rules_require_review');
 const checks=want.rules.find(r=>r.type==='required_status_checks')?.parameters.required_status_checks??[];
 const checkOrigin=!checks.length?'NOT_APPLICABLE':(/^[a-f0-9]{40}$/.test(sourceSha??'')&&Array.isArray(checkRuns)&&checks.every(c=>checkRuns.some(r=>r.name===c.context&&r.app?.id===c.integration_id&&r.head_sha===sourceSha&&r.status==='completed'&&r.conclusion==='success'))?'VERIFIED':'NOT_PROVEN');
 return {repository,policyMatch:findings.length===0,findings,extraRuleTypes:extras,checkOrigin,productionReady:false,authorityGranted:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [repository,file]=process.argv.slice(2);if(!file)throw Error('READBACK_JSON_REQUIRED');
 const r=verifyRepositoryRuleset(repository,JSON.parse(readFileSync(file,'utf8')));console.log(JSON.stringify(r,null,2));if(!r.policyMatch||r.checkOrigin==='NOT_PROVEN')process.exitCode=1;
}
