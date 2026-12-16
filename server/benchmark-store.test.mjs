import assert from 'node:assert/strict';
import test from 'node:test';
import { createBenchmarkStore } from './benchmark-store.mjs';

const env={
  SUPABASE_URL:'https://project.supabase.co',
  SUPABASE_SECRET_KEY:'sb_secret_test_0123456789012345678901234567890123456789',
};

function rpcFetch(calls) {
  return async (url, options) => {
    const target=new URL(String(url));
    calls.push({target,options,body:JSON.parse(String(options.body||'{}'))});
    if (target.pathname.endsWith('/capital_ai_list_benchmark_runs')) return Response.json([]);
    return Response.json({
      id:'11111111-1111-4111-8111-111111111111',
      userId:'00000000-0000-4000-8000-000000000001',
      tier:'starter',
      profileId:'CAPITAL_AI_EVENT_BACKBONE@1',
      repository:'SvenKulessa/Capital-AI',
      commitSha:'a'.repeat(40),
      status:'QUEUED',
      createdAt:'2026-10-06T08:01:24.000Z',
      usage:{measurementStatus:'PENDING'},
    });
  };
}

test('store fails closed without a supported Supabase admin credential',()=>{
  assert.equal(createBenchmarkStore({env:{SUPABASE_URL:'https://project.supabase.co'}}),null);
  assert.equal(createBenchmarkStore({env:{...env,SUPABASE_SECRET_KEY:'anon-key'}}),null);
});

test('create uses service-side RPC and generates the run id itself',async()=>{
  const calls=[];
  const store=createBenchmarkStore({
    env,
    fetchImpl:rpcFetch(calls),
    randomUUIDImpl:()=> '11111111-1111-4111-8111-111111111111',
  });
  const row=await store.create({
    userId:'00000000-0000-4000-8000-000000000001',
    tier:'starter',
    profileId:'CAPITAL_AI_EVENT_BACKBONE@1',
    repository:'SvenKulessa/Capital-AI',
    commitSha:'a'.repeat(40),
  });
  assert.equal(row.status,'QUEUED');
  assert.equal(calls[0].target.pathname,'/rest/v1/rpc/capital_ai_create_benchmark_run');
  assert.equal(calls[0].body._tier,'starter');
  assert.equal(calls[0].body._run_id,'11111111-1111-4111-8111-111111111111');
  assert.equal(calls[0].options.headers.apikey.startsWith('sb_secret_'),true);
  assert.equal('Authorization' in calls[0].options.headers,false);
});

test('list and get remain user-scoped at the RPC boundary',async()=>{
  const calls=[];
  const store=createBenchmarkStore({env,fetchImpl:rpcFetch(calls)});
  const userId='00000000-0000-4000-8000-000000000001';
  await store.getById(userId,'11111111-1111-4111-8111-111111111111');
  await store.list(userId,20);
  assert.equal(calls[0].body._user_id,userId);
  assert.equal(calls[1].body._user_id,userId);
  assert.equal(calls[1].body._limit,20);
});

test('uncalibrated usage can never charge credits',async()=>{
  const calls=[];
  const store=createBenchmarkStore({env,fetchImpl:rpcFetch(calls)});
  await store.recordUsage({
    runId:'11111111-1111-4111-8111-111111111111',
    status:'SUCCEEDED',
    resources:{wallTimeMs:100,cpuTimeMs:80,peakMemoryMiB:64,diskBytesWritten:0,networkBytes:0},
    cost:{computeEur:null,storageEur:null,networkEur:null,totalEur:null,pricingEvidenceRefs:[]},
    credits:{calibrated:false,unitsCharged:999},
  });
  const body=calls[0].body;
  assert.equal(body._credits_calibrated,false);
  assert.equal(body._units_charged,null);
  assert.equal(body._total_eur,null);
});

