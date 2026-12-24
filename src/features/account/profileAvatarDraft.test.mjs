import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAvatarDraft } from './profileAvatarDraft.mjs';
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222';
const file={type:'image/png',size:128};
function setup(subject=A, fetchResult={ok:true,status:200}) {
  const calls=[], revoked=[]; let next=0;
  const draft=createAvatarDraft(subject,{
    url:{createObjectURL:()=> 'blob:test/'+ ++next,revokeObjectURL:v=>revoked.push(v)},
    fetchImpl:async(...args)=>{calls.push(args);return await fetchResult;},
  });
  return {draft,calls,revoked};
}
test('not admitted: selection and save remain local and blocked',async()=>{
  const {draft,calls}=setup();
  assert.equal(draft.select(file),null);
  assert.equal(await draft.save(),null);
  assert.equal(await draft.remove(),null);
  assert.equal(calls.length,0);
});
test('selection creates local preview only; explicit save sends exact file once with expected subject',async()=>{
  const {draft,calls,revoked}=setup();
  draft.admit();
  assert.equal(draft.select(file),'blob:test/1');
  assert.equal(calls.length,0);
  assert.equal((await draft.save()).ok,true);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'/api/profile/upload-logo');
  assert.equal(calls[0][1].body,file);
  assert.equal(calls[0][1].headers['X-Profile-Subject'],A);
  assert.equal(calls[0][1].credentials,'same-origin');
  assert.deepEqual(revoked,['blob:test/1']);
  assert.equal(await draft.save(),null);
  assert.equal(calls.length,1);
});
test('replace then cancel revokes both URLs, keeps bytes local, and blocks save',async()=>{
  const {draft,calls,revoked}=setup();draft.admit();
  draft.select(file);draft.select({...file});draft.clear();
  assert.deepEqual(revoked,['blob:test/1','blob:test/2']);
  assert.equal(await draft.save(),null);assert.equal(calls.length,0);
});
test('invalid file clears previous draft and cannot be saved',async()=>{
  const {draft,calls,revoked}=setup();draft.admit();
  for(const invalid of [{type:'image/svg+xml',size:10},{...file,size:0},{...file,size:2097153},null]){
    draft.select(file);assert.equal(draft.select(invalid),null);
    assert.equal(await draft.save(),null);
  }
  assert.equal(calls.length,0);assert.equal(revoked.length,4);
});
test('identity switch or unmount discards selection, old controller cannot resume',async()=>{
  const old=setup(A), current=setup(B);old.draft.admit();old.draft.select(file);old.draft.dispose();
  current.draft.admit();
  assert.equal(await old.draft.save(),null);assert.equal(await current.draft.save(),null);
  old.draft.admit();assert.equal(old.draft.isAvailable(),false);assert.equal(old.draft.select(file),null);
  assert.equal(old.calls.length+current.calls.length,0);
  assert.deepEqual(old.revoked,['blob:test/1']);
});
test('concurrent saves cannot duplicate; dispose cancels in-flight request and ignores late result',async()=>{
  let finish; const deferred=new Promise(resolve=>{finish=resolve;});
  const {draft,calls}=setup(A,deferred);draft.admit();draft.select(file);
  const saving=draft.save();
  assert.equal(await draft.save(),null);assert.equal(draft.select(file),null);
  assert.equal(calls.length,1);
  draft.dispose();
  assert.equal(calls[0][1].signal.aborted,true);
  finish({ok:true,status:200});assert.equal(await saving,null);
});
test('service unavailable, unauthorized or stale subject fail closed, no implicit retry',async()=>{
  for(const status of [401,403,409,503]){
    const {draft,calls}=setup(A,{ok:false,status});draft.admit();draft.select(file);
    assert.equal((await draft.save()).ok,false);
    assert.equal(draft.isAvailable(),false);
    assert.equal(draft.select(file),null);assert.equal(await draft.save(),null);
    assert.equal(calls.length,1);
  }
});
test('delete request remains explicit and subject-bound',async()=>{
  const {draft,calls}=setup(B);draft.admit();
  await draft.remove();
  assert.equal(calls[0][0],'/api/profile/logo');
  assert.equal(calls[0][1].method,'DELETE');
  assert.equal(calls[0][1].headers['X-Profile-Subject'],B);
  assert.equal(calls[0][1].body,undefined);
});
test('invalid subject cannot admit or send payload',async()=>{
  const {draft,calls}=setup('invalid');draft.admit();
  assert.equal(draft.isAvailable(),false);assert.equal(draft.select(file),null);
  assert.equal(await draft.save(),null);assert.equal(calls.length,0);
});
test('UI wires selection and save separately and both identity boundaries remount',()=>{
  const ui=readFileSync(new URL('./ProfileAvatarUpload.tsx',import.meta.url),'utf8');
  const profile=readFileSync(new URL('../../components/ProfilePage.tsx',import.meta.url),'utf8');
  assert.match(ui,/onChange=\{e => select\(e\.target\.files\?\.\[0\]\)\}/);
  assert.match(ui,/onClick=\{\(\) => void mutate\(\)\}/);
  assert.match(ui,/onClick=\{cancel\}/);
  assert.match(ui,/key=\{userId\} userId=\{userId\}/);
  assert.match(profile,/session\.user\?\.id && <ProfileAvatarUpload key=\{session\.user\.id\} userId=\{session\.user\.id\}/);
  assert.match(ui,/local\.dispose\(\)/);
  assert.match(ui,/r\.status === 404 && body\?\.error === 'avatar_not_found'/);
  assert.match(ui,/draft\.current !== current/);
});
