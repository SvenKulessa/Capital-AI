import './cai-act-events.test.mjs';
import './cai-act-role-binding.test.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash,scryptSync} from 'node:crypto';
import {createOAuthAdmission,createOAuthAdmissionFromEnvironment} from './cai-act-oauth-admission.mjs';
import {createEventsEndpoint,eventsSchema} from '../packages/benchmark-core/candidates/cai-act-events-historical.mjs';
import {createServer} from 'node:http';
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const jwk={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'ES256',use:'sig'};
const clientId='11111111-1111-4111-8111-111111111111',userId='22222222-2222-4222-8222-222222222222',sessionId='33333333-3333-4333-8333-333333333333';
const time=2000000000;
const claims={iss:'https://ryzywoktpmyhwzxmstyu.supabase.co/auth/v1',aud:'https://capital-ai-uvsl.onrender.com/api/cai-act/mcp',client_id:clientId,sub:userId,session_id:sessionId,role:'authenticated',scope:'openid',iat:time-1,exp:time+60};
const binding={clientId,userId,sessionId,clientActive:true,sessionActive:true,consentActive:true,sessionScopes:'openid',consentScopes:'openid'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function token(c={},h={},key=privateKey){const data=enc({alg:'ES256',kid:'fixture',...h})+'.'+enc({...claims,...c});return 'Bearer '+data+'.'+sign('sha256',Buffer.from(data),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');}
const make=(o={})=>createOAuthAdmission({enabled:true,clientId,requiredScopes:['openid'],readKey:async()=>jwk,readBinding:async()=>binding,now:()=>time*1000,...o});
const denied={authenticated:false,authorityGranted:false,transportAllowed:false};
test('OAuth admission authenticates signed fixture without granting authority or transport',async()=>assert.deepEqual(await make()(token()),{authenticated:true,authorityGranted:false,transportAllowed:false}));
test('OAuth admission defaults off and rejects missing trusted dependencies',async()=>{for(const opts of [{enabled:false},{enabled:undefined},{readKey:null},{readBinding:null},{requiredScopes:[]},{clientId:''}])assert.deepEqual(await make(opts)(token()),denied);});
test('OAuth admission denies forged signatures and untrusted JOSE headers',async()=>{const other=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey;for(const t of [token({}, {},other),token({}, {alg:'none'}),token({}, {jku:'https://attacker.example'}),token({}, {crit:['x']}), 'Bearer invalid'])assert.deepEqual(await make()(t),denied);});
test('OAuth admission denies wrong issuer audience client subject session role time and scope',async()=>{for(const c of [{iss:'https://attacker.example'},{aud:'authenticated'},{aud:[claims.aud]},{client_id:userId},{sub:'invalid'},{session_id:'invalid'},{role:'service_role'},{exp:time},{iat:time+1},{nbf:time+1},{exp:time+7200},{scope:'email'}])assert.deepEqual(await make()(token(c)),denied);});
test('OAuth admission denies revoked or mismatched bindings and provider failures',async()=>{for(const b of [{clientActive:false},{sessionActive:false},{consentActive:false},{sessionId:userId},{userId:clientId},{clientId:sessionId},{sessionScopes:'email'},{consentScopes:'email'}])assert.deepEqual(await make({readBinding:async()=>({...binding,...b})})(token()),denied);for(const opts of [{readKey:async()=>null},{readBinding:async()=>null},{readBinding:async()=>{throw Error('offline')}},{readKey:async()=>{throw Error('offline')}}])assert.deepEqual(await make(opts)(token()),denied);});

test('OAuth admission bounds both readers and aborts timed out calls',async()=>{
  for(const name of ['readKey','readBinding']){
    let signal;
    const reader=({signal:s})=>{signal=s;return new Promise(()=>{});};
    assert.deepEqual(await make({readerTimeoutMs:20,[name]:reader})(token()),denied);
    assert.equal(signal.aborted,true);
  }
});
test('OAuth admission rejects invalid timeout configuration and late reader resolution',async()=>{
  for(const readerTimeoutMs of [0,-1,5001,NaN,Infinity,'20'])assert.deepEqual(await make({readerTimeoutMs})(token()),denied);
  let resolve;
  const result=await make({readerTimeoutMs:20,readBinding:()=>new Promise(r=>{resolve=r;})})(token());
  resolve(binding);
  assert.deepEqual(result,denied);
});

const runtimeEnv={CAI_ACT_OAUTH_BOOTSTRAP_ENABLED:'true',CAI_ACT_OAUTH_ADMISSION_ENABLED:'true',
  CAI_ACT_ENABLED:'true',SUPABASE_URL:'https://ryzywoktpmyhwzxmstyu.supabase.co',
  SUPABASE_SECRET_KEY:'sb_secret_synthetic_fixture_1234567890',CAPITAL_AI_OAUTH_ALLOWED_CLIENT_IDS:clientId};
function upstream(options={}) {
  const calls=[];
  const fetchImpl=async(url,o)=>{
    calls.push({url:String(url),method:o.method,body:o.body});
    assert.equal(o.redirect,'error');
    assert.ok(o.signal instanceof AbortSignal);
    if(url.endsWith('/.well-known/jwks.json')) {
      assert.equal(o.headers.apikey,undefined);
      return Response.json({keys:options.keys??[jwk]});
    }
    assert.equal(url,'https://ryzywoktpmyhwzxmstyu.supabase.co/rest/v1/rpc/capital_ai_read_oauth_binding');
    assert.equal(o.method,'POST');
    assert.equal(o.headers.apikey,runtimeEnv.SUPABASE_SECRET_KEY);
    assert.equal(o.headers.Authorization,undefined);
    assert.deepEqual(JSON.parse(o.body),{p_client_id:clientId,p_user_id:userId,p_session_id:sessionId});
    return Response.json(options.binding===undefined?binding:options.binding,{status:options.status??200});
  };
  return {calls,fetchImpl};
}
test('production OAuth readers use fixed JWKS and service-only binding RPC',async()=>{
  const f=upstream();
  const admit=createOAuthAdmissionFromEnvironment(runtimeEnv,{fetchImpl:f.fetchImpl,now:()=>time*1000});
  assert.deepEqual(await admit(token()),{authenticated:true,authorityGranted:false,transportAllowed:false});
  assert.equal(f.calls.length,2);
  assert.ok(!JSON.stringify(f.calls).includes('sb_secret'));
});
test('production readers fail closed on missing flag config, multiple clients and foreign project without network',async()=>{
  for(const delta of [{CAI_ACT_OAUTH_ADMISSION_ENABLED:'false'},{CAI_ACT_OAUTH_ADMISSION_ENABLED:'TRUE'},
    {CAI_ACT_OAUTH_BOOTSTRAP_ENABLED:'false'},{SUPABASE_URL:'https://attacker.example'},
    {SUPABASE_SECRET_KEY:''},{CAPITAL_AI_OAUTH_ALLOWED_CLIENT_IDS:clientId+','+userId}]) {
    const f=upstream();
    const admit=createOAuthAdmissionFromEnvironment({...runtimeEnv,...delta},{fetchImpl:f.fetchImpl,now:()=>time*1000});
    assert.deepEqual(await admit(token()),denied);assert.equal(f.calls.length,0);
  }
});
test('production readers reject ambiguous keys, revoked rows, absent RPC and project failures',async()=>{
  for(const o of [{keys:[jwk,jwk]},{binding:null},{binding:{...binding,consentActive:false}},{status:404}]) {
    const f=upstream(o);
    assert.deepEqual(await createOAuthAdmissionFromEnvironment(runtimeEnv,{fetchImpl:f.fetchImpl,now:()=>time*1000})(token()),denied);
  }
  assert.deepEqual(await createOAuthAdmissionFromEnvironment(runtimeEnv,{fetchImpl:async()=>{throw Error('offline');},now:()=>time*1000})(token()),denied);
});
async function connection(t, env=runtimeEnv, adapter) {
  let effects=0;
  const f=upstream();
  const endpoint=createEventsEndpoint(env,{admitOAuth:adapter??createOAuthAdmissionFromEnvironment(env,{fetchImpl:f.fetchImpl,now:()=>time*1000}),
    open:()=>{effects++;throw Error('must not open transport DB');},send:()=>{effects++;throw Error('must not send');}});
  const server=createServer(endpoint.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url='http://127.0.0.1:'+server.address().port+'/api/cai-act/mcp';
  const request=async(method,params={},bearer=token())=>{
    const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',Authorization:bearer},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    return {status:r.status,body:await r.json(),challenge:r.headers.get('www-authenticate')};
  };
  return {request, effects:()=>effects, calls:f.calls};
}
test('real HTTP OAuth handshake exposes only read-only connection tool; legacy transport is unreachable',async t=>{
  const f=await connection(t);
  const init=await f.request('initialize',{protocolVersion:'2025-11-25'});
  assert.equal(init.status,200);assert.equal(init.body.result.protocolVersion,'2025-11-25');
  assert.deepEqual(init.body.result.capabilities,{tools:{}});
  const list=await f.request('tools/list');
  assert.deepEqual(list.body.result.tools.map(t=>t.name),['cai_act_connection_status']);
  assert.equal(list.body.result.tools[0].annotations.readOnlyHint,true);
  const status=await f.request('tools/call',{name:'cai_act_connection_status',arguments:{}});
  const {runtimeReadback,...connectionStatus}=JSON.parse(status.body.result.content[0].text);
  assert.deepEqual(connectionStatus,{authenticated:true,authorityGranted:false,transportAllowed:false,targetChatBinding:'NOT_PROVEN',receipt:'CONNECTION_CHECK_ONLY'});
  assert.deepEqual(runtimeReadback,{
    schema:'CAI_ACT_RUNTIME_READBACK@1',sourceSha:null,sourceShaStatus:'NOT_PROVEN',
    protocolLane:'LEGACY_OAUTH',flags:{
      CAI_ACT_OAUTH_BOOTSTRAP_ENABLED:'true',CAI_ACT_OAUTH_ADMISSION_ENABLED:'true',
      CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'UNSET',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'UNSET',CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED:'UNSET',
      CAI_ACT_OAUTH_BINDING_ENABLED:'UNSET',CAI_ACT_ENABLED:'true'
    },effective:{conversationProbe:false,mcp2Discovery:false,legacyEnrollmentFlagGate:false,mcp2EnrollmentFlagGate:false,optionalLaneConflict:false},
    offeredTools:['cai_act_connection_status'],catalogScope:'SERVER_CURRENT_PROTOCOL_ONLY',clientCatalogVerified:false
  });
  for(const method of ['events/list','events/subscribe','events/unsubscribe','tasks/claim']) {
    assert.equal((await f.request(method)).body.error.code,-32601);
  }
  assert.equal((await f.request('tools/call',{name:'cai_act_connection_status',arguments:{role:'A'}})).body.error.code,-32601);
  assert.equal((await f.request('tools/call',{name:'ack',arguments:{}})).body.error.code,-32601);
  assert.equal(f.effects(),0);
});
test('real HTTP OAuth rejects forged, wrong-resource and legacy bearers with discovery challenge',async t=>{
  const f=await connection(t);
  for(const bearer of ['Bearer invalid','Bearer '+ '1'.repeat(64),token({aud:'authenticated'}),token({client_id:userId}),token({exp:time})]) {
    const r=await f.request('initialize',{},bearer);assert.equal(r.status,401);assert.equal(r.body.error,'invalid_token');
    assert.match(r.challenge,/oauth-protected-resource\/api\/cai-act\/mcp/);
  }
  assert.equal(f.effects(),0);
});
test('OAuth admission-only configuration and hostile admission results cannot enable legacy transport',async t=>{
  for(const adapter of [async()=>({authenticated:true,authorityGranted:true,transportAllowed:false}),async()=>{throw Error('offline');}]) {
    const f=await connection(t,{...runtimeEnv,CAI_ACT_OAUTH_BOOTSTRAP_ENABLED:'false'},adapter);
    assert.equal((await f.request('initialize')).status,401);assert.equal(f.effects(),0);
  }
});
test('real BFF constructs production OAuth readers and admits the signed fixture through its MCP route',async t=>{
  const {createApp}=await import('./index.mjs');
  const f=upstream();
  // Use real wall time for the production construction path.
  const now=Math.floor(Date.now()/1000), bearer=token({iat:now-1,exp:now+60});
  const server=createApp(undefined,{env:runtimeEnv,fetchImpl:f.fetchImpl});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/cai-act/mcp',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:bearer},
    body:JSON.stringify({jsonrpc:'2.0',id:8,method:'tools/list',params:{}}),
  });
  assert.equal(r.status,200);assert.equal((await r.json()).result.tools[0].name,'cai_act_connection_status');
  assert.equal(f.calls.filter(c=>c.url.endsWith('/.well-known/jwks.json')||c.url.endsWith('/rpc/capital_ai_read_oauth_binding')).length,2);
});


// Synthetic OAuth sessions and callbacks: these tests do not attest a live chat.
import {DatabaseSync} from 'node:sqlite';
const digest = value => createHash('sha256').update(value).digest('hex');
const secretPin = (secret, keyHex='9'.repeat(64)) => {
  const salt=Buffer.concat([Buffer.from('CAI-ACT/ENROLLMENT/v2/webhook-pin\0'),Buffer.from(keyHex,'hex')]);
  return scryptSync(Buffer.from(secret.slice(6),'base64'),salt,32,{N:16384,r:8,p:1,maxmem:32*1024*1024}).toString('hex');
};
const secondSession='44444444-4444-4444-8444-444444444444';
const identityDigest = session => digest(JSON.stringify([claims.iss,clientId,userId,session]));
test('verified connection tuple proof is frozen and excluded from public serialization',async()=>{
  const a=await make()(token());
  assert.equal(a.verifiedIdentity.sha256,identityDigest(sessionId));
  assert.equal(a.verifiedIdentity.expiresAtMs,claims.exp*1000);
  assert.ok(Object.isFrozen(a.verifiedIdentity));
  assert.deepEqual(Object.keys(a),['authenticated','authorityGranted','transportAllowed']);
  assert.ok(!JSON.stringify(a).includes(userId));
  assert.ok(!(await make()(token({aud:'authenticated'}))).verifiedIdentity);
});
async function enrollmentFixture(t) {
  const env={...runtimeEnv,CAI_ACT_ENABLED:'false',CAI_ACT_OAUTH_BINDING_ENABLED:'true',
    CAI_ACT_SEAL_KEY_HEX:'9'.repeat(64),CAI_ACT_CALLBACK_HOST:'callbacks.example.org',RENDER_GIT_COMMIT:'1'.repeat(40)};
  const manifest={repository:'SvenKulessa/Capital-AI',contextId:'CAI-ORCH-20261213-7F42A1',
    sourceSha:'1'.repeat(40),tenantSha256:'8'.repeat(64),issuedAtMs:time*1000,expiresAtMs:(time+60)*1000,
    roles:{A:{identitySha256:identityDigest(sessionId),targetSha256:digest('synthetic-target-A'),callbackSha256:digest('https://callbacks.example.org/A'),secretScryptHex:secretPin('whsec_'+Buffer.alloc(32,1).toString('base64'))},
           B:{identitySha256:identityDigest(secondSession),targetSha256:digest('synthetic-target-B'),callbackSha256:digest('https://callbacks.example.org/B'),secretScryptHex:secretPin('whsec_'+Buffer.alloc(32,2).toString('base64'))}}};
  const save=()=>{env.CAI_ACT_OAUTH_TARGET_BINDINGS_JSON=JSON.stringify(manifest);};save();
  let clock=time*1000, challenges=0, applications=0, opened=0, revoked=false, onChallenge=()=>{};
  const db=new DatabaseSync(':memory:');db.exec(eventsSchema);
  const admit=make({now:()=>clock,readBinding:async x=>({...binding,sessionId:x.sessionId,consentActive:!revoked})});
  const endpoint=createEventsEndpoint(env,{admitOAuth:admit,now:()=>clock,open:()=>{opened++;return db;},
    send:async(_url,_headers,body)=>{const event=JSON.parse(body);if(!event.challenge){applications++;throw Error('no task delivery');}
      challenges++;await onChallenge();return {status:200,body:JSON.stringify({challenge:event.challenge})};}});
  const server=createServer(endpoint.handle);await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(()=>{endpoint.close();r();})));
  const request=async(role,method,params={},extraHeaders={})=>{
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/cai-act/mcp',{
      method:'POST',headers:{'content-type':'application/json',Authorization:token({session_id:role==='B'?secondSession:sessionId}),...extraHeaders},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    return {status:response.status,body:await response.json()};
  };
  const params=role=>({name:role==='A'?'cai.result':'cai.task',arguments:{repository:'SvenKulessa/Capital-AI'},
    delivery:{mode:'webhook',url:'https://callbacks.example.org/'+role,secret:'whsec_'+Buffer.alloc(32,role==='A'?1:2).toString('base64')}});
  return {env,manifest,save,request,params,db,counts:()=>({challenges,applications,opened}),advance:ms=>{clock+=ms;},revoke:()=>{revoked=true;},afterChallenge:fn=>{onChallenge=fn;}};
}
test('OAuth enrollment reuses the existing subscription store and never exposes task tools',async t=>{
  const f=await enrollmentFixture(t);
  assert.deepEqual((await f.request('A','initialize')).body.result.capabilities,{tools:{},events:{}});
  const tools=(await f.request('A','tools/list')).body.result.tools;
  assert.deepEqual(tools.map(x=>x.name),['cai_act_connection_status','cai_act_binding_identity']);
  assert.ok(tools.every(x=>x.annotations.readOnlyHint));
  for(const role of ['A','B']){
    const identity=JSON.parse((await f.request(role,'tools/call',{name:'cai_act_binding_identity',arguments:{}})).body.result.content[0].text);
    assert.equal(identity.connectionIdentitySha256,identityDigest(role==='B'?secondSession:sessionId));
    assert.equal(identity.authorityGranted,false);assert.equal(identity.transportAllowed,false);assert.equal(identity.targetChatBinding,'NOT_PROVEN');
    const result=await f.request(role,'events/subscribe',f.params(role));assert.ok(result.body.result?.id);
    assert.equal(Date.parse(result.body.result.refreshBefore),(time+60)*1000);
  }
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,2);
  const sealed=f.db.prepare('select sealed from cai_sub').all().map(x=>Buffer.from(x.sealed).toString()).join('');
  assert.ok(!sealed.includes('whsec_')&&!sealed.includes('https:'));
  for(const name of ['offer','claim','ack','status']) assert.equal((await f.request('A','tools/call',{name,arguments:{}})).body.error.code,-32601);
  assert.equal(f.counts().applications,0);assert.equal(f.counts().challenges,2);
});
test('OAuth enrollment fails closed for duplicate identities, targets, callbacks, wrong project and expired grants',async t=>{
  const f=await enrollmentFixture(t);const original=JSON.stringify(f.manifest);
  for(const field of ['identitySha256','targetSha256','callbackSha256','secretScryptHex']){
    f.manifest.roles.B[field]=f.manifest.roles.A[field];f.save();
    assert.equal((await f.request('A','events/list')).body.error.code,-32602);
    Object.assign(f.manifest,JSON.parse(original));
  }
  for(const delta of [{repository:'other/repo'},{contextId:'another-project'},
    {expiresAtMs:time*1000},{expiresAtMs:(time+3601)*1000},{issuedAtMs:(time+1)*1000},{sourceSha:'2'.repeat(40)},{tenantSha256:'0'.repeat(64)}]){
    Object.assign(f.manifest,delta);f.save();assert.equal((await f.request('A','events/list')).body.error.code,-32602);
    Object.assign(f.manifest,JSON.parse(original));
  }
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
});
test('OAuth role substitution, callback replacement and repository injection never contact a receiver',async t=>{
  const f=await enrollmentFixture(t);
  for(const change of [p=>{p.name='cai.task';},p=>{p.delivery.url='https://callbacks.example.org/B';},
    p=>{p.arguments.repository='attacker/repo';},p=>{p.arguments.role='B';},p=>{p.delivery.url='https://127.0.0.1/A';}]){
    const p=f.params('A');change(p);assert.ok((await f.request('A','events/subscribe',p)).body.error);
  }
  assert.equal(f.counts().challenges,0);assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
});
test('OAuth registration refresh and unsubscribe are scoped; configuration rotation and token expiry revoke access',async t=>{
  const f=await enrollmentFixture(t);const first=(await f.request('A','events/subscribe',f.params('A'))).body.result;
  assert.equal((await f.request('A','events/subscribe',f.params('A'))).body.result.id,first.id);
  const remove=f.params('A');delete remove.delivery.secret;
  assert.ok((await f.request('B','events/unsubscribe',remove)).body.error);
  assert.deepEqual((await f.request('A','events/unsubscribe',remove)).body.result,{});
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
  f.manifest.roles.A.identitySha256=digest('other session');f.save();
  assert.ok((await f.request('A','events/list')).body.error);
  f.advance(60000);assert.equal((await f.request('A','events/list')).status,401);
});
test('OAuth enrollment feature off or absent approved manifest preserves connection-only mode',async t=>{
  for(const flag of ['false','true']){
    const f=await enrollmentFixture(t);f.env.CAI_ACT_OAUTH_BINDING_ENABLED=flag;delete f.env.CAI_ACT_OAUTH_TARGET_BINDINGS_JSON;
    assert.deepEqual((await f.request('A','initialize')).body.result.capabilities,{tools:{}});
    assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.error);
    assert.equal(f.counts().opened,0);assert.equal(f.counts().challenges,0);
  }
});

