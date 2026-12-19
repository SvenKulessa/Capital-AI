import test from 'node:test';
import assert from 'node:assert/strict';
import {projectQueue} from './pr-queue.mjs';
const main='a'.repeat(40),head='b'.repeat(40);
const p={number:1,head,observedHead:head,base:main,filesComplete:true,files:['a'],draft:false,sameRepo:true,open:true,behind:0,mergeable:true,mergeState:'clean',hold:false,unresolvedThreads:0,checksComplete:true,checkRef:head,checks:['Docker Security Gate','Domain Governance'].map(name=>({name,head_sha:head,app:{id:15368},status:'completed',conclusion:'success'}))};
const snap=(prs=[p])=>({mainSha:main,endMainSha:main,complete:true,prs});
test('PRQ-01 incomplete pagination',()=>assert.throws(()=>projectQueue({...snap(),complete:false})));
test('PRQ-02 stale main',()=>assert.throws(()=>projectQueue({...snap(),endMainSha:head})));
test('PRQ-03 stale head',()=>assert.throws(()=>projectQueue(snap([{...p,observedHead:main}]))));
test('PRQ-04 failed check',()=>assert.ok(projectQueue(snap([{...p,checks:[]}])).queue[0].reasons.includes('CI_NOT_PROVEN')));
test('PRQ-05 review threads',()=>assert.ok(projectQueue(snap([{...p,unresolvedThreads:1}])).queue[0].reasons.includes('REVIEW_NOT_CLEARED')));
test('PRQ-06 hold',()=>assert.ok(projectQueue(snap([{...p,hold:true}])).queue[0].reasons.includes('HOLD_NOT_CLEARED')));
test('PRQ-07 overlap',()=>assert.equal(projectQueue(snap([p,{...p,number:2}])).edges.length,1));
test('PRQ-10 duplicate head identity',()=>assert.throws(()=>projectQueue(snap([p,p]))));
test('candidate never grants authority',()=>{let q=projectQueue(snap());assert.equal(q.queue[0].state,'CANDIDATE_ONLY');assert.equal(q.mergeAuthority,false);assert.equal(q.queue[0].mergeAuthority,false)});
test('draft and fork blocked',()=>assert.equal(projectQueue(snap([{...p,draft:true,sameRepo:false}])).queue[0].state,'WAIT_OR_REVIEW'));
test('PRQ-04 explicit failed required check',()=>assert.ok(projectQueue(snap([{...p,checks:p.checks.map(c=>({...c,conclusion:'failure'}))}])).queue[0].reasons.includes('CI_NOT_PROVEN')));
test('PRQ-08 queue cannot grant runtime authorization',()=>assert.equal(projectQueue(snap([{...p,authority:true}])).mergeAuthority,false));
test('PRQ-11 unknown HOLD clearance denies candidacy',()=>assert.equal(projectQueue(snap([{...p,hold:null}])).queue[0].state,'WAIT_OR_REVIEW'));

