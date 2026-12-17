// Local contract tests only. Fake DB serializes transactions; it does not prove
// PostgreSQL isolation, privileges, real concurrency or authoritative host locks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createReceiptStorageCandidate, createPgTransactionRunner, SQL } from './cai-act-receipt-storage.mjs';
const tenant = 'a'.repeat(64), foreign = 'b'.repeat(64), source = 'c'.repeat(40), run = 'd'.repeat(32);
const ingest = 'cai_act_ingest_receipt', read = 'cai_act_get_efficiency_metrics';
const canonical = v => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v;
const digest = v => createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const valid = (r,s) => {
  assert.equal(r.runId,s.runId); assert.equal(r.schema,'CAI_ACT_RECEIPT@1-CANDIDATE');
  // Deliberately a fixture, not the original EDDY domain validator.
  return {receiptDigest:digest(r)};
};
const receipt = (changes={}) => ({schema:'CAI_ACT_RECEIPT@1-CANDIDATE',runId:run,sourceSha:source,
  headSha:'e'.repeat(40),workstream:'A',provenanceDigest:'f'.repeat(64),durationSeconds:1,ciRuns:1,ciSuccess:1,
  testPassed:1,testFailed:0,repairs:0,runnerSeconds:1,costMinor:null,benefitMinor:null,currency:'EUR',metrics:{},...changes});
function request(id=1,changes={}) {
  return {repository:'SvenKulessa/Capital-AI',contextId:'CAI-ORCH-20261213-7F42A1',tenantSha256:tenant,sourceSha:source,
    storageId:'fixture',tool:ingest,operation:'CLAIM',runId:run,requestId:id.toString(16).padStart(64,'0'),
    requestSha256:digest({id,scope:changes}),operatorPinSha256:'1'.repeat(64),role:'A',generation:1,
    deadlineMs:Date.now()+20000,receipt:receipt(),...changes};
}
function dbFixture() {
  let state={claims:new Map(),receipts:new Map()}, queue=Promise.resolve();
  const stats={write:0,read:0,inserts:0,verifies:0,authorized:true,clockOffset:0,uncertain:false};
  const runner = kind => async fn => {
    const before=queue; let release; queue=new Promise(r=>release=r); await before;
    stats[kind]++;
    const working=structuredClone(state);
    try {
      const tx={query:async (sql,p=[])=>{
        const [t,id,hash,pin,sha,rid,role,gen,tool,deadline]=p;
        if(sql===SQL.clock)return {rows:[{now_ms:Date.now()+stats.clockOffset}]};
        if(sql===SQL.claim){
          assert.equal(kind,'write'); const key=`${t}:${id}`;
          if(working.claims.has(key)||deadline<=Date.now()+stats.clockOffset)return {rows:[]};
          working.claims.set(key,p.slice());return {rows:[{request_id:id}]};
        }
        if(sql===SQL.claimRead){
          const c=working.claims.get(`${t}:${id}`);
          return {rows:c&&c.slice(0,9).every((v,i)=>v===p[i])&&c[9]>=deadline&&c[9]>Date.now()+stats.clockOffset?[{request_id:id}]:[]};
        }
        if(sql===SQL.insert){
          assert.equal(kind,'write');stats.inserts++;
          const [tenant_sha256,run_id,receipt_sha256,source_sha,head_sha,provenance_sha256,workstream,receipt_json]=p;
          const key=`${tenant_sha256}:${run_id}`;
          if(working.receipts.has(key)||[...working.receipts.values()].some(x=>x.tenant_sha256===tenant_sha256&&x.receipt_sha256===receipt_sha256))return {rows:[]};
          working.receipts.set(key,{tenant_sha256,run_id,receipt_sha256,source_sha,head_sha,provenance_sha256,workstream,receipt_json});
          return {rows:[{receipt_sha256}]};
        }
        if(sql===SQL.read){const row=working.receipts.get(`${t}:${id}`);return {rows:row?[structuredClone(row)]:[]};}
        assert.fail('Unexpected SQL');
      }};
      const result=await fn(tx); state=working;
      if(kind==='write'&&stats.uncertain){stats.uncertain=false;throw Error('RECEIPT_STORAGE_COMMIT_UNCERTAIN');}
      return result;
    } finally {release();}
  };
  const verify=async(s,r)=>{stats.verifies++; return {tenantSha256:s.tenantSha256,runId:r.runId,receiptDigest:digest(r),sourceSha:r.sourceSha,headSha:r.headSha,provenanceDigest:r.provenanceDigest};};
  const create=(options={})=>createReceiptStorageCandidate({enabled:true,tenantSha256:tenant,sourceSha:source,storageId:'fixture',
    writeTransaction:runner('write'),readTransaction:runner('read'),authorizeInTransaction:async()=>stats.authorized,
    verifyOriginalEvidence:verify,validateReceipt:valid,payloadDigest:digest,...options});
  return {stats,create,verify,state:()=>state};
}
async function op(a,s,operation,input) {const scoped={...s,operation}; const cap=await a.authorize(scoped); assert.equal(typeof cap,'function'); return cap(scoped,input);}
async function insert(a,s) {return op(a,s,ingest,{receipt:s.receipt,receiptDigest:digest(s.receipt)});}

