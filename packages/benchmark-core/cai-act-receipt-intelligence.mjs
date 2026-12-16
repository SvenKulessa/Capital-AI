// Private, explicit import only; no collector, storage implementation or public registration.
import {SCHEMA,previewHandoffs,payloadDigest} from '../../scripts/analytics/workstream-e/handoff.mjs';
export const receiptTools=Object.freeze(['cai_act_ingest_receipt','cai_act_get_efficiency_metrics','cai_act_get_prompt_optimization']);
const repository='SvenKulessa/Capital-AI';
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const nullable=v=>v===null||uint(v);
const ensure=v=>{if(!v)throw Error('RECEIPT_DENIED');};
const fields=['schema','runId','sourceSha','headSha','workstream','provenanceDigest','durationSeconds','ciRuns','ciSuccess','testPassed','testFailed','repairs','runnerSeconds','costMinor','benefitMinor','currency','metrics'];
const counters=['durationSeconds','ciRuns','ciSuccess','testPassed','testFailed','repairs','runnerSeconds','costMinor','benefitMinor'];
const ratio=(a,b)=>a===null||b===null||b===0?null:a/b;
const sum=(a,b)=>a===null||b===null||!Number.isSafeInteger(a+b)?null:a+b;
export function validateReceipt(receipt,scope){
  ensure(exact(receipt,fields)&&receipt.schema==='CAI_ACT_RECEIPT@1-CANDIDATE'&&
    receipt.runId===scope.runId&&hex(receipt.runId,32)&&hex(receipt.sourceSha,40)&&hex(receipt.headSha,40)&&
    hex(receipt.provenanceDigest,64)&&['A','B','C','D'].includes(receipt.workstream)&&
    counters.every(k=>nullable(receipt[k]))&&receipt.currency==='EUR'&&
    (receipt.ciSuccess===null||receipt.ciRuns!==null&&receipt.ciSuccess<=receipt.ciRuns));
  const receiptDigest=payloadDigest(receipt);
  const handoff={schema:SCHEMA,repository,workstream:receipt.workstream,runId:receipt.runId,
    sourceSha:receipt.sourceSha,tenantDigest:scope.tenantSha256,receiptDigest,metrics:receipt.metrics};
  const {schema,metrics,...binding}=handoff;
  const portfolio=previewHandoffs(JSON.stringify([handoff]),{enabled:true,bindings:[{...binding,payloadDigest:payloadDigest(handoff)}]});
  return {receiptDigest,portfolio:portfolio.results[0].projection};
}
function verifyBinding(result,scope,receipt){
  const digest=payloadDigest(receipt);
  ensure(exact(result,['tenantSha256','runId','receiptDigest','sourceSha','headSha','provenanceDigest'])&&
    result.tenantSha256===scope.tenantSha256&&result.runId===scope.runId&&result.receiptDigest===digest&&
    result.sourceSha===receipt.sourceSha&&result.headSha===receipt.headSha&&result.provenanceDigest===receipt.provenanceDigest);
}
const policy=Object.freeze({telemetryEnabled:false,authorityGranted:false,productionEligible:false,providerBinding:'NOT_PROVEN',providerAtomicity:'NOT_PROVEN'});
// operation() is exclusively supplied by the existing authenticated host adapter.
// RECEIPT_VERIFY must independently verify every supplied observation and economic basis.
// INGEST must atomically enforce tenant/run/digest uniqueness, including digest reuse.
// READ must be tenant/run scoped; no in-memory fallback or new database.
export async function executeReceiptTool(tool,scope,operation,markDispatched){
  ensure(receiptTools.includes(tool)&&hex(scope.runId,32));
  if(tool===receiptTools[0]){
    const receipt=scope.receipt;
    ensure(receipt?.workstream===scope.role);
    const {receiptDigest}=validateReceipt(receipt,scope);
    verifyBinding(await operation('RECEIPT_VERIFY',receipt),scope,receipt);
    markDispatched();
    const result=await operation(tool,{receipt,receiptDigest});
    ensure(exact(result,['status','tenantSha256','runId','receiptDigest'])&&
      ['INSERTED','DUPLICATE'].includes(result.status)&&result.tenantSha256===scope.tenantSha256&&
      result.runId===scope.runId&&result.receiptDigest===receiptDigest);
    const stored=await operation('RECEIPT_READBACK');
    ensure(exact(stored,['tenantSha256','receipt'])&&stored.tenantSha256===scope.tenantSha256&&
      validateReceipt(stored.receipt,scope).receiptDigest===receiptDigest);
    return Object.freeze({status:result.status,receiptDigest,...policy});
  }
  const stored=await operation(tool);
  ensure(exact(stored,['tenantSha256','receipt'])&&stored.tenantSha256===scope.tenantSha256);
  const receipt=stored.receipt,{portfolio,receiptDigest}=validateReceipt(receipt,scope);
  ensure(scope.role==='E'||scope.role===receipt.workstream);
  verifyBinding(await operation('RECEIPT_VERIFY',receipt),scope,receipt);
  if(tool===receiptTools[2]){
    // Deterministic advisory codes only. No raw prompts, no automatic edits.
    const candidates=[];
    if(receipt.repairs!==null&&receipt.repairs>0)candidates.push('REVIEW_REPAIR_CAUSES');
    if(receipt.ciRuns!==null&&receipt.ciSuccess!==null&&receipt.ciSuccess<receipt.ciRuns)candidates.push('REVIEW_CI_FAILURES');
    if(counters.some(k=>receipt[k]===null))candidates.push('COLLECT_MISSING_EVIDENCE');
    return Object.freeze({status:'REVIEW_REQUIRED',receiptDigest,candidates:Object.freeze(candidates),activationAllowed:false,...policy});
  }
  return Object.freeze({status:'REVIEW_REQUIRED',receiptDigest,portfolio,
    metrics:Object.freeze({ciSuccessRate:ratio(receipt.ciSuccess,receipt.ciRuns),
      testPassRate:ratio(receipt.testPassed,sum(receipt.testPassed,receipt.testFailed)),
      firstPassQuality:receipt.repairs===null||receipt.testFailed===null||receipt.testPassed===null||receipt.testPassed===0?null:Number(receipt.repairs===0&&receipt.testFailed===0),
      repairs:receipt.repairs,durationSeconds:receipt.durationSeconds,observedRunnerSeconds:receipt.runnerSeconds,
      billedRunnerSeconds:null,tcoMinor:receipt.costMinor,roi:receipt.costMinor===null||receipt.benefitMinor===null||receipt.costMinor===0?null:(receipt.benefitMinor-receipt.costMinor)/receipt.costMinor,currency:receipt.currency}),...policy});
}
