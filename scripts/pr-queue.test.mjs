import test from 'node:test';
import assert from 'node:assert/strict';
import {projectQueue} from './pr-queue.mjs';
const main='a'.repeat(40),head='b'.repeat(40);
const p={number:1,head,observedHead:head,base:main,filesComplete:true,files:['a'],draft:false,sameRepo:true,open:true,behind:0,mergeable:true,mergeState:'clean',hold:false,unresolvedThreads:0,checksComplete:true,checkRef:head,checks:['Docker Security Gate','Domain Governance'].map(name=>({name,status:'completed',conclusion:'success'}))};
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
