import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {buildOwnerEngineSnapshot,projectOwnerEngineSnapshot} from '../scripts/growth/owner-engine-snapshot.mjs';
import {buildGrowthIntelligenceDraftBundle} from '../scripts/growth/growth-intelligence-drafts.mjs';
import {createGrowthEngineReadback,validateEngineSnapshot,issuePolicyDecision,createPolicyHostCandidate} from './growth-owner-engine-readback.mjs';
import {buildPolicyReview,validatePolicyReview,projectPolicyReview,POLICY_REVIEW_SOURCES,simulateSelectiveOwners,projectLivePolicyEvidence,collectLivePolicyEvidence,resumePolicyReadback} from '../packages/eif-product/policy-review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
test('actual fixed repository sources and Content Engine draft are digest bound, no publication or graph runtime claim',()=>{
 const actual=buildOwnerEngineSnapshot();
 assert.equal(actual.market.editionSha256,sha(readFileSync(new URL('../src/features/home/homeEditorialEdition.json',import.meta.url))));
 assert.equal(actual.market.indexSha256,sha(readFileSync(new URL('../src/features/analysis/newsLifecycleIndex.json',import.meta.url))));
 assert.equal(actual.content.drafts,buildGrowthIntelligenceDraftBundle().drafts.length);
 assert.equal(actual.langgraph.sourceSha256,sha(readFileSync(new URL('../scripts/growth-agent/auto_loop.py',import.meta.url))));
 assert.equal(actual.langgraph.state,'SOURCE_ONLY_RUNTIME_NOT_PROVEN');
 assert.equal(actual.publicPublishAllowed,false);
 assert.deepEqual(validateEngineSnapshot(actual),actual);
});
test('malformed sources and publication claims fail closed',()=>{
 const bundle=buildGrowthIntelligenceDraftBundle();
 const input={editionBytes:Buffer.from('{"date":"2026-11-24","stories":[]}'),indexBytes:Buffer.from('{"version":1,"overview":[],"archive":[]}'),graphBytes:Buffer.from('synthetic graph'),bundle};
 const good=projectOwnerEngineSnapshot(input);
 assert.throws(()=>projectOwnerEngineSnapshot({...input,bundle:{...bundle,publicPublishAllowed:true}}));
 assert.throws(()=>projectOwnerEngineSnapshot({...input,indexBytes:Buffer.from('{}')}));
 assert.throws(()=>validateEngineSnapshot({...good,scope:'LIVE'}));
 assert.throws(()=>validateEngineSnapshot({...good,langgraph:{...good.langgraph,state:'VERIFIED'}}));
});
test('owner only GET; denied calls never read artifacts, invalid artifacts stay NOT_PROVEN',async()=>{
 let reads=0;
 const actual=buildOwnerEngineSnapshot();
 const api=owner=>createGrowthEngineReadback({authorized:async()=>owner,load:async()=>{reads++;return Buffer.from(JSON.stringify(actual));}});
 const path=new URL('https://capital-ai.online/api/profile/growth-intelligence/engine-readback');
 async function call(handler,method='GET'){
  const res={setHeader(){}};
  assert.equal(await handler.handle({method},res,path,(r,status,data)=>{r.status=status;r.data=data}),true);
  return res;
 }
 assert.equal((await call(api(false))).status,404);
 assert.equal((await call(api(true),'POST')).status,405);
 assert.equal(reads,0);
 assert.deepEqual((await call(api(true))).data,{...actual,policyReview:projectPolicyReview(actual.policyReview)});
 assert.equal(reads,1);
 assert.equal((await call(createGrowthEngineReadback({authorized:async()=>true,load:async()=>Buffer.from('{}')}))).status,503);
});

