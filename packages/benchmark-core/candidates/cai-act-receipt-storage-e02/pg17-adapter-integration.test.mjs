import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {createPg17Pool,initializePg17Fixture,encodeParameter,bindCommand,verifyContainer} from './pg17-pool-fixture.mjs';
import {createSeparatedRunners,createPgTransactionRunnerV2,TX_IDENTITY_SQL} from './transaction-runner-v2.mjs';
import {AUTH_SQL,createFixtureAuthorityAuthorizer,createFixtureRevoker} from './pg17-authority-fixture.mjs';
import {createBoundReceiptStorageCandidate,validateReceipt,payloadDigest} from './receipt-storage-composition.mjs';
import {SQL} from './packages/benchmark-core/cai-act-receipt-storage.mjs';
import {validateReceipt as originalValidator,executeReceiptTool} from '../../cai-act-receipt-intelligence.mjs';
import {payloadDigest as originalDigest} from '../../../../scripts/analytics/workstream-e/handoff.mjs';

// Pins were read from PR1300 source HEAD, not generated from the candidate.
const originals=Object.freeze({
 'packages/benchmark-core/cai-act-receipt-intelligence.mjs':'94b3f5a7d87dbaaedc7f8b0c3af461f1a75a0ae1',
 'scripts/analytics/workstream-e/handoff.mjs':'b7a9a07b1c33762cb42e441349fcce8b54b5e1f6',
 'scripts/analytics/workstream-e/receipt-normalization.mjs':'eb339393a2ff80d9c15dabf64c7a861558aea2d6',
 'packages/benchmark-core/chat-portfolio.mjs':'d71c37aefbcde85ea6288aafade90f1213f36c64',
 'packages/benchmark-core/portfolio-dashboard.mjs':'af6f00a9cfb94abb329e2be486ad491896dfe906',
 'packages/benchmark-core/candidates/cai-act-receipt-storage-e02/packages/benchmark-core/cai-act-receipt-storage.mjs':'2676667b8a26cae2ea57a3b3cd7cfaeeaaf85ce7'
});
const repoRoot=new URL('../../../../',import.meta.url);
const gitBlob=bytes=>createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
function checkOriginals(){for(const [path,sha] of Object.entries(originals))assert.equal(gitBlob(readFileSync(new URL(path,repoRoot))),sha,path);}
const A=Object.freeze({tenantSha256:'a'.repeat(64),operatorPinSha256:'2'.repeat(64),role:'A',lockKey:1});
const B=Object.freeze({tenantSha256:'b'.repeat(64),operatorPinSha256:'3'.repeat(64),role:'B',lockKey:2});
const sourceSha=process.env.CAI_PG17_HEAD??'3e7ae98af8f7de3e8006e62fc6183692430c82e2';
const ingest='cai_act_ingest_receipt',metrics='cai_act_get_efficiency_metrics';
const storageId='isolated-e06-fixture';
const numberHex=(n,width)=>n.toString(16).padStart(width,'0');
function receipt(n,b=A){return Object.freeze({schema:'CAI_ACT_RECEIPT@1-CANDIDATE',runId:numberHex(n,32),sourceSha,headSha:'d'.repeat(40),workstream:b.role,provenanceDigest:'e'.repeat(64),durationSeconds:1,ciRuns:1,ciSuccess:1,testPassed:3,testFailed:0,repairs:0,runnerSeconds:1,costMinor:null,benefitMinor:null,currency:'EUR',metrics:Object.freeze({sourceIntegrity:null})});}
function scope(r,n,b=A,patch={}){return Object.freeze({repository:'SvenKulessa/Capital-AI',contextId:'CAI-ORCH-20261213-7F42A1',tenantSha256:b.tenantSha256,sourceSha,storageId,tool:ingest,operation:'CLAIM',runId:r.runId,requestId:numberHex(n,64),requestSha256:payloadDigest([b.tenantSha256,n,r.runId]),operatorPinSha256:b.operatorPinSha256,role:b.role,generation:1,deadlineMs:Date.now()+25000,receipt:r,...patch});}
const claimParams=s=>[s.tenantSha256,s.requestId,s.requestSha256,s.operatorPinSha256,s.sourceSha,s.runId,s.role,s.generation,s.tool,s.deadlineMs];
// Synthetic independent original store: expected evidence is precomputed from
// a fixture record, never reconstructed from the caller's receipt or scope.
function evidenceReader(b,records){
 const index=new Map(records.map(r=>[r.runId,Object.freeze({tenantSha256:b.tenantSha256,runId:r.runId,receiptDigest:payloadDigest(r),sourceSha:r.sourceSha,headSha:r.headSha,provenanceDigest:r.provenanceDigest})]));
 return async(s,input)=>{const expected=index.get(s.runId);return expected&&s.tenantSha256===b.tenantSha256&&payloadDigest(input)===expected.receiptDigest?{...expected}:null;};
}
const native=process.env.CAI_PG17_REQUIRE_NATIVE==='1';
if(native&&process.env.CAI_PG17_MODE!=='DISPOSABLE_CI_ONLY')throw Error('NATIVE_MODE_REQUIRED');

