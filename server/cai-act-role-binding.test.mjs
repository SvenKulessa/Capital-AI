import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {preflightMcp2HostReceiver} from '../packages/benchmark-core/orchester-receiver-preflight.mjs';
import {resolveHostRoleBinding,roleBindingSigningBytes,orchesterRoleRoute,orchesterHandoffRoute,domainProjectRoute} from '../shared/cai-act-role-binding.mjs';

const sha = (c,n=64) => c.repeat(n);
const scope = {sourceSha:sha('a',40),tenantSha256:sha('b'),requestSha256:sha('c')};
const deny = {status:'NOT_PROVEN',targetChatBinding:'NOT_PROVEN',
  authorityGranted:false,transportAllowed:false};
const allRoles=['A','B','C','D','E','F','Sunny'];
function fixture(enrolled=['A','B']) {
  const keys = Object.fromEntries(allRoles.map(r=>[r,generateKeyPairSync('ed25519')]));
  const now=Date.now(), connectionSha256=sha('d');
  const pin = (role,conversation,target) => ({
    connectionSha256,conversationSha256:sha(conversation),targetSha256:sha(target),
    generation:2,publicKeySpki:keys[role].publicKey.export({format:'der',type:'spki'}).toString('base64url')
  });
  const state = {oauth:{connectionSha256,expiresAtMs:now+60000},manifest:{
    schema:'CAI_ACT_HOST_ROLE_BINDINGS@2',repository:'SvenKulessa/Capital-AI',
    contextId:'CAI-ORCH-20261213-7F42A1',sourceSha:scope.sourceSha,
    tenantSha256:scope.tenantSha256,issuedAtMs:now-1000,expiresAtMs:now+60000,
    roles:Object.fromEntries(enrolled.map(role=>{const i=allRoles.indexOf(role);return [role,pin(role,'13579bf'[i],'2468ace'[i])]}))
  }};
  let reads=0;
  const readTrustedState=async()=>{reads++;return structuredClone(state)};
  const proof=(challenge,role='A',keyRole=role,changedPin=state.manifest.roles[role])=>({
    role,signature:sign(null,roleBindingSigningBytes(challenge,role,changedPin),
      keys[keyRole].privateKey).toString('base64url')
  });
  const run=(proveRole=(c)=>proof(c),overrides={})=>resolveHostRoleBinding({
    ...scope,readTrustedState,proveRole,...overrides
  });
  return {state,keys,proof,run,reads:()=>reads};
}
test('distinct host keys resolve A and B on one verified OAuth connection without granting transport',async()=>{
  const f=fixture();
  for (const role of ['A','B']) {
    const actual=await f.run(c=>f.proof(c,role));
    assert.deepEqual(actual,{status:'HOST_ROLE_PROOF_VERIFIED',role,
      generation:2,sourceSha:scope.sourceSha,routing:orchesterRoleRoute(role),targetChatBinding:'NOT_PROVEN',
      authorityGranted:false,transportAllowed:false});
    assert.ok(Object.isFrozen(actual));
  }
  assert.equal(f.reads(),4);
});
test('a B key cannot authenticate as A or replace role metadata',async()=>{
  const f=fixture();
  assert.deepEqual(await f.run(c=>f.proof(c,'A','B')),deny);
  assert.deepEqual(await f.run(c=>({...f.proof(c),targetChatBinding:'VERIFIED'})),deny);
});
test('a signed challenge cannot be replayed in another invocation',async()=>{
  const f=fixture();let prior;
  assert.equal((await f.run(c=>{prior=f.proof(c);return prior})).status,'HOST_ROLE_PROOF_VERIFIED');
  assert.deepEqual(await f.run(()=>prior),deny);
});
test('signature binds exact request, tenant, source, target, conversation and generation',async()=>{
  const f=fixture();
  for (const [field,value] of [['requestSha256',sha('e')],['sourceSha',sha('e',40)],
    ['tenantSha256',sha('e')],['nonce',sha('e')],['expiresAtMs',1],
    ['connectionSha256',sha('e')]]) {
    assert.deepEqual(await f.run(c=>f.proof({...c,[field]:value})),deny,field);
  }
  for(const [field,value] of [['targetSha256',sha('e')],['conversationSha256',sha('e')],
    ['generation',3]]) {
    assert.deepEqual(await f.run(c=>f.proof(c,'A','A',{...f.state.manifest.roles.A,[field]:value})),deny,field);
  }
});
test('shared target, conversation or public key is rejected before signing',async()=>{
  for (const field of ['targetSha256','conversationSha256','publicKeySpki']) {
    const f=fixture();f.state.manifest.roles.B[field]=f.state.manifest.roles.A[field];
    let signerCalls=0;
    assert.deepEqual(await f.run(()=>{signerCalls++;return null}),deny,field);
    assert.equal(signerCalls,0);
    assert.equal(f.reads(),1);
  }
});
test('expired, wrong source, wrong tenant or unknown OAuth state denies before signer',async()=>{
  for (const mutate of [
    s=>{s.manifest.expiresAtMs=Date.now()-1},
    s=>{s.manifest.issuedAtMs=Date.now()+10000},
    s=>{s.manifest.expiresAtMs=Date.now()+3601000},
    s=>{s.manifest.sourceSha=sha('e',40)},
    s=>{s.manifest.tenantSha256=sha('e')},
    s=>{s.oauth.connectionSha256=sha('e')},
    s=>{s.oauth.expiresAtMs=Date.now()-1},
    s=>{s.manifest.roles.A.publicKeySpki='not-a-key'},
    s=>{s.manifest.roles.A.generation=0},
    s=>{s.manifest.roles.Z=s.manifest.roles.A},
    s=>{delete s.manifest.roles.B},
    s=>{s.manifest.schema='CAI_ACT_HOST_ROLE_BINDINGS@1'}
  ]) {
    const f=fixture();mutate(f.state);
    let signerCalls=0;
    assert.deepEqual(await f.run(()=>{signerCalls++;return null}),deny);
    assert.equal(signerCalls,0);
    assert.equal(f.reads(),1);
  }
});
test('fresh registry read invalidates rotation, role replacement, target drift and revocation',async()=>{
  for(const mutate of [
    s=>{s.manifest.roles.A.generation++},
    s=>{s.manifest.roles.A.targetSha256=sha('e')},
    s=>{s.manifest.roles.A.conversationSha256=sha('e')},
    s=>{s.manifest.roles.A.publicKeySpki=generateKeyPairSync('ed25519').publicKey.export({format:'der',type:'spki'}).toString('base64url')},
    s=>{s.manifest.expiresAtMs=Date.now()-1},
    s=>{s.oauth.expiresAtMs=Date.now()-1},
    s=>{s.oauth.connectionSha256=sha('e')}
  ]) {
    const f=fixture();
    assert.deepEqual(await f.run(c=>{const p=f.proof(c);mutate(f.state);return p}),deny);
    assert.equal(f.reads(),2);
  }
});
test('malformed signature, unauthorized role and missing signer are denied',async()=>{
  const f=fixture();
  assert.deepEqual(await f.run(()=>({role:'A',signature:'A'.repeat(86)})),deny);
  assert.deepEqual(await f.run(c=>({...f.proof(c),role:'C'})),deny);
  assert.deepEqual(await f.run(null),deny);
  assert.deepEqual(await f.run(()=>{throw new Error('private fixture')}),deny);
  assert.deepEqual(await f.run(c=>f.proof(c),{readTrustedState:async()=>{throw new Error('private fixture')}}),deny);
});
test('no URL, secret or private proof material is exposed in the receipt',async()=>{
  const f=fixture();const receipt=await f.run();
  for(const field of ['signature','nonce','publicKeySpki','targetSha256','conversationSha256','connectionSha256'])
    assert.equal(Object.hasOwn(receipt,field),false,field);
});