import {createGrowthGscReadback} from './growth-gsc-readback.mjs';
test('direct GSC owner route binds fixed property, isolates disabled/auth failures and caches readback',async()=>{
 const now=()=>Date.parse('2026-11-24T12:00:00.000Z');
 const token='synthetic-read-token';
 let calls=0;
 const fetchImpl=async(url,options)=>{
   calls++;
   const u=new URL(url);
   assert.equal(u.origin,'https://www.googleapis.com');
   assert.equal(options.redirect,'error');
   assert.equal(options.headers.Authorization,'Bearer '+token);
   if(options.method==='GET')return new Response(JSON.stringify({siteUrl:'sc-domain:capital-ai.online',permissionLevel:'siteOwner'}));
   const body=JSON.parse(options.body);
   assert.equal(body.dataState,'final');
   return new Response(JSON.stringify({rows:Array.from({length:7},(_,i)=>({keys:['2026-11-'+(14+i)],clicks:0,impressions:2,position:5}))}));
 };
 const env={GROWTH_GSC_READ_ENABLED:'true',GROWTH_GSC_READ_TOKEN:token};
 const api=(allowed,config=env)=>createGrowthGscReadback({authorized:async()=>allowed,env:config,fetchImpl,now});
 const path='https://capital-ai.online/api/profile/growth-intelligence/gsc-readback';
 async function call(handler,method='GET',query=''){
   const res={setHeader(){}};
   assert.equal(await handler.handle({method},res,new URL(path+query),(r,status,data)=>{r.status=status;r.data=data}),true);
   return res;
 }
 assert.equal((await call(api(false))).status,404);
 assert.equal((await call(api(true),'POST')).status,405);
 assert.equal((await call(api(true),'GET','?property=other')).status,400);
 assert.equal((await call(api(true,{}))).data.transport,'DISABLED');
 assert.equal((await call(api(true,{GROWTH_GSC_READ_ENABLED:'true'}))).data.transport,'AUTH_REQUIRED');
 assert.equal(calls,0);
 const handler=api(true);
 const read=await call(handler);
 assert.equal(read.data.status,'PROVIDER_READ_VERIFIED');
 assert.deepEqual(read.data.metrics,{clicks:0,impressions:14,ctr:0,position:5});
 assert.match(read.data.evidenceSha256,/^[a-f0-9]{64}$/);
 assert.doesNotMatch(JSON.stringify(read.data),/synthetic-read-token/);
 assert.deepEqual((await call(handler)).data,read.data);
 assert.equal(calls,2);
});

import {createGrowthConversionReadback} from './growth-owner-engine-readback.mjs';
test('owner conversion readback is opt-in, recovery gated, aggregate-only and graph compatible',async()=>{
 const on={CAPITAL_AI_GROWTH_CONVERSION_READBACK_ENABLED:'true',CAPITAL_AI_GROWTH_CONVERSION_RECOVERY_VERIFIED:'true'};
 const good={status:'RECORDED_CANDIDATES_ONLY',candidateRegistrations:2,candidatePaidSubscriptions:1,candidateInitialInvoiceCents:249,registrations:null,paidSubscriptions:null,revenueCents:null};
 const now=()=>Date.parse('2026-11-25T00:00:00.000Z');
 let reads=0;
 const readCandidates=async w=>{reads++;assert.deepEqual(w,{start:'2026-11-18T00:00:00.000Z',end:'2026-11-25T00:00:00.000Z'});return good;};
 const api=(over={})=>createGrowthConversionReadback({env:on,authorized:async()=>true,readCandidates,now,...over});
 async function call(h,method='GET',query=''){
   const res={headers:{},setHeader(k,v){this.headers[k]=v;}};
   assert.equal(await h.handle({method},res,new URL('https://capital-ai.online/api/profile/growth-intelligence/conversion-readback'+query),(r,status,data)=>{r.status=status;r.data=data;}),true);
   return res;
 }
 assert.equal((await call(api({authorized:async()=>false}))).status,404);
 assert.equal((await call(api({authorized:async()=>{throw Error('secret');}}))).status,404);
 assert.equal((await call(api(),'POST')).status,405);
 assert.equal((await call(api(),'GET','?user=other')).status,400);
 assert.equal((await call(api({env:{}}))).status,503);
 assert.equal((await call(api({env:{CAPITAL_AI_GROWTH_CONVERSION_READBACK_ENABLED:'true'}}))).status,503);
 assert.equal((await call(api({readCandidates:undefined}))).status,503);
 assert.equal(reads,0);
 const valid=await call(api());
 assert.equal(valid.status,200);assert.equal(reads,1);
 assert.match(valid.headers['Cache-Control'],/no-store/);
 assert.equal(valid.data.graphInput.contractVersion,'CAPITAL_AI_X_CONVERSION_CANDIDATES@1');
 assert.equal(valid.data.graphInput.candidatePaidSubscribers,1);
 assert.equal(valid.data.graphInput.paidSubscriptions,null);
 assert.equal(valid.data.graphInput.providerAuthentication,'NOT_PROVEN');
 assert.equal(valid.data.graphInput.costActivationAllowed,false);
 assert.equal(valid.data.graphExecution,'NOT_PROVEN');
 for(const bad of [{...good,userId:'secret'},{...good,registrations:2},{...good,candidatePaidSubscriptions:3},
   {...good,candidateInitialInvoiceCents:null},{...good,candidateRegistrations:'2'}]){
   const denied=await call(api({readCandidates:async()=>bad}));
   assert.equal(denied.status,503);assert.doesNotMatch(JSON.stringify(denied.data),/secret/);
 }
 assert.equal((await call(api({readCandidates:async()=>{throw Error('secret');}}))).status,503);
});

