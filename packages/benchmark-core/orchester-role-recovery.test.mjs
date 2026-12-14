import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, chmodSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareRoleRecovery, verifyRoleRecoveryReadback, registryDigest } from './orchester-role-recovery.mjs';
import { runRecoveryCli } from './orchester-role-recovery-cli.mjs';
import { commitRoleRecovery, libraryVersionedTarget } from './orchester-role-recovery-storage.mjs';

const roles=['A','B','C','D','E','Sunny'];
const project='g-p-'+'1'.repeat(32);
const context='CAI-ORCH-20261214-TEST01';
const now=Date.UTC(2026,11,14,0,0);
const bytes=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const id=n=>String(n).padStart(8,'0')+'-1111-2222-8333-444444444444';
const url=n=>'https://chatgpt.com/g/'+project+'-orchester/c/'+id(n);
const dot=n=>'https://chatgpt.com/dots/'+String(n).repeat(64)+'~'+'8'.repeat(32);
function fixture(){
  const targets=Object.fromEntries(roles.map((r,i)=>{
    const sunny=r==='Sunny', u=sunny?dot(6):url(i+1);
    return [r,{kind:sunny?'DOT':'PROJECT_CONVERSATION',addressing_state:'VERIFIED',
      selected_private_url:u,...(sunny?{}:{candidates:[{conversation_id:id(i+1),private_url:u,opened_and_name_verified:true}]}),
      authenticated_transport_permission:'NOT_PROVEN',subscription_id:null,ack:'NOT_PROVEN'}];
  }));
  return {schema:'ORCHESTER_TARGET_CHAT_REGISTRY@1',project:'ORCHESTER',project_id:project,
    context_id:context,transport:'OFF',budget_eur:0,
    role_selection:Object.fromEntries(roles.map(r=>[r,'UNAMBIGUOUS'])),targets};
}
function request(b,role='D',newUrl=url(90),generation=1){
  return {schema:'ORCHESTER_ROLE_RECOVERY_REQUEST@1',repository:'SvenKulessa/Capital-AI',
    context_id:context,project_id:project,role,expected_registry_sha256:registryDigest(b),
    expected_generation:generation,new_private_url:newUrl,
    checkpoint:{task_id:'RECOVERY_TEST',source_sha:'1'.repeat(40),pr:42,head_sha:'2'.repeat(40)}};
}
const prepare=(b,r=request(b))=>prepareRoleRecovery(b,r,now);
test('Orchester recovery rotates every logical role and preserves all other role records',()=>{
  for(const role of roles){
    const original=fixture(), b=bytes(original), r=request(b,role,role==='Sunny'?dot(9):url(90));
    const {candidateBytes,receipt}=prepare(b,r), next=JSON.parse(candidateBytes);
    const replacement=next.targets[role];
    assert.equal(replacement.generation,2);
    assert.equal(replacement.lifecycle_state,'PENDING_BINDING');
    assert.equal(replacement.selected_private_url,r.new_private_url);
    assert.equal(replacement.addressing_state,'OWNER_SELECTED_UNVERIFIED');
    assert.equal(replacement.runtime_authority,'NOT_PROVEN');
    assert.equal(replacement.authenticated_transport_permission,'NOT_PROVEN');
    assert.equal(replacement.subscription_id,null);
    assert.equal(replacement.ack,'NOT_PROVEN');
    assert.equal(replacement.retired_instances[0].lifecycle_state,'RETIRED');
    assert.equal(replacement.retired_instances[0].selected_private_url,original.targets[role].selected_private_url);
    for(const other of roles.filter(x=>x!==role)){
      assert.deepEqual(next.targets[other],original.targets[other]);
      assert.equal(next.role_selection[other],original.role_selection[other]);
    }
    assert.equal(registryDigest(b),receipt.base_registry_sha256);
    assert.equal(verifyRoleRecoveryReadback(candidateBytes,receipt).status,'READBACK_BYTE_MATCH_ONLY');
    assert.equal(receipt.authority_granted,false);
    assert.equal(receipt.storage_commit,'NOT_PROVEN');
    assert.doesNotMatch(JSON.stringify(receipt),/https:|chatgpt\.com/);
    assert.deepEqual(JSON.parse(b),original);
  }
});
test('Orchester recovery rejects stale snapshots, replays, reused targets and generation rollback',()=>{
  const b=bytes(fixture()), first=prepare(b), next=first.candidateBytes;
  assert.throws(()=>prepare(next,request(b)),/STALE_REGISTRY/);
  assert.throws(()=>prepare(next,request(next,'D',url(91))),/STALE_GENERATION/);
  for(const target of [url(4),url(90),url(2),url(2).replace('-orchester','')]){
    assert.throws(()=>prepare(next,request(next,'D',target,2)),/TARGET_ALREADY_REGISTERED_OR_RETIRED/);
  }
  const third=prepare(next,request(next,'D',url(91),2));
  assert.equal(JSON.parse(third.candidateBytes).targets.D.retired_instances.length,2);
  assert.equal(third.receipt.generation,3);
  assert.throws(()=>verifyRoleRecoveryReadback(b,first.receipt),/READBACK_MISMATCH/);
  assert.throws(()=>verifyRoleRecoveryReadback(Buffer.concat([next,Buffer.from(' ')]),first.receipt),/READBACK_MISMATCH/);
});
test('Orchester recovery denies context substitution, wrong host, malformed input and invalid checkpoints',()=>{
  const b=bytes(fixture());
  for(const delta of [{context_id:'other'},{project_id:'other'},{repository:'other/repo'},{role:'X'},
    {new_private_url:url(90)+'?share=true'},{new_private_url:url(90).replace('chatgpt.com','evil.example')},
    {new_private_url:url(90).replace(project,'g-p-'+'2'.repeat(32))},
    {new_private_url:dot(9)},{checkpoint:{task_id:'raw prompt'}},{authority_granted:true}]){
    assert.throws(()=>prepare(b,{...request(b),...delta}));
  }
  assert.throws(()=>prepareRoleRecovery(b,request(b),NaN),/HOST_TIME_REQUIRED/);
  assert.throws(()=>prepare(Buffer.from('{')),/REGISTRY_JSON_INVALID/);
  const r=fixture();r.targets.D.selected_private_url=r.targets.B.selected_private_url;
  const bad=bytes(r);assert.throws(()=>prepare(bad),/CROSS_ROLE_TARGET_DUPLICATE/);
});
test('Orchester recovery fails closed on active or unproven revocation and transport mode',()=>{
  for(const delta of [{subscription_id:'old-sub'},{authenticated_transport_permission:'VERIFIED'},{ack:'VERIFIED'},
    {subscription_id:undefined}]){
    const r=fixture();Object.assign(r.targets.D,delta);const b=bytes(r);
    assert.throws(()=>prepare(b),/SUBSCRIPTION_REVOCATION_REQUIRED/);
  }
  const r=fixture();r.transport='ON';const b=bytes(r);
  assert.throws(()=>prepare(b),/REGISTRY_SCOPE_INVALID/);
});
test('Orchester recovery private CLI stages without overwriting and verifies explicit readback',t=>{
  const dir=mkdtempSync(join(tmpdir(),'orchester-recovery-'));chmodSync(dir,0o700);
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const current=join(dir,'ORCHESTER_TARGET_CHAT_REGISTRY.json'), staged=join(dir,'ORCHESTER_TARGET_CHAT_REGISTRY.next.json');
  const b=bytes(fixture());
  writeFileSync(current,b,{mode:0o600});
  writeFileSync(join(dir,'recovery-request.json'),bytes(request(b)),{mode:0o600});
  const receipt=runRecoveryCli(['prepare',dir]);
  assert.deepEqual(readFileSync(current),b);
  assert.equal(statSync(staged).mode&0o077,0);
  assert.throws(()=>runRecoveryCli(['prepare',dir]));
  writeFileSync(join(dir,'recovery-receipt.json'),bytes(receipt),{mode:0o600});
  assert.throws(()=>runRecoveryCli(['verify',dir]),/READBACK_MISMATCH/);
  // Simulate an authorized external versioned commit, not part of the CLI.
  writeFileSync(current,readFileSync(staged));
  assert.equal(runRecoveryCli(['verify',dir]).status,'READBACK_BYTE_MATCH_ONLY');
  chmodSync(current,0o644);
  assert.throws(()=>runRecoveryCli(['verify',dir]),/PRIVATE_FILE_REQUIREMENT/);
});

