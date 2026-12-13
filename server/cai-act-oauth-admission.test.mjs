import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createOAuthAdmission,createOAuthAdmissionFromEnvironment} from './cai-act-oauth-admission.mjs';
import {createEventsEndpoint} from '../shared/cai-act-events.mjs';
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
  assert.deepEqual(JSON.parse(status.body.result.content[0].text),{authenticated:true,authorityGranted:false,transportAllowed:false,targetChatBinding:'NOT_PROVEN',receipt:'CONNECTION_CHECK_ONLY'});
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
