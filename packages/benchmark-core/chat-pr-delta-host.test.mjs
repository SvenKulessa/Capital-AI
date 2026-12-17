// Local fixtures; real Node/SQLite transactions and existing runtime recorders.
// This is not a ChatGPT production completion or provider attestation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createChatGovernanceHost,CHAT_COMPLETION_INDEX_SQL} from './chat-governance-host.mjs';
import {createChatTimingRecorder} from './chat-timing.mjs';
import {createChatOperationRecorder} from './chat-operations.mjs';
const repository='SvenKulessa/Capital-AI', ownerScope='a'.repeat(64), conversationId='fixture-conversation', policySha='b'.repeat(40), threadId='fixture-thread';
const card={term:'Fixture',sourceStatus:'VERIFIED',sourceRef:'fixture:only',question:'Test?',options:['A','B','C','D'].map(id=>({id,text:'Choice '+id})),correct:'B',explanation:'Fixture explanation',practice:'Fixture practice'};
const row=(number,extra={})=>({number,url:`https://github.com/${repository}/pull/${number}`,headSha:'c'.repeat(40),draft:true,state:'open',ci:'PASS',...extra});
function fixture(t,resolveContent){
  const db=new DatabaseSync(':memory:');db.exec(CHAT_COMPLETION_INDEX_SQL);t.after(()=>db.close());
  const identity={repository,ownerScope,conversationId,policySha,threadId,domain:'TRUST',authorized:true,historyComplete:true,completionVerified:true};
  const contexts=new WeakMap();const ctx=s=>{const c={};contexts.set(c,s);return c;};
  const host=createChatGovernanceHost({db,authenticate:c=>contexts.get(c),resolveContent});
  function record(runId,status='VERIFIED'){
    const s={...identity,runId};const c=ctx(s), timing=createChatTimingRecorder({threadId});timing.analysisStarted();
    if(status==='WAIT'){timing.executionStarted();timing.checkpointPersisted();timing.executionFinished();}
    timing.analysisFinished();timing.responseDeliveryStarted();
    const receipt=createChatOperationRecorder({...s,requestedMode:'READ_ONLY',effectiveMode:'READ_ONLY'}).finish(timing.finalize(status));
    return {result:host.complete(c,receipt),receipt,c};
  }
  return {host,record,ctx:()=>ctx(identity)};
}
function snapshotSource(p){
  const {repository,ownerScope,conversationId,runOrdinal,finishedAt,deliveryId,previous}=p;
  const observedAt=previous?.finishedAt??new Date(Date.parse(finishedAt)-1000).toISOString();
  const meta={repository,ownerScope,conversationId,verified:true,mainSha:'d'.repeat(40)};
  return {verified:true,complete:true,rows:[row(2,{draft:false,ci:'WAIT'})],before:{...meta,runOrdinal:runOrdinal-5,deliveryId:previous?.deliveryId??null,observedAt,complete:true,rows:[row(1),row(2)]},after:{...meta,runOrdinal,deliveryId,observedAt:finishedAt},resolutions:[{verified:true,repository,number:1,state:'merged',merged:true,headSha:'c'.repeat(40),mergeSha:'e'.repeat(40),observedAt:finishedAt}]};
}
test('fifth run renders comparison through actual existing host, replay does not count again',async t=>{
  const f=fixture(t,p=>p.kind==='PR_OVERVIEW'?snapshotSource(p):{verified:true,card});let r;
  for(let n=1;n<=5;n++)r=f.record('fixture-'+n);
  assert.deepEqual(r.result.due,['PR_OVERVIEW']);
  const d=await f.host.render(f.ctx(),r.result.delivery.deliveryId);
  assert.equal(d.status,'PROJECTED');assert.equal(d.items[0].comparison.counts.merged,1);assert.equal(d.items[0].comparison.counts.changed,1);
  assert.equal(f.host.complete(r.c,r.receipt).completedRuns,5);assert.equal(f.host.read(f.ctx()).completedRuns,5);
  assert.deepEqual((await f.host.render(f.ctx(),r.result.delivery.deliveryId)).items,d.items);
});
test('existing source without baseline exposes inventory but not fabricated delta',async t=>{
  const f=fixture(t,()=>({verified:true,complete:true,rows:[row(1)]}));let r;for(let n=1;n<=5;n++)r=f.record('fixture-'+n);
  const d=await f.host.render(f.ctx(),r.result.delivery.deliveryId);assert.equal(d.status,'PARTIAL');assert.equal(d.items[0].inventoryStatus,'VERIFIED');assert.equal(d.items[0].comparison.status,'NOT_PROVEN');assert.equal(d.items[0].comparison.counts,null);assert.equal(d.items[0].rows.length,1);
});
test('all coincident milestones and invalid completions share the existing counter',async t=>{
  const f=fixture(t,p=>p.kind==='PR_OVERVIEW'?snapshotSource(p):{verified:true,card});let r;
  assert.equal(f.record('failed','FAILED').result.completedRuns,0);assert.equal(f.record('wait','WAIT').result.completedRuns,0);
  const expected={3:['VOCABULARY'],5:['PR_OVERVIEW'],7:['ARCHITECTURE'],15:['VOCABULARY','PR_OVERVIEW'],21:['VOCABULARY','ARCHITECTURE'],35:['PR_OVERVIEW','ARCHITECTURE'],105:['VOCABULARY','PR_OVERVIEW','ARCHITECTURE']};
  for(let n=1;n<=105;n++){r=f.record('fixture-'+n);assert.equal(r.result.completedRuns,n);if(expected[n])assert.deepEqual(r.result.due,expected[n]);}
  const d=await f.host.render(f.ctx(),r.result.delivery.deliveryId);assert.deepEqual(d.items.map(x=>x.kind),expected[105]);assert.equal(d.items[1].comparison.status,'VERIFIED');assert.equal(d.evaluate('VOCABULARY','B').correct,true);assert.equal(d.evaluate('ARCHITECTURE','A').correct,false);assert.equal(Object.hasOwn(d.items[0].card,'correct'),false);assert.equal(f.host.read(f.ctx()).completedRuns,105);
});

test('tenth run obtains previous fifth completion from same ledger',async t=>{
 let prior;const f=fixture(t,p=>{prior=p.previous;return snapshotSource(p);});let r,first;
 for(let n=1;n<=10;n++){r=f.record('fixture-'+n);if(n===5)first=r.result.delivery.deliveryId;}
 const d=await f.host.render(f.ctx(),r.result.delivery.deliveryId);
 assert.equal(prior.deliveryId,first);assert.equal(prior.runOrdinal,5);assert.equal(d.items[0].comparison.status,'VERIFIED');
});
test('malformed current PR list never displays verified inventory',async t=>{
 const f=fixture(t,()=>({verified:true,complete:true,rows:[row(1),row(1)]}));let r;for(let n=1;n<=5;n++)r=f.record('fixture-'+n);
 const d=await f.host.render(f.ctx(),r.result.delivery.deliveryId);assert.equal(d.status,'PARTIAL');assert.equal(d.items[0].status,'NOT_PROVEN');assert.equal(Object.hasOwn(d.items[0],'rows'),false);
});
