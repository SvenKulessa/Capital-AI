// #Agentrunner — synthetic adapters only; no production points.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createDobbieRunner,createNewsDraftBridge} from './dobbie-runner.mjs';
import {createLocalLocationChallenge} from '../../src/features/agent-race/local-location-challenge.mjs';
const hash=c=>c.repeat(64);
const base={evidenceId:'ev1',kind:'PROGRESS',agentId:'dobbie',raceId:'race1',evidenceSha256:hash('a'),independent:true,securityPass:true,privacyPass:true,authorized:true,repository:'SvenKulessa/Capital-AI',pr:1,merged:true,mergeSha:'b'.repeat(40),workItemId:'task1',acceptancePass:true};
function setup(initial=base){
 let evidence=initial;const seen=new Set();
 const runner=createDobbieRunner({readEvidence:async()=>evidence,claimAward:async a=>{
   const duplicate=a.keys.some(k=>seen.has(a.raceId+':'+k));
   if(!duplicate)a.keys.forEach(k=>seen.add(a.raceId+':'+k));
   return {...a,status:duplicate?'DUPLICATE':'AWARDED',points:duplicate?0:a.points};
 }});
 return {set:e=>{evidence=e},award:kind=>runner.award({kind,evidenceId:'ev1'}),runner};
}
test('merged evidence earns 5 once; no self-supplied score',async()=>{
 const x=setup();assert.equal((await x.award('PROGRESS')).points,5);
 assert.equal((await x.award('PROGRESS')).points,0);
 await assert.rejects(x.runner.award({kind:'PROGRESS',evidenceId:'ev1',points:99}));
});
test('unmerged, foreign agent, unverified, wrong evidence and privacy failures deny',async()=>{
 for(const patch of [{merged:false},{agentId:'other'},{independent:false},{evidenceId:'other'},{privacyPass:false},{securityPass:false},{authorized:false}]){
  const x=setup({...base,...patch});await assert.rejects(x.award('PROGRESS'));
 }
});
test('quick win earns 15 once, not another 5; unproven benefit denied',async()=>{
 const e={...base,kind:'QUICK_WIN',qualityPass:true,valueReviewed:true,netBenefitCents:100,valueEvidenceSha256:hash('c')};
 const x=setup(e);assert.equal((await x.award('QUICK_WIN')).points,15);
 x.set(base);assert.equal((await x.award('PROGRESS')).points,0);
 x.set({...e,netBenefitCents:0});await assert.rejects(x.award('QUICK_WIN'));
});
const post={...base,kind:'X_VIE_POST',automated:true,channel:'X',vieOrigin:true,assetSha256:hash('d'),readbackAssetSha256:hash('d'),contentKey:hash('e'),postId:'123',providerReadback:true,accountBound:true,rightsApproved:true,budgetReconciled:true};
test('X post requires verified VIE attachment, budget, account and rights; replay denied',async()=>{
 const x=setup(post);assert.equal((await x.award('X_VIE_POST')).points,40);
 x.set({...post,postId:'456'});assert.equal((await x.award('X_VIE_POST')).points,0);
 x.set({...post,contentKey:hash('f')});assert.equal((await x.award('X_VIE_POST')).points,0);
 for(const patch of [{automated:false},{readbackAssetSha256:hash('f')},{rightsApproved:false},{budgetReconciled:false},{accountBound:false},{providerReadback:false},{vieOrigin:false}]){
  x.set({...post,...patch});await assert.rejects(x.award('X_VIE_POST'));
 }
});
test('missing or mismatched ledger readback cannot award',async()=>{
 assert.throws(()=>createDobbieRunner());
 const x=createDobbieRunner({readEvidence:async()=>base,claimAward:async()=>({status:'AWARDED',points:5})});
 await assert.rejects(x.award({kind:'PROGRESS',evidenceId:'ev1'}));
});
test('news draft bridge cannot promote to publication',async()=>{
 const valid={manifest:{publicPublishAllowed:false,provenance:{asset:{sha256:hash('a')}},graphicOwnerReview:{state:'REVIEW_REQUIRED'}},png:new Uint8Array([1]),text:'draft'};
 const draft=await createNewsDraftBridge({buildHomeEditorialDraft:async()=>valid})({});
 assert.equal(draft.publishAllowed,false);assert.equal(draft.providerCalls,0);
 await assert.rejects(createNewsDraftBridge({buildHomeEditorialDraft:async()=>({...valid,manifest:{...valid.manifest,publicPublishAllowed:true}})})({}));
});
test('local location requires explicit consent and HTTPS, coarsens and clears',()=>{
 let callback,error,view=null,cleared=0;
 const c=createLocalLocationChallenge({geolocation:{watchPosition:(a,b)=>{callback=a;error=b;return 7},clearWatch:()=>cleared++},onPosition:p=>view=p,onClear:()=>view=null});
 assert.throws(()=>c.start({secureContext:true}));assert.throws(()=>c.start({consent:true}));
 assert.equal(c.start({consent:true,secureContext:true}),true);
 callback({coords:{latitude:12.3456,longitude:45.6789,accuracy:4}});
 assert.deepEqual(view,{latitude:12.35,longitude:45.68,accuracy:1000});
 c.stop();callback({coords:{latitude:12,longitude:45,accuracy:10}});
 assert.equal(view,null);assert.equal(cleared,1);
 c.start({consent:true,secureContext:true});error();assert.equal(view,null);assert.equal(cleared,2);
});
