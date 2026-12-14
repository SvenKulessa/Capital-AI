import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {resolveHostRoleBinding,roleBindingSigningBytes} from '../shared/cai-act-role-binding.mjs';

const sha = (c,n=64) => c.repeat(n);
const scope = {sourceSha:sha('a',40),tenantSha256:sha('b'),requestSha256:sha('c')};
const deny = {status:'NOT_PROVEN',targetChatBinding:'NOT_PROVEN',
  authorityGranted:false,transportAllowed:false};
function fixture() {
  const keys = Object.fromEntries(['A','B'].map(r=>[r,generateKeyPairSync('ed25519')]));
  const now=Date.now(), connectionSha256=sha('d');
  const pin = (role,conversation,target) => ({
    connectionSha256,conversationSha256:sha(conversation),targetSha256:sha(target),
    generation:2,publicKeySpki:keys[role].publicKey.export({format:'der',type:'spki'}).toString('base64url')
  });
  const state = {oauth:{connectionSha256,expiresAtMs:now+60000},manifest:{
    schema:'CAI_ACT_HOST_ROLE_BINDINGS@1',repository:'SvenKulessa/Capital-AI',
    contextId:'CAI-ORCH-20261213-7F42A1',sourceSha:scope.sourceSha,
    tenantSha256:scope.tenantSha256,issuedAtMs:now-1000,expiresAtMs:now+60000,
    roles:{A:pin('A','1','2'),B:pin('B','3','4')}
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
      generation:2,sourceSha:scope.sourceSha,targetChatBinding:'NOT_PROVEN',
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
    s=>{s.manifest.roles.C=s.manifest.roles.A}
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