// Local contract checks: no Docker/DB is contacted by these tests.
test('offline source integrity: six exact original Git blobs',checkOriginals);
test('offline CI isolation guard denies non-CI and malformed identity',()=>{
 assert.throws(()=>verifyContainer({}),/CI_ONLY/);
 assert.throws(()=>verifyContainer({GITHUB_ACTIONS:'true',CAI_PG17_MODE:'DISPOSABLE_CI_ONLY',CAI_PG17_CONTAINER_ID:'x'}),/CI_ONLY/);
});
const hostile="ä😀 x'); DROP TABLE t; --\\! `echo nope` :VAR $1\n\r\t";
test('AP03 offline bind framing is lossless UTF-8 and command-safe',()=>{
 const encoded=encodeParameter(hostile);
 assert.match(encoded,/^'(?:\\[0-3][0-7]{2})*'$/);
 assert.equal(Buffer.from([...encoded.matchAll(/\\([0-7]{3})/g)].map(m=>parseInt(m[1],8))).toString('utf8'),hostile);
 assert.equal(bindCommand('SELECT $1::text AS value',[hostile]),'SELECT $1::text AS value\n\\bind '+encoded+'\n\\g');
 assert.ok(!encoded.includes('DROP')&&!encoded.includes('echo'));
 assert.equal(encodeParameter(''),"''");
 for(const value of [null,{},'\0','\ud800','a'.repeat(8193),Number.MAX_SAFE_INTEGER+1])assert.throws(()=>encodeParameter(value),/INVALID_PARAMETER/);
 assert.throws(()=>bindCommand('SELECT $2',[1]),/PARAMETER_COUNT/);
 assert.throws(()=>bindCommand('SELECT $1',[]),/PARAMETER_COUNT/);
 assert.throws(()=>bindCommand('SELECT 1; SELECT 2',[]),/UNSAFE_SQL/);
});
test('AP09 offline authority lock order, immutable trusted binding and stale denial',async()=>{
 const b={...A};const auth=createFixtureAuthorityAuthorizer(b);b.lockKey=2;b.role='B';
 const calls=[];let current={generation:'1',active:'t'};
 const tx={query:async(sql,params)=>{calls.push([sql,params]);return {rows:sql===AUTH_SQL.read?[current]:[]};}};
 const s={...A,generation:1};assert.equal(await auth(tx,s),true);
 assert.deepEqual(calls,[[AUTH_SQL.shared,[1]],[AUTH_SQL.read,[A.tenantSha256,A.operatorPinSha256,'A']]]);
 calls.length=0;assert.equal(await auth(tx,{...s,tenantSha256:B.tenantSha256}),false);assert.equal(calls.length,0);
 current={generation:'2',active:'f'};assert.equal(await auth(tx,s),false);
 current={generation:'2',active:'t'};assert.equal(await auth(tx,s),false);
 assert.throws(()=>createFixtureAuthorityAuthorizer({...A,lockKey:2}),/BINDING_DENIED/);
});
test('AP09 offline revoker uses same stable key exclusively before update',async()=>{
 const calls=[];const tx={query:async(sql,params)=>{calls.push([sql,params]);return {rows:sql===AUTH_SQL.revoke?[{generation:'2'}]:[]};}};
 assert.equal(await createFixtureRevoker(A)(tx),'2');
 assert.deepEqual(calls,[[AUTH_SQL.exclusive,[1]],[AUTH_SQL.revoke,[A.tenantSha256,A.operatorPinSha256,'A']]]);
});
test('AP11 offline original validator and EDDY digest are actual imported functions',()=>{
 checkOriginals();assert.equal(validateReceipt,originalValidator);assert.equal(payloadDigest,originalDigest);
 const r=receipt(6101),s=scope(r,6101);const result=validateReceipt(r,s);
 assert.equal(result.receiptDigest,payloadDigest(r));assert.equal(result.portfolio.productionEligible,false);
 assert.equal(payloadDigest(Object.fromEntries(Object.entries(r).reverse())),result.receiptDigest);
 assert.throws(()=>validateReceipt({...r,extra:1},s),/RECEIPT_DENIED/);
 assert.throws(()=>validateReceipt({...r,ciSuccess:2},s),/RECEIPT_DENIED/);
 assert.throws(()=>validateReceipt({...r,metrics:{unexpected:1}},s));
 assert.equal(result.portfolio.coverage.caids,0);
});
test('AP11 offline composition cannot override original validation, disabled by default',async()=>{
 assert.equal(createBoundReceiptStorageCandidate().enabled,false);
 let connects=0;const pool=()=>({connect:async()=>{connects++;throw Error('not a database');}});
 const r=receipt(6102),s=scope(r,6102,A,{receipt:{...r,extra:1}});
 const storage=createBoundReceiptStorageCandidate({enabled:true,tenantSha256:A.tenantSha256,sourceSha,storageId,writerPool:pool(),readerPool:pool(),poolOptions:{writerUser:'writer',readerUser:'reader'},authorizeInTransaction:async()=>false,verifyOriginalEvidence:async()=>null,validateReceipt:()=>({receiptDigest:payloadDigest(s.receipt)}),payloadDigest:()=> 'f'.repeat(64)});
 await assert.rejects(storage.claimRequest(s),/RECEIPT_DENIED/);assert.equal(connects,0);
 const good=scope(r,6103);await assert.rejects(storage.claimRequest(good),/RECEIPT_STORAGE_DENIED/);assert.equal(connects,1);
});
test('AP12 offline independent evidence reader rejects substituted bytes and tenant',async()=>{
 const r=receipt(6104),s=scope(r,6104),reader=evidenceReader(A,[r]);
 assert.equal((await reader(s,r)).receiptDigest,originalDigest(r));
 assert.equal(await reader(s,{...r,durationSeconds:2}),null);
 assert.equal(await reader({...s,tenantSha256:B.tenantSha256},r),null);
});