test('all seven roles authenticate with distinct keys and canonical non-authorizing routes',async()=>{
  const expected={
    A:['TRUST','ORCHESTRATOR',['TRUST'],'DIRECT_MERGE_CANDIDATE'],
    B:['PLATFORM','ROUTER',['PLATFORM'],'NO_MERGE_ROLE'],
    C:['PRODUCT','PRODUCT_AGENT',['PRODUCT','GROWTH'],'NO_MERGE_ROLE'],
    D:['TRUST','PR_STEWARD',['TRUST'],'DIRECT_AND_AUTO_MERGE_CANDIDATE'],
    E:['MARKET','EDDY',['MARKET'],'NO_MERGE_ROLE'],
    F:['GROWTH','GROWTH_AGENT',['GROWTH'],'NO_MERGE_ROLE'],
    Sunny:[null,'EXECUTIVE_WATCHDOG',['TRUST','PLATFORM','PRODUCT','GROWTH','MARKET'],'NO_MERGE_ROLE']
  };
  const f=fixture(allRoles);
  for(const role of allRoles){
    const receipt=await f.run(c=>f.proof(c,role));
    assert.equal(receipt.status,'HOST_ROLE_PROOF_VERIFIED',role);
    const r=receipt.routing;
    assert.deepEqual([r.primaryDomain,r.functionalRole,r.domains,r.mergePolicyHint],expected[role]);
    assert.deepEqual(r.domainProfiles,r.domains.map(d=>'CAPITAL-AI-'+d+'/domain.prompt.json'));
    assert.equal(r.skillRegistry,'.agents/skills/registry.json');
    assert.equal(r.engineeringSkill,role==='Sunny'?null:r.primaryDomain.toLowerCase()+'-engineering');
    assert.deepEqual(r.advisorySkills,r.domains.map(d=>d.toLowerCase()+'-advisory'));
    assert.equal(r.mode,role==='Sunny'?'ADVISORY_ONLY':'SCOPED_DEVELOPMENT_CANDIDATE');
    assert.equal(r.permissionExpansion,false);
    assert.equal(r.executionStarted,false);
    assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.domains));
    assert.equal(receipt.authorityGranted,false);
    assert.equal(receipt.transportAllowed,false);
    assert.equal(receipt.targetChatBinding,'NOT_PROVEN');
  }
  assert.equal(f.reads(),14);
});
test('all cross-role key substitution attempts fail closed',async()=>{
  const f=fixture(allRoles);
  for(const role of allRoles)for(const wrong of allRoles.filter(r=>r!==role)){
    assert.deepEqual(await f.run(c=>f.proof(c,role,wrong)),deny,role+' <- '+wrong);
  }
});
test('P0 A/B manifest supports incremental enrollment but cannot resolve an unpinned role',async()=>{
  const f=fixture();
  const other=fixture(allRoles);
  assert.deepEqual(await f.run(c=>other.proof(c,'D')),deny);
  f.state.manifest.roles.C=other.state.manifest.roles.C;
  const r=await f.run(c=>other.proof(c,'C'));
  assert.equal(r.status,'HOST_ROLE_PROOF_VERIFIED');
  assert.equal(r.routing.primaryDomain,'PRODUCT');
  assert.equal(r.transportAllowed,false);
});
test('duplicate role pins among non-P0 roles are rejected before signer',async()=>{
  for(const field of ['publicKeySpki','targetSha256','conversationSha256']){
    const f=fixture(allRoles);
    f.state.manifest.roles.Sunny[field]=f.state.manifest.roles.E[field];
    let calls=0;
    assert.deepEqual(await f.run(()=>{calls++;return null}),deny);
    assert.equal(calls,0);
  }
});
test('later-stage role revocation or enrollment drift invalidates in-flight proof',async()=>{
  const f=fixture(allRoles);
  assert.deepEqual(await f.run(c=>{const p=f.proof(c,'D');delete f.state.manifest.roles.D;return p}),deny);
  const g=fixture(allRoles);
  assert.deepEqual(await g.run(c=>{const p=g.proof(c,'Sunny');g.state.manifest.roles.C.generation++;return p}),deny);
});
test('routing hints cannot grant authority or accept caller-controlled domain or merge labels',async()=>{
  for(const role of ['ROOT','__proto__','constructor','sunny','A/../D',null,{}])assert.equal(orchesterRoleRoute(role),null);
  const f=fixture(allRoles);
  assert.deepEqual(await f.run(c=>({...f.proof(c,'C'),domain:'TRUST'})),deny);
  assert.deepEqual(await f.run(c=>({...f.proof(c,'Sunny'),allowMerge:true})),deny);
  assert.equal(orchesterRoleRoute('C').mergePolicyHint,'NO_MERGE_ROLE');
  assert.equal(orchesterRoleRoute('Sunny').permissionExpansion,false);
});

