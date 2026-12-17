import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {roleBindingSigningBytes} from '../../shared/cai-act-role-binding.mjs';
import {createPrivateHostAdapter} from './cai-act-private-host-adapter.mjs';

import {prepareRoleRecovery} from './orchester-role-recovery.mjs';

const h=(c,n=64)=>c.repeat(n);
const sourceSha=h('a',40),tenantSha256=h('b');
const tool='cai_act_registry_cas',storageId='synthetic-registry';
const contextId='CAI-ORCH-20261213-7F42A1',projectId='g-p-'+h('a',32);
const url=c=>'https://chatgpt.com/g/'+projectId+'/c/'+[8,4,4,4,12].map(n=>h(c,n)).join('-');
const digest=v=>createHash('sha256').update(v).digest('hex');
function fixture({enabled=true}={}){
  const keys=Object.fromEntries(['A','B'].map(role=>[role,generateKeyPairSync('ed25519')]));
  const now=Date.now(),connectionSha256=h('c');
  const pin=(role,c,t)=>({connectionSha256,conversationSha256:h(c),targetSha256:digest(url(t)),
    generation:1,publicKeySpki:keys[role].publicKey.export({format:'der',type:'spki'}).toString('base64url')});
  const state={oauth:{connectionSha256,expiresAtMs:now+60000},manifest:{
    schema:'CAI_ACT_HOST_ROLE_BINDINGS@2',repository:'SvenKulessa/Capital-AI',
    contextId,sourceSha,tenantSha256,issuedAtMs:now,
    expiresAtMs:now+60000,roles:{A:pin('A','d','e'),B:pin('B','1','2')}}};
  const roles=['A','B','C','D','E','Sunny'];
  const registry={schema:'ORCHESTER_TARGET_CHAT_REGISTRY@1',project:'ORCHESTER',
    context_id:contextId,project_id:projectId,transport:'OFF',budget_eur:0,
    role_selection:Object.fromEntries(roles.map(r=>[r,'OWNER_SELECTED'])),
    targets:Object.fromEntries(roles.map((r,i)=>{
      const address=r==='Sunny'?'https://chatgpt.com/dots/'+h('a')+'~'+h('b',32):url(['e','2','3','4','5'][i]);
      return [r,{kind:r==='Sunny'?'DOT':'PROJECT_CONVERSATION',selected_private_url:address,
        ...(r==='Sunny'?{}:{candidates:[{private_url:address,conversation_id:address.split('/').at(-1)}]}),
        subscription_id:null,authenticated_transport_permission:'NOT_PROVEN',ack:'NOT_PROVEN'}];
    }))};
  const baseBytes=Buffer.from(JSON.stringify(registry));
  const prepared=prepareRoleRecovery(baseBytes,{schema:'ORCHESTER_ROLE_RECOVERY_REQUEST@1',
    repository:'SvenKulessa/Capital-AI',context_id:contextId,project_id:projectId,role:'B',
    expected_registry_sha256:digest(baseBytes),expected_generation:1,new_private_url:url('6'),
    checkpoint:{task_id:'SYNTHETIC',source_sha:sourceSha,pr:null,head_sha:null}},now);
  const claims=new Set(),calls={writes:0,operations:[]};
  let current={storageId,version:3,bytes:baseBytes};
  const host={
    readTrustedState:async()=>structuredClone(state),
    proveRole:async challenge=>({role:'A',signature:sign(null,roleBindingSigningBytes(challenge,'A',state.manifest.roles.A),keys.A.privateKey).toString('base64url')}),
    claimRequest:async scope=>{if(claims.has(scope.requestId))return 'REPLAY';claims.add(scope.requestId);return 'CLAIMED';},
    authorize:async scope=>{
      calls.operations.push(scope.operation);
      const boundary=s=>{assert.deepEqual(s,scope);assert.ok(Date.now()<s.deadlineMs);};
      if(scope.operation==='REGISTRY_PREPARED')return async s=>{boundary(s);return prepared;};
      if(['REGISTRY_READ_BEFORE','REGISTRY_READBACK','cai_act_registry_read'].includes(scope.operation))
        return async s=>{boundary(s);return {...current,bytes:Buffer.from(current.bytes)};};
      if(scope.operation===tool)return async(s,input)=>{
        boundary(s);assert.equal(input.storageId,storageId);assert.equal(input.expectedVersion,current.version);
        assert.equal(input.expectedSha256,digest(current.bytes));calls.writes++;
        current={storageId,version:4,bytes:Buffer.from(input.bytes)};return {storageId,version:4};
      };
      return async s=>{boundary(s);return {status:'VERIFIED'};};
    }
  };
  const make=()=>createPrivateHostAdapter({enabled,sourceSha,tenantSha256,storageId,host});
  const request=(overrides={})=>Buffer.from(JSON.stringify({tool,tenantSha256,sourceSha,role:'A',generation:1,
    requestId:h('5'),expiresAtMs:Date.now()+10000,storageId,expectedVersion:3,expectedDigest:digest(baseBytes),
    candidateDigest:digest(prepared.candidateBytes),...overrides}));
  const authorityRequest=()=>Buffer.from(JSON.stringify({tool:'cai_act_authority_read',tenantSha256,sourceSha,
    role:'A',generation:1,requestId:h('5'),expiresAtMs:Date.now()+10000}));
  return {host,make,request,authorityRequest,calls,state,keys,baseBytes,prepared};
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
  const f=fixture();for(const delta of [{role:'B'},{generation:2}])assert.equal((await f.make().invoke(tool,f.request(delta))).status,'DENIED');assert.equal(f.calls.writes,0);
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
  const g=fixture(),other=g.host.authorize;g.host.authorize=async s=>s.operation==='REGISTRY_READBACK'?async()=>({storageId,version:4,bytes:Buffer.from('bad')}):other(s);
  assert.deepEqual(await g.make().invoke(tool,g.request()),{status:'HOLD'});assert.equal(g.calls.writes,1);
});
test('SEC08 disabled adapter never invokes host',async()=>{
  const f=fixture({enabled:false});f.host.authorize=async()=>{assert.fail('host called');};
  const a=f.make();assert.deepEqual(a.capabilities,[]);assert.equal((await a.invoke(tool,f.request())).status,'DENIED');
});
test('SEC09 receipts are allowlisted and errors sanitized',async()=>{
  const f=fixture();const receipt=await f.make().invoke(tool,f.request());assert.equal(receipt.status,'VERIFIED');
  assert.deepEqual(Object.keys(receipt).sort(),['digest','providerAtomicity','requestSha256','status','version']);
  const g=fixture();g.host.authorize=async()=>{throw Error('private URL and secret');};
  assert.deepEqual(await g.make().invoke(tool,g.request()),{status:'DENIED'});
});
test('SEC10 rejects public tools and injected grant fields',async()=>{
  const f=fixture();assert.equal((await f.make().invoke('cai_act_plan_integration',f.request())).status,'DENIED');
  assert.equal((await f.make().invoke(tool,f.request({grantauth:true}))).status,'DENIED');
  assert.equal(f.calls.writes,0);
});

