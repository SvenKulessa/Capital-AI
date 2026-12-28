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
    fetchImpl:async(...args)=>{
      if(args[1].method==='GET') return {ok:false,status:404,json:async()=>({error:'avatar_not_found'})};
      calls.push(args);
      const result=await fetchResult;
      return {...result,json:async()=>args[1].method==='DELETE'?{removed:true}:{uploaded:true}};
    },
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
  await draft.recheck();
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
  const {draft,calls,revoked}=setup();await draft.recheck();
  draft.select(file);draft.select({...file});draft.clear();
  assert.deepEqual(revoked,['blob:test/1','blob:test/2']);
  assert.equal(await draft.save(),null);assert.equal(calls.length,0);
});
test('invalid file clears previous draft and cannot be saved',async()=>{
  const {draft,calls,revoked}=setup();await draft.recheck();
  for(const invalid of [{type:'image/svg+xml',size:10},{...file,size:0},{...file,size:2097153},null]){
    draft.select(file);assert.equal(draft.select(invalid),null);
    assert.equal(await draft.save(),null);
  }
  assert.equal(calls.length,0);assert.equal(revoked.length,4);
});
test('identity switch or unmount discards selection, old controller cannot resume',async()=>{
  const old=setup(A), current=setup(B);await old.draft.recheck();old.draft.select(file);old.draft.dispose();
  await current.draft.recheck();
  assert.equal(await old.draft.save(),null);assert.equal(await current.draft.save(),null);
  await old.draft.recheck();assert.equal(old.draft.isAvailable(),false);assert.equal(old.draft.select(file),null);
  assert.equal(old.calls.length+current.calls.length,0);
  assert.deepEqual(old.revoked,['blob:test/1']);
});
test('concurrent saves cannot duplicate; dispose cancels in-flight request and ignores late result',async()=>{
  let finish; const deferred=new Promise(resolve=>{finish=resolve;});
  const {draft,calls}=setup(A,deferred);await draft.recheck();draft.select(file);
  const saving=draft.save();
  assert.equal(await draft.save(),null);assert.equal(draft.select(file),null);
  assert.equal(calls.length,1);
  draft.dispose();
  assert.equal(calls[0][1].signal.aborted,true);
  finish({ok:true,status:200});assert.equal(await saving,null);
});
test('service unavailable, unauthorized or stale subject fail closed, no implicit retry',async()=>{
  for(const status of [401,403,409,503]){
    const {draft,calls}=setup(A,{ok:false,status});await draft.recheck();draft.select(file);
    assert.equal((await draft.save()).ok,false);
    assert.equal(draft.isAvailable(),false);
    assert.equal(draft.select(file),null);assert.equal(await draft.save(),null);
    assert.equal(calls.length,1);
  }
});
test('delete request remains explicit and subject-bound',async()=>{
  const {draft,calls}=setup(B);await draft.recheck();
  await draft.remove();
  assert.equal(calls[0][0],'/api/profile/logo');
  assert.equal(calls[0][1].method,'DELETE');
  assert.equal(calls[0][1].headers['X-Profile-Subject'],B);
  assert.equal(calls[0][1].body,undefined);
});
test('invalid subject cannot admit or send payload',async()=>{
  const {draft,calls}=setup('invalid');await draft.recheck();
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
  assert.match(ui,/current\.recheck\(\)/);
  assert.match(readFileSync(new URL('./profileAvatarDraft.mjs',import.meta.url),'utf8'),/result\.status === 404 && result\.ok === false && matchesError\(body, 'avatar_not_found'\)/);
  assert.match(ui,/draft\.current !== current/);
});