test('OAuth pending callback collects only hashes without opening storage or contacting a receiver',async t=>{
  const f=await enrollmentFixture(t);f.manifest.roles.A.callbackSha256=null;f.manifest.roles.A.secretScryptHex=null;f.save();
  const r=await f.request('A','events/subscribe',f.params('A'));
  assert.equal(r.body.error.data.callbackSha256,digest(f.params('A').delivery.url));
  assert.equal(r.body.error.data.secretScryptHex,secretPin(f.params('A').delivery.secret));
  assert.equal(r.body.error.data.receipt,'HASH_COLLECTION_ONLY_NOT_SUBSCRIPTION');
  assert.equal(r.body.error.data.transportAllowed,false);
  assert.ok(!JSON.stringify(r.body).includes('whsec_')&&!JSON.stringify(r.body).includes('https:'));
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
});
test('OAuth unapproved signing secret cannot refresh or replace a stored callback',async t=>{
  const f=await enrollmentFixture(t);assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.result);
  const p=f.params('A');p.delivery.secret=f.params('B').delivery.secret;
  assert.ok((await f.request('A','events/subscribe',p)).body.error);
  assert.equal(f.counts().challenges,1);
});

test('OAuth consent revoked during callback verification cannot commit an active receiver',async t=>{
  const f=await enrollmentFixture(t);f.afterChallenge(()=>f.revoke());
  assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.error);
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
  assert.equal(f.counts().applications,0);
});

