// Offline integration: real original adapter/Ed25519/validator/transaction runner;
// synthetic provider and transactional pool fixture, not native PG or production evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createTrustedReceiptHostCandidate} from './trusted-receipt-host-composition.mjs';
import {roleBindingSigningBytes} from '../../../../shared/cai-act-role-binding.mjs';
import {payloadDigest} from './receipt-storage-composition.mjs';
import {SQL} from './packages/benchmark-core/cai-act-receipt-storage.mjs';
import {TX_IDENTITY_SQL,TX_SETTINGS} from './transaction-runner-v2.mjs';
const h=(s,n=64)=>s.repeat(n),hash=v=>createHash('sha256').update(v).digest('hex');
const ingest='cai_act_ingest_receipt',metrics='cai_act_get_efficiency_metrics';
const sourceSha=h('c',40),tenantSha256=h('a'),storageId='e13-offline';
function fixture({signal,maxReadMs=1000,role='A'}={}){
 const keys=Object.fromEntries(['A','B','E'].map(r=>[r,generateKeyPairSync('ed25519')]));
 const pins=Object.fromEntries(['A','B','E'].map((r,i)=>[r,{connectionSha256:h('1'),conversationSha256:h(String(i+2)),targetSha256:h(String(i+5)),generation:1,publicKeySpki:keys[r].publicKey.export({format:'der',type:'spki'}).toString('base64url')}]));
 const pin=pins[role],operatorPinSha256=hash(JSON.stringify([pin.connectionSha256,pin.conversationSha256,pin.targetSha256,pin.publicKeySpki,pin.generation]));
 const binding={repository:'SvenKulessa/Capital-AI',repositoryId:1293009324,contextId:'CAI-ORCH-20261213-7F42A1',tenantSha256,sourceSha,storageId,operatorPinSha256,role,hostIdentitySha256:h('d')};
 const now=Date.now(),state={oauth:{connectionSha256:h('1'),expiresAtMs:now+60000},manifest:{schema:'CAI_ACT_HOST_ROLE_BINDINGS@2',repository:binding.repository,contextId:binding.contextId,sourceSha,tenantSha256,issuedAtMs:now,expiresAtMs:now+60000,roles:pins}};
 const receipt={schema:'CAI_ACT_RECEIPT@1-CANDIDATE',runId:h('e',32),sourceSha,headSha:h('f',40),workstream:'A',provenanceDigest:h('9'),durationSeconds:1,ciRuns:1,ciSuccess:1,testPassed:3,testFailed:0,repairs:0,runnerSeconds:1,costMinor:null,benefitMinor:null,currency:'EUR',metrics:{sourceIntegrity:null}};
 const evidence={tenantSha256,runId:receipt.runId,receiptDigest:payloadDigest(receipt),sourceSha,headSha:receipt.headSha,provenanceDigest:receipt.provenanceDigest};
 const flags={active:true,badSignature:false,identityDrift:false,substitute:false,revocationAfterClaim:false,stallProof:false,stallAuthority:false,lockDenied:false};
 const claims=new Map(),receipts=new Map(),approved=new Map(),locked=new WeakSet();
 let tail=Promise.resolve(),checkouts=0,signs=0,reads=0;
 function pool(user,readOnly){return {async connect(){
  checkouts++;let unlock;const prev=tail;tail=new Promise(r=>unlock=r);await prev;
  const c=new Map(claims),r=new Map(receipts);let closed=false;
  return {async query(sql,p=[]){
   if(sql.startsWith('BEGIN '))return {command:'BEGIN'};
   if(TX_SETTINGS.includes(sql))return {command:'SET'};
   if(sql===TX_IDENTITY_SQL)return {rows:[{role:user,session_role:user,read_only:readOnly?'on':'off',isolation:'read committed'}]};
   if(sql==='ROLLBACK')return {command:'ROLLBACK'};
   if(sql==='COMMIT'){if(!readOnly){const grew=c.size>claims.size;claims.clear();for(const x of c)claims.set(...x);receipts.clear();for(const x of r)receipts.set(...x);if(grew&&flags.revocationAfterClaim)flags.active=false;}return {command:'COMMIT'};}
   if(sql===SQL.clock)return {rows:[{now_ms:Date.now()}]};
   const key=p[0]+':'+p[1];
   if(sql===SQL.claim){assert.equal(readOnly,false);if(c.has(key))return {rows:[]};c.set(key,p);return {rows:[{request_id:p[1]}]};}
   if(sql===SQL.claimRead){const row=c.get(key);return {rows:row&&p.slice(0,9).every((v,i)=>v===row[i])&&row[9]>=p[9]&&row[9]>Date.now()?[{request_id:p[1]}]:[]};}
   if(sql===SQL.insert){assert.equal(readOnly,false);if(r.has(key))return {rows:[]};r.set(key,{tenant_sha256:p[0],run_id:p[1],receipt_sha256:p[2],source_sha:p[3],head_sha:p[4],provenance_sha256:p[5],workstream:p[6],receipt_json:p[7]});return {rows:[{receipt_sha256:p[2]}]};}
   if(sql===SQL.read)return {rows:r.has(key)?[r.get(key)]:[]};
   throw Error('UNEXPECTED_FIXTURE_SQL');
  },release(){if(!closed){closed=true;unlock();}}};
 }}}
 const provider={
  async readHostIdentity(){return flags.identityDrift?{...binding,tenantSha256:h('b')}:{...binding};},
  async acquireAuthorityLock(tx,b){assert.deepEqual(b,binding);if(flags.lockDenied)return false;locked.add(tx);return true;},
  async readAuthority(tx,s,{signal:abort}){assert.ok(locked.has(tx));reads++;if(flags.stallAuthority)await new Promise(resolve=>{if(abort.aborted)resolve();else abort.addEventListener('abort',resolve,{once:true});});const expected=approved.get(s.requestSha256);if(!expected||!flags.active||!Object.entries(expected).every(([k,v])=>s[k]===v)||s.deadlineMs>expectedDeadline.get(s.requestSha256))return null;return {...s,repositoryId:binding.repositoryId,hostIdentitySha256:binding.hostIdentitySha256,active:true,expiresAtMs:state.manifest.expiresAtMs};}
 };
 const expectedDeadline=new Map();
 function request(n=1,patch={},tool=ingest,approve=true){
  const r={tool,tenantSha256,sourceSha,role,generation:1,requestId:n.toString(16).padStart(64,'0'),expiresAtMs:Date.now()+20000,runId:receipt.runId,...(tool===ingest?{receipt}:{}),...patch};
  const bytes=Buffer.from(JSON.stringify(r)),digest=hash(bytes);
  if(approve){approved.set(digest,{repository:binding.repository,contextId:binding.contextId,tenantSha256,sourceSha,storageId,operatorPinSha256,role,generation:1,tool,requestId:r.requestId,requestSha256:digest,runId:receipt.runId});expectedDeadline.set(digest,r.expiresAtMs);}
  return bytes;
 }
 const config={enabled:true,hostBinding:binding,provider,writerPool:pool('writer',false),readerPool:pool('reader',true),poolOptions:{writerUser:'writer',readerUser:'reader'},signal,maxReadMs,readTrustedState:async()=>structuredClone(state),proveRole:async challenge=>{signs++;if(flags.stallProof)await delay(100);return {role,signature:sign(null,roleBindingSigningBytes(challenge,role,pin),flags.badSignature?keys.B.privateKey:keys[role].privateKey).toString('base64url')};},verifyOriginalEvidence:async(s,input)=>!flags.substitute&&s.tenantSha256===tenantSha256&&payloadDigest(input)===evidence.receiptDigest?{...evidence}:null};
 const host=createTrustedReceiptHostCandidate(config);
 return {host,config,flags,state,request,receipt,claims,receipts,counts:()=>({checkouts,signs,reads}),call:(bytes,tool=ingest)=>host.invoke(tool,bytes)};
}
test('E2E01 valid Ed25519 role proof reaches original claim',async()=>{const f=fixture();assert.equal((await f.call(f.request())).status,'INSERTED');assert.ok(f.counts().signs>=2);assert.equal(f.claims.size,1);});
test('E2E02 invalid signature denies before database',async()=>{const f=fixture();f.flags.badSignature=true;assert.equal((await f.call(f.request())).status,'DENIED');assert.equal(f.counts().checkouts,0);});
test('E2E03 stale role generation denied',async()=>{const f=fixture();assert.equal((await f.call(f.request(1,{generation:2}))).status,'DENIED');assert.equal(f.counts().checkouts,0);});
test('E2E04 authorized claim and original receipt readback',async()=>{const f=fixture();const r=await f.call(f.request());assert.equal(r.status,'INSERTED');assert.equal(r.receiptDigest,payloadDigest(f.receipt));assert.equal(r.authorityGranted,false);assert.equal(r.productionEligible,false);assert.equal(f.receipts.size,1);});
test('E2E05 replay of identical request denied',async()=>{const f=fixture(),b=f.request();assert.equal((await f.call(b)).status,'INSERTED');assert.equal((await f.call(b)).status,'DENIED');assert.equal(f.claims.size,1);});
test('E2E06 parallel replay has exactly one winner in serialized fixture',async()=>{const f=fixture(),b=f.request();assert.deepEqual((await Promise.all([f.call(b),f.call(b)])).map(x=>x.status).sort(),['DENIED','INSERTED']);assert.equal(f.receipts.size,1);});
test('E2E07 revocation after claim denies dispatch',async()=>{const f=fixture();f.flags.revocationAfterClaim=true;assert.equal((await f.call(f.request())).status,'DENIED');assert.equal(f.claims.size,1);assert.equal(f.receipts.size,0);});
test('E2E08 cross tenant request denied before checkout',async()=>{const f=fixture();assert.equal((await f.call(f.request(1,{tenantSha256:h('b')}))).status,'DENIED');assert.equal(f.counts().checkouts,0);});
test('E2E09 foreign operator pin denied',async()=>{const f=fixture(),host=createTrustedReceiptHostCandidate({...f.config,hostBinding:{...f.config.hostBinding,operatorPinSha256:h('9')}});assert.equal((await host.invoke(ingest,f.request())).status,'DENIED');assert.equal(f.counts().checkouts,0);});
test('E2E10 expired deadline and delayed signer denied',async()=>{const f=fixture({maxReadMs:20});assert.equal((await f.call(f.request(1,{expiresAtMs:Date.now()-1}))).status,'DENIED');f.flags.stallProof=true;assert.equal((await f.call(f.request(2))).status,'DENIED');assert.equal(f.counts().checkouts,0);});
test('E2E11 cooperative provider cancellation denies and drains',async()=>{const c=new AbortController(),f=fixture({signal:c.signal,maxReadMs:50});f.flags.stallAuthority=true;const r=await f.call(f.request());assert.equal(r.status,'DENIED');assert.equal(f.claims.size,0);assert.ok(f.counts().reads>0);c.abort();assert.equal((await f.call(f.request(2))).status,'DENIED');});
test('E2E12 substituted original evidence denied before insert',async()=>{const f=fixture();f.flags.substitute=true;assert.equal((await f.call(f.request())).status,'DENIED');assert.equal(f.receipts.size,0);});
test('E2E13 stored receipt feeds original EDDY projection',async()=>{const f=fixture();assert.equal((await f.call(f.request())).status,'INSERTED');const r=await f.call(f.request(2,{},metrics),metrics);assert.equal(r.status,'REVIEW_REQUIRED');assert.equal(r.receiptDigest,payloadDigest(f.receipt));assert.equal(r.metrics.testPassRate,1);assert.equal(r.telemetryEnabled,false);});
test('E2E14 default deny, non-receipt tools, unapproved request and host drift',async()=>{const f=fixture();assert.deepEqual(createTrustedReceiptHostCandidate().capabilities,[]);assert.equal((await f.host.invoke('cai_act_registry_cas',Buffer.from('{}'))).status,'DENIED');assert.equal((await f.call(f.request(1,{},ingest,false))).status,'DENIED');f.flags.identityDrift=true;assert.equal((await f.call(f.request(2))).status,'DENIED');assert.equal(f.receipts.size,0);});