import {generateKeyPairSync,sign} from 'node:crypto';
import {createPersonalAnalyticsService} from './user-analysis-bindings.mjs';
import {readPersonalAnalyticsIdentity} from './cai-act-oauth-admission.mjs';
const paKeys=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const paJwk={...paKeys.publicKey.export({format:'jwk'}),kid:'pa',alg:'ES256',use:'sig'};
const paClient='11111111-1111-4111-8111-111111111111',paUser='22222222-2222-4222-8222-222222222222',paOther='33333333-3333-4333-8333-333333333333',paSession='44444444-4444-4444-8444-444444444444';
const paProject='https://ryzywoktpmyhwzxmstyu.supabase.co',paTime=2000000000;
const paScope='openid analytics:read';
function paToken(delta={},key=paKeys.privateKey){
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const data=enc({alg:'ES256',kid:'pa'})+'.'+enc({iss:paProject+'/auth/v1',aud:'https://capital-ai-uvsl.onrender.com/api/cai-act/mcp',client_id:paClient,sub:paUser,session_id:paSession,role:'authenticated',scope:paScope,iat:paTime-1,exp:paTime+60,...delta});
 return 'Bearer '+data+'.'+sign('sha256',Buffer.from(data),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
function paFixture(options={}){
 const calls=[];let checks=0;
 const env={SUPABASE_URL:paProject,SUPABASE_SECRET_KEY:'sb_secret_synthetic_fixture_1234567890',CAPITAL_AI_OAUTH_ALLOWED_CLIENT_IDS:paClient,CAI_ACT_OAUTH_BOOTSTRAP_ENABLED:'true',CAI_ACT_OAUTH_ADMISSION_ENABLED:'true',CAI_ACT_PERSONAL_ANALYTICS_ENABLED:'true',...options.env};
 const service=createPersonalAnalyticsService({env,now:()=>paTime*1000,fetchImpl:async(url,o)=>{
  const path=new URL(url).pathname,body=o.body?JSON.parse(o.body):null;calls.push({path,body});
  assert.equal(o.redirect,'error');assert.ok(o.signal instanceof AbortSignal);
  if(path.endsWith('/jwks.json'))return Response.json({keys:[paJwk]});
  if(path.endsWith('/capital_ai_read_oauth_binding')){checks++;return Response.json({clientId:paClient,userId:body.p_user_id,sessionId:paSession,clientActive:true,sessionActive:true,consentActive:true,sessionScopes:paScope,consentScopes:paScope,...options.binding,...(checks>1?options.second:{})});}
  if(path.endsWith('/capital_ai_list_benchmark_runs'))return Response.json(options.runs!==undefined?options.runs:[{id:'run-1',userId:body._user_id,status:'SUCCEEDED',secret:'private-fixture',ownerRevenue:98765}]);
  if(path.endsWith('/capital_ai_list_user_analysis_bindings'))return Response.json(options.bindings!==undefined?options.bindings:[{moduleId:'enterprise_scorer',dataScope:'USER_PRIVATE_ANALYSIS',executionEnabled:false,bindingEnabled:true,modelId:'private-fixture'}]);
  throw Error('unexpected RPC');
 }});
 return {service,calls};
}
const paRead=(f,delta={})=>f.service.read(paToken(delta));
const paDeny=async(f,delta={})=>assert.equal((await paRead(f,delta)).state,'DENIED');
test('PA01 default deny',async()=>{const f=paFixture({env:{CAI_ACT_PERSONAL_ANALYTICS_ENABLED:'false'}});await paDeny(f);assert.equal(f.calls.length,0);});
test('PA02 signed JWT required',async()=>{const f=paFixture();assert.equal((await f.service.read(paToken({},generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey))).state,'DENIED');assert.equal((await paRead(f)).state,'VERIFIED');});
test('PA03 issuer and audience',async()=>{for(const delta of [{iss:'https://invalid.example'},{aud:'authenticated'}])await paDeny(paFixture(),delta);});
test('PA04 client identity',async()=>paDeny(paFixture(),{client_id:paOther}));
test('PA05 expiry and revoked session',async()=>{await paDeny(paFixture(),{exp:paTime});await paDeny(paFixture({binding:{sessionActive:false}}));});
test('PA06 analytics scope token session consent',async()=>{await paDeny(paFixture(),{scope:'openid'});for(const field of ['sessionScopes','consentScopes'])await paDeny(paFixture({binding:{[field]:'openid'}}));});
test('PA07 absent consent',async()=>paDeny(paFixture({binding:{consentActive:false}})));
test('PA08 revoked client',async()=>paDeny(paFixture({binding:{clientActive:false}})));
test('PA09 forged identity arguments and capability',async()=>{const f=paFixture();assert.equal((await f.service.read(paToken(),{userId:paOther})).state,'DENIED');assert.equal(f.calls.length,0);assert.equal(readPersonalAnalyticsIdentity({authenticated:true},paTime*1000),null);});
test('PA10 user isolation and wrong upstream subject',async()=>{const f=paFixture();await paRead(f);await paRead(f,{sub:paOther});assert.deepEqual(f.calls.filter(x=>x.path.includes('list_')).map(x=>x.body._user_id),[paUser,paUser,paOther,paOther]);assert.equal((await paRead(paFixture({runs:[{id:'x',userId:paOther,status:'SUCCEEDED'}]}))).state,'NOT_PROVEN');});
test('PA11 owner data excluded',async()=>{const f=paFixture();const v=await paRead(f);assert.equal(v.analytics.benchmarkCount,1);assert.doesNotMatch(JSON.stringify(v),/ownerRevenue|98765/);assert.ok(f.calls.every(x=>!x.path.includes('owner')));});
test('PA12 credentials raw identities not serialized',async()=>{const v=await paRead(paFixture());assert.doesNotMatch(JSON.stringify(v),/private-fixture|sb_secret|22222222|modelId/);});
test('PA13 fresh consent before output',async()=>{const f=paFixture({second:{consentActive:false}});await paDeny(f);assert.equal(f.calls.filter(x=>x.path.includes('read_oauth_binding')).length,2);});
test('PA14 bounded reader results',async()=>{const f=paFixture({runs:Array.from({length:21},(_,i)=>({id:String(i),userId:paUser,status:'SUCCEEDED'}))});assert.equal((await paRead(f)).state,'NOT_PROVEN');assert.equal(f.calls.find(x=>x.path.includes('list_benchmark')).body._limit,20);});
test('PA15 malformed upstream not zero',async()=>{assert.deepEqual(await paRead(paFixture({runs:{error:'fixture'}})),{state:'NOT_PROVEN',analytics:null});const v=await paRead(paFixture({runs:[],bindings:[]}));assert.equal(v.analytics.benchmarkCount,0);});
test('PA16 read only and no activation',async()=>{const f=paFixture();const v=await paRead(f);assert.equal(v.analytics.executionEnabled,false);assert.ok(f.calls.every(x=>/\/(jwks\.json|capital_ai_read_oauth_binding|capital_ai_list_benchmark_runs|capital_ai_list_user_analysis_bindings)$/.test(x.path)));});