test('OAuth enrollment denies old unkeyed pins and invalidates approved pins on seal-key rotation',async t=>{
  const f=await enrollmentFixture(t);
  const a=f.manifest.roles.A;
  a.secretSha256=digest(f.params('A').delivery.secret);
  delete a.secretScryptHex;f.save();
  assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.error);
  delete a.secretSha256;
  a.secretHmacSha256='7'.repeat(64);f.save();
  assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.error);
  delete a.secretHmacSha256;
  a.secretScryptHex=digest(f.params('A').delivery.secret);f.save();
  assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.error);
  a.secretScryptHex=secretPin(f.params('A').delivery.secret);f.save();
  f.env.CAI_ACT_SEAL_KEY_HEX='a'.repeat(64);
  assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.error);
  assert.equal(f.counts().challenges,0);
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
});

test('OAuth enrollment scope cache never preserves a prior approval after seal-key rotation',async t=>{
  const f=await enrollmentFixture(t);
  const old=(await f.request('A','events/subscribe',f.params('A'))).body.result;
  assert.ok(old?.id);
  f.env.CAI_ACT_SEAL_KEY_HEX='a'.repeat(64);
  assert.ok((await f.request('A','events/subscribe',f.params('A'))).body.error);
  for(const role of ['A','B']) f.manifest.roles[role].secretScryptHex=secretPin(f.params(role).delivery.secret,f.env.CAI_ACT_SEAL_KEY_HEX);
  f.save();
  const next=(await f.request('A','events/subscribe',f.params('A'))).body.result;
  assert.ok(next?.id);
  assert.notEqual(next.id,old.id);
  assert.equal(f.counts().challenges,2);
  assert.equal(f.counts().applications,0);
});