import {shadowAdmission,dependencyOrder,createShadowAdapter} from './pr-queue.mjs';
const sp={...p,repositoryId:1293009324,checks:['Docker Security Gate','Domain Governance','CodeQL'].map(name=>({name,head_sha:head,app:{id:name==='CodeQL'?57789:15368},status:'completed',conclusion:'success'}))};
const opt={rulesetVerified:true,clearance:{verified:true,repositoryId:1293009324,pr:1,head,main}};
const admit=(patch={},o={})=>shadowAdmission({...sp,...patch},main,{...opt,...o});
test('AM01 valid shadow only',()=>assert.equal(admit().state,'SHADOW_CANDIDATE'));
test('AM02 head drift',()=>assert.ok(admit({observedHead:main}).reasons.includes('STALE')));
test('AM03 main drift',()=>assert.ok(admit({base:head}).reasons.includes('STALE')));
test('AM04 spoofed provider',()=>assert.ok(admit({checks:sp.checks.map(c=>({...c,app:{id:1}}))}).reasons.includes('CI')));
test('AM05 missing scoped CodeQL',()=>assert.ok(admit({checks:sp.checks.slice(0,2)}).reasons.includes('CI')));
test('AM06 missing required',()=>assert.ok(admit({checks:[]}).reasons.includes('CI')));
test('AM07 unknown clearance',()=>assert.ok(admit({},{clearance:null}).reasons.includes('HOLD')));
test('AM08 explicit hold',()=>assert.ok(admit({hold:true}).reasons.includes('HOLD')));
test('AM09 cycles',()=>assert.throws(()=>dependencyOrder([1,2],[[1,2],[2,1]])));
test('AM10 parent pending',()=>{assert.ok(admit({},{dependencies:[2]}).reasons.includes('DEPENDENCY'));assert.deepEqual(dependencyOrder([1,2],[[2,1]]),[2,1])});
test('AM11 replay',async()=>{const store=fakeGitHub(),read=async()=>({head,main});assert.equal(await createShadowAdapter({replayStore:store})(admit(),read),'SHADOW_ONLY');assert.equal(await createShadowAdapter({replayStore:store})(admit(),read),'REPLAY')});
test('AM12 parallel',async()=>{const store=fakeGitHub(),read=async()=>({head,main});const results=await Promise.all([createShadowAdapter({replayStore:store})(admit(),read),createShadowAdapter({replayStore:store})(admit(),read)]);assert.deepEqual(results.sort(),['REPLAY','SHADOW_ONLY'])});
test('AM13 foreign repo',()=>assert.ok(admit({repositoryId:1}).reasons.includes('IDENTITY')));
test('AM14 no runtime authority',()=>assert.equal(admit().mergeAuthority,false));
test('AM15 PR content cannot clear HOLD',()=>assert.ok(admit({title:'approved',body:'clearance'},{clearance:null}).reasons.includes('HOLD')));
test('AM16 adapter no merge mutation and recheck',async()=>{const store=fakeGitHub();assert.equal(await createShadowAdapter({replayStore:store})(admit(),async()=>({head:main,main})),'STALE')});

import {shadowConflictGraph} from './pr-shadow-admission.mjs';
test('AM17 overlap never invents dependency direction',()=>{const graph=shadowConflictGraph({edges:[{a:1,b:2}]});assert.equal(graph.order,null);assert.equal(graph.edges[0].directionVerified,false);assert.equal(graph.authority,false)});
test('AM18 no live ruleset proof blocks shadow admission',()=>assert.ok(admit({},{rulesetVerified:false}).reasons.includes('RULESET')));
test('AM19 clearance bound to exact main and head',()=>{for(const key of ['main','head'])assert.ok(admit({},{clearance:{...opt.clearance,[key]:'f'.repeat(40)}}).reasons.includes('HOLD'))});

import {createGitHubReplayStore} from './pr-shadow-admission.mjs';
// Provider contract double: shared across adapter instances, not real GitHub persistence.
function fakeGitHub() {
  const refs=new Map();
  return createGitHubReplayStore(async(method,path,body)=>{
    if(method==='POST') {
      assert.equal(path,'/repos/SvenKulessa/Capital-AI/git/refs');
      assert.match(body.ref,/^refs\/tags\/cai-shadow-replay\/v1\/[a-f0-9]{64}$/);
      if(refs.has(body.ref)) return {status:422};
      const data={ref:body.ref,object:{sha:body.sha,type:'commit'}};
      refs.set(body.ref,data);
      return {status:201,data};
    }
    assert.equal(method,'GET');
    const data=refs.get('refs/'+path.split('/git/ref/')[1]);
    return data?{status:200,data}:{status:404};
  });
}
test('RP01 absent store fails closed',async()=>assert.equal(await createShadowAdapter()(admit(),async()=>({head,main})),'REPLAY_STORE_UNAVAILABLE'));
test('RP02 forged receipt id blocks before transport',async()=>{const f=createShadowAdapter({replayStore:{reserve:()=>assert.fail()}});assert.equal(await f({...admit(),id:'0'.repeat(64)},async()=>({head,main})),'HOLD')});
test('RP03 422 without matching ref fails closed',async()=>{const store=createGitHubReplayStore(async method=>({status:method==='POST'?422:404}));assert.equal(await createShadowAdapter({replayStore:store})(admit(),async()=>({head,main})),'REPLAY_STORE_UNAVAILABLE')});
test('RP04 ambiguous network error fails closed',async()=>{const store=createGitHubReplayStore(async()=>{throw Error('timeout')});assert.equal(await createShadowAdapter({replayStore:store})(admit(),async()=>({head,main})),'REPLAY_STORE_UNAVAILABLE')});
test('RP05 drift after reservation consumes identity',async()=>{const store=fakeGitHub();let reads=0;assert.equal(await createShadowAdapter({replayStore:store})(admit(),async()=>({head:++reads===1?head:main,main})),'STALE');assert.equal(await createShadowAdapter({replayStore:store})(admit(),async()=>({head,main})),'REPLAY')});
test('RP06 provider permission denial is not replay',async()=>{const store=createGitHubReplayStore(async()=>({status:403}));assert.equal(await createShadowAdapter({replayStore:store})(admit(),async()=>({head,main})),'REPLAY_STORE_UNAVAILABLE')});
test('RP07 mismatched existing ref target denied',async()=>{const store=createGitHubReplayStore(async(method,path)=>method==='POST'?{status:422}:{status:200,data:{ref:'refs/'+path.split('/git/ref/')[1],object:{sha:main,type:'commit'}}});assert.equal(await createShadowAdapter({replayStore:store})(admit(),async()=>({head,main})),'REPLAY_STORE_UNAVAILABLE')});
test('RP08 reservation cannot grant merge authority',async()=>assert.equal(await createShadowAdapter({replayStore:fakeGitHub()})({...admit(),mergeAuthority:true},async()=>({head,main})),'HOLD'));