test('all 42 directed routes are non-authorizing and only A/B is the P0 pilot',()=>{
  let pairs=0,pilot=0;
  for(const sender of allRoles)for(const recipient of allRoles){
    const r=orchesterHandoffRoute(sender,recipient);
    if(sender===recipient){assert.equal(r,null);continue;}
    pairs++;
    assert.equal(r.sender,sender);
    assert.equal(r.recipient,recipient);
    assert.deepEqual(r.recipientRouting,orchesterRoleRoute(recipient));
    assert.equal(r.authorityGranted,false);
    assert.equal(r.transportAllowed,false);
    assert.equal(r.ack,'NOT_PROVEN');
    assert.ok(Object.isFrozen(r));
    if(['A','B'].includes(sender)&&['A','B'].includes(recipient)){
      pilot++;assert.equal(r.stage,'P0_AB_PILOT');
    }else assert.equal(r.stage,'AFTER_AB_ACCEPTANCE');
  }
  assert.equal(pairs,42);assert.equal(pilot,2);
  for(const invalid of ['Z','__proto__','constructor',null,{}]){
    assert.equal(orchesterHandoffRoute('F',invalid),null);
    assert.equal(orchesterHandoffRoute(invalid,'F'),null);
  }
});
test('F requires its own enrollment, key and current generation',async()=>{
  const base=fixture(),full=fixture(allRoles);
  assert.deepEqual(await base.run(c=>full.proof(c,'F')),deny);
  const own=await full.run(c=>full.proof(c,'F'));
  assert.equal(own.routing.primaryDomain,'GROWTH');
  assert.equal(own.routing.engineeringSkill,'growth-engineering');
  assert.equal(own.routing.mergePolicyHint,'NO_MERGE_ROLE');
  assert.equal(own.authorityGranted,false);
  assert.deepEqual(await full.run(c=>{const proof=full.proof(c,'F');full.state.manifest.roles.F.generation++;return proof}),deny);
  assert.deepEqual(await full.run(c=>({...full.proof(c,'F'),allowMerge:true})),deny);
});
// Synthetic provider and host only. The existing OAuth suite imports this
// file; these tests do not attest a deployed adapter or actual chat identity.
function receiverFixture() {
  const f=fixture(allRoles);
  const projectId='g-p-'+'0'.repeat(32);
  const targets={};
  for(const [i,role] of allRoles.entries()){
    const n=String(i+1);
    const id=role==='Sunny'?'0'.repeat(64)+'~'+'1'.repeat(32):
      n.repeat(8)+'-'+n.repeat(4)+'-'+n.repeat(4)+'-'+n.repeat(4)+'-'+n.repeat(12);
    const url=role==='Sunny'?'https://chatgpt.com/dots/'+id:
      'https://chatgpt.com/g/'+projectId+'/c/'+id;
    targets[role]={kind:role==='Sunny'?'DOT':'PROJECT_CONVERSATION',generation:1,
      selected_private_url:url,selected_conversation_id:id,candidates:[{conversation_id:id,private_url:url}],
      subscription_id:null,authenticated_transport_permission:'NOT_PROVEN',ack:'NOT_PROVEN'};
    f.state.manifest.roles[role].generation=1;
    f.state.manifest.roles[role].targetSha256=createHash('sha256').update(url).digest('hex');
  }
  const registry={schema:'ORCHESTER_TARGET_CHAT_REGISTRY@2',project:'ORCHESTER',
    context_id:'CAI-ORCH-20261213-7F42A1',project_id:projectId,transport:'OFF',budget_eur:0,
    targets,role_selection:Object.fromEntries(allRoles.map(r=>[r,'OWNER_SELECTED']))};
  const snapshot={storageId:'synthetic-registry',version:7,bytes:Buffer.from(JSON.stringify(registry))};
  const registryBinding={storageId:snapshot.storageId,version:snapshot.version,
    sha256:createHash('sha256').update(snapshot.bytes).digest('hex')};
  const request=(role='A',method='events/subscribe')=>Buffer.from(JSON.stringify({jsonrpc:'2.0',id:1,
    method,params:method==='events/list'?{_meta:{}}:{_meta:{untrustedRole:'D'},
      name:role==='A'?'cai.result':'cai.task',arguments:{repository:'SvenKulessa/Capital-AI'},
      delivery:{mode:'webhook',url:'https://example.invalid/synthetic',secret:'synthetic-only'}}}));
  const admission={authenticated:true,authorityGranted:false,transportAllowed:false,
    verifiedIdentity:{sha256:f.state.oauth.connectionSha256,expiresAtMs:f.state.oauth.expiresAtMs}};
  let reads=0;
  const run=(overrides={})=>preflightMcp2HostReceiver({
    sourceSha:scope.sourceSha,tenantSha256:scope.tenantSha256,requestBytes:request(),
    admission,registryBinding,readRegistry:async()=>{reads++;return {...snapshot,bytes:Buffer.from(snapshot.bytes)}},
    readTrustedState:async()=>structuredClone(f.state),proveRole:c=>f.proof(c),...overrides});
  return {f,registry,snapshot,registryBinding,request,admission,run,reads:()=>reads};
}
const receiverDenied={status:'NOT_PROVEN',targetChatBinding:'NOT_PROVEN',
  receiverAdmission:'NOT_PROVEN',authorityGranted:false,transportAllowed:false};