test('conversation probe is separately opt-in, diagnostic only and never grants enrollment',async t=>{
  const f=await enrollmentFixture(t);
  f.env.CAI_ACT_OAUTH_BINDING_ENABLED='false';
  delete f.env.CAI_ACT_OAUTH_TARGET_BINDINGS_JSON;
  const name='cai_act_conversation_probe';
  const params=(session,subject='synthetic-subject')=>({name,arguments:{},_meta:{'openai/session':session,'openai/subject':subject}});
  const read=async p=>JSON.parse((await f.request('A','tools/call',p)).body.result.content[0].text);
  assert.deepEqual((await f.request('A','tools/list')).body.result.tools.map(x=>x.name),['cai_act_connection_status']);
  assert.equal((await f.request('A','tools/call',params('conversation-A'))).body.error.code,-32601);
  f.env.CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED='true';
  assert.deepEqual((await f.request('A','initialize')).body.result.capabilities,{tools:{}});
  assert.deepEqual((await f.request('A','tools/list')).body.result.tools.map(x=>x.name),['cai_act_connection_status',name]);
  const a=await read(params('conversation-A')),b=await read(params('conversation-B'));
  assert.equal(a.connectionIdentitySha256,b.connectionIdentitySha256);
  assert.equal(a.conversationObservationAlgorithm,'SCRYPT_N16384_R8_P5_V2');
  const expected=scryptSync(JSON.stringify(['synthetic-subject','conversation-A']),
    Buffer.from('CAI-ACT/CONVERSATION-OBSERVATION/v2\0'+a.connectionIdentitySha256,'utf8'),32,
    {N:16384,r:8,p:5,maxmem:32*1024*1024}).toString('hex');
  assert.equal(a.conversationObservationSha256,expected);
  const foreign=JSON.parse((await f.request('B','tools/call',params('conversation-A'))).body.result.content[0].text);
  assert.notEqual(foreign.connectionIdentitySha256,a.connectionIdentitySha256);
  assert.notEqual(foreign.conversationObservationSha256,a.conversationObservationSha256);
  assert.notEqual(a.conversationObservationSha256,b.conversationObservationSha256);
  assert.equal(a.conversationObservationSha256,(await read(params('conversation-A'))).conversationObservationSha256);
  assert.notEqual(a.conversationObservationSha256,(await read(params('conversation-A','other-subject'))).conversationObservationSha256);
  for(const x of [a,b,await read(params('forged-conversation'))]){
    assert.equal(x.observationStatus,'UNTRUSTED_METADATA_OBSERVED');
    assert.equal(x.metadataAuthenticity,'NOT_PROVEN');
    assert.equal(x.targetChatBinding,'NOT_PROVEN');
    assert.equal(x.authorityGranted,false);assert.equal(x.transportAllowed,false);
    assert.doesNotMatch(JSON.stringify(x),/synthetic-subject|conversation-A|conversation-B|forged-conversation/);
  }
  for(const p of [{name,arguments:{}},params(''),params('x'.repeat(513)),params('bad\nvalue'),params(12),params('x',null)]){
    const x=await read(p);
    assert.equal(x.observationStatus,'NOT_PROVEN');assert.equal(x.conversationObservationSha256,null);
  }
  assert.ok((await f.request('A','tools/call',{name,arguments:{role:'B'}})).body.error);
  assert.ok((await f.request('A','events/subscribe',{...f.params('A'),_meta:params('conversation-A')._meta})).body.error);
  for(const name of ['offer','claim','ack','status']) assert.equal((await f.request('A','tools/call',{name,arguments:{}})).body.error.code,-32601);
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
  f.revoke();
  assert.equal((await f.request('A','tools/call',params('conversation-A'))).status,401);
});

test('MCP2 read-only discovery validates per-request protocol and preserves legacy OAuth',async t=>{
  const f=await enrollmentFixture(t);
  const version='2026-07-28', vk='io.modelcontextprotocol/protocolVersion', ck='io.modelcontextprotocol/clientCapabilities';
  const meta={[vk]:version,[ck]:{}};
  const headers=(method,name)=>({'mcp-protocol-version':version,'mcp-method':method,accept:'application/json, text/event-stream',...(name?{'mcp-name':name}:{})});
  const modern=(method,p={},extra={})=>f.request('A',method,{_meta:meta,...p},{...headers(method,p.name),...extra});
  assert.equal((await modern('server/discover')).status,400);
  assert.deepEqual((await f.request('A','initialize')).body.result.capabilities,{tools:{},events:{}});
  f.env.CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED='true';
  f.env.CAI_ACT_OAUTH_BINDING_ENABLED='false';
  f.env.CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED='true';
  const discovery=await modern('server/discover');
  assert.equal(discovery.status,200);
  assert.equal(discovery.body.result.resultType,'complete');
  assert.deepEqual(discovery.body.result.supportedVersions,[version]);
  assert.deepEqual(discovery.body.result.capabilities,{tools:{}});
  assert.equal(discovery.body.result._meta['io.modelcontextprotocol/serverInfo'].name,'capital-intelligence-mcp');
  assert.equal((await modern('ping')).body.result.resultType,'complete');
  const tools=await modern('tools/list');
  assert.deepEqual(tools.body.result.tools.map(x=>x.name),['cai_act_connection_status','cai_act_conversation_probe']);
  assert.ok(tools.body.result.tools.every(x=>x.annotations.readOnlyHint));
  const status=await modern('tools/call',{name:'cai_act_connection_status',arguments:{}});
  assert.equal(status.body.result.resultType,'complete');
  assert.equal(JSON.parse(status.body.result.content[0].text).transportAllowed,false);
  const encoded='=?base64?'+Buffer.from('cai_act_connection_status').toString('base64')+'?=';
  assert.equal((await modern('tools/call',{name:'cai_act_connection_status'},{'mcp-name':encoded})).status,200);
  const probe=await modern('tools/call',{name:'cai_act_conversation_probe',_meta:{...meta,'openai/session':'synthetic-A','openai/subject':'synthetic-owner'}});
  const observation=JSON.parse(probe.body.result.content[0].text);
  assert.equal(observation.observationStatus,'UNTRUSTED_METADATA_OBSERVED');
  assert.equal(observation.metadataAuthenticity,'NOT_PROVEN');
  assert.equal(observation.authorityGranted,false);
  assert.equal(observation.transportAllowed,false);
  assert.equal((await modern('server/discover',{_meta:{[vk]:version}})).body.error.code,-32602);
  assert.equal((await f.request('A','server/discover',{_meta:meta},{'mcp-method':'server/discover'})).body.error.code,-32020);
  assert.equal((await modern('server/discover',{}, {'mcp-protocol-version':'2025-11-25'})).body.error.code,-32020);
  assert.equal((await modern('server/discover',{}, {'mcp-method':'tools/list'})).body.error.code,-32020);
  const unknown=await modern('server/discover',{_meta:{...meta,[vk]:'2099-01-01'}},{'mcp-protocol-version':'2099-01-01'});
  assert.equal(unknown.status,400);assert.equal(unknown.body.error.code,-32022);
  assert.deepEqual(unknown.body.error.data.supported,[version]);
  assert.equal((await modern('tools/call',{name:'cai_act_connection_status'},{'mcp-name':'cai_act_conversation_probe'})).body.error.code,-32020);
  assert.equal((await f.request('A','tools/call',{_meta:meta,name:'cai_act_connection_status'},headers('tools/call'))).body.error.code,-32020);
  assert.equal((await modern('tools/call',{name:'cai_act_connection_status',arguments:{role:'B'}})).body.error.code,-32602);
  assert.equal((await modern('server/discover',{role:'B'})).body.error.code,-32602);
  assert.equal((await modern('server/discover',{_meta:{...meta,'io.modelcontextprotocol/clientInfo':{name:7}}})).body.error.code,-32602);
  for(const method of ['initialize','events/list','events/subscribe','events/unsubscribe']){
    const blocked=await modern(method);
    assert.equal(blocked.status,404);assert.equal(blocked.body.error.code,-32601);
  }
  for(const name of ['offer','claim','ack','status','cai_act_binding_identity']) {
    assert.equal((await modern('tools/call',{name})).body.error.code,-32602);
  }
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
  assert.deepEqual((await f.request('A','initialize')).body.result.capabilities,{tools:{}});
  f.env.CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED='false';
  f.env.CAI_ACT_OAUTH_BINDING_ENABLED='true';
  assert.deepEqual((await f.request('A','initialize')).body.result.capabilities,{tools:{},events:{}});
  assert.deepEqual((await modern('tools/list')).body.result.tools.map(x=>x.name),['cai_act_connection_status']);
  f.revoke();
  assert.equal((await modern('server/discover')).status,401);
});