test('owner snapshot exposes only draft channel counts and source hash; no live metrics or self-promotion',()=>{
 const actual=buildOwnerEngineSnapshot(),p=actual.productChannels;
 assert.ok(p.products>0);assert.equal(p.mapped+p.researchQueue,p.products);assert.equal(p.liveMetrics,null);
 assert.deepEqual(validateEngineSnapshot(actual).productChannels,p);
 assert.throws(()=>validateEngineSnapshot({...actual,productChannels:{...p,liveMetrics:{sales:0}}}));
 assert.throws(()=>validateEngineSnapshot({...actual,productChannels:{...p,mapped:p.products+1}}));
 const {productChannels,marketplace,...legacy}=actual;assert.deepEqual(validateEngineSnapshot(legacy),legacy);
});

test('visual owner readback returns scene IDs only and rejects fabricated assets or activation',()=>{
 const actual=buildOwnerEngineSnapshot();
 assert.equal(actual.visualIntelligence.sceneIds.length,7);
 assert.deepEqual(validateEngineSnapshot(actual).visualIntelligence,actual.visualIntelligence);
 assert.throws(()=>validateEngineSnapshot({...actual,visualIntelligence:{...actual.visualIntelligence,actualMediaAssets:1}}));
 assert.throws(()=>validateEngineSnapshot({...actual,visualIntelligence:{...actual.visualIntelligence,publicPublishAllowed:true}}));
});


test('TRUST: marketplace catalog is private, fails closed on authority injection, URL spoofing and source mismatch',async()=>{
 const actual=buildOwnerEngineSnapshot(),c=actual.marketplace;
 assert.ok(Buffer.byteLength(JSON.stringify(actual))<=32768);
 assert.deepEqual(validateEngineSnapshot(actual).marketplace,c);
 for(const bad of [{...c,publicationAllowed:true},{...c,ownerApproval:'GRANTED'},{...c,spendCents:1},{...c,rows:[{...c.rows[0],url:'https://evil.invalid/'},...c.rows.slice(1)]},{...c,catalogSha256:'0'.repeat(64)}])assert.throws(()=>validateEngineSnapshot({...actual,marketplace:bad}));
 assert.throws(()=>validateEngineSnapshot({...actual,productChannels:{...actual.productChannels,sourceSha256:'0'.repeat(64)}}));
 let reads=0;const load=async()=>{reads++;return Buffer.from(JSON.stringify(actual));};
 const req={method:'GET'},path=new URL('https://capital-ai.online/api/profile/growth-intelligence/engine-readback');
 for(const authorized of [async()=>false,async()=>({role:'owner'}),async()=>{throw Error('synthetic');}]){const res={setHeader(){}};await createGrowthEngineReadback({authorized,load}).handle(req,res,path,(r,status)=>{r.status=status;});assert.equal(res.status,404);}
 assert.equal(reads,0);
});


test('distribution metadata fails closed even with recomputed digest',async()=>{
 const {createHash}=await import('node:crypto');
 const actual=buildOwnerEngineSnapshot();
 for(const change of [{distributionMode:'ALLOW_ALL'},{reviewedOn:'2026-02-30'},{policyNote:'x'.repeat(301)},{productTypes:['INVALID']}]){
  const rows=[{...actual.marketplace.rows[0],...change},...actual.marketplace.rows.slice(1)];
  const catalogSha256=createHash('sha256').update(JSON.stringify({sourceSha256:actual.marketplace.sourceSha256,rows})).digest('hex');
  assert.throws(()=>validateEngineSnapshot({...actual,marketplace:{...actual.marketplace,rows,catalogSha256}}));
 }
});