const reply=(status,body)=>({status,ok:status>=200&&status<300,json:async()=>body});
function sequence(...responses) {
  const calls=[], revoked=[];
  let next=0;
  const draft=createAvatarDraft(A,{
    url:{createObjectURL:()=> 'blob:sequence/'+ ++next,revokeObjectURL:v=>revoked.push(v)},
    fetchImpl:async(...args)=>{
      calls.push(args);
      const item=responses.shift();
      if(item instanceof Error) throw item;
      if(item===undefined) throw new Error('UNEXPECTED_CALL');
      return await item;
    },
  });
  return {draft,calls,revoked};
}
test('after ambiguous POST, explicit GET observes state without replaying payload',async()=>{
  for(const outcome of [reply(401,{}),reply(403,{}),reply(409,{}),reply(503,{}),reply(500,{}),reply(200,{}),reply(204,{}),new Error('lost response')]){
    const {draft,calls,revoked}=sequence(reply(404,{error:'avatar_not_found'}),outcome,reply(200,{uploaded:true}));
    assert.deepEqual(await draft.recheck(),{uploaded:false});
    assert.ok(draft.select(file));
    try {await draft.save();} catch {}
    assert.equal(draft.isAvailable(),false);
    assert.deepEqual(revoked,['blob:sequence/1']);
    assert.equal(await draft.save(),null);
    assert.equal(await draft.remove(),null);
    assert.equal(calls.length,2);
    assert.deepEqual(await draft.recheck(),{uploaded:true});
    assert.equal(draft.isAvailable(),true);
    assert.equal(await draft.save(),null);
    assert.deepEqual(calls.map(x=>x[1].method),['GET','POST','GET']);
    assert.equal(calls[2][1].headers['X-Profile-Subject'],A);
    assert.equal(calls[2][1].credentials,'same-origin');
    assert.equal(calls[2][1].cache,'no-store');
    assert.equal(calls[2][1].body,undefined);
  }
});
test('ambiguous DELETE requires explicit GET and never repeats deletion',async()=>{
  const {draft,calls}=sequence(reply(200,{uploaded:true}),new Error('lost response'),reply(404,{error:'avatar_not_found'}));
  await draft.recheck();
  await assert.rejects(draft.remove());
  assert.equal(await draft.remove(),null);
  assert.deepEqual(await draft.recheck(),{uploaded:false});
  assert.deepEqual(calls.map(x=>x[1].method),['GET','DELETE','GET']);
});
test('missing service, invalid subject, malformed, contradictory or unexpected response remains closed',async()=>{
  for(const result of [reply(401,{}),reply(403,{}),reply(409,{error:'profile_subject_mismatch'}),
    reply(503,{}),reply(404,{}),reply(404,{error:'avatar_not_found',uploaded:true}),
    reply(200,{uploaded:true,error:'bad'}),reply(200,{uploaded:false}),reply(200,null),
    reply(201,{uploaded:true}),new Error('offline'),{status:200,ok:true,json:async()=>{throw new Error('bad JSON');}}]){
    const {draft,calls}=sequence(result);
    assert.equal(await draft.recheck(),null);
    assert.equal(draft.isAvailable(),false);
    assert.equal(draft.select(file),null);
    assert.equal(await draft.save(),null);
    assert.equal(await draft.remove(),null);
    assert.equal(calls.length,1);
  }
});
test('old subject and late response cannot re-admit; fresh device entry obtains own state',async()=>{
  let finish;
  const response=new Promise(resolve=>{finish=resolve;});
  const old=sequence(response);
  const oldCheck=old.draft.recheck();
  assert.equal(old.draft.isPending(),true);
  assert.equal(await old.draft.recheck(),null);
  assert.equal(await old.draft.save(),null);
  old.draft.dispose();
  const next=setup(B);
  assert.deepEqual(await next.draft.recheck(),{uploaded:false});
  finish(reply(200,{uploaded:true}));
  assert.equal(await oldCheck,null);
  assert.equal(old.calls[0][1].signal.aborted,true);
  assert.equal(old.draft.isAvailable(),false);
  assert.equal(next.draft.isAvailable(),true);
  assert.equal(await old.draft.recheck(),null);
});
test('in-flight JSON completion is also aborted after unmount; no late admission',async()=>{
  let finish, started;
  const parsing=new Promise(resolve=>{finish=resolve;});
  const entered=new Promise(resolve=>{started=resolve;});
  const {draft,calls}=sequence({status:200,ok:true,json:()=>{started();return parsing;}});
  const checking=draft.recheck(); await entered;
  draft.dispose(); finish({uploaded:true});
  assert.equal(await checking,null);
  assert.equal(draft.isAvailable(),false);
  assert.equal(calls[0][1].signal.aborted,true);
});
test('recheck clears prior preview and preserves no-submit selection semantics',async()=>{
  const {draft,calls,revoked}=sequence(reply(404,{error:'avatar_not_found'}),reply(404,{error:'avatar_not_found'}),reply(200,{uploaded:true}));
  await draft.recheck();draft.select(file);
  await draft.recheck();
  assert.deepEqual(revoked,['blob:sequence/1']);
  assert.equal(await draft.save(),null);
  draft.select(file);await draft.save();
  assert.deepEqual(calls.map(x=>x[1].method),['GET','GET','POST']);
});
test('UI recovery is explicit, clears local preview, synchronizes status, and has no mutation replay',()=>{
  const ui=readFileSync(new URL('./ProfileAvatarUpload.tsx',import.meta.url),'utf8');
  assert.match(ui,/Verfügbarkeit erneut prüfen/);
  assert.match(ui,/recheckAvailability\(current, true\)/);
  assert.match(ui,/if \(draft\.current !== current \|\| current\.isPending\(\)\) return/);
  assert.match(ui,/setAvailable\(false\); setBusy\(true\); setPreview\(null\)/);
  assert.match(ui,/setUploaded\(result\.uploaded\)/);
  const check=ui.slice(ui.indexOf('const recheckAvailability'),ui.indexOf('  useEffect'));
  assert.doesNotMatch(check,/\.save\(|\.remove\(|mutate\(/);
});

test('POST 200 with uploaded:true and error is ambiguous; no mutation repeats',async()=>{
  const {draft,calls}=sequence(reply(404,{error:'avatar_not_found'}),reply(200,{uploaded:true,error:'private_storage_unavailable'}),reply(200,{uploaded:true}));
  await draft.recheck();draft.select(file);await draft.save();
  assert.equal(draft.isAvailable(),false);assert.equal(await draft.save(),null);
  assert.deepEqual(await draft.recheck(),{uploaded:true});
  assert.equal(await draft.save(),null);
  assert.deepEqual(calls.map(x=>x[1].method),['GET','POST','GET']);
});
test('DELETE 200 with removed:true and error is ambiguous; no mutation repeats',async()=>{
  const {draft,calls}=sequence(reply(200,{uploaded:true}),reply(200,{removed:true,error:'private_storage_unavailable'}),reply(404,{error:'avatar_not_found'}));
  await draft.recheck();await draft.remove();
  assert.equal(draft.isAvailable(),false);assert.equal(await draft.remove(),null);
  assert.deepEqual(await draft.recheck(),{uploaded:false});
  assert.deepEqual(calls.map(x=>x[1].method),['GET','DELETE','GET']);
});
test('POST 422 success indicator contradicts rejection and requires explicit GET',async()=>{
  const {draft,calls}=sequence(reply(404,{error:'avatar_not_found'}),reply(422,{uploaded:true}),reply(404,{error:'avatar_not_found'}));
  await draft.recheck();draft.select(file);await draft.save();
  assert.equal(draft.isAvailable(),false);assert.equal(await draft.remove(),null);
  assert.deepEqual(await draft.recheck(),{uploaded:false});
  assert.equal(await draft.save(),null);
  assert.deepEqual(calls.map(x=>x[1].method),['GET','POST','GET']);
});
test('known POST rejection codes exactly match HTTP status and allow only fresh selection',async()=>{
  for(const [status,error] of [[413,'image_length_invalid'],[415,'unsupported_media_type'],
    [415,'image_signature_mismatch'],[422,'image_rejected_by_scan']]){
    const {draft,calls}=sequence(reply(404,{error:'avatar_not_found'}),reply(status,{error}),reply(200,{uploaded:true}));
    await draft.recheck();draft.select(file);await draft.save();
    assert.equal(draft.isAvailable(),true);assert.equal(await draft.save(),null);
    draft.select(file);await draft.save();
    assert.deepEqual(calls.map(x=>x[1].method),['GET','POST','POST']);
  }
});
test('generic/mismatched/malformed POST errors and opposite success indicators disable admission',async()=>{
  for(const result of [reply(413,{error:'unsupported_media_type'}),reply(415,{error:'unknown'}),
    reply(422,{error:'image_rejected_by_scan',uploaded:false}),reply(422,{error:'image_rejected_by_scan',removed:true}),
    reply(413,{}),reply(415,null),reply(422,[]),reply(200,{uploaded:true,removed:false}),
    reply(200,{uploaded:true,avatarUrl:'https://example.test/'}),reply(200,{uploaded:true,sha256:'bad'}),
    {status:422,ok:false,json:async()=>{throw new Error('bad JSON');}}]){
    const {draft,calls}=sequence(reply(404,{error:'avatar_not_found'}),result);
    await draft.recheck();draft.select(file);await draft.save();
    assert.equal(draft.isAvailable(),false);assert.equal(await draft.save(),null);
    assert.deepEqual(calls.map(x=>x[1].method),['GET','POST']);
  }
});
test('DELETE has no definitive input-rejection code; misleading 4xx all close',async()=>{
  for(const result of [reply(413,{error:'image_length_invalid'}),reply(415,{error:'unsupported_media_type'}),
    reply(422,{error:'image_rejected_by_scan'}),reply(404,{error:'avatar_not_found'}),
    reply(200,{removed:true,uploaded:false})]){
    const {draft,calls}=sequence(reply(200,{uploaded:true}),result);
    await draft.recheck();await draft.remove();
    assert.equal(draft.isAvailable(),false);assert.equal(await draft.remove(),null);
    assert.deepEqual(calls.map(x=>x[1].method),['GET','DELETE']);
  }
});
test('GET rejects contradictory success, unknown keys and invalid optional metadata',async()=>{
  for(const result of [reply(200,{uploaded:true,removed:true}),reply(200,{uploaded:true,unknown:1}),
    reply(200,{uploaded:true,avatarUrl:'https://example.test/'}),reply(404,{error:'avatar_not_found',removed:false}),
    reply(404,{error:'avatar_not_found',uploaded:false})]){
    const {draft}=sequence(result);assert.equal(await draft.recheck(),null);
    assert.equal(draft.isAvailable(),false);
  }
});
test('actual server response shape with canonical avatar URL/hash remains accepted',async()=>{
  const url='/api/profile/avatar/current';
  const {draft,calls}=sequence(reply(200,{uploaded:true,avatarUrl:url}),reply(200,{uploaded:true,avatarUrl:url,sha256:'a'.repeat(64)}),reply(200,{removed:true}));
  assert.deepEqual(await draft.recheck(),{uploaded:true});
  draft.select(file);await draft.save();assert.equal(draft.isAvailable(),true);
  await draft.remove();assert.equal(draft.isAvailable(),true);
  assert.deepEqual(calls.map(x=>x[1].method),['GET','POST','DELETE']);
});