test('OAuth optional lanes are mutually exclusive across legacy and MCP2 for all four flag combinations',async t=>{
  const f=await enrollmentFixture(t);
  const version='2026-07-28';
  f.env.CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED='true';
  const conversationMeta={'openai/session':'synthetic-A','openai/subject':'synthetic-owner'};
  const meta={'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{},
    ...conversationMeta};
  const modern=(method,p={})=>f.request('A',method,{_meta:meta,...p},{
    'mcp-protocol-version':version,'mcp-method':method,accept:'application/json, text/event-stream',
    ...(p.name?{'mcp-name':p.name}:{})});
  const probe='cai_act_conversation_probe', identity='cai_act_binding_identity', status='cai_act_connection_status';
  for(const [p,e] of [[false,false],[true,false],[false,true],[true,true]]){
    f.env.CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED=String(p);
    f.env.CAI_ACT_OAUTH_BINDING_ENABLED=String(e);
    const diagnostic=p&&!e, enrollment=e&&!p;
    const init=await f.request('A','initialize');
    assert.deepEqual(init.body.result.capabilities,enrollment?{tools:{},events:{}}:{tools:{}});
    assert.deepEqual((await f.request('A','tools/list')).body.result.tools.map(x=>x.name),
      [status,...(enrollment?[identity]:[]),...(diagnostic?[probe]:[])]);
    assert.deepEqual((await modern('server/discover')).body.result.capabilities,{tools:{}});
    assert.deepEqual((await modern('tools/list')).body.result.tools.map(x=>x.name),[status,...(diagnostic?[probe]:[])]);
    for(const request of [(method,params)=>f.request('A',method,params),modern]){
      const res=await request('tools/call',{name:status,arguments:{}});
      const value=JSON.parse(res.body.result.content[0].text);
      assert.equal(value.authenticated,true);
      assert.equal(value.authorityGranted,false);
      assert.equal(value.transportAllowed,false);
      const runtime=value.runtimeReadback;
      assert.equal(runtime.sourceSha,'1'.repeat(40));
      assert.equal(runtime.sourceShaStatus,'REPORTED_BY_RUNTIME_ENV');
      assert.equal(runtime.protocolLane,request===modern?'MCP2':'LEGACY_OAUTH');
      assert.deepEqual(runtime.flags,{
        CAI_ACT_OAUTH_BOOTSTRAP_ENABLED:'true',CAI_ACT_OAUTH_ADMISSION_ENABLED:'true',
        CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'UNSET',CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED:String(p),
        CAI_ACT_OAUTH_BINDING_ENABLED:String(e),CAI_ACT_ENABLED:'false'
      });
      assert.deepEqual(runtime.effective,{conversationProbe:diagnostic,mcp2Discovery:true,
        legacyEnrollmentFlagGate:enrollment,mcp2EnrollmentFlagGate:false,optionalLaneConflict:p&&e});
      assert.deepEqual(runtime.offeredTools,(await request('tools/list',{})).body.result.tools.map(x=>x.name));
      assert.equal(runtime.clientCatalogVerified,false);
      assert.equal(runtime.catalogScope,'SERVER_CURRENT_PROTOCOL_ONLY');
      assert.doesNotMatch(JSON.stringify(value),/sb_secret|whsec_|synthetic-owner|synthetic-A|callbacks\.example|SEAL_KEY_HEX|TARGET_BINDINGS_JSON/);
      // Legacy tool calls carry correlation hints only. Modern calls add the
      // protocol envelope and its matching HTTP mirrors in the wrapper.
      const observation=await request('tools/call',{name:probe,arguments:{},
        ...(request===modern?{}:{_meta:conversationMeta})});
      if(diagnostic) {
        assert.equal(observation.status,200);
        assert.ok(observation.body.result?.content?.[0],JSON.stringify(observation.body.error));
        assert.equal(JSON.parse(observation.body.result.content[0].text).authorityGranted,false);
      }
      else assert.ok(observation.body.error);
    }
    // A modern envelope sent without its HTTP mirrors must never fall back
    // to legacy diagnostic or enrollment, regardless of optional flag state.
    const mixed=await f.request('A','tools/call',{name:probe,arguments:{},_meta:meta});
    assert.equal(mixed.status,400);
    assert.equal(mixed.body.error.code,-32020);
    const binding=await f.request('A','tools/call',{name:identity,arguments:{}});
    assert.equal(Boolean(binding.body.result),enrollment);
    const events=await f.request('A','events/list');
    assert.equal(Boolean(events.body.result),enrollment);
    assert.ok((await modern('tools/call',{name:identity})).body.error);
    for(const method of ['events/list','events/subscribe','events/unsubscribe']){
      assert.ok((await modern(method)).body.error);
      if(!enrollment) assert.ok((await f.request('A',method,f.params('A'))).body.error);
    }
    assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
  }
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
});