test('ST-T01 persistent replay contract across adapter recreation [fixture]',async()=>{
  const db=dbFixture(),s=request(); assert.equal(await db.create().claimRequest(s),'CLAIMED'); assert.equal(await db.create().claimRequest(s),'DENIED');
  assert.equal(db.state().claims.size,1);
});
test('ST-T02 two concurrent callers, one claim [serialized DB fixture]',async()=>{
  const db=dbFixture(),s=request(); const result=await Promise.all([db.create().claimRequest(s),db.create().claimRequest(s)]);
  assert.deepEqual(result.sort(),['CLAIMED','DENIED']);
});
test('ST-T03 identical receipt deduplicates [fixture]',async()=>{
  const db=dbFixture(),a=db.create(),s=request(),s2=request(2);
  await a.claimRequest(s);assert.equal((await insert(a,s)).status,'INSERTED');await a.claimRequest(s2);
  assert.equal((await insert(a,s2)).status,'DUPLICATE');assert.equal(db.state().receipts.size,1);
});
test('ST-T04 conflicting digest never overwrites [fixture]',async()=>{
  const db=dbFixture(),a=db.create(),s=request(); await a.claimRequest(s);await insert(a,s);
  const s2=request(2,{receipt:receipt({durationSeconds:2})});await a.claimRequest(s2);
  await assert.rejects(insert(a,s2),/RECEIPT_STORAGE_DENIED/);assert.equal(JSON.parse([...db.state().receipts.values()][0].receipt_json).durationSeconds,1);
});
test('ST-T05 cross-tenant ingestion and role mismatch denied [fixture]',async()=>{
  const db=dbFixture(),a=db.create();await assert.rejects(a.claimRequest(request(1,{tenantSha256:foreign})));
  await assert.rejects(a.claimRequest(request(2,{role:'B'})));assert.equal(db.state().claims.size,0);
});
test('ST-T06 cross-tenant readback and wrong workstream denied [fixture]',async()=>{
  const db=dbFixture(),a=db.create(),s=request();await a.claimRequest(s);await insert(a,s);
  const b=db.create({tenantSha256:foreign}),s2=request(2,{tenantSha256:foreign,tool:read,role:'E',receipt:undefined});await b.claimRequest(s2);
  await assert.rejects(op(b,s2,read));const s3=request(3,{tool:read,role:'B',receipt:undefined});await a.claimRequest(s3);await assert.rejects(op(a,s3,read));
});
test('ST-T07 expired request and database clock skew denied [fixture]',async()=>{
  const db=dbFixture(),a=db.create();await assert.rejects(a.claimRequest(request(1,{deadlineMs:Date.now()-1})));db.stats.clockOffset=40000;
  await assert.rejects(a.claimRequest(request(2)));assert.equal(db.state().claims.size,0);
});
test('ST-T08 revocation between verification and dispatch denies write [fixture]',async()=>{
  const db=dbFixture(),a=db.create({verifyOriginalEvidence:async(s,r)=>{const v=await db.verify(s,r);db.stats.authorized=false;return v;}}),s=request();
  await a.claimRequest(s);await assert.rejects(insert(a,s));assert.equal(db.state().receipts.size,0);assert.equal(db.stats.inserts,0);
});
test('ST-T09 raw receipt echo denied; forged well-shaped evidence not proven [fixture]',async()=>{
  const db=dbFixture(),a=db.create({verifyOriginalEvidence:async(s,r)=>r}),s=request();await a.claimRequest(s);
  await assert.rejects(op(a,s,'RECEIPT_VERIFY',s.receipt));await assert.rejects(insert(a,s));assert.equal(db.state().receipts.size,0);
});
test('ST-T10 uncertain commit throws, no retry; explicit readback reconciles [fixture]',async()=>{
  const db=dbFixture(),a=db.create(),s=request();await a.claimRequest(s);db.stats.uncertain=true;
  await assert.rejects(insert(a,s),/COMMIT_UNCERTAIN/);assert.equal(db.stats.inserts,1);
  assert.equal(await a.claimRequest(s),'DENIED');
  const recovery=request(2,{tool:read,receipt:undefined});await a.claimRequest(recovery);
  const stored=await op(a,recovery,read);assert.deepEqual(stored.receipt,s.receipt);
  // Real pg runner behavior against a fake driver, not a real database.
  let calls=[],released;const runner=createPgTransactionRunner({connect:async()=>({query:async q=>{calls.push(q);if(q==='COMMIT')throw Error('network');},release:v=>{released=v;}})});
  await assert.rejects(runner(async()=>42),/COMMIT_UNCERTAIN/);assert.equal(calls.filter(x=>x==='COMMIT').length,1);assert.equal(calls.includes('ROLLBACK'),false);assert.equal(released,true);
});
test('ST-T11 migration text has deny-by-default ACLs and no public mutation [static]',()=>{
  const sql=readFileSync(new URL('../../migration-draft/cai_act_receipt_storage.sql',import.meta.url),'utf8').replace(/^\s*--.*$/gm,'');
  assert.match(sql,/PRIMARY KEY \(tenant_sha256, request_id\)/i);assert.match(sql,/PRIMARY KEY \(tenant_sha256, run_id\)/i);
  assert.match(sql,/UNIQUE \(tenant_sha256, receipt_sha256\)/i);assert.equal((sql.match(/FORCE ROW LEVEL SECURITY/gi)||[]).length,2);
  assert.match(sql,/REVOKE ALL ON TABLE[\s\S]*FROM PUBLIC, anon, authenticated, service_role/i);
  assert.doesNotMatch(sql,/\bGRANT\b|\bCREATE\s+POLICY\b|\bSECURITY\s+DEFINER\b/i);
  assert.doesNotMatch(SQL.insert,/DO UPDATE/i);
});
test('ST-T12 independent read runner rejects tampered bytes before EDDY handoff [fixture]',async()=>{
  const db=dbFixture(),a=db.create(),s=request();await a.claimRequest(s);await insert(a,s);
  const readBefore=db.stats.read;assert.deepEqual((await op(a,s,'RECEIPT_READBACK')).receipt,s.receipt);assert.ok(db.stats.read>readBefore);
  const row=[...db.state().receipts.values()][0];row.receipt_json=row.receipt_json.replace('"durationSeconds":1','"durationSeconds":2');
  const e=request(2,{tool:read,role:'E',receipt:undefined});await a.claimRequest(e);await assert.rejects(op(a,e,read));
});
test('Default off and missing trusted provider callbacks fail closed',async()=>{
  for(const a of [createReceiptStorageCandidate(),dbFixture().create({verifyOriginalEvidence:undefined})]){
    assert.equal(a.enabled,false);assert.equal(await a.claimRequest(request()),'DENIED');assert.equal(await a.authorize(request()),null);
  }
});
test('Claim binds request hash and generation; capability cannot be reused with changed scope [fixture]',async()=>{
  const db=dbFixture(),a=db.create(),s=request();await a.claimRequest(s);
  await assert.rejects(op(a,{...s,generation:2},ingest,{receipt:s.receipt,receiptDigest:digest(s.receipt)}));
  const scoped={...s,operation:ingest},cap=await a.authorize(scoped);await assert.rejects(cap({...scoped},{receipt:s.receipt,receiptDigest:digest(s.receipt)}));
  assert.equal(db.state().receipts.size,0);
});