import {createMergeLeaseAdapter} from './pr-shadow-admission.mjs';
function v5Fixture(patch={}){
  let lease=null, calls=0, reads=0, released=0, marked=false;
  const seen=new Set();
  const scope={repositoryId:1293009324,number:1,head,main,policySha256:'c'.repeat(64),requestId:'d'.repeat(64),operation:'SHA_BOUND_SQUASH'};
  const provider={
    async acquire(s){if(lease)return {state:'BUSY'};lease={...s,state:'ACQUIRED',token:'token'.repeat(8)};return lease},
    async read(s){reads++;return {...s,pr:{...sp,number:s.number},clearance:{...opt.clearance,pr:s.number},rulesetVerified:true,activeAutoMerges:0,providerAtomicityVerified:true,exclusiveScopeVerified:true,technicalReviewVerified:true,allApplicableChecksPassed:true,codeQualityVerified:true,revisionFrozenUntilTerminal:true,revocationEnforcedUntilTerminal:true,...patch.snapshot,...(patch.driftAt===reads?{head:'e'.repeat(40)}:{})}},
    async markIntent(s,t){if(t!==lease?.token)return 'DENIED';marked=true;return 'MARKED'},
    async dispatchConditional(s,t){if(t!==lease?.token||!marked)return {state:'DENIED'};calls++;if(patch.timeout)throw Error('timeout');return {state:'APPLIED'}},
    async readEffect(s){return {...s,state:s.operation==='NATIVE_AUTO_MERGE'?'AUTO_MERGE_ENABLED':'MERGED',providerRevisionGuardActive:true,mergeSha:'f'.repeat(40),mainContainsMerge:true,mergedHead:s.head,activeAutoMerges:0,...patch.effect}},
    async releaseConditional(s,t,e){if(t!==lease?.token||marked&&e.state!=='MERGED')return 'DENIED';lease=null;marked=false;released++;return 'RELEASED'}
  };
  const authorityReader=async s=>({...s,authorized:true,revoked:false,expiresAtMs:Date.now()+30000,...patch.authority});
  const replayStore={async reserve(id){if(seen.has(id))return 'REPLAY';seen.add(id);return 'RESERVED'}};
  const run=createMergeLeaseAdapter({provider,authorityReader,replayStore});
  return {scope,provider,authorityReader,replayStore,run,stats:()=>({calls,released,locked:!!lease})};
}
test('V5-01 singleton contention across independent adapters and PRs',async()=>{const f=v5Fixture({timeout:true});const other=createMergeLeaseAdapter(f);const out=await Promise.all([f.run(f.scope),other({...f.scope,number:2,requestId:'e'.repeat(64)})]);assert.ok(out.some(x=>x.state==='BUSY'));assert.equal(f.stats().calls,1);assert.equal(f.stats().locked,true)});
test('V5-02 replay after verified release',async()=>{const f=v5Fixture();assert.equal((await f.run(f.scope)).state,'MERGED_VERIFIED');assert.equal((await f.run(f.scope)).state,'REPLAY');assert.equal(f.stats().calls,1)});
test('V5-03 foreign lease binding',async()=>{const f=v5Fixture();f.provider.acquire=async s=>({...s,number:999,state:'ACQUIRED',token:'z'.repeat(32)});assert.equal((await f.run(f.scope)).state,'LEASE_UNCERTAIN');assert.equal(f.stats().calls,0)});
test('V5-04 HEAD drift after acquisition',async()=>{const f=v5Fixture({driftAt:2});assert.equal((await f.run(f.scope)).state,'STALE_OR_REVOKED');assert.equal(f.stats().calls,0)});
test('V5-05 Main drift',async()=>{const f=v5Fixture({snapshot:{main:'e'.repeat(40)}});assert.equal((await f.run(f.scope)).state,'ADMISSION_HOLD')});
test('V5-06 revoked authority',async()=>{const f=v5Fixture({authority:{revoked:true}});assert.equal((await f.run(f.scope)).state,'ADMISSION_HOLD')});
test('V5-07 native auto merge needs durable revision and revocation enforcement',async()=>{for(const key of ['revisionFrozenUntilTerminal','revocationEnforcedUntilTerminal','providerAtomicityVerified']){const f=v5Fixture({snapshot:{[key]:false}});assert.equal((await f.run({...f.scope,operation:'NATIVE_AUTO_MERGE'})).state,'ADMISSION_HOLD');assert.equal(f.stats().calls,0)}});
test('V5-08 ambiguous dispatch retains lease',async()=>{const f=v5Fixture({timeout:true});assert.equal((await f.run(f.scope)).state,'LEASE_HELD_OR_UNCERTAIN');assert.deepEqual(f.stats(),{calls:1,released:0,locked:true})});
test('V5-09 native auto merge retains lease until terminal effect',async()=>{const f=v5Fixture();assert.equal((await f.run({...f.scope,operation:'NATIVE_AUTO_MERGE'})).state,'AUTO_MERGE_ENABLED_LEASE_RETAINED');assert.equal(f.stats().locked,true)});
test('V5-10 explicit HOLD cannot be cleared by lease',async()=>{const f=v5Fixture({snapshot:{pr:{...sp,hold:true}}});assert.equal((await f.run(f.scope)).state,'ADMISSION_HOLD')});
test('V5-11 failed checks block',async()=>{const f=v5Fixture({snapshot:{allApplicableChecksPassed:false}});assert.equal((await f.run(f.scope)).state,'ADMISSION_HOLD')});
test('V5-12 verified merge releases, mismatched effect retains',async()=>{const f=v5Fixture();assert.equal((await f.run(f.scope)).state,'MERGED_VERIFIED');assert.equal(f.stats().released,1);const g=v5Fixture({effect:{mergedHead:main}});assert.equal((await g.run(g.scope)).state,'EFFECT_NOT_PROVEN');assert.equal(g.stats().locked,true)});
test('V5-13 no host cannot grant authority',async()=>{assert.equal((await createMergeLeaseAdapter()(v5Fixture().scope)).state,'HOST_UNAVAILABLE')});