// Native AP01–AP12 use the original adapter, real persistent psql sessions,
// original validator and EDDY. Fault injection is explicit where necessary.
const ECHO="SELECT pg_catalog.encode(pg_catalog.convert_to($1::text,'UTF8'),'hex') AS value";
const ECHO_INT='SELECT $1::bigint AS value';
const COUNT_CLAIMS='SELECT count(*) AS n FROM private.cai_act_receipt_claims WHERE tenant_sha256=$1 AND request_id=$2';
const COUNT_RECEIPTS='SELECT count(*) AS n FROM private.cai_act_receipts WHERE tenant_sha256=$1 AND run_id=$2';
const WAIT_BLOCKED="SELECT count(*) AS n FROM pg_catalog.pg_stat_activity WHERE application_name LIKE 'cai_js_e06_%' AND wait_event_type='Lock' AND cardinality(pg_catalog.pg_blocking_pids(pid))>0";
const OTHER_SESSIONS="SELECT count(*) AS n FROM pg_catalog.pg_stat_activity WHERE application_name LIKE 'cai_js_e06_%' AND pid<>pg_catalog.pg_backend_pid()";
const REACTIVATE='UPDATE private.cai_e06_fixture_authority SET active=true,generation=generation+1 WHERE tenant_sha256=$1 AND operator_pin_sha256=$2 AND role=$3 RETURNING generation';
const ACL="SELECT pg_catalog.has_table_privilege('cai_reader_a','private.cai_act_receipt_claims','INSERT') AS claim_insert, pg_catalog.has_table_privilege('cai_reader_a','private.cai_act_receipts','INSERT') AS receipt_insert";
const statements=[...Object.values(SQL),AUTH_SQL.shared,AUTH_SQL.read,ECHO,ECHO_INT];
const allPools=[];let wa,ra,wb,rb,admin,pairA,pairB,adminTx;
function makePool(role,max=2){const p=createPg17Pool({role,max,statements:role==='postgres'?[...statements,AUTH_SQL.exclusive,AUTH_SQL.revoke,COUNT_CLAIMS,COUNT_RECEIPTS,WAIT_BLOCKED,OTHER_SESSIONS,REACTIVATE,ACL]:statements,adminFixture:role==='postgres'});allPools.push(p);return p;}
before(()=>{if(!native)return;checkOriginals();initializePg17Fixture();wa=makePool('cai_writer_a');ra=makePool('cai_reader_a');wb=makePool('cai_writer_b');rb=makePool('cai_reader_b');admin=makePool('postgres',4);pairA=createSeparatedRunners(wa,ra,{writerUser:'cai_writer_a',readerUser:'cai_reader_a'});pairB=createSeparatedRunners(wb,rb,{writerUser:'cai_writer_b',readerUser:'cai_reader_b'});adminTx=createPgTransactionRunnerV2(admin,{expectedUser:'postgres'});});
after(async()=>{await Promise.all(allPools.map(p=>p.close()));});
function makeStorage(b,records=[],writerPool=b===A?wa:wb,readerPool=b===A?ra:rb){const suffix=b===A?'a':'b';return createBoundReceiptStorageCandidate({enabled:true,tenantSha256:b.tenantSha256,sourceSha,storageId,writerPool,readerPool,poolOptions:{writerUser:'cai_writer_'+suffix,readerUser:'cai_reader_'+suffix},authorizeInTransaction:createFixtureAuthorityAuthorizer(b),verifyOriginalEvidence:evidenceReader(b,records)});}
function decorate(pool,{beforeQuery,afterQuery,afterRelease}={}){return {async connect(){const c=await pool.connect();return {async query(sql,params=[]){await beforeQuery?.(sql,params);const r=await c.query(sql,params);await afterQuery?.(sql,r);return r;},async release(broken){await c.release(broken);await afterRelease?.(broken);}};}};}
async function adminQuery(sql,params=[]){const c=await admin.connect();try{return await c.query(sql,params);}finally{await c.release();}}
const count=async(sql,params)=>Number((await adminQuery(sql,params)).rows[0].n);
const claimCount=s=>count(COUNT_CLAIMS,[s.tenantSha256,s.requestId]);
const receiptCount=s=>count(COUNT_RECEIPTS,[s.tenantSha256,s.runId]);
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}
async function within(p,ms){let timer;try{return await Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('FIXTURE_BARRIER_TIMEOUT')),ms);})]);}finally{clearTimeout(timer);}}
function observed(p){p.catch(()=>{});return p;}
async function observeBlocked(){const c=await admin.connect();try{const end=Date.now()+1100;do{if(Number((await c.query(WAIT_BLOCKED)).rows[0].n)>0)return;await delay(20);}while(Date.now()<end);throw Error('LOCK_WAIT_NOT_OBSERVED');}finally{await c.release();}}
async function call(storage,base,operation,input){const s=Object.freeze({...base,operation});const fn=await storage.authorize(s);assert.equal(typeof fn,'function');return fn(s,input);}
const ap=(id,name,fn)=>test(`${id} native ${name}`,{skip:!native,timeout:60000},fn);
ap('AP01','checkout failure is sanitized and cannot persist',async()=>{
 const r=receipt(6201),s=scope(r,6201);let calls=0;
 const storage=makeStorage(A,[r],{connect:async()=>{calls++;throw Error('synthetic sensitive provider detail');}});
 await assert.rejects(storage.claimRequest(s),{message:'RECEIPT_STORAGE_DENIED'});assert.equal(calls,1);assert.equal(await claimCount(s),0);
});
ap('AP02','distinct backend sessions, actual role and transaction mode',async()=>{
 const pids=await Promise.all([pairA.writeTransaction(async c=>{const x=await c.query('SELECT pg_backend_pid() AS pid');assert.deepEqual(await c.query('SELECT pg_backend_pid() AS pid'),x);assert.equal((await c.query(TX_IDENTITY_SQL)).rows[0].read_only,'off');return x.rows[0].pid;}),pairA.readTransaction(async c=>{const x=await c.query('SELECT pg_backend_pid() AS pid');assert.deepEqual(await c.query('SELECT pg_backend_pid() AS pid'),x);assert.equal((await c.query(TX_IDENTITY_SQL)).rows[0].read_only,'on');return x.rows[0].pid;})]);
 assert.match(pids[0],/^\d+$/);assert.match(pids[1],/^\d+$/);assert.notEqual(pids[0],pids[1]);
});
ap('AP03','real extended-protocol parameters and SQL allowlist',async()=>{
 await pairA.readTransaction(async c=>{assert.equal((await c.query(ECHO,[hostile])).rows[0].value,Buffer.from(hostile).toString('hex'));assert.equal((await c.query(ECHO,[''])).rows[0].value,'');assert.equal((await c.query(ECHO_INT,[9007199254740991])).rows[0].value,'9007199254740991');await assert.rejects(c.query('DROP TABLE private.cai_act_receipts'),/SQL_NOT_ALLOWLISTED/);});
});
ap('AP04','parallel original claims have exactly one winner',async()=>{
 const r=receipt(6204),s=scope(r,6204),entered=deferred(),resume=deferred();let paused=false;
 const first=makeStorage(A,[r],decorate(wa,{afterQuery:async sql=>{if(sql===SQL.claim&&!paused){paused=true;entered.resolve();await resume.promise;}}}));
 const a=observed(first.claimRequest(s));let b;
 try{await within(entered.promise,5000);b=observed(makeStorage(A,[r]).claimRequest(s));await observeBlocked();}finally{resume.resolve();}
 assert.deepEqual((await Promise.all([a,b])).sort(),['CLAIMED','DENIED']);assert.equal(await claimCount(s),1);
});
ap('AP05','post-insert failure rolls back actual receipt',async()=>{
 const r=receipt(6205),s=scope(r,6205);const normal=makeStorage(A,[r]);assert.equal(await normal.claimRequest(s),'CLAIMED');
 let injected=0;const failing=makeStorage(A,[r],decorate(wa,{afterQuery:async sql=>{if(sql===SQL.insert){injected++;throw Error('FIXTURE_POST_INSERT_FAILURE');}}}));
 await assert.rejects(call(failing,s,ingest,{receipt:r,receiptDigest:payloadDigest(r)}),/RECEIPT_STORAGE_DENIED/);assert.equal(injected,1);assert.equal(await receiptCount(s),0);assert.equal(await claimCount(s),1);
});
ap('AP06','commit uncertainty distinguishes persisted and rolled-back outcomes by readback',async()=>{
 const r=receipt(6206),s=scope(r,6206);let commits=0;
 const lost=makeStorage(A,[r],decorate(wa,{afterQuery:async sql=>{if(sql==='COMMIT'){commits++;throw Error('FIXTURE_LOST_COMMIT_ACK');}}}));
 await assert.rejects(lost.claimRequest(s),/COMMIT_UNCERTAIN/);assert.equal(commits,1);assert.equal(await claimCount(s),1);
 const q=receipt(6266),t=scope(q,6266);let attempts=0;
 const unsent=makeStorage(A,[q],decorate(wa,{beforeQuery:async sql=>{if(sql==='COMMIT'){attempts++;throw Error('FIXTURE_COMMIT_NOT_SENT');}}}));
 await assert.rejects(unsent.claimRequest(t),/COMMIT_UNCERTAIN/);assert.equal(attempts,1);assert.equal(await claimCount(t),0);
});
ap('AP07','bounded pool capacity and late-checkout discard',async()=>{
 const p=makePool('cai_writer_a',1),c=await p.connect();
 try{assert.equal(p.active,1);await assert.rejects(createPgTransactionRunnerV2(p,{expectedUser:'cai_writer_a'})(async()=>assert.fail()),/DENIED/);assert.equal(p.active,1);}finally{await c.release();}
 const released=deferred();const late={connect:async()=>{await delay(40);const client=await p.connect();return {query:(...args)=>client.query(...args),release:async broken=>{assert.equal(broken,true);await client.release();released.resolve();}};}};
 await assert.rejects(createPgTransactionRunnerV2(late,{expectedUser:'cai_writer_a',checkoutMs:5})(async()=>assert.fail()),/DENIED/);await within(released.promise,6000);assert.equal(p.active,0);await p.close();
});
ap('AP08','reader read-only, narrow ACL and tenant isolation',async()=>{
 const r=receipt(6208),s=scope(r,6208);assert.equal(await makeStorage(A,[r]).claimRequest(s),'CLAIMED');
 await pairB.readTransaction(async c=>assert.equal((await c.query(SQL.claimRead,claimParams(s))).rows.length,0));
 const bad=scope(r,6288);await assert.rejects(pairB.writeTransaction(c=>c.query(SQL.claim,claimParams(bad))),/DENIED/);
 const readOnlyWriter=createPgTransactionRunnerV2(wa,{expectedUser:'cai_writer_a',readOnly:true});
 await assert.rejects(readOnlyWriter(c=>c.query(SQL.claim,claimParams(bad))),/DENIED/);
 await assert.rejects(pairA.readTransaction(c=>c.query(SQL.claim,claimParams(bad))),/DENIED/);
 assert.equal(await claimCount(bad),0);assert.deepEqual((await adminQuery(ACL)).rows,[{claim_insert:'f',receipt_insert:'f'}]);
});
ap('AP09','read-only shared authority lock and exclusive revoke serialize both orders',async()=>{
 const auth=createFixtureAuthorityAuthorizer(B),revoke=createFixtureRevoker(B),s={...B,generation:1};
 const entered=deferred(),release=deferred();
 const reader=observed(pairB.readTransaction(async tx=>{assert.equal(await auth(tx,s),true);entered.resolve();await release.promise;assert.equal(await auth(tx,s),true);}));let revocation;
 try{await within(entered.promise,5000);revocation=observed(adminTx(revoke));await observeBlocked();}finally{release.resolve();}
 await reader;assert.equal(String(await revocation),'2');assert.equal(await pairB.readTransaction(tx=>auth(tx,s)),false);
 // Re-enable only the disposable fixture, under the same exclusive lock.
 await adminTx(async tx=>{await tx.query(AUTH_SQL.exclusive,[2]);assert.equal((await tx.query(REACTIVATE,[B.tenantSha256,B.operatorPinSha256,B.role])).rows[0].generation,'3');});
 const held=deferred(),commit=deferred();
 const revoker=observed(adminTx(async tx=>{assert.equal(String(await revoke(tx)),'4');held.resolve();await commit.promise;}));let stale;
 try{await within(held.promise,5000);stale=observed(pairB.readTransaction(tx=>auth(tx,{...s,generation:3})));await observeBlocked();}finally{commit.resolve();}
 await revoker;assert.equal(await stale,false);
 const r=receipt(6209,B),request=scope(r,6209,B,{generation:3});await assert.rejects(makeStorage(B,[r]).claimRequest(request),/DENIED/);assert.equal(await claimCount(request),0);
});
ap('AP10','cleanup, release-failure quarantine and no lingering backends',async()=>{
 let cleanupFailures=0;const run=createPgTransactionRunnerV2(decorate(wa,{afterRelease:async()=>{throw Error('FIXTURE_RELEASE_ACK_LOST');}}),{expectedUser:'cai_writer_a',onCleanupFailure:()=>cleanupFailures++});
 assert.equal(await run(async c=>{assert.equal((await c.query(TX_IDENTITY_SQL)).rows[0].role,'cai_writer_a');return 7;}),7);assert.equal(cleanupFailures,1);await assert.rejects(run(async()=>assert.fail()),/DENIED/);
 for(const p of allPools)assert.equal(p.active,0);
 const end=Date.now()+5000;let n;do{n=Number((await adminQuery(OTHER_SESSIONS)).rows[0].n);if(n===0)break;await delay(50);}while(Date.now()<end);assert.equal(n,0);
});
ap('AP11','original validation rejects malformed receipts before DB and accepts valid digest',async()=>{
 const r=receipt(6211),s=scope(r,6211),storage=makeStorage(A,[r]);
 await assert.rejects(storage.claimRequest({...s,receipt:{...r,ciSuccess:2}}),/RECEIPT_DENIED/);assert.equal(await claimCount(s),0);
 assert.equal(originalValidator(r,s).receiptDigest,originalDigest(r));assert.equal(await storage.claimRequest(s),'CLAIMED');assert.equal(await claimCount(s),1);
});
ap('AP12','original tool execution, independent DB readback, dedup and EDDY projection',async()=>{
 const r=receipt(6212),s=scope(r,6212),storage=makeStorage(A,[r]);assert.equal(await storage.claimRequest(s),'CLAIMED');let dispatch=0;
 const run=base=>executeReceiptTool(base.tool,base,(operation,input)=>call(storage,base,operation,input),()=>dispatch++);
 const result=await run(s);assert.equal(result.status,'INSERTED');assert.equal(result.receiptDigest,originalDigest(r));assert.equal(result.productionEligible,false);assert.equal(dispatch,1);
 const readback=await call(storage,s,'RECEIPT_READBACK');assert.deepEqual(readback.receipt,r);
 const {rows}=await adminQuery(SQL.read,[s.tenantSha256,s.runId]);assert.equal(rows.length,1);assert.equal(createHash('sha256').update(rows[0].receipt_json).digest('hex'),result.receiptDigest);
 assert.equal(await storage.claimRequest(s),'DENIED');
 const duplicate=scope(r,6292);assert.equal(await storage.claimRequest(duplicate),'CLAIMED');assert.equal((await run(duplicate)).status,'DUPLICATE');assert.equal(await receiptCount(s),1);
 const readScope=scope(r,6293,A,{tool:metrics});assert.equal(await storage.claimRequest(readScope),'CLAIMED');const projection=await run(readScope);assert.equal(projection.status,'REVIEW_REQUIRED');assert.equal(projection.metrics.roi,null);assert.equal(projection.portfolio.productionEligible,false);
 const changed={...r,durationSeconds:2},conflict=scope(changed,6294);assert.equal(await storage.claimRequest(conflict),'CLAIMED');await assert.rejects(run(conflict));assert.equal(await receiptCount(s),1);assert.equal((await adminQuery(SQL.read,[s.tenantSha256,s.runId])).rows[0].receipt_sha256,result.receiptDigest);
});
