import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {roleBindingSigningBytes} from '../../shared/cai-act-role-binding.mjs';
import {createPrivateHostAdapter} from './cai-act-private-host-adapter.mjs';
import {receiptTools} from './cai-act-receipt-intelligence.mjs';
import {payloadDigest} from '../../scripts/analytics/workstream-e/handoff.mjs';
const h=(c,n=64)=>c.repeat(n),sourceSha=h('a',40),tenantSha256=h('b'),runId=h('c',32);
const [ingest,metrics,prompt]=receiptTools;
function fixture(){
 const keys=Object.fromEntries(['A','B'].map(r=>[r,generateKeyPairSync('ed25519')]));
 const now=Date.now(),connectionSha256=h('d');
 const state={oauth:{connectionSha256,expiresAtMs:now+60000},manifest:{schema:'CAI_ACT_HOST_ROLE_BINDINGS@2',repository:'SvenKulessa/Capital-AI',contextId:'CAI-ORCH-20261213-7F42A1',sourceSha,tenantSha256,issuedAtMs:now,expiresAtMs:now+60000,roles:Object.fromEntries(['A','B'].map((r,i)=>[r,{connectionSha256,conversationSha256:h(i?'e':'f'),targetSha256:h(i?'1':'2'),generation:1,publicKeySpki:keys[r].publicKey.export({format:'der',type:'spki'}).toString('base64url')}]))}};
 const receipt={schema:'CAI_ACT_RECEIPT@1-CANDIDATE',runId,sourceSha,headSha:h('e',40),workstream:'A',provenanceDigest:h('f'),durationSeconds:60,ciRuns:2,ciSuccess:1,testPassed:4,testFailed:0,repairs:1,runnerSeconds:42,costMinor:100,benefitMinor:150,currency:'EUR',metrics:{}};
 const records=new Map(),claims=new Set();let serial=0,writes=0;
 const host={readTrustedState:async()=>structuredClone(state),proveRole:async c=>({role:'A',signature:sign(null,roleBindingSigningBytes(c,'A',state.manifest.roles.A),keys.A.privateKey).toString('base64url')}),claimRequest:async s=>{if(claims.has(s.requestId))return 'REPLAY';claims.add(s.requestId);return 'CLAIMED';},authorize:async s=>async (scope,input)=>{
   assert.equal(scope.tenantSha256,tenantSha256);assert.ok(Date.now()<scope.deadlineMs);
   const k=scope.tenantSha256+scope.runId;
   if(s.operation==='RECEIPT_VERIFY')return {tenantSha256,runId:input.runId,receiptDigest:payloadDigest(input),sourceSha:input.sourceSha,headSha:input.headSha,provenanceDigest:input.provenanceDigest};
   if(s.operation===ingest){const old=records.get(k);if(old&&payloadDigest(old)!==input.receiptDigest)throw Error('CONFLICT');if(!old){records.set(k,structuredClone(input.receipt));writes++;}return {status:old?'DUPLICATE':'INSERTED',tenantSha256,runId:scope.runId,receiptDigest:input.receiptDigest};}
   return {tenantSha256,receipt:structuredClone(records.get(k))};
 }};
 const make=(flag=true)=>createPrivateHostAdapter({enabled:true,receiptIntelligenceEnabled:flag,sourceSha,tenantSha256,storageId:'synthetic-eddy',host});
 const call=(tool=ingest,delta={},flag=true)=>make(flag).invoke(tool,Buffer.from(JSON.stringify({tool,tenantSha256,sourceSha,role:'A',generation:1,requestId:(++serial).toString(16).padStart(64,'0'),expiresAtMs:Date.now()+10000,runId,...(tool===ingest?{receipt}:{}),...delta})));
 return {host,receipt,call,make,writes:()=>writes};
}
test('RI01 valid receipt and correlated readback',async()=>{const f=fixture();assert.equal((await f.call()).status,'INSERTED');assert.equal(f.writes(),1);});
test('RI02 unknown schema rejected',async()=>{const f=fixture();f.receipt.schema='other';assert.equal((await f.call()).status,'DENIED');});
test('RI03 free text and secret field rejected',async()=>{const f=fixture();f.receipt.rawPrompt='synthetic';assert.equal((await f.call()).status,'DENIED');assert.equal(f.writes(),0);});
test('RI04 identical run deduplicated',async()=>{const f=fixture();await f.call();assert.equal((await f.call()).status,'DUPLICATE');assert.equal(f.writes(),1);});
test('RI05 conflicting run held without overwrite',async()=>{const f=fixture();await f.call();f.receipt.repairs=2;assert.equal((await f.call()).status,'HOLD');assert.equal(f.writes(),1);});
test('RI06 foreign tenant rejected',async()=>{const f=fixture();assert.equal((await f.call(ingest,{tenantSha256:h('9')})).status,'DENIED');});
test('RI07 independent SHA mismatch rejected',async()=>{const f=fixture(),auth=f.host.authorize;f.host.authorize=async s=>s.operation==='RECEIPT_VERIFY'?async(_,v)=>({tenantSha256,runId,receiptDigest:payloadDigest(v),sourceSha,headSha:h('9',40),provenanceDigest:v.provenanceDigest}):auth(s);assert.equal((await f.call()).status,'DENIED');assert.equal(f.writes(),0);});
test('RI08 tool authorization required',async()=>{const f=fixture();f.host.authorize=async()=>false;assert.equal((await f.call()).status,'DENIED');});
test('RI09 expired request rejected',async()=>{const f=fixture();assert.equal((await f.call(ingest,{expiresAtMs:Date.now()-1})).status,'DENIED');});
test('RI10 zero and null distinct',async()=>{const f=fixture();f.receipt.repairs=0;f.receipt.durationSeconds=null;await f.call();const x=await f.call(metrics);assert.equal(x.metrics.repairs,0);assert.equal(x.metrics.durationSeconds,null);});
test('RI11 missing economic evidence yields null ROI',async()=>{const f=fixture();f.receipt.benefitMinor=null;await f.call();assert.equal((await f.call(metrics)).metrics.roi,null);});
test('RI12 walltime is not billing',async()=>{const f=fixture();await f.call();const x=await f.call(metrics);assert.equal(x.metrics.observedRunnerSeconds,42);assert.equal(x.metrics.billedRunnerSeconds,null);});
test('RI13 concurrent fixture claims dedupe atomically',async()=>{const f=fixture();const x=await Promise.all([f.call(),f.call()]);assert.deepEqual(x.map(v=>v.status).sort(),['DUPLICATE','INSERTED']);assert.equal(f.writes(),1);});
test('RI14 default-off and no public capability',async()=>{const f=fixture();assert.ok(!f.make(false).capabilities.includes(ingest));assert.equal((await f.call(ingest,{},false)).status,'DENIED');assert.equal((await f.call('cai_act_plan_integration')).status,'DENIED');});
test('RI15 prompt optimization advisory only',async()=>{const f=fixture();await f.call();const x=await f.call(prompt);assert.ok(x.candidates.includes('REVIEW_REPAIR_CAUSES'));assert.equal(x.activationAllowed,false);assert.equal(x.authorityGranted,false);});
test('RI16 no telemetry or production eligibility',async()=>{const f=fixture();const x=await f.call();assert.equal(x.telemetryEnabled,false);assert.equal(x.productionEligible,false);assert.equal(x.providerAtomicity,'NOT_PROVEN');});