test('D1272-01 stable operator pin rejects valid rotated key between proofs',async()=>{
  const f=fixture(),claim=f.host.claimRequest;
  f.host.claimRequest=async s=>{const result=await claim(s);f.keys.A=generateKeyPairSync('ed25519');
    f.state.manifest.roles.A.publicKeySpki=f.keys.A.publicKey.export({format:'der',type:'spki'}).toString('base64url');
    return result;};
  assert.equal((await f.make().invoke(tool,f.request())).status,'DENIED');assert.equal(f.calls.writes,0);
});
test('D1272-02 revoked CAS authorization after claim is denied',async()=>{
  const f=fixture(),claim=f.host.claimRequest,auth=f.host.authorize;let revoked=false;
  f.host.claimRequest=async s=>{const result=await claim(s);revoked=true;return result;};
  f.host.authorize=async s=>s.operation===tool&&revoked?null:auth(s);
  assert.equal((await f.make().invoke(tool,f.request())).status,'DENIED');assert.equal(f.calls.writes,0);
});
test('D1272-03 expired host session during claim denies live authority request',async()=>{
  const f=fixture(),claim=f.host.claimRequest,original=Date.now;let time=original();
  Date.now=()=>time;
  try{
    f.state.oauth.expiresAtMs=time+100;
    f.host.claimRequest=async s=>{const result=await claim(s);time+=101;return result;};
    assert.equal((await f.make().invoke('cai_act_authority_read',f.authorityRequest())).status,'DENIED');
    assert.equal(f.calls.writes,0);
  }finally{Date.now=original;}
});
test('D1272-04 wrong storage identity and raw byte digest rejected',async()=>{
  for(const delta of [{storageId:'other'},{bytes:Buffer.from('foreign bytes')}]){
    const f=fixture(),auth=f.host.authorize;
    f.host.authorize=async s=>{const cap=await auth(s);return s.operation==='REGISTRY_READ_BEFORE'?
      async(...args)=>({...await cap(...args),...delta}):cap;};
    assert.equal((await f.make().invoke(tool,f.request())).status,'DENIED');assert.equal(f.calls.writes,0);
  }
});
test('D1272 parallel replay across adapters admits at most one write (synthetic claim)',async()=>{
  const f=fixture(),r=f.request();
  const results=await Promise.all([f.make().invoke(tool,r),f.make().invoke(tool,r)]);
  assert.deepEqual(results.map(x=>x.status).sort(),['DENIED','VERIFIED']);assert.equal(f.calls.writes,1);
});
test('D1272 fresh independent readback authorization occurs after CAS; denial holds',async()=>{
  const f=fixture(),auth=f.host.authorize;
  f.host.authorize=async s=>{if(s.operation==='REGISTRY_READBACK'){assert.equal(f.calls.writes,1);return null;}return auth(s);};
  assert.deepEqual(await f.make().invoke(tool,f.request()),{status:'HOLD'});assert.equal(f.calls.writes,1);
});
test('D1272 wrong candidate bytes rejected before CAS',async()=>{
  const f=fixture(),auth=f.host.authorize;
  f.host.authorize=async s=>s.operation==='REGISTRY_PREPARED'?async()=>({...f.prepared,candidateBytes:Buffer.from('bad')}):auth(s);
  assert.equal((await f.make().invoke(tool,f.request())).status,'DENIED');assert.equal(f.calls.writes,0);
});
test('D1272 ambiguous CAS never retries and returns HOLD',async()=>{
  const f=fixture(),auth=f.host.authorize;
  f.host.authorize=async s=>s.operation===tool?async(...args)=>{await (await auth(s))(...args);throw Error('uncertain');}:auth(s);
  const r=f.request();assert.deepEqual(await f.make().invoke(tool,r),{status:'HOLD'});
  assert.equal((await f.make().invoke(tool,r)).status,'DENIED');assert.equal(f.calls.writes,1);
});