test('Versioned Library target requires explicit shared editor and provider version',()=>{
  const entry={is_shared:true,role:'editor',library_file_id:'libfile_synthetic',file_id:'file_synthetic',current_version_number:2};
  assert.deepEqual(libraryVersionedTarget(entry),{storageId:'libfile_synthetic',version:2,fileId:'file_synthetic'});
  for(const delta of [{is_shared:false},{is_shared:undefined},{role:'viewer'},{current_version_number:undefined,version_id:'2'},{current_version_number:'2'},{library_file_id:undefined}]){
    assert.throws(()=>libraryVersionedTarget({...entry,...delta}),/LIBRARY_VERSIONED_TARGET_UNAVAILABLE/);
  }
});
function storageFixture(baseBytes, opts={}){
  const storageId='libfile_synthetic';
  let current=Buffer.from(baseBytes), v=2, writes=0, reads=0;
  const adapter={
    async readCurrent(id){
      assert.equal(id,storageId);reads++;
      return {storageId,version:v,bytes:Buffer.from(opts.badReadback && reads===2?baseBytes:current)};
    },
    async compareAndSwap(input){
      writes++;
      if(opts.race) v++;
      assert.equal(input.storageId,storageId);
      if(input.expectedVersion!==v || input.expectedSha256!==registryDigest(current)) throw new Error('CAS_CONFLICT');
      current=Buffer.from(input.bytes);v++;
      return {storageId,version:opts.uncertain?v+1:v};
    }
  };
  return {storageId,adapter,state:()=>({writes,reads,version:v,bytes:Buffer.from(current)})};
}
test('Versioned recovery commits exact candidate and rereads persisted bytes',async()=>{
  const b=bytes(fixture()),p=prepare(b),s=storageFixture(b);
  const out=await commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:2,...p});
  assert.equal(out.status,'PROVIDER_READBACK_MATCH');
  assert.equal(out.storage_version,3);
  assert.equal(out.provider_atomicity,'EXTERNAL_EVIDENCE_REQUIRED');
  assert.equal(out.target_chat_binding,'NOT_PROVEN');
  assert.equal(out.transport,'OFF');
  assert.equal(s.state().writes,1);
  assert.equal(s.state().reads,2);
  assert.deepEqual(s.state().bytes,p.candidateBytes);
  assert.doesNotMatch(JSON.stringify(out),/https:|chatgpt\.com|libfile_synthetic/);
  await assert.rejects(commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:2,...p}),/STORAGE_PRECONDITION_FAILED/);
  assert.equal(s.state().writes,1);
});
test('Versioned recovery rejects wrong storage version and unrelated role edits before writing',async()=>{
  const b=bytes(fixture()),p=prepare(b),s=storageFixture(b);
  await assert.rejects(commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:1,...p}),/STORAGE_PRECONDITION_FAILED/);
  const altered=JSON.parse(p.candidateBytes);altered.targets.B.extra='unexpected';
  const alteredBytes=bytes(altered);
  await assert.rejects(commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:2,
    candidateBytes:alteredBytes,receipt:{...p.receipt,candidate_registry_sha256:registryDigest(alteredBytes)}}),/CANDIDATE_TRANSFORMATION_MISMATCH/);
  assert.equal(s.state().writes,0);
});
test('Versioned recovery does not retry CAS conflicts, uncertain commit or incorrect persistent readback',async()=>{
  const b=bytes(fixture()),p=prepare(b);
  for(const [opts,pattern] of [[{race:true},/CAS_CONFLICT/],[{uncertain:true},/STORAGE_COMMIT_UNCERTAIN_RECONCILE/],[{badReadback:true},/STORAGE_PRECONDITION_FAILED/]]){
    const s=storageFixture(b,opts);
    await assert.rejects(commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:2,...p}),pattern);
    assert.equal(s.state().writes,1);
  }
});

