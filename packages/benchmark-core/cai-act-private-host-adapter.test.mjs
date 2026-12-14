import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateKeyPairSync,sign} from 'node:crypto';
import {roleBindingSigningBytes} from '../../shared/cai-act-role-binding.mjs';
import {createPrivateHostAdapter} from './cai-act-private-host-adapter.mjs';

const h=(c,n=64)=>c.repeat(n);
const sourceSha=h('a',40),tenantSha256=h('b');
const tool='cai_act_registry_cas';
function fixture({enabled=true}={}){
  const keys=Object.fromEntries(['A','B'].map(role=>[role,generateKeyPairSync('ed25519')]));
  const now=Date.now(), connectionSha256=h('c');
  const pin=(role,c,t)=>({connectionSha256,conversationSha256:h(c),targetSha256:h(t),
    generation:2,publicKeySpki:keys[role].publicKey.export({format:'der',type:'spki'}).toString('base64url')});
  const state={oauth:{connectionSha256,expiresAtMs:now+60000},manifest:{
    schema:'CAI_ACT_HOST_ROLE_BINDINGS@2',repository:'SvenKulessa/Capital-AI',
    contextId:'CAI-ORCH-20261213-7F42A1',sourceSha,tenantSha256,issuedAtMs:now,
    expiresAtMs:now+60000,roles:{A:pin('A','d','e'),B:pin('B','1','2')}}};
  const claims=new Set(), calls={writes:0};
  const base={tenantSha256,role:'A',generation:2,version:3,digest:h('3')};
  let current={...base};
  const host={
    readTrustedState:async()=>structuredClone(state),
    proveRole:async challenge=>({role:'A',signature:sign(null,roleBindingSigningBytes(challenge,'A',state.manifest.roles.A),keys.A.privateKey).toString('base64url')}),
    claimRequest:async scope=>{if(claims.has(scope.requestId))return 'REPLAY';claims.add(scope.requestId);return 'CLAIMED';},
    authorize:async scope=>{
      if(scope.operation==='REGISTRY_READ_BEFORE'||scope.operation==='REGISTRY_READBACK'||scope.operation==='cai_act_registry_read')return async()=>({...current});
      if(scope.operation===tool)return async()=>{calls.writes++;current={...current,version:4,digest:h('4')};return {status:'COMMITTED'};};
      return async()=>({status:'VERIFIED'});
    }
  };
  const make=()=>createPrivateHostAdapter({enabled,sourceSha,tenantSha256,host});
  const request=(overrides={})=>Buffer.from(JSON.stringify({tool,tenantSha256,sourceSha,role:'A',generation:2,
    requestId:h('5'),expiresAtMs:Date.now()+10000,expectedVersion:3,expectedDigest:h('3'),candidateDigest:h('4'),...overrides}));
  return {host,make,request,calls};
}
test('SEC01 missing host denies',async()=>{
  const a=createPrivateHostAdapter({enabled:true,sourceSha,tenantSha256});
  assert.deepEqual(a.capabilities,[]);assert.deepEqual(await a.invoke(tool,Buffer.from('{}')),{status:'DENIED'});
});
test('SEC02 forged proof and boolean authority deny',async()=>{
  const f=fixture();f.host.proveRole=async()=>({role:'A',signature:'A'.repeat(86)});
  assert.equal((await f.make().invoke(tool,f.request())).status,'DENIED');
  const g=fixture();g.host.authorize=async()=>true;
  assert.equal((await g.make().invoke(tool,g.request())).status,'DENIED');
  assert.equal(f.calls.writes+g.calls.writes,0);
});
test('SEC03 cross tenant denied',async()=>{
  const f=fixture();assert.equal((await f.make().invoke(tool,f.request({tenantSha256:h('6')}))).status,'DENIED');assert.equal(f.calls.writes,0);
});
test('SEC04 cross role and stale generation denied',async()=>{
  const f=fixture();for(const delta of [{role:'B'},{generation:1}])assert.equal((await f.make().invoke(tool,f.request(delta))).status,'DENIED');assert.equal(f.calls.writes,0);
});
test('SEC05 replay across instances and expired proof request denied',async()=>{
  const f=fixture(),r=f.request();assert.equal((await f.make().invoke(tool,r)).status,'VERIFIED');
  assert.equal((await f.make().invoke(tool,r)).status,'DENIED');
  assert.equal((await f.make().invoke(tool,f.request({expiresAtMs:Date.now()-1}))).status,'DENIED');assert.equal(f.calls.writes,1);
});
test('SEC06 stale registry digest and version denied before mutation',async()=>{
  const f=fixture();assert.equal((await f.make().invoke(tool,f.request({expectedDigest:h('7')}))).status,'DENIED');
  assert.equal((await f.make().invoke(tool,f.request({requestId:h('8'),expectedVersion:2}))).status,'DENIED');assert.equal(f.calls.writes,0);
});
test('SEC07 uncertain CAS or mismatched readback holds',async()=>{
  const f=fixture(),auth=f.host.authorize;f.host.authorize=async s=>s.operation===tool?async()=>{throw Error('private secret');}:auth(s);
  assert.deepEqual(await f.make().invoke(tool,f.request()),{status:'HOLD'});
  const g=fixture(),other=g.host.authorize;g.host.authorize=async s=>s.operation==='REGISTRY_READBACK'?async()=>({tenantSha256,role:'A',generation:2,version:4,digest:h('9')}):other(s);
  assert.deepEqual(await g.make().invoke(tool,g.request()),{status:'HOLD'});assert.equal(g.calls.writes,1);
});
test('SEC08 disabled adapter never invokes host',async()=>{
  const f=fixture({enabled:false});f.host.authorize=async()=>{assert.fail('host called');};
  const a=f.make();assert.deepEqual(a.capabilities,[]);assert.equal((await a.invoke(tool,f.request())).status,'DENIED');
});
test('SEC09 receipts are allowlisted and errors sanitized',async()=>{
  const f=fixture();const receipt=await f.make().invoke(tool,f.request());assert.equal(receipt.status,'VERIFIED');
  assert.deepEqual(Object.keys(receipt).sort(),['digest','requestSha256','status','version']);
  const g=fixture();g.host.authorize=async()=>{throw Error('private URL and secret');};
  assert.deepEqual(await g.make().invoke(tool,g.request()),{status:'DENIED'});
});
test('SEC10 rejects public tools and injected grant fields',async()=>{
  const f=fixture();assert.equal((await f.make().invoke('cai_act_plan_integration',f.request())).status,'DENIED');
  assert.equal((await f.make().invoke(tool,f.request({grantauth:true}))).status,'DENIED');
  assert.equal(f.calls.writes,0);
});