test('directory additions remain private, with human-only SaaSHub and one Microsoft entry',()=>{const actual=buildOwnerEngineSnapshot(),c=validateEngineSnapshot(actual).marketplace;assert.equal(c.rows.length,29);assert.equal(c.schema,'CAPITAL_AI_MARKETPLACE_CATALOG@2');assert.equal(c.rows.find(r=>r.id==='saasHub').distributionMode,'DISCOVERY_ONLY');assert.equal(c.rows.filter(r=>r.id==='microsoftMarketplace').length,1);assert.equal(c.rows.find(r=>r.id==='saasHub').automation,'HUMAN_ONLY_SUBMISSION_REQUIRED');assert.ok(c.rows.some(r=>r.id==='g2'));assert.ok(c.rows.some(r=>r.id==='capterra'));assert.equal(c.publicationAllowed,false);assert.equal(c.providerCalls,0);});

test('human-only directory cannot be promoted by a recomputed digest',async()=>{const {createHash}=await import('node:crypto');const actual=buildOwnerEngineSnapshot(),source=actual.marketplace;const rows=source.rows.map(r=>r.id==='saasHub'?{...r,automation:'API_SUBMISSION_DOCUMENTED'}:r);const catalogSha256=createHash('sha256').update(JSON.stringify({sourceSha256:source.sourceSha256,rows})).digest('hex');assert.throws(()=>validateEngineSnapshot({...actual,marketplace:{...source,rows,catalogSha256}}));});

test('policy review is bounded, source-bound and advisory; no automatic authority',()=>{
 const actual=buildOwnerEngineSnapshot().policyReview;
 assert.deepEqual(validatePolicyReview(actual),actual);
 assert.equal(actual.executionAllowed,false);
 assert.equal(actual.findings.find(f=>f.id==='QUALITY_SCOPE').status,'POTENTIAL_CONFLICT');
 assert.throws(()=>validatePolicyReview({...actual,permissionExpansion:true}));
 assert.throws(()=>validatePolicyReview({...actual,sourceDigest:'0'.repeat(64)}));
 assert.throws(()=>validatePolicyReview({...actual,findings:[...actual.findings,{id:'FAKE',status:'PASS'}]}));
 const synthetic=Object.fromEntries(Object.keys(POLICY_REVIEW_SOURCES).map(k=>[k,Buffer.from('unknown')]));
 assert.ok(buildPolicyReview(synthetic).findings.every(f=>f.status==='NOT_PROVEN'));
 assert.throws(()=>buildPolicyReview({}));
});