function enrollment(b,newUrl=url(70)){
  return {...request(b,'F',newUrl,0),schema:'ORCHESTER_ROLE_ENROLLMENT_REQUEST@1'};
}
test('F enrollment upgrades v1 to v2 and preserves all six existing targets and selections',()=>{
  const original=fixture(),b=bytes(original),p=prepare(b,enrollment(b)),next=JSON.parse(p.candidateBytes);
  assert.equal(next.schema,'ORCHESTER_TARGET_CHAT_REGISTRY@2');
  assert.equal(Object.keys(next.targets).length,7);
  for(const role of roles){
    assert.deepEqual(next.targets[role],original.targets[role]);
    assert.equal(next.role_selection[role],original.role_selection[role]);
  }
  assert.equal(next.targets.F.kind,'PROJECT_CONVERSATION');
  assert.equal(next.targets.F.generation,1);
  assert.deepEqual(next.targets.F.retired_instances,[]);
  assert.equal(next.targets.F.selected_private_url,url(70));
  assert.equal(next.targets.F.lifecycle_state,'PENDING_BINDING');
  assert.equal(next.targets.F.runtime_authority,'NOT_PROVEN');
  assert.equal(next.targets.F.authenticated_transport_permission,'NOT_PROVEN');
  assert.equal(next.targets.F.subscription_id,null);
  assert.equal(next.targets.F.ack,'NOT_PROVEN');
  assert.equal(p.receipt.schema,'ORCHESTER_ROLE_ENROLLMENT_RECEIPT@1');
  assert.equal(p.receipt.previous_generation,0);
  assert.equal(p.receipt.storage_commit,'NOT_PROVEN');
  assert.equal(verifyRoleRecoveryReadback(p.candidateBytes,p.receipt).authority_granted,false);
  assert.doesNotMatch(JSON.stringify(p.receipt),/https:|chatgpt\.com/);
  const rotated=prepare(p.candidateBytes,request(p.candidateBytes,'F',url(71)));
  assert.equal(JSON.parse(rotated.candidateBytes).targets.F.generation,2);
  assert.equal(JSON.parse(rotated.candidateBytes).targets.F.retired_instances.length,1);
  assert.equal(verifyRoleRecoveryReadback(rotated.candidateBytes,rotated.receipt).status,'READBACK_BYTE_MATCH_ONLY');
});
test('F enrollment denies duplicates, stale input, invented targets, live subscriptions and re-enrollment',()=>{
  const b=bytes(fixture()),r=enrollment(b),p=prepare(b,r);
  for(const delta of [{role:'A'},{expected_generation:1},{authority_granted:true},{new_private_url:''},
    {new_private_url:url(2)},{new_private_url:dot(9)},{new_private_url:url(71).replace(project,'g-p-'+'2'.repeat(32))}]){
    assert.throws(()=>prepare(b,{...r,...delta}));
  }
  assert.throws(()=>prepare(b,request(b,'F',url(70))),/ROLE_NOT_ENROLLED/);
  assert.throws(()=>prepare(p.candidateBytes,r),/STALE_REGISTRY/);
  assert.throws(()=>prepare(p.candidateBytes,enrollment(p.candidateBytes,url(71))),/ENROLLMENT_ALREADY_PRESENT/);
  const active=fixture();active.targets.A.subscription_id='active-sub';
  const live=bytes(active);
  assert.throws(()=>prepare(live,enrollment(live)),/SUBSCRIPTION_REVOCATION_REQUIRED/);
  const broken=JSON.parse(p.candidateBytes);delete broken.targets.F;
  const malformed=bytes(broken);
  assert.throws(()=>prepare(malformed,request(malformed)),/REGISTRY_SCOPE_INVALID/);
  const recovered=prepare(b,request(b,'B',url(70)));
  assert.throws(()=>prepare(recovered.candidateBytes,enrollment(recovered.candidateBytes,url(2))),/TARGET_ALREADY_REGISTERED_OR_RETIRED/);
});
test('F enrollment reuses version CAS and refuses unrelated role mutation',async()=>{
  const b=bytes(fixture()),p=prepare(b,enrollment(b)),s=storageFixture(b);
  const altered=JSON.parse(p.candidateBytes);altered.targets.C.extra='unexpected';
  const changed=bytes(altered);
  await assert.rejects(commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:2,
    candidateBytes:changed,receipt:{...p.receipt,candidate_registry_sha256:registryDigest(changed)}}),/CANDIDATE_TRANSFORMATION_MISMATCH/);
  assert.equal(s.state().writes,0);
  const out=await commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:2,...p});
  assert.equal(out.status,'PROVIDER_READBACK_MATCH');
  assert.equal(out.role,'F');
  assert.equal(out.generation,1);
  assert.equal(out.storage_version,3);
  assert.equal(out.target_chat_binding,'NOT_PROVEN');
  assert.equal(out.authority_granted,false);
  assert.deepEqual(s.state().bytes,p.candidateBytes);
  assert.equal(s.state().writes,1);
  await assert.rejects(commitRoleRecovery({adapter:s.adapter,storageId:s.storageId,expectedVersion:2,...p}),/STORAGE_PRECONDITION_FAILED/);
  assert.equal(s.state().writes,1);
});


