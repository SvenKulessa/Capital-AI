// #Agentrunner — synthetic adapters only; no production points.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createDobbieRunner,createNewsDraftBridge,buildDobbieNewsDraft} from './dobbie-runner.mjs';
import {createLocalLocationChallenge} from '../../src/features/agent-race/local-location-challenge.mjs';
const hash=c=>c.repeat(64);
const principal={authenticated:true,agentId:'dobbie',raceId:'race1',tenantId:'tenant1',ownerId:'owner1'};
const ownership={active:true,agentId:'dobbie',raceId:'race1',tenantId:'tenant1',ownerId:'owner1',version:'v1'};
const trusted={readPrincipal:async()=>principal,readOwnership:async()=>ownership};
const base={tenantId:'tenant1',ownerId:'owner1',evidenceId:'ev1',kind:'PROGRESS',agentId:'dobbie',raceId:'race1',evidenceSha256:hash('a'),independent:true,securityPass:true,privacyPass:true,authorized:true,repository:'SvenKulessa/Capital-AI',pr:1,merged:true,mergeSha:'b'.repeat(40),workItemId:'task1',acceptancePass:true};
function setup(initial=base){
 let evidence=initial;const seen=new Set();
 const runner=createDobbieRunner({...trusted,readEvidence:async()=>evidence,claimAward:async a=>{
   const duplicate=a.keys.some(k=>seen.has(a.raceId+':'+k));
   if(!duplicate)a.keys.forEach(k=>seen.add(a.raceId+':'+k));
   return {...a,status:duplicate?'DUPLICATE':'AWARDED',points:duplicate?0:a.points};
 }});
 return {set:e=>{evidence=e},award:kind=>runner.award({kind,evidenceId:'ev1'}),runner};
}
test('merged evidence earns 5 once; no self-supplied score',async()=>{
 const x=setup();assert.equal((await x.award('PROGRESS')).points,5);
 assert.equal((await x.award('PROGRESS')).points,0);
 x.set({...base,workItemId:'another-work-item'});assert.equal((await x.award('PROGRESS')).points,0);
 x.set({...base,pr:2,workItemId:'different-pr'});assert.equal((await x.award('PROGRESS')).points,0);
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
test('exclusive runner ownership denies foreign users before evidence access',async()=>{
 for(const p of [null,{...principal,authenticated:false},{...principal,agentId:'mawgly'},{...principal,ownerId:'owner2'},{...principal,tenantId:'tenant2'},{...principal,raceId:'race2'}]){
  let reads=0,claims=0;
  const runner=createDobbieRunner({...trusted,readPrincipal:async()=>p,readEvidence:async()=>{reads++;return base},claimAward:async()=>{claims++}});
  await assert.rejects(runner.award({kind:'PROGRESS',evidenceId:'ev1'}),/DOBBIE_OWNER/);
  assert.equal(reads,0);assert.equal(claims,0);
 }
 for(const patch of [{active:false},{ownerId:'owner2'},{tenantId:'tenant2'},{version:null}]){
  const runner=createDobbieRunner({...trusted,readOwnership:async()=>({...ownership,...patch}),readEvidence:async()=>assert.fail('foreign evidence read'),claimAward:async()=>assert.fail('foreign claim')});
  await assert.rejects(runner.award({kind:'PROGRESS',evidenceId:'ev1'}),/DOBBIE_OWNER/);
 }
 for(const patch of [{ownerId:'owner2'},{tenantId:'tenant2'},{raceId:'race2'}])await assert.rejects(setup({...base,...patch}).award('PROGRESS'),/DOBBIE_EVIDENCE/);
 const runner=createDobbieRunner({...trusted,readEvidence:async()=>base,claimAward:async a=>({...a,status:'AWARDED',ownerId:'owner2'})});
 await assert.rejects(runner.award({kind:'PROGRESS',evidenceId:'ev1'}),/DOBBIE_LEDGER/);
});
test('missing or mismatched ledger readback cannot award',async()=>{
 assert.throws(()=>createDobbieRunner());
 const x=createDobbieRunner({...trusted,readEvidence:async()=>base,claimAward:async()=>({status:'AWARDED',points:5})});
 await assert.rejects(x.award({kind:'PROGRESS',evidenceId:'ev1'}));
});
test('news draft bridge cannot promote or accept tampered bytes',async()=>{
 const png=Buffer.alloc(33);Buffer.from('89504e470d0a1a0a','hex').copy(png);
 const sha256=createHash('sha256').update(png).digest('hex');
 const text='draft',textSha256=createHash('sha256').update(text).digest('hex');
 const asset={sha256,mimeType:'image/png',origin:'FIRST_PARTY_TEMPLATE',thirdPartyAssets:false};
 const valid={manifest:{publicPublishAllowed:false,textSha256,story:{graphic:{asset}},provenance:{asset,sourceDigest:hash('b')},graphicOwnerReview:{state:'REVIEW_REQUIRED',requestedChannel:'WEBSITE',assetSha256:sha256,sourceDigest:hash('b')}},png,text};
 const run=d=>createNewsDraftBridge({buildHomeEditorialDraft:async()=>d})({});
 const draft=await run(valid);
 assert.equal(draft.publishAllowed,false);assert.equal(draft.providerCalls,0);assert.equal(draft.evidence.assetSha256,sha256);assert.equal(draft.evidence.scoreAwarded,false);
 await assert.rejects(run({...valid,manifest:{...valid.manifest,publicPublishAllowed:true}}));
 await assert.rejects(run({...valid,text:'different'}));
 const bad=Buffer.from(png);bad[32]=1;await assert.rejects(run({...valid,png:bad}));
 await assert.rejects(run({...valid,manifest:{...valid.manifest,graphicOwnerReview:{...valid.manifest.graphicOwnerReview,assetSha256:hash('c')}}}));
});
test('canonical editorial builder and actual VIE renderer produce a hash-bound offline draft',async()=>{
 const edition=JSON.parse(await readFile(new URL('../../src/features/home/homeEditorialEdition.json',import.meta.url)));
 const candidate={...edition.stories[0],title:'Synthetic offline editorial integration',summary:'Synthetic test fixture, not a public news report.',context:'No provider calls or publication.'};
 const sourceBytes=new TextEncoder().encode('synthetic offline source');
 const d=await buildDobbieNewsDraft({candidate,sourceBytes,sourceSha:'a'.repeat(40),asOf:edition.date,observedAt:edition.date+'T00:00:00Z',
  recipe:{format:'landscape',eyebrow:'SYNTHETIC TEST',title:'Offline VIE draft',subtitle:'Review required',note:'Synthetic data only',sourceLabel:'Synthetic fixture',altText:'Three offline test states.',rows:[{title:'Source',lines:['Fixture']},{title:'Graphic',lines:['Generated']},{title:'Publish',lines:['Denied']}]},layout:'briefing'});
 assert.equal(d.state,'DRAFT_ONLY');assert.equal(d.publishAllowed,false);assert.equal(d.evidence.scoreAwarded,false);
 assert.equal(d.evidence.sourceDigest,createHash('sha256').update(sourceBytes).digest('hex'));
 assert.equal(d.evidence.assetSha256,createHash('sha256').update(d.draft.png).digest('hex'));
 assert.equal(d.draft.png.subarray(0,8).join(','),'137,80,78,71,13,10,26,10');
 assert.equal(d.draft.manifest.graphicOwnerReview.state,'REVIEW_REQUIRED');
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

// #Agentrunner — reuse the existing CI suite for the standalone challenge.
import '../../src/features/agent-race/challenge-002/challenge.test.mjs';

test('persistent Genesis isolates owners, survives restart and deduplicates concurrent entries',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {openRaceGenesis}=await import('./dobbie-runner.mjs');
 const directory=await mkdtemp(join(tmpdir(),'race-genesis-'));
 let p={authenticated:true,raceId:'race1',tenantId:'tenant1',ownerId:'owner1'};
 const png=Buffer.alloc(33);Buffer.from('89504e470d0a1a0a','hex').copy(png);
 const options={directory,readPrincipal:async()=>p,renderAvatar:async()=>({png})};
 let a,b;
 try{
  a=await openRaceGenesis(options);b=await openRaceGenesis(options);
  const [x,y]=await Promise.all([a.enter(),b.enter()]);
  assert.equal(x.runnerId,y.runnerId);assert.equal(x.imageSha256,y.imageSha256);
  assert.equal(x.publicationAllowed,false);assert.equal(x.points,0);
  a.close();a=null;b.close();b=null;
  a=await openRaceGenesis(options);
  assert.equal((await a.enter()).runnerId,x.runnerId);
  p={...p,ownerId:'owner2'};
  await assert.rejects(a.getOwn(x.runnerId),/RACE_OWNER_REQUIRED/);
  const z=await a.enter();assert.notEqual(z.runnerId,x.runnerId);
  p={...p,authenticated:false};await assert.rejects(a.enter(),/RACE_OWNER_REQUIRED/);
 }finally{a?.close();b?.close();await rm(directory,{recursive:true,force:true})}
});
test('Genesis uses canonical VIE graphic renderer in offline card mode',async()=>{
 const {renderRaceGenesisCard}=await import('./dobbie-runner.mjs');
 const image=await renderRaceGenesisCard({name:'Runner TEST',animal:'owl',strength:'Analytik',secondary:'Sicherheit'});
 assert.equal(image.png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
});

test('HUD binds chat to one owner, keeps score unknown, and searches only opted-in aliases',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {openRaceGenesis,registerRaceHudMcp,RACE_HUD_URI}=await import('./dobbie-runner.mjs');
 const directory=await mkdtemp(join(tmpdir(),'race-hud-'));
 const png=Buffer.alloc(33);Buffer.from('89504e470d0a1a0a','hex').copy(png);
 let p={authenticated:true,raceId:'race1',tenantId:'tenant1',ownerId:'owner1',chatVerified:true,chatId:'chat1'},consent=false,t=1000000,receipt=null;
 const options={directory,readPrincipal:async()=>p,renderAvatar:async()=>({png}),readConsent:async()=>consent,readScore:async()=>receipt,clock:()=>t};
 let store;
 try{
  store=await openRaceGenesis(options);const x=await store.enter();
  await assert.rejects(store.hud(),/RACE_CHAT_BINDING/);await store.bindChat();
  let d=await store.hud();assert.equal(d.points,null);assert.equal(d.registered,1);assert.equal(d.active,0);
  await assert.rejects(store.markPresence(),/RACE_CONSENT/);consent=true;
  await store.markPresence();await store.markPresence();assert.equal((await store.hud()).active,1);
  assert.equal((await store.findPlayer('Pippi Langstrumpf')).status,'NOT_FOUND_OR_PRIVATE');
  assert.equal((await store.findPlayer(' ÄÖ 7 ')).status,'NOT_FOUND_OR_PRIVATE');
  for(const alias of ['  ','--','<script>','a','a\nb'])await assert.rejects(store.findPlayer(alias),/RACE_ALIAS_INVALID/);
  receipt={verified:true,raceId:'race1',tenantId:'tenant1',ownerId:'owner1',agentId:x.runnerId,points:5,observedAt:t,evidenceSha256:hash('a')};
  assert.equal((await store.hud()).points,5);t+=301000;assert.equal((await store.hud()).points,null);assert.equal((await store.hud()).active,0);
  p={...p,ownerId:'owner2'};await store.enter();await assert.rejects(store.bindChat(),/RACE_CHAT_OWNER_MISMATCH/);await assert.rejects(store.hud());
  p={...p,chatId:'chat2'};await store.bindChat();await store.directoryConsent({alias:'Pippi Langstrumpf',enabled:true});
  p={...p,ownerId:'owner1',chatId:'chat1'};assert.equal((await store.findPlayer('Pippi Langstrumpf')).status,'OPTED_IN_ALIAS_FOUND');
  const tools=new Map(),resources=new Map();registerRaceHudMcp({registerTool:(n,c,f)=>tools.set(n,{c,f}),registerResource:(n,u,c,f)=>resources.set(u,f)},{getStore:async()=>store});
  const out=await tools.get('race_hud').f({},{});assert.equal(out.structuredContent.avatarBase64,undefined);assert.ok(out._meta.avatarBase64);
  assert.equal((await resources.get(RACE_HUD_URI)()).contents[0].mimeType,'text/html;profile=mcp-app');
  await assert.rejects(tools.get('race_hud').f({ownerId:'owner2'},{}));
  p={...p,ownerId:'owner2',chatId:'chat2'};await store.directoryConsent({enabled:false});
  p={...p,ownerId:'owner1',chatId:'chat1'};assert.equal((await store.findPlayer('Pippi Langstrumpf')).status,'NOT_FOUND_OR_PRIVATE');
  store.close();store=null;store=await openRaceGenesis(options);assert.equal((await store.hud()).registered,2);
  p={...p,chatVerified:false};await assert.rejects(store.hud(),/RACE_CHAT_AUTH/);
 }finally{store?.close();await rm(directory,{recursive:true,force:true})}
});

import './guest-entry.test.mjs';


test('original square profile avatar contains canonical name and homepage without publication permission',async()=>{
 const {renderRaceProfileAvatar}=await import('./dobbie-runner.mjs');
 const image=await renderRaceProfileAvatar({name:'Runner TEST',animal:'owl'});
 assert.equal(image.width,1080);assert.equal(image.height,1080);assert.equal(image.png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.match(image.svg,/Runner TEST/);assert.match(image.svg,/capital-ai.online\/agent-race/);assert.equal(image.publicationAllowed,false);
 await assert.rejects(renderRaceProfileAvatar({name:'<script>',animal:'owl'}),/RACE_PROFILE_AVATAR_INVALID/);
});