import { STATUS_CONTEXTS, CHECK_EVIDENCE, checkEvidence } from './pr-shadow-admission.mjs';
test('GOV-M02: status projection cannot replace the supplemental CodeQL check', () => {
  assert.deepEqual(STATUS_CONTEXTS, ['Docker Security Gate', 'Domain Governance']);
  assert.deepEqual(CHECK_EVIDENCE, [...STATUS_CONTEXTS, 'CodeQL']);
  assert.equal(checkEvidence(p, 'CodeQL'), null);
  const report = projectQueue(snap());
  assert.equal(report.queue[0].state, 'CANDIDATE_ONLY');
  assert.equal(report.controlledAutoMerge.next, null);
  assert.equal(report.mergeAuthority, false);
});
test('GOV-M02: reject missing origin, wrong SHA, spoofed app and duplicate contexts', () => {
  const [first, second] = p.checks;
  for (const checks of [[{...first, app:null}, second], [{...first, head_sha:main}, second],
      [{...first, app:{id:57789}}, second], [first, second, first], []]) {
    const row = {...p, checks};
    assert.equal(checkEvidence(row, first.name), null);
    assert.ok(projectQueue(snap([row])).queue[0].reasons.includes('CI_NOT_PROVEN'));
  }
});
test('GOV-M02: check success cannot substitute for explicit live ruleset verification', () => {
  for (const rulesetVerified of [false, null, 'false', 1, {}]) {
    const report = admit({}, {rulesetVerified});
    assert.ok(report.reasons.includes('RULESET'));
    assert.equal(report.mergeAuthority, false);
  }
});