// Host-side composition tests: real synthetic Ed25519 signatures; injected
// provider doubles, never actual OAuth, registry writes or merge authority.
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { roleBindingSigningBytes } from '../../shared/cai-act-role-binding.mjs';
import { executeHostRoleRecovery } from './orchester-host-recovery.mjs';

const hostContext='CAI-ORCH-20261213-7F42A1';
const hostHash=v=>createHash('sha256').update(v).digest('hex');
function hostFixture(opts={}) {
  const registry=fixture();registry.context_id=hostContext;
  const original=bytes(registry), recovery={...request(original),context_id:hostContext};
  const store=storageFixture(original,opts.storage??{});
  const envelope={schema:'ORCHESTER_HOST_RECOVERY@1',storageId:store.storageId,
    expectedVersion:2,recovery};
  const requestBytes=Buffer.from(JSON.stringify(envelope));
  const sourceSha='1'.repeat(40),tenantSha256='a'.repeat(64),connectionSha256='b'.repeat(64);
  const keys=Object.fromEntries(['A','B'].map(role=>[role,generateKeyPairSync('ed25519')]));
  const pins=Object.fromEntries(['A','B'].map((role,i)=>[role,{
    connectionSha256,conversationSha256:(i?'e':'c').repeat(64),
    targetSha256:(i?'f':'d').repeat(64),generation:1,
    publicKeySpki:keys[role].publicKey.export({format:'der',type:'spki'}).toString('base64url')
  }]));
  const stamp=Date.now();
  const state={oauth:{connectionSha256,expiresAtMs:stamp+600000},manifest:{
    schema:'CAI_ACT_HOST_ROLE_BINDINGS@2',repository:'SvenKulessa/Capital-AI',
    contextId:hostContext,sourceSha,tenantSha256,issuedAtMs:stamp-100,
    expiresAtMs:stamp+600000,roles:pins}};
  let calls=0,oldProof;
  const scopes=[];
  const params={sourceSha,tenantSha256,requestBytes,
    readTrustedState:async()=>structuredClone(state),
    proveRole:async challenge=>{
      calls++;
      if(opts.replay && oldProof) return oldProof;
      const role=opts.switchRole && calls>1?'B':'A';
      const key=keys[opts.invalidSignature?'B':role].privateKey;
      oldProof={role,signature:sign(null,roleBindingSigningBytes(challenge,role,pins[role]),key).toString('base64url')};
      return oldProof;
    },
    authorizeRecovery:async scope=>{
      scopes.push(scope);
      if(opts.deny===scope.operation) return null;
      assert.equal(scope.repository,'SvenKulessa/Capital-AI');
      assert.equal(scope.contextId,hostContext);
      assert.equal(scope.sourceSha,sourceSha);
      assert.equal(scope.tenantSha256,tenantSha256);
      assert.equal(scope.requestSha256,hostHash(requestBytes));
      assert.equal(scope.targetSha256,hostHash(recovery.new_private_url));
      assert.equal(scope.targetRole,'D');
      assert.equal(scope.previousGeneration,1);
      assert.equal(scope.operatorRole,'A');
      assert.equal(scope.operatorGeneration,1);
      assert.equal(scope.expectedVersion,2);
      assert.equal(scope.baseRegistrySha256,registryDigest(original));
      assert.ok(Object.isFrozen(scope));
      assert.doesNotMatch(JSON.stringify(scope),/https:|chatgpt\.com/);
      if(scope.operation==='CAS') assert.match(scope.candidateRegistrySha256,/^[a-f0-9]{64}$/);
      return scope.operation==='READ'?{readCurrent:store.adapter.readCurrent}:
        {compareAndSwap:store.adapter.compareAndSwap};
    }};
  return {params,state,scopes,store,original,envelope};
}
test('Host recovery composes fresh role proof, independent scoped authority, version+digest CAS and readback',async()=>{
  const f=hostFixture(), out=await executeHostRoleRecovery(f.params);
  assert.equal(out.status,'PROVIDER_READBACK_MATCH');
  assert.equal(out.storage_version,3);
  assert.equal(out.generation,2);
  assert.equal(out.authority_granted,false);
  assert.equal(out.target_chat_binding,'NOT_PROVEN');
  assert.equal(out.provider_atomicity,'EXTERNAL_EVIDENCE_REQUIRED');
  assert.equal(out.transport,'OFF');
  assert.equal(f.store.state().writes,1);
  assert.deepEqual(f.scopes.map(s=>s.operation),['READ','CAS']);
  assert.equal(f.scopes[1].candidateRegistrySha256,registryDigest(f.store.state().bytes));
  assert.equal(JSON.parse(f.store.state().bytes).targets.D.retired_instances[0].lifecycle_state,'RETIRED');
  assert.doesNotMatch(JSON.stringify(out),/https:|chatgpt\.com|libfile_synthetic/);
  await assert.rejects(executeHostRoleRecovery(f.params),/HOST_RECOVERY_DENIED/);
  assert.equal(f.store.state().writes,1);
});
test('Host recovery rejects missing authority, invalid signature and foreign tenant before storage access',async()=>{
  for(const kind of ['missing','signature','tenant','read','boolean']){
    const f=hostFixture(kind==='signature'?{invalidSignature:true}:kind==='read'?{deny:'READ'}:{});
    if(kind==='missing') delete f.params.authorizeRecovery;
    if(kind==='tenant') f.params.tenantSha256='9'.repeat(64);
    if(kind==='boolean') f.params.authorizeRecovery=async()=>true;
    await assert.rejects(executeHostRoleRecovery(f.params),/HOST_RECOVERY_DENIED/);
    assert.equal(f.store.state().reads,0);
    assert.equal(f.store.state().writes,0);
  }
});
test('Host recovery denies revoked CAS authority, cross-role proof, and replayed Ed25519 signature',async()=>{
  for(const opts of [{deny:'CAS'},{switchRole:true},{replay:true}]){
    const f=hostFixture(opts);
    await assert.rejects(executeHostRoleRecovery(f.params),/HOST_RECOVERY_DENIED/);
    assert.equal(f.store.state().writes,0);
    assert.deepEqual(f.store.state().bytes,f.original);
  }
});
test('Host recovery rejects ambiguous request encoding, stale generation and stale digest',async()=>{
  for(const kind of ['encoding','generation','digest']){
    const f=hostFixture();
    if(kind==='encoding') f.params.requestBytes=Buffer.concat([f.params.requestBytes,Buffer.from(' ')]);
    if(kind==='generation'||kind==='digest'){
      const r=f.envelope.recovery;
      if(kind==='generation') r.expected_generation=2;
      if(kind==='digest') r.expected_registry_sha256='9'.repeat(64);
      f.params.requestBytes=Buffer.from(JSON.stringify(f.envelope));
      // A trusted read adapter does not independently grant CAS.
      f.params.authorizeRecovery=async s=>s.operation==='READ'?
        {readCurrent:f.store.adapter.readCurrent}:null;
    }
    await assert.rejects(executeHostRoleRecovery(f.params),/HOST_RECOVERY_DENIED/);
    assert.equal(f.store.state().writes,0);
  }
});
test('Host recovery treats CAS conflict or ambiguous provider outcome as reconciliation, never retry',async()=>{
  for(const storage of [{race:true},{uncertain:true}]){
    const f=hostFixture({storage});
    await assert.rejects(executeHostRoleRecovery(f.params),/HOST_RECOVERY_RECONCILE_REQUIRED/);
    assert.equal(f.store.state().writes,1);
  }
});