// Synthetic signed OAuth fixtures and local callback doubles: protocol/security
// regression evidence only, never a production chat binding or native ACK.
function modernReceiver(f) {
  return (role,method,params={},headers={})=>f.request(role,method,{
    _meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{}},...params
  },{'mcp-protocol-version':'2026-07-28','mcp-method':method,
    ...(method==='tools/call'?{'mcp-name':params.name}:{}),...headers});
}
test('MCP2 receiver enrollment is separately opt-in and reuses approved legacy receivers without task delivery',async t=>{
  const f=await enrollmentFixture(t), modern=modernReceiver(f);
  f.env.CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED='true';
  for(const flag of [undefined,'false','TRUE','invalid']) {
    f.env.CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED=flag;
    assert.deepEqual((await modern('A','server/discover')).body.result.capabilities,{tools:{}});
    assert.equal((await modern('A','events/subscribe',f.params('A'))).status,404);
  }
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
  f.env.CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED='true';
  for(const role of ['A','B']) {
    assert.deepEqual((await modern(role,'server/discover')).body.result.capabilities,{tools:{},events:{}});
    const list=await modern(role,'events/list');
    assert.equal(list.body.result.resultType,'complete');
    assert.equal(list.body.result.events[0].name,role==='A'?'cai.result':'cai.task');
    const first=(await modern(role,'events/subscribe',f.params(role))).body.result;
    assert.match(first.id,/^[a-f0-9]{64}$/);
    assert.equal(first.resultType,'complete');
    // Both protocol lanes refer to the same principal and existing record.
    assert.equal((await f.request(role,'events/subscribe',f.params(role))).body.result.id,first.id);
    const value=JSON.parse((await modern(role,'tools/call',{name:'cai_act_connection_status'})).body.result.content[0].text);
    assert.equal(value.runtimeReadback.effective.mcp2EnrollmentFlagGate,true);
    assert.equal(value.authorityGranted,false);assert.equal(value.transportAllowed,false);
    const identity=JSON.parse((await modern(role,'tools/call',{name:'cai_act_binding_identity'})).body.result.content[0].text);
    assert.equal(identity.connectionIdentitySha256,identityDigest(role==='B'?secondSession:sessionId));
    assert.equal(identity.targetChatBinding,'NOT_PROVEN');
    for(const name of ['offer','claim','ack','status']) assert.ok((await modern(role,'tools/call',{name})).body.error);
  }
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,2);
  assert.equal(f.counts().challenges,2);assert.equal(f.counts().applications,0);
  for(const row of f.db.prepare('select sealed from cai_sub').all())
    assert.doesNotMatch(Buffer.from(row.sealed).toString(),/whsec_|https:/);
});
test('MCP2 receiver rejects duplicate A/B pins and stale or foreign grants without side effects',async t=>{
  const f=await enrollmentFixture(t), modern=modernReceiver(f), original=JSON.stringify(f.manifest);
  Object.assign(f.env,{CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'true'});
  const changes=[...['identitySha256','targetSha256','callbackSha256','secretScryptHex'].map(field=>()=>{
    f.manifest.roles.B[field]=f.manifest.roles.A[field];
  }),...[{repository:'other/repo'},{contextId:'foreign-project'},{sourceSha:'2'.repeat(40)},
    {expiresAtMs:time*1000},{expiresAtMs:(time+3601)*1000},{tenantSha256:'0'.repeat(64)}].map(delta=>()=>Object.assign(f.manifest,delta))];
  for(const change of changes) {
    change();f.save();
    assert.deepEqual((await modern('A','server/discover')).body.result.capabilities,{tools:{}});
    assert.ok((await modern('A','events/subscribe',f.params('A'))).body.error);
    Object.assign(f.manifest,JSON.parse(original));
  }
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
});
test('MCP2 pending enrollment exposes only approved-purpose hashes and rejects role metadata and malformed mirrors',async t=>{
  const f=await enrollmentFixture(t), modern=modernReceiver(f);
  Object.assign(f.env,{CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'true'});
  f.manifest.roles.A.callbackSha256=null;f.manifest.roles.A.secretScryptHex=null;f.save();
  const pending=await modern('A','events/subscribe',f.params('A'));
  assert.equal(pending.body.error.data.receipt,'HASH_COLLECTION_ONLY_NOT_SUBSCRIPTION');
  assert.equal(pending.body.error.data.callbackSha256,digest(f.params('A').delivery.url));
  assert.equal(pending.body.error.data.secretScryptHex,secretPin(f.params('A').delivery.secret));
  assert.doesNotMatch(JSON.stringify(pending.body),/whsec_|https:/);
  for(const params of [{...f.params('A'),role:'B'},{...f.params('A'),name:'cai.task'},
    {...f.params('A'),arguments:{repository:'attacker/repo'}},
    {...f.params('A'),delivery:{...f.params('A').delivery,url:'https://127.0.0.1/A'}}])
    assert.ok((await modern('A','events/subscribe',params)).body.error);
  assert.equal((await modern('A','events/list',{cursor:'unsupported'})).body.error.code,-32602);
  assert.equal((await modern('A','events/subscribe',f.params('A'),{'mcp-method':'events/list'})).body.error.code,-32020);
  assert.equal((await f.request('A','events/subscribe',{...f.params('A'),_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28'}})).body.error.code,-32602);
  f.env.CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED='true';
  assert.deepEqual((await modern('A','server/discover')).body.result.capabilities,{tools:{}});
  assert.equal((await modern('A','events/list')).status,404);
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
});
test('MCP2 receiver refresh and unsubscribe remain principal scoped and revocation aware',async t=>{
  const f=await enrollmentFixture(t), modern=modernReceiver(f);
  Object.assign(f.env,{CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'true'});
  const first=(await modern('A','events/subscribe',f.params('A'))).body.result;
  assert.equal((await modern('A','events/subscribe',f.params('A'))).body.result.id,first.id);
  const remove=f.params('A');delete remove.delivery.secret;
  assert.ok((await modern('B','events/unsubscribe',remove)).body.error);
  for(let i=0;i<2;i++) assert.equal((await modern('A','events/unsubscribe',remove)).body.result.resultType,'complete');
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
  f.revoke();
  assert.equal((await modern('A','events/subscribe',f.params('A'))).status,401);
  assert.equal(f.counts().applications,0);
});
test('MCP2 receiver refuses to commit when consent, feature flag or lease changes during challenge',async t=>{
  for(const change of [f=>f.revoke(),f=>{f.env.CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED='false';},f=>f.advance(60000)]) {
    const f=await enrollmentFixture(t), modern=modernReceiver(f);
    Object.assign(f.env,{CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'true'});
    f.afterChallenge(()=>change(f));
    assert.ok((await modern('A','events/subscribe',f.params('A'))).body.error);
    assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
    assert.equal(f.counts().applications,0);
  }
});

test('MCP2 unsubscribe cancels an in-flight first challenge without resurrecting its receiver',async t=>{
  const f=await enrollmentFixture(t), modern=modernReceiver(f);
  Object.assign(f.env,{CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'true'});
  let release, started;
  const waiting=new Promise(resolve=>{started=resolve;});
  const held=new Promise(resolve=>{release=resolve;});
  f.afterChallenge(async()=>{started();await held;});
  const pending=modern('A','events/subscribe',f.params('A'));
  try {
    await waiting;
    const remove=f.params('A');delete remove.delivery.secret;
    assert.equal((await modern('A','events/unsubscribe',remove)).body.result.resultType,'complete');
  } finally {release();}
  assert.ok((await pending).body.error);
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
  assert.equal(f.counts().applications,0);
});
test('MCP2 approved receivers reject callback or secret replacement and report challenge failure without accepting it',async t=>{
  const f=await enrollmentFixture(t), modern=modernReceiver(f);
  Object.assign(f.env,{CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'true'});
  for(const delivery of [{...f.params('A').delivery,secret:f.params('B').delivery.secret},
    {...f.params('A').delivery,url:f.params('B').delivery.url}])
    assert.ok((await modern('A','events/subscribe',{...f.params('A'),delivery})).body.error);
  assert.equal(f.counts().challenges,0);
  f.afterChallenge(()=>{throw Error('synthetic callback failure');});
  const failed=await modern('A','events/subscribe',f.params('A'));
  assert.equal(failed.body.error.code,-32015);
  assert.equal(failed.body.error.data.reason,'challenge_failed');
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
  assert.equal(f.counts().applications,0);
});

test('runtime readback sanitizes invalid flags and source labels and remains authenticated and side-effect free',async t=>{
  const f=await enrollmentFixture(t);
  const marker='sensitive-invalid-fixture-value';
  f.env.CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED=marker;
  f.env.CAI_ACT_OAUTH_BINDING_ENABLED='TRUE';
  f.env.CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED='';
  f.env.CAI_ACT_ENABLED=marker;
  f.env.UNRELATED_SECRET=marker;
  const params={name:'cai_act_connection_status',arguments:{},_meta:{'openai/session':marker,'openai/subject':marker}};
  for(const source of [undefined,marker,'0'.repeat(40),'a'.repeat(40)+'\n','F'.repeat(40)]){
    f.env.RENDER_GIT_COMMIT=source;
    const res=await f.request('A','tools/call',params);
    assert.equal(res.status,200);
    const value=JSON.parse(res.body.result.content[0].text), runtime=value.runtimeReadback;
    assert.equal(runtime.sourceSha,null);
    assert.equal(runtime.sourceShaStatus,'NOT_PROVEN');
    assert.equal(runtime.flags.CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED,'INVALID');
    assert.equal(runtime.flags.CAI_ACT_OAUTH_BINDING_ENABLED,'INVALID');
    assert.equal(runtime.flags.CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED,'INVALID');
    assert.equal(runtime.flags.CAI_ACT_ENABLED,'INVALID');
    assert.deepEqual(runtime.offeredTools,['cai_act_connection_status']);
    assert.deepEqual(runtime.effective,{conversationProbe:false,mcp2Discovery:false,legacyEnrollmentFlagGate:false,mcp2EnrollmentFlagGate:false,optionalLaneConflict:false});
    assert.equal(value.authorityGranted,false);assert.equal(value.transportAllowed,false);
    assert.doesNotMatch(JSON.stringify(value),/sensitive-invalid-fixture-value|UNRELATED_SECRET|sb_secret|whsec_/);
  }
  f.revoke();
  const denied=await f.request('A','tools/call',params);
  assert.equal(denied.status,401);
  assert.equal(denied.body.runtimeReadback,undefined);
  assert.deepEqual(f.counts(),{challenges:0,applications:0,opened:0});
  assert.equal(f.db.prepare('select count(*) n from cai_sub').get().n,0);
});


// Production entry point is distinct from the historical test adapter; original pilot blob 3029f95896ff5acfa628f466152b547978c583c4 remains in Git history.
import {createEventsEndpoint as createRetiredProductionEndpoint} from '../shared/cai-act-events.mjs';
const retiredFlags = {CAI_ACT_ENABLED:'true',CAI_ACT_OAUTH_BINDING_ENABLED:'true',CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED:'true',CAI_ACT_OAUTH_TARGET_BINDINGS_JSON:'invalid-retired-manifest',CAI_ACT_SEAL_KEY_HEX:'9'.repeat(64)};
async function retiredFixture(t,env,admitOAuth=make()) {
  let effects=0;
  const forbidden=()=>{effects++;throw Error('retired side effect');};
  const endpoint=createRetiredProductionEndpoint(env,{admitOAuth,now:()=>time*1000,open:forbidden,send:forbidden});
  const server=createServer(endpoint.handle);await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  const url='http://127.0.0.1:'+server.address().port+'/api/cai-act/mcp';
  const call=async(method,params={},modern=false,bearer=token())=>{
    const version='2026-07-28';
    const headers={'content-type':'application/json',authorization:bearer,...(modern?{'mcp-protocol-version':version,'mcp-method':method,...(params.name?{'mcp-name':params.name}:{})}:{})};
    const p=modern?{...params,_meta:{...params._meta,'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{}}}:params;
    const r=await fetch(url,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:p})});
    const raw=await r.text();return {status:r.status,body:raw?JSON.parse(raw):null};
  };
  return {call,effects:()=>effects};
}
test('SO01 production legacy bearer cannot reactivate without OAuth',async t=>{
  const f=await retiredFixture(t,{...retiredFlags});
  assert.equal((await f.call('tools/list',{},false,'Bearer '+'1'.repeat(64))).status,404);assert.equal(f.effects(),0);
});
test('SO02 production old enrollment flags cannot advertise events or role binding in either protocol',async t=>{
  const f=await retiredFixture(t,{...runtimeEnv,...retiredFlags,CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true'});
  for(const modern of [false,true]){
    const init=await f.call(modern?'server/discover':'initialize',{},modern);
    assert.deepEqual(init.body.result.capabilities,{tools:{}});
    assert.deepEqual((await f.call('tools/list',{},modern)).body.result.tools.map(x=>x.name),['cai_act_connection_status']);
    const status=JSON.parse((await f.call('tools/call',{name:'cai_act_connection_status',arguments:{}},modern)).body.result.content[0].text);
    assert.equal(status.authenticated,true);assert.equal(status.authorityGranted,false);assert.equal(status.transportAllowed,false);
    assert.equal(status.runtimeReadback.effective.legacyEnrollmentFlagGate,false);assert.equal(status.runtimeReadback.effective.mcp2EnrollmentFlagGate,false);
    assert.equal(status.runtimeReadback.effective.agentTenantAuthority,'RETIRED');
  }assert.equal(f.effects(),0);
});
test('SO03 production dispatch, subscription and binding RPCs denied under retired flags',async t=>{
  const f=await retiredFixture(t,{...runtimeEnv,...retiredFlags,CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true'});
  for(const modern of [false,true]){
    for(const method of ['events/list','events/subscribe','events/unsubscribe','tasks/claim'])assert.equal((await f.call(method,{},modern)).body.error.code,-32601);
    for(const name of ['offer','claim','ack','status','cai_act_binding_identity'])assert.ok((await f.call('tools/call',{name,arguments:{}},modern)).body.error);
  }assert.equal(f.effects(),0);
});
test('SO04 production connection diagnostic remains authenticated with stale enrollment flags',async t=>{
  const f=await retiredFixture(t,{...runtimeEnv,...retiredFlags,CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED:'true',CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED:'true'});
  for(const modern of [false,true]){
    const list=await f.call('tools/list',{},modern);assert.deepEqual(list.body.result.tools.map(x=>x.name),['cai_act_connection_status','cai_act_conversation_probe']);
    assert.equal((await f.call('tools/list',{},modern,'Bearer invalid')).status,401);
    const probe=await f.call('tools/call',{name:'cai_act_conversation_probe',arguments:{},
      _meta:{'openai/subject':'synthetic-subject','openai/session':'synthetic-session'}},modern);
    const observation=JSON.parse(probe.body.result.content[0].text);
    assert.equal(observation.conversationObservationAlgorithm,'SCRYPT_N16384_R8_P5_V2');
    assert.equal(observation.conversationObservationSha256,
      scryptSync(JSON.stringify(['synthetic-subject','synthetic-session']),
        Buffer.from('CAI-ACT/CONVERSATION-OBSERVATION/v2\0'+observation.connectionIdentitySha256,'utf8'),32,
        {N:16384,r:8,p:5,maxmem:32*1024*1024}).toString('hex'));
    assert.equal(observation.authorityGranted,false);
    assert.equal(observation.transportAllowed,false);
  }assert.equal(f.effects(),0);
});
test('SO05 real server route denies legacy activation and enrollment with signed OAuth',async t=>{
  const {createApp}=await import('./index.mjs');const f=upstream();
  const now=Math.floor(Date.now()/1000),bearer=token({iat:now-1,exp:now+60});
  const server=createApp(undefined,{env:{...runtimeEnv,...retiredFlags},fetchImpl:f.fetchImpl});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const url='http://127.0.0.1:'+server.address().port+'/api/cai-act/mcp';
  for(const [method,params] of [['tools/list',{}],['events/subscribe',{}],['tools/call',{name:'cai_act_binding_identity',arguments:{}}]]){
    const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:bearer},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    const b=await r.json();if(method==='tools/list')assert.deepEqual(b.result.tools.map(x=>x.name),['cai_act_connection_status']);else assert.equal(b.error.code,-32601);
  }
});

import {evaluateCaiActCommercialCandidate,reduceCaiActSandboxEvent,caiActSandboxPriceTier} from './subscription-entitlements.mjs';
test('CAI-ACT commercial candidate binds genuine OAuth subject and owner exemption',async()=>{
 const owner=await make({privateOwnerId:userId})(token());
 assert.equal((await evaluateCaiActCommercialCandidate(owner,{now:()=>time*1000,readSubscription:()=>assert.fail('owner has no billing dependency')})).tier,'OWNER');
 const customer=await make()(token());
 const free=await evaluateCaiActCommercialCandidate(customer,{now:()=>time*1000});
 assert.deepEqual(free,{tier:'FREE',state:'CANDIDATE_ONLY',authorityGranted:false,publicAccess:false,privateWorkbench:false});
 for(const forged of [{authenticated:true,privateWorkbenchAllowed:true},{...customer},null])assert.equal((await evaluateCaiActCommercialCandidate(forged,{now:()=>time*1000})).tier,'NONE');
});
test('CAI-ACT sandbox subscription cannot cross subject or product or grant public authority',async()=>{
 const customer=await make()(token());
 const sandboxPrices={productId:'CAI_ACT',livemode:false,professionalMonthly:'price_fixtureProM',professionalAnnual:'price_fixtureProY',businessMonthly:'price_fixtureBizM',businessAnnual:'price_fixtureBizY'};
 const row={priceId:sandboxPrices.professionalMonthly,userId,productId:'CAI_ACT',source:'SERVER_VERIFIED_STRIPE_SANDBOX',livemode:false,revoked:false,refunded:false,tier:'pro',status:'active',currentPeriodEnd:new Date(Date.now()+3600000).toISOString()};
 const evaluate=delta=>evaluateCaiActCommercialCandidate(customer,{sandboxPrices,now:()=>time*1000,readSubscription:async input=>{assert.equal(input.userId,userId);assert.equal(input.productId,'CAI_ACT');assert.ok(input.signal instanceof AbortSignal);return {...row,...delta};}});
 const paid=await evaluate({});assert.equal(paid.tier,'PROFESSIONAL');assert.equal(paid.publicAccess,false);assert.equal(paid.privateWorkbench,false);
 assert.equal((await evaluate({tier:'enterprise',priceId:sandboxPrices.businessMonthly})).tier,'BUSINESS');
 for(const delta of [{userId:clientId},{productId:'VOCABULARY'},{livemode:true},{source:'CALLER'}])assert.equal((await evaluate(delta)).tier,'NONE');
 for(const delta of [{revoked:true},{refunded:true},{status:'canceled'},{currentPeriodEnd:new Date(Date.now()-1000).toISOString()}])assert.equal((await evaluate(delta)).tier,'FREE');
 assert.equal((await evaluateCaiActCommercialCandidate(customer,{now:()=> (time+61)*1000})).tier,'NONE');
 assert.equal((await evaluateCaiActCommercialCandidate(customer,{now:()=>time*1000,readSubscription:async()=>{throw Error('offline');}})).tier,'NONE');
});

import {createHmac} from 'node:crypto';
test('sandbox price catalog is product-specific and rejects ambiguous or live prices',()=>{
 const p={productId:'CAI_ACT',livemode:false,professionalMonthly:'price_fixtureProM',professionalAnnual:'price_fixtureProY',businessMonthly:'price_fixtureBizM',businessAnnual:'price_fixtureBizY'};
 assert.equal(caiActSandboxPriceTier(p.professionalMonthly,p),'PROFESSIONAL');
 assert.equal(caiActSandboxPriceTier(p.businessAnnual,p),'BUSINESS');
 for(const config of [null,{...p,livemode:true},{...p,productId:'OTHER'},{...p,businessMonthly:p.professionalMonthly}])assert.equal(caiActSandboxPriceTier(p.professionalMonthly,config),null);
 assert.equal(caiActSandboxPriceTier('price_unknown',p),null);
});
test('sandbox webhook rejects tamper, replay, foreign objects and latches refunds/revocations',()=>{
 const nowMs=2000000000000,ts=nowMs/1000,secret='synthetic_webhook_fixture_only';
 const prices={productId:'CAI_ACT',livemode:false,professionalMonthly:'price_fixtureProM',professionalAnnual:'price_fixtureProY',businessMonthly:'price_fixtureBizM',businessAnnual:'price_fixtureBizY'};
 const binding={userId,productId:'CAI_ACT',livemode:false,customerId:'cus_fixture',subscriptionId:'sub_fixture',chargeId:'ch_fixture',stripeProductId:'prod_fixture'};
 const state={...binding,seen:[],lastCreated:-1,tier:'FREE',refunded:false,revoked:false};
 const sub={id:binding.subscriptionId,customer:binding.customerId,livemode:false,status:'active',current_period_end:ts+3600,items:{data:[{price:{id:prices.professionalMonthly,livemode:false,currency:'eur',product:binding.stripeProductId}}]}};
 const event=(id,type,object,created=ts)=>({id,object:'event',livemode:false,created,type,data:{object}});
 const invoke=(e,s=state,delta={})=>{const raw=Buffer.from(JSON.stringify(e));const sig=createHmac('sha256',secret).update(String(ts)+'.').update(raw).digest('hex');return reduceCaiActSandboxEvent({raw,header:'t='+ts+',v1='+sig,secret,nowMs,binding,prices,state:s,...delta});};
 const initial=event('evt_fixture1','customer.subscription.updated',sub);
 const paid=invoke(initial);assert.equal(paid.state.tier,'PROFESSIONAL');assert.equal(paid.publicAccess,false);
 assert.equal(invoke(initial,paid.state).decision,'DUPLICATE');
 assert.equal(invoke(initial,state,{header:'t='+ts+',v1='+'0'.repeat(64)}).decision,'INVALID_EVENT');
 assert.equal(invoke(initial,state,{nowMs:nowMs+301000}).decision,'INVALID_EVENT');
 assert.equal(invoke({...initial,livemode:true}).decision,'INVALID_EVENT');
 assert.equal(invoke(event('evt_fixture2','customer.subscription.updated',{...sub,customer:'cus_foreign'})).decision,'FOREIGN_OBJECT');
 assert.equal(invoke(event('evt_fixture2','customer.subscription.updated',sub,ts-1),paid.state).decision,'STALE_OR_AMBIGUOUS');
 const refund=invoke(event('evt_fixture3','charge.refunded',{id:binding.chargeId,customer:binding.customerId,livemode:false},ts-1),paid.state);
 assert.equal(refund.state.tier,'FREE');assert.equal(refund.state.refunded,true);
 assert.equal(invoke(event('evt_fixture4','customer.subscription.updated',sub,ts+1),refund.state).decision,'REVOCATION_LATCHED');
 const deleted=invoke(event('evt_fixture5','customer.subscription.deleted',sub),paid.state);assert.equal(deleted.state.revoked,true);assert.equal(deleted.state.tier,'FREE');
 assert.equal(invoke(initial,{...state,userId:clientId}).decision,'INVALID_STATE');
});

import {planCaiActSandboxCheckout,planCaiActSandboxPortal} from './subscription-entitlements.mjs';
test('CAI-ACT external sandbox checkout planner binds verified user, exact recurring price and stable idempotency',async()=>{
 const customer=await make()(token());const owner=await make({privateOwnerId:userId})(token());
 const prices={productId:'CAI_ACT',livemode:false,stripeProductId:'prod_fixtureCaiAct',professionalMonthly:'price_fixtureProM',professionalAnnual:'price_fixtureProY',businessMonthly:'price_fixtureBizM',businessAnnual:'price_fixtureBizY'};
 const customerBinding={userId,productId:'CAI_ACT',livemode:false,customerId:'cus_fixtureCaiAct'};
 const providerPrice={object:'price',id:prices.professionalMonthly,livemode:false,active:true,product:prices.stripeProductId,currency:'eur',type:'recurring',unit_amount:1990,recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
 const args={offer:'PROFESSIONAL_MONTH',requestId:'a'.repeat(32),channel:'EXTERNAL_WEBSITE',prices,providerPrice,customerBinding,nowMs:time*1000};
 const plan=planCaiActSandboxCheckout(customer,args);
 assert.equal(plan.state,'SANDBOX_REQUEST_PLAN_ONLY');assert.equal(plan.request.line_items[0].price,prices.professionalMonthly);assert.equal(plan.request.client_reference_id,userId);assert.equal(plan.request.success_url,'https://capital-ai.online/account');assert.equal(plan.providerWrite,false);assert.equal(plan.authorityGranted,false);
 assert.equal(planCaiActSandboxCheckout(customer,args).idempotencyKey,plan.idempotencyKey);
 assert.notEqual(planCaiActSandboxCheckout(customer,{...args,requestId:'b'.repeat(32)}).idempotencyKey,plan.idempotencyKey);
 for(const delta of [{channel:'PUBLIC_PLUGIN'},{offer:'__proto__'},{offer:'FREE'},{requestId:'invalid'},{nowMs:(time+61)*1000},{customerBinding:{...customerBinding,userId:clientId}},{customerBinding:{...customerBinding,livemode:true}},{providerPrice:{...providerPrice,livemode:true}},{providerPrice:{...providerPrice,unit_amount:1}},{providerPrice:{...providerPrice,product:'prod_other'}},{providerPrice:{...providerPrice,recurring:{...providerPrice.recurring,interval:'year'}}}])assert.equal(planCaiActSandboxCheckout(customer,{...args,...delta}).state,'HOLD');
 assert.equal(planCaiActSandboxCheckout(owner,args).reason,'OWNER_EXEMPT');
 assert.equal(planCaiActSandboxCheckout({...customer},args).reason,'IDENTITY');
 const portal=planCaiActSandboxPortal(customer,args);assert.equal(portal.state,'SANDBOX_REQUEST_PLAN_ONLY');assert.equal(portal.request.return_url,'https://capital-ai.online/account');assert.equal(portal.providerWrite,false);
 assert.equal(planCaiActSandboxPortal(customer,{...args,customerBinding:{...customerBinding,userId:clientId}}).state,'HOLD');
 assert.equal(planCaiActSandboxPortal(customer,{...args,channel:'PUBLIC_PLUGIN'}).state,'HOLD');
});

import {planCaiActCustomerOnboarding} from './subscription-entitlements.mjs';
test('CAI-ACT onboarding uses genuine OAuth and never grants access from preferences',async()=>{
 const customer=await make()(token());const owner=await make({privateOwnerId:userId})(token());
 const args={skills:['PROMPT_INTELLIGENCE','ANALYTICS_HUB'],now:()=>time*1000};
 const plan=await planCaiActCustomerOnboarding(customer,args);
 assert.equal(plan.state,'ONBOARDING_PLAN_ONLY');assert.equal(plan.tier,'FREE');assert.equal(plan.identityBound,true);assert.equal(plan.analyticsIntroduction,true);assert.equal(plan.authorityGranted,false);assert.equal(plan.publicAccess,false);assert.equal(plan.persistence,false);assert.equal(Object.hasOwn(plan,'userId'),false);
 assert.equal((await planCaiActCustomerOnboarding(owner,args)).tier,'OWNER');
 for(const invalid of [{...customer},null])assert.equal((await planCaiActCustomerOnboarding(invalid,args)).state,'HOLD');
 for(const skills of [['OWNER'],['ANALYTICS_HUB','ANALYTICS_HUB'],['__proto__'],null])assert.equal((await planCaiActCustomerOnboarding(customer,{...args,skills})).state,'HOLD');
 assert.equal((await planCaiActCustomerOnboarding(customer,{...args,now:()=>(time+61)*1000})).state,'HOLD');
});
