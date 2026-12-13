import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createOAuthAdmission} from './cai-act-oauth-admission.mjs';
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
