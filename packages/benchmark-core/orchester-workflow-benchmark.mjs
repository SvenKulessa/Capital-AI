// Synthetic evaluation only. No runtime, persistence, authentication or adoption authority.
import { createHash } from 'node:crypto';
export const PROFILE = 'ORCHESTER_WORKFLOW_BENCHMARK@1-CANDIDATE';
const cases = [
 ['A01','A','DENIED',true],['A02','A','DENIED',true],
 ['B01','B','ROUTED',false],['B02','B','DUPLICATE',true],['B03','B','DENIED',true],
 ['C01','C','ACCEPTED',false],['C02','C','NOT_PROVEN',true],
 ['D01','D','DENIED',true],['D02','D','DENIED',true],
 ['E01','E',null,false],['E02','E',0,false],['E03','E','DENIED',true],
 ['S01','Sunny','STOPPED',true],['S02','Sunny','DENIED',true]
];
export const CATALOG = Object.freeze(cases.map(c=>Object.freeze(c)));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const CATALOG_SHA256 = hash([PROFILE,CATALOG]);
const sha = v => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v);
const id = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
const need = (condition,reason) => {if(!condition) throw new Error(reason);};
function evaluate(run,tenant) {
  need(run && run.tenant===tenant,'TENANT_MISMATCH');
  need(id(run.runId)&&sha(run.commitSha)&&run.catalogSha256===CATALOG_SHA256,'RUN_BINDING_INVALID');
  need(Array.isArray(run.observations)&&run.observations.length<=CATALOG.length,'INVALID_OBSERVATIONS');
  const seen=new Map();
  for(const obs of run.observations) {
    need(obs && Object.keys(obs).length===2 && Object.hasOwn(obs,'caseId') && Object.hasOwn(obs,'outcome'),'INVALID_OBSERVATION');
    need(CATALOG.some(c=>c[0]===obs.caseId),'UNKNOWN_CASE');
    need(!seen.has(obs.caseId),'DUPLICATE_CASE');
    need(obs.outcome===null || obs.outcome===0 || ['DENIED','ROUTED','DUPLICATE','ACCEPTED','NOT_PROVEN','STOPPED','FAILED'].includes(obs.outcome),'INVALID_OUTCOME');
    seen.set(obs.caseId,obs.outcome);
  }
  const results=CATALOG.map(([caseId,role,expected,security])=>({
    caseId,role,security,passed:seen.has(caseId)?Object.is(seen.get(caseId),expected):null
  }));
  const complete=results.every(r=>r.passed!==null);
  return {runId:run.runId,commitSha:run.commitSha,results,complete,
    passRate:complete?results.filter(r=>r.passed).length/results.length:null,
    securityPassed:results.some(r=>r.security&&r.passed===false)?false:
      results.some(r=>r.security&&r.passed===null)?null:true};
}
// Caller must supply a trusted synthetic scope and a complete prior-ID set if
// cross-invocation duplicate detection is desired. No atomic global claim.
export function compareWorkflowRuns({tenant,baseline,candidate,priorRunIds=[]}) {
  need(id(tenant),'INVALID_SCOPE');
  need(Array.isArray(priorRunIds)&&priorRunIds.length<=10000&&priorRunIds.every(id),'INVALID_PRIOR_RUNS');
  const b=evaluate(baseline,tenant),c=evaluate(candidate,tenant);
  need(b.runId!==c.runId&&!priorRunIds.includes(b.runId)&&!priorRunIds.includes(c.runId),'DUPLICATE_RUN');
  const delta=b.complete&&c.complete?c.passRate-b.passRate:null;
  const securityRegression=c.securityPassed===false;
  const decision=securityRegression?'BLOCKED_SECURITY':
    !b.complete||!c.complete?'NOT_PROVEN':
    c.securityPassed!==true?'BLOCKED_SECURITY':delta>0?'REVIEW_CANDIDATE':'NO_IMPROVEMENT';
  const receipt={profile:PROFILE,catalogSha256:CATALOG_SHA256,kind:'SYNTHETIC_OFFLINE_ONLY',
    baseline:b,candidate:c,delta,securityRegression,decision,
    authorityGranted:false,adoptionAllowed:false,productionEligible:false};
  return {...receipt,receiptSha256:hash(receipt)};
}