test('MCP2 receiver preflight binds shared OAuth A/B to exact request and two canonical registry reads without authority',async()=>{
  for(const role of ['A','B']){
    const x=receiverFixture(),bytes=x.request(role);
    const r=await x.run({requestBytes:bytes,proveRole:c=>{
      assert.equal(c.requestSha256,createHash('sha256').update(bytes).digest('hex'));
      return x.f.proof(c,role);
    }});
    assert.deepEqual(r,{status:'HOST_RECEIVER_PREFLIGHT_MATCH',role,generation:1,
      sourceSha:scope.sourceSha,method:'events/subscribe',targetChatBinding:'NOT_PROVEN',
      receiverAdmission:'NOT_PROVEN',authorityGranted:false,transportAllowed:false});
    assert.equal(x.reads(),2);
    assert.ok(Object.isFrozen(r));
  }
});
test('MCP2 receiver preflight denies missing capabilities, mismatched OAuth or tenant before enrollment',async()=>{
  const x=receiverFixture();
  for(const overrides of [{readRegistry:null},{proveRole:null},{readTrustedState:null},
    {admission:{...x.admission,verifiedIdentity:{...x.admission.verifiedIdentity,sha256:sha('e')}}},
    {tenantSha256:sha('e')},{sourceSha:sha('e',40)},
    {admission:{...x.admission,authorityGranted:true}}]){
    assert.deepEqual(await x.run(overrides),receiverDenied);
  }
});
test('MCP2 receiver preflight denies stale storage version, digest and target pin before signer',async()=>{
  for(const change of [
    x=>{x.snapshot.version++},
    x=>{x.snapshot.bytes=Buffer.concat([x.snapshot.bytes,Buffer.from(' ')])},
    x=>{x.f.state.manifest.roles.A.targetSha256=sha('e')},
    x=>{x.f.state.manifest.roles.B.generation++}
  ]){
    const x=receiverFixture();change(x);let calls=0;
    assert.deepEqual(await x.run({proveRole:()=>{calls++;return null}}),receiverDenied);
    assert.equal(calls,0);
  }
});
test('MCP2 receiver preflight denies CAS drift after valid proof',async()=>{
  for(const change of [x=>{x.snapshot.version++},
    x=>{x.snapshot.bytes=Buffer.concat([x.snapshot.bytes,Buffer.from(' ')])},
    x=>{x.snapshot.storageId='other-registry'},
    x=>{x.f.state.oauth.expiresAtMs=Date.now()-1}]){
    const x=receiverFixture();
    assert.deepEqual(await x.run({proveRole:c=>{const proof=x.f.proof(c);change(x);return proof}}),receiverDenied);
  }
});
test('MCP2 receiver preflight denies role substitution, replay, later roles and task tools',async()=>{
  const x=receiverFixture();let prior;
  assert.equal((await x.run({proveRole:c=>{prior=x.f.proof(c);return prior}})).status,'HOST_RECEIVER_PREFLIGHT_MATCH');
  assert.deepEqual(await x.run({proveRole:()=>prior}),receiverDenied);
  assert.deepEqual(await x.run({proveRole:c=>x.f.proof(c,'A','B')}),receiverDenied);
  assert.deepEqual(await x.run({requestBytes:x.request('B')}),receiverDenied);
  assert.deepEqual(await x.run({requestBytes:x.request('A','events/list'),proveRole:c=>x.f.proof(c,'D')}),receiverDenied);
  assert.deepEqual(await x.run({requestBytes:x.request('A','tools/call')}),receiverDenied);
});
test('MCP2 receiver preflight denies existing or ambiguous subscription even with matching registry digest',async()=>{
  const x=receiverFixture();x.registry.targets.B.subscription_id='synthetic-existing';
  x.snapshot.bytes=Buffer.from(JSON.stringify(x.registry));
  x.registryBinding.sha256=createHash('sha256').update(x.snapshot.bytes).digest('hex');
  let calls=0;
  assert.deepEqual(await x.run({proveRole:()=>{calls++;return null}}),receiverDenied);
  assert.equal(calls,0);
});
test('MCP2 receiver preflight never returns private request, storage or proof fields',async()=>{
  const x=receiverFixture();
  const r=await x.run();
  assert.equal(r.status,'HOST_RECEIVER_PREFLIGHT_MATCH');
  assert.doesNotMatch(JSON.stringify(r),/synthetic|signature|nonce|publicKey|targetSha|connectionSha|secret|private_url/);
});


test('domain project routing uses exact canonical domains without host enrollment or authority',()=>{
  for(const domain of ['PLATFORM','TRUST','PRODUCT','MARKET','GROWTH']){
    const r=domainProjectRoute(domain);
    assert.deepEqual(r,{primaryDomain:domain,projectFolder:'CAPITAL-AI-'+domain,
      domainProfile:'CAPITAL-AI-'+domain+'/domain.prompt.json',skillRegistry:'.agents/skills/registry.json',
      engineeringSkill:domain.toLowerCase()+'-engineering',advisorySkill:domain.toLowerCase()+'-advisory',
      analyticsTarget:'ANALYTICS_HUB',mode:'ADVISORY_ONLY',identityStatus:'NOT_PROVEN',
      authorityGranted:false,permissionExpansion:false,transportAllowed:false,executionStarted:false});
    assert.ok(Object.isFrozen(r));
  }
  for(const invalid of ['A','E','EDDY','Sunny','ANALYTICS_HUB','ORCHESTER','__proto__','constructor','trust','TRUST/../PRODUCT',null,{},['TRUST']])assert.equal(domainProjectRoute(invalid),null);
});
