import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyntheticNotionConsent } from './notion-content-consent.prototype.mjs';
const START=1_000_000;
const CLIENT='fixture_notion_content_client';
const session=(userId='fixture_user_a',sessionBinding='fixture_session_a')=>({
  source:'SYNTHETIC_BFF_VERIFIED',authenticated:true,sameOrigin:true,
  issuer:'fixture_capital_ai_bff',userId,sessionBinding,expiresAt:START+900_000,
});
const choice={client:CLIENT,workspaceId:'fixture_workspace_a',pageId:'fixture_page_a',explicitConsent:true};
const target={...choice,explicitExport:true};
const grant={source:'SYNTHETIC_PROVIDER_VERIFIED',authorized:true,revoked:false,client:CLIENT,
  workspaceId:choice.workspaceId,pageIds:[choice.pageId],capabilities:['insert_content']};
const callback=(state,g=grant)=>({client:CLIENT,state,grant:g});
function setup(){let t=START;return {api:createSyntheticNotionConsent({now:()=>t}),advance:d=>{t+=d;}};}
const reject=(result,reason)=>{assert.equal(result.mode,'COPY_ONLY');assert.equal(result.outcome,'DENIED');if(reason)assert.equal(result.reason,reason);};
test('explicit consent + exact session + one page: simulation only, never export',()=>{
  const {api}=setup(),a=session();const started=api.begin(a,choice);
  assert.equal(started.mode,'COPY_ONLY');assert.equal(started.outcome,'SIMULATED_CONSENT_PENDING');
  assert.match(started.state,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(api.complete(a,callback(started.state)).outcome,'SIMULATED_CONNECTED');
  assert.deepEqual(api.check(a,target,grant),{mode:'COPY_ONLY',outcome:'SIMULATED_TARGET_ELIGIBLE'});
});
test('no explicit intent, unknown client or foreign origin cannot initiate',()=>{
  const {api}=setup();reject(api.begin(session(),{...choice,explicitConsent:false}));
  reject(api.begin(session(),{...choice,client:'fixture_login_client'}));
  reject(api.begin({...session(),sameOrigin:false},choice));
});
test('unverified or expired session and fake scope rejected',()=>{
  const {api}=setup();
  for(const a of [null,{...session(),authenticated:false},{...session(),source:'BROWSER'},
    {...session(),expiresAt:START},{...session(),issuer:'fixture_wrong_issuer'}, {...session(),sessionBinding:undefined}])
    reject(api.begin(a,choice),'SESSION_OR_ORIGIN');
  reject(api.begin(session(),{...choice,workspaceId:'arbitrary-real-notion-id'}));
});
test('fresh nonces differ, replacement invalidates pending state',()=>{
  const {api}=setup(),a=session(),x=api.begin(a,choice),y=api.begin(a,choice);
  assert.notEqual(x.state,y.state);reject(api.complete(a,callback(x.state)),'STATE_OR_BINDING');
  assert.equal(api.complete(a,callback(y.state)).outcome,'SIMULATED_CONNECTED');
});
test('forged valid-shaped state, malformed and wrong client are rejected',()=>{
  const {api}=setup(),a=session(),x=api.begin(a,choice);
  reject(api.complete(a,callback('A'.repeat(43))),'STATE_OR_BINDING');
  reject(api.complete(a,callback('bad')),'STATE_OR_CLIENT');
  reject(api.complete(a,{...callback(x.state),client:'fixture_login_client'}),'STATE_OR_CLIENT');
  assert.equal(api.complete(a,callback(x.state)).outcome,'SIMULATED_CONNECTED');
});
test('cross-tenant or same account new session cannot consume victim state',()=>{
  const {api}=setup(),a=session(),x=api.begin(a,choice);
  reject(api.complete(session('fixture_user_b','fixture_session_b'),callback(x.state)),'STATE_OR_BINDING');
  reject(api.complete(session('fixture_user_a','fixture_session_new'),callback(x.state)),'STATE_OR_BINDING');
  assert.equal(api.complete(a,callback(x.state)).outcome,'SIMULATED_CONNECTED');
  reject(api.check(session('fixture_user_b','fixture_session_b'),target),'CONNECTION');
  reject(api.check(session('fixture_user_a','fixture_session_new'),target),'CONNECTION');
});
test('state cannot be reused after successful completion',()=>{
  const {api}=setup(),a=session(),x=api.begin(a,choice);
  assert.equal(api.complete(a,callback(x.state)).outcome,'SIMULATED_CONNECTED');
  reject(api.complete(a,callback(x.state)),'STATE_OR_BINDING');
});
test('invalid provider grant consumes state, scope cannot be escalated',()=>{
  for(const bad of [{...grant,source:'UNVERIFIED'}, {...grant,workspaceId:'fixture_other'},
    {...grant,pageIds:['fixture_other']}, {...grant,pageIds:[choice.pageId,'fixture_other']},
    {...grant,capabilities:['insert_content','read_all']}, {...grant,authorized:false},
    {...grant,revoked:true}, {...grant,client:'fixture_login_client'}]){
    const {api}=setup(),a=session(),x=api.begin(a,choice);
    reject(api.complete(a,callback(x.state,bad)),'GRANT_OR_SCOPE');
    reject(api.complete(a,callback(x.state)),'STATE_OR_BINDING');
    reject(api.check(a,target),'CONNECTION');
  }
});
test('state expiry and earlier session expiry reject completion',()=>{
  const {api,advance}=setup(),a=session(),x=api.begin(a,choice);
  advance(300000);reject(api.complete(a,callback(x.state)),'STATE_OR_BINDING');
  const short={...a,expiresAt:START+300001},y=api.begin(short,choice);
  assert.equal(y.expiresAt,short.expiresAt);advance(1);reject(api.complete(short,callback(y.state)),'SESSION');
});
test('only explicit exact target, same-origin and live session can check eligibility',()=>{
  const {api}=setup(),a=session(),x=api.begin(a,choice);api.complete(a,callback(x.state));
  for(const q of [{...target,explicitExport:false},{...target,workspaceId:'fixture_other'},
    {...target,pageId:'fixture_other'},{...target,client:'fixture_login_client'}])reject(api.check(a,q),'TARGET_OR_CONSENT');
  reject(api.check({...a,sameOrigin:false},target),'SESSION_OR_ORIGIN');
  reject(api.check({...a,expiresAt:START},target),'SESSION_OR_ORIGIN');
});
test('disconnect clears pending and connected; foreign request cannot revoke another',()=>{
  const {api}=setup(),a=session(),x=api.begin(a,choice);
  reject(api.disconnect({...a,sameOrigin:false}),'SESSION_OR_ORIGIN');
  api.disconnect(session('fixture_user_b','fixture_session_b'));
  assert.equal(api.complete(a,callback(x.state)).outcome,'SIMULATED_CONNECTED');
  assert.equal(api.disconnect(a).outcome,'SIMULATED_DISCONNECTED');
  reject(api.check(a,target),'CONNECTION');
  const y=api.begin(a,choice);api.disconnect(a);
  reject(api.complete(a,callback(y.state)),'STATE_OR_BINDING');
});
test('expired connection and process restart fail closed',()=>{
  const {api,advance}=setup(),a=session(),x=api.begin(a,choice);api.complete(a,callback(x.state));
  reject(setup().api.check(a,target),'CONNECTION');
  advance(300000);reject(api.check(a,target),'CONNECTION');
});
test('capacity bounded and expired pending state can be reclaimed',()=>{
  const {api,advance}=setup();
  for(let i=0;i<64;i++) assert.equal(api.begin(session('fixture_user_'+i,'fixture_session_'+i),choice).outcome,'SIMULATED_CONSENT_PENDING');
  reject(api.begin(session('fixture_user_excess','fixture_session_excess'),choice),'CAPACITY');
  advance(300000);assert.equal(api.begin(session('fixture_user_excess','fixture_session_excess'),choice).outcome,'SIMULATED_CONSENT_PENDING');
});

test('absent or revoked provider readback invalidates consent without pretending to revoke externally',()=>{
 for(const evidence of [undefined,{...grant,revoked:true},{...grant,workspaceId:'fixture_other'}]){
  const {api}=setup(),a=session(),x=api.begin(a,choice);api.complete(a,callback(x.state));
  reject(api.check(a,target,evidence),'PROVIDER_READBACK');
  reject(api.check(a,target,grant),'CONNECTION');
 }
});
test('combined connection and pending capacity remains bounded',()=>{
 const {api}=setup();
 for(let i=0;i<64;i++){
  const a=session('fixture_user_'+i,'fixture_session_'+i),x=api.begin(a,choice);
  assert.equal(api.complete(a,callback(x.state)).outcome,'SIMULATED_CONNECTED');
 }
 reject(api.begin(session('fixture_user_excess','fixture_session_excess'),choice),'CAPACITY');
});
test('objects coercible to fixture strings are not accepted as identity or state',()=>{
 const {api}=setup(),a=session(),x=api.begin(a,choice);
 reject(api.begin({...a,userId:{toString:()=>a.userId}},choice));
 reject(api.complete(a,callback({toString:()=>x.state})),'STATE_OR_CLIENT');
 assert.equal(api.complete(a,callback(x.state)).outcome,'SIMULATED_CONNECTED');
});