test('selective CODEOWNERS simulation is advisory and cannot self-approve',()=>{
 const base={paths:['AGENTS.md','src/main.tsx','server/security/a.mjs'],author:'Owner'};
 assert.equal(simulateSelectiveOwners({...base,reviewers:[{login:'OWNER',eligible:true}]}).status,'SELF_BLOCKADE_RISK');
 assert.equal(simulateSelectiveOwners({...base,reviewers:[{login:'Other',eligible:true}]}).status,'INDEPENDENT_REVIEW_REQUIRED');
 assert.deepEqual(simulateSelectiveOwners(base).matched,['AGENTS.md','server/security/a.mjs']);
 assert.equal(simulateSelectiveOwners({...base,paths:['src/main.tsx']}).activationAllowed,false);
 assert.throws(()=>simulateSelectiveOwners({...base,paths:['../secret']}));
});
test('live policy projection never confuses security CodeQL with quality or drift with success',()=>{
 const expected={pr:1049,head:'a'.repeat(40),main:'b'.repeat(40)},repo={full_name:'SvenKulessa/Capital-AI'};
 const pr={number:1049,head:{sha:expected.head,repo},base:{sha:expected.main,ref:'main',repo}};
 const main={object:{sha:expected.main}};
 const ruleset={id:24259174,enforcement:'active',target:'branch',conditions:{ref_name:{include:['~DEFAULT_BRANCH'],exclude:[]}},rules:[{type:'code_quality',parameters:{severity:'warnings'}}]};
 const q={id:1,head_sha:expected.head,name:'CodeQL - Code Quality / Analyze',status:'completed',conclusion:'success',app:{slug:'github-code-quality',owner:{login:'github'}}};
 const input={expected,pr,main,ruleset,checks:[q],complete:true};
 assert.equal(projectLivePolicyEvidence(input).quality,'NATIVE_CHECK_SUCCESS');
 assert.equal(projectLivePolicyEvidence(input).qualityRuleEvaluation,'NOT_PROVEN');
 assert.equal(projectLivePolicyEvidence({...input,checks:[{...q,name:'CodeQL'}]}).quality,'NOT_PROVEN');
 assert.equal(projectLivePolicyEvidence({...input,checks:[{...q,app:{slug:'untrusted'}}]}).quality,'NOT_PROVEN');
 assert.equal(projectLivePolicyEvidence({...input,checks:[q,q]}).quality,'NOT_PROVEN');
 assert.equal(projectLivePolicyEvidence({...input,complete:false}).status,'NOT_PROVEN');
 assert.equal(projectLivePolicyEvidence({...input,main:{object:{sha:'c'.repeat(40)}}}).status,'NOT_PROVEN');
 assert.equal(projectLivePolicyEvidence(input).executionAllowed,false);
});
test('live policy transport is bounded GET-only and denied access stays unproven',async()=>{
 let calls=0;
 const result=await collectLivePolicyEvidence({expected:{pr:1049,head:'a'.repeat(40),main:'b'.repeat(40)},token:'fixture',fetchImpl:async(url,opts)=>{calls++;assert.ok(url.startsWith('https://api.github.com/repos/SvenKulessa/Capital-AI/'));assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');return {ok:false};}});
 assert.equal(result.status,'NOT_PROVEN');assert.ok(calls<=3);
});
test('deterministic source is not a live hydration or policy authority claim',()=>{
 const report=buildOwnerEngineSnapshot().policyReview;
 assert.equal(report.findings.find(f=>f.id==='SSR_INITIAL_TIME').status,'SOURCE_SIGNAL');
 assert.equal(report.runtime,'NOT_PROVEN');
 assert.throws(()=>validatePolicyReview({...report,executionAllowed:true}));
 assert.throws(()=>validatePolicyReview({...report,runtime:'VERIFIED'}));
});

test('owner receipt endpoint denies unauthorized, wrong origin, disabled host and tampered options',async()=>{
 const snapshot=buildOwnerEngineSnapshot(),report=projectPolicyReview(snapshot.policyReview),finding=report.findings[0];
 const binding={repository:'SvenKulessa/Capital-AI',taskId:'fixture:policy',pr:1049,head:'a'.repeat(40),main:'b'.repeat(40),sourceDigest:report.sourceDigest};
 const draft={requestId:'00000000-0000-4000-8000-000000000001',sourceDigest:report.sourceDigest,decisions:[{id:finding.id,option:finding.recommendation}]};
 const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
 let writes=0;
 const record=async(receipt,context)=>{writes++;assert.equal(context.owner_authenticated,true);assert.equal(receipt.head,binding.head);assert.equal(receipt.executionAllowed,false);return {status:'RECORDED_DOCUMENTATION',digest:createHash('sha256').update(canonical(receipt)).digest('hex'),executionAllowed:false};};
 const defaults={authorized:async()=>true,sameOrigin:()=>true,load:async()=>Buffer.from(JSON.stringify(snapshot)),resolvePolicyBinding:async()=>binding,recordPolicyReceipt:record,clock:()=>100000};
 async function call(overrides={},payload=draft){
  const api=createGrowthEngineReadback({...defaults,...overrides});
  const req={method:'POST',headers:{'content-type':'application/json'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(payload));}};
  const res={setHeader(){}};
  await api.handle(req,res,new URL('https://capital-ai.online/api/profile/growth-intelligence/policy-decision'),(r,status,data)=>{r.status=status;r.data=data;});return res;
 }
 assert.equal((await call({authorized:async()=>false})).status,404);
 assert.equal((await call({sameOrigin:()=>false})).status,403);
 assert.equal((await call({recordPolicyReceipt:undefined})).status,503);
 assert.equal((await call({}, {...draft,executionAllowed:true})).status,422);
 assert.equal((await call({}, {...draft,decisions:[{id:finding.id,option:'MERGE'}]})).status,422);
 assert.equal((await call({}, {...draft,sourceDigest:'0'.repeat(64)})).status,422);
 assert.equal(writes,0);
 const ok=await call();assert.equal(ok.status,200);assert.equal(ok.data.executionAllowed,false);assert.equal(writes,1);
 assert.equal((await call({recordPolicyReceipt:async()=>({status:'RECORDED_DOCUMENTATION',digest:'c'.repeat(64),executionAllowed:false})})).status,422);
});
test('resume readback rejects drift and does not grant authority',async()=>{
 const expected={pr:1049,head:'a'.repeat(40),main:'b'.repeat(40)};
 const result={status:'SOURCE_CORRELATED',repository:'SvenKulessa/Capital-AI',...expected,rulesDigest:'c'.repeat(64),executionAllowed:false,authority:'ADVISORY_ONLY',quality:'NOT_PROVEN'};
 assert.equal((await resumePolicyReadback(expected,async()=>result)).status,'SOURCE_CORRELATED');
 assert.equal((await resumePolicyReadback(expected,async()=>({...result,head:'d'.repeat(40)}))).status,'NOT_PROVEN');
 assert.equal((await resumePolicyReadback(expected,async()=>({...result,executionAllowed:true}))).status,'NOT_PROVEN');
});

test('receipt timeout recovery uses original durable timestamp and rejects changed intent',async()=>{
 const report=projectPolicyReview(buildOwnerEngineSnapshot().policyReview),finding=report.findings[0];
 const binding={repository:'SvenKulessa/Capital-AI',taskId:'fixture:policy',pr:1049,head:'a'.repeat(40),main:'b'.repeat(40),sourceDigest:report.sourceDigest};
 const draft={requestId:'00000000-0000-4000-8000-000000000001',sourceDigest:report.sourceDigest,decisions:[{id:finding.id,option:finding.recommendation}]};
 const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
 let saved;
 const record=async receipt=>{if(!saved){saved=receipt;throw Error('RESPONSE_TIMEOUT_AFTER_COMMIT');}return {status:'DUPLICATE_DOCUMENTATION',receipt:saved,digest:createHash('sha256').update(canonical(saved)).digest('hex'),executionAllowed:false};};
 await assert.rejects(issuePolicyDecision({draft,report,binding,record,now:100}));
 const recovered=await issuePolicyDecision({draft,report,binding,record,now:500});
 assert.equal(recovered.status,'DUPLICATE_DOCUMENTATION');assert.equal(recovered.digest,createHash('sha256').update(canonical(saved)).digest('hex'));
 await assert.rejects(issuePolicyDecision({draft:{...draft,decisions:[{id:finding.id,option:finding.options.find(x=>x!==finding.recommendation)}]},report,binding,record,now:500}));
 await assert.rejects(issuePolicyDecision({draft,report,binding:{...binding,head:'d'.repeat(40)},record,now:500}));
});
test('explicit host candidate rechecks live scope and has no implicit activation',async()=>{
 const binding={repository:'SvenKulessa/Capital-AI',taskId:'fixture:policy',pr:1049,head:'a'.repeat(40),main:'b'.repeat(40),sourceDigest:'c'.repeat(64),rulesDigest:'d'.repeat(64)};
 const {rulesDigest,...fixed}=binding;
 let current=binding.head,rules=rulesDigest,writes=0;
 const host=createPolicyHostCandidate({binding,readLive:async()=>({...binding,head:current,status:'SOURCE_CORRELATED',rulesDigest:rules,authority:'ADVISORY_ONLY',executionAllowed:false}),persist:async()=>{writes++;return {}; }});
 assert.deepEqual(await host.resolvePolicyBinding({sourceDigest:binding.sourceDigest}),fixed);
 const receipt={...fixed,authority:'DOCUMENTATION_ONLY',executionAllowed:false},context={...fixed,owner_authenticated:true};
 current='e'.repeat(40);
 await assert.rejects(host.recordPolicyReceipt(receipt,context));assert.equal(writes,0);
 current=binding.head;rules='f'.repeat(64);
 await assert.rejects(host.recordPolicyReceipt(receipt,context));assert.equal(writes,0);
 rules=rulesDigest;
 await assert.rejects(host.recordPolicyReceipt(receipt,{...context,owner_authenticated:false}));
 await host.recordPolicyReceipt(receipt,context);assert.equal(writes,1);
});