const mergeTool='cai_act_merge_evidence_read';
function mergeFixture({mergeEvidenceEnabled=true,signer='D'}={}){
  const f=fixture();
  const key=generateKeyPairSync('ed25519');
  f.state.manifest.roles.D={connectionSha256:f.state.oauth.connectionSha256,
    conversationSha256:h('7'),targetSha256:digest(url('4')),generation:1,
    publicKeySpki:key.publicKey.export({format:'der',type:'spki'}).toString('base64url')};
  f.keys.D=key;
  f.host.proveRole=async challenge=>({role:signer,
    signature:sign(null,roleBindingSigningBytes(challenge,signer,f.state.manifest.roles[signer]),
      f.keys[signer].privateKey).toString('base64url')});
  const mainSha=h('d',40),headSha=h('e',40),policySha256=h('9');
  const pr={number:20,repositoryId:1293009324,head:headSha,observedHead:headSha,base:mainSha,
    filesComplete:true,files:['synthetic-file'],draft:false,sameRepo:true,open:true,behind:0,
    mergeable:true,mergeState:'clean',hold:false,unresolvedThreads:0,checksComplete:true,checkRef:headSha,
    checks:['Docker Security Gate','Domain Governance','CodeQL'].map((name,i)=>({
      name,id:100+i,head_sha:headSha,app:{id:name==='CodeQL'?57789:15368},
      status:'completed',conclusion:'success'}))};
  const snapshot={mainSha,endMainSha:mainSha,complete:true,prs:[pr]};
  const data={repositoryId:1293009324,project:'ORCHESTER',pr:20,headSha,mainSha,policySha256};
  const auth=f.host.authorize;
  f.host.authorize=async scope=>scope.operation===mergeTool?async s=>{
    assert.deepEqual(s,scope);
    return {...data,requestSha256:s.requestSha256,operatorPinSha256:s.operatorPinSha256,
      snapshot:structuredClone(snapshot)};
  }:auth(scope);
  const make=()=>createPrivateHostAdapter({enabled:true,mergeEvidenceEnabled,sourceSha,tenantSha256,storageId,host:f.host});
  const request=(delta={})=>Buffer.from(JSON.stringify({tool:mergeTool,tenantSha256,sourceSha,
    role:'D',generation:1,requestId:h('5'),expiresAtMs:Date.now()+10000,...data,...delta}));
  return {...f,make,request,snapshot,data,pr};
}
test('MH01 private D queue evidence read is separately disabled by default',async()=>{
  const f=mergeFixture({mergeEvidenceEnabled:false});
  assert.ok(!f.make().capabilities.includes(mergeTool));
  assert.deepEqual(await f.make().invoke(mergeTool,f.request()),{status:'DENIED'});
});
test('MH02 D proof and scoped queue read match without granting authority or writing',async()=>{
  const f=mergeFixture(),adapter=f.make(),r=await adapter.invoke(mergeTool,f.request());
  assert.equal(r.status,'QUEUE_EVIDENCE_MATCH');
  assert.equal(r.headSha,f.data.headSha);assert.equal(r.mainSha,f.data.mainSha);
  assert.equal(r.authorityGranted,false);assert.equal(r.mergeAuthority,false);
  assert.equal(r.targetChatBinding,'NOT_PROVEN');assert.equal(r.providerAuthorization,'NOT_PROVEN');
  assert.equal(f.calls.writes,0);
});
test('MH03 A proof cannot use D queue lane and D cannot use registry mutation lane',async()=>{
  const f=mergeFixture({signer:'A'});
  assert.equal((await f.make().invoke(mergeTool,f.request())).status,'DENIED');
  const g=mergeFixture();
  const registryRequest=Buffer.from(JSON.stringify({tool,tenantSha256,sourceSha,role:'D',generation:1,
    requestId:h('5'),expiresAtMs:Date.now()+10000,storageId,expectedVersion:3,expectedDigest:digest(g.baseBytes),
    candidateDigest:digest(g.prepared.candidateBytes)}));
  assert.equal((await g.make().invoke(tool,registryRequest)).status,'DENIED');
  assert.equal(f.calls.writes+g.calls.writes,0);
});
test('MH04 stale main, explicit HOLD and incomplete queue deny candidate matching',async()=>{
  for(const kind of ['stale','hold','incomplete','foreign-policy']){
    const f=mergeFixture();
    if(kind==='stale')f.snapshot.endMainSha=h('8',40);
    if(kind==='hold')f.pr.hold=true;
    if(kind==='incomplete')f.snapshot.complete=false;
    const r=f.request(kind==='foreign-policy'?{policySha256:h('8')}: {});
    assert.equal((await f.make().invoke(mergeTool,r)).status,'DENIED');
    assert.equal(f.calls.writes,0);
  }
});
test('MH05 independently denied capability or drift during provider read yields no receipt',async()=>{
  const f=mergeFixture(),auth=f.host.authorize;
  f.host.authorize=async s=>s.operation===mergeTool?null:auth(s);
  assert.equal((await f.make().invoke(mergeTool,f.request())).status,'DENIED');
  const g=mergeFixture(),other=g.host.authorize;
  g.host.authorize=async s=>{
    const cap=await other(s);
    return s.operation===mergeTool?async(...args)=>{
      const result=await cap(...args);g.state.manifest.roles.D.generation=2;return result;
    }:cap;
  };
  assert.equal((await g.make().invoke(mergeTool,g.request())).status,'DENIED');
});
test('MH06 replay and injected grant evidence fail closed',async()=>{
  const f=mergeFixture(),request=f.request();
  assert.equal((await f.make().invoke(mergeTool,request)).status,'QUEUE_EVIDENCE_MATCH');
  assert.equal((await f.make().invoke(mergeTool,request)).status,'DENIED');
  const g=mergeFixture(),auth=g.host.authorize;
  g.host.authorize=async s=>{
    const cap=await auth(s);
    return s.operation===mergeTool?async(...args)=>({...await cap(...args),authorityGranted:true}):cap;
  };
  assert.equal((await g.make().invoke(mergeTool,g.request())).status,'DENIED');
});
