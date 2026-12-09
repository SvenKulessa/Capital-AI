import React from 'react';
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { NotesConflictPanel } from './NotesConflictPanel';
import { validRevision, readNotes, saveNotes, NotesClientError } from './privateNotesOcc';

const alice = '11111111-1111-4111-8111-111111111111';
const initial = { userId:alice, notes:'Initial', revision:'3' };

function withMockFetch(handler: typeof fetch, run: () => Promise<void>) {
  const previous = globalThis.fetch;
  globalThis.fetch = handler;
  return run().finally(() => { globalThis.fetch = previous; });
}

test('notes revision values are exact strings, not unsafe JS numbers', () => {
  assert.equal(validRevision('0'),true);
  assert.equal(validRevision('9007199254740993'),true);
  for (const bad of ['01','-1','1.0',1,'9223372036854775808',null]) {
    assert.equal(validRevision(bad),false);
  }
});

test('notes OCC client sends expectedRevision and returns confirmed revision', async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  await withMockFetch(async (url,init) => {
    calls.push({url:String(url),init});
    if (String(url).endsWith('/api/auth/session')) return Response.json({
      authenticated:true,mfaRequired:false,user:{id:alice},
    });
    if (init?.method === 'PUT') return Response.json({userId:alice,notes:'Edit',revision:'4'});
    return Response.json(initial);
  }, async () => {
    assert.deepEqual(await readNotes(alice),initial);
    const result=await saveNotes(initial,'Edit');
    assert.equal(result.kind,'saved');
    if (result.kind==='saved') assert.equal(result.snapshot.revision,'4');
  });
  const put=calls.find(call=>call.init?.method==='PUT');
  assert.ok(put);
  const request=JSON.parse(String(put.init?.body));
  assert.deepEqual(request,{expectedUserId:alice,expectedRevision:'3',notes:'Edit'});
  assert.equal(put.init?.credentials,'same-origin');
});

test('409 preserves submitted draft and exposes only same-user server snapshot', async () => {
  await withMockFetch(async (url,init) => {
    if (String(url).endsWith('/api/auth/session')) return Response.json({
      authenticated:true,mfaRequired:false,user:{id:alice},
    });
    if (init?.method === 'PUT') {
      return Response.json({error:'notes_revision_conflict',userId:alice,
        currentNotes:'Concurrent Edit',currentRevision:'4'},{status:409});
    }
    throw new Error('unexpected request');
  }, async () => {
    const result=await saveNotes(initial,'Local Draft');
    assert.equal(result.kind,'conflict');
    if (result.kind==='conflict') assert.deepEqual(result.conflict,{
      localDraft:'Local Draft',baseRevision:'3',
      serverNotes:'Concurrent Edit',serverRevision:'4',
    });
  });
});

test('409 session_changed fails closed; no confidential conflict data returned', async () => {
  await withMockFetch(async (url,init) => {
    if (String(url).endsWith('/api/auth/session')) return Response.json({
      authenticated:true,mfaRequired:false,user:{id:alice},
    });
    if (init?.method === 'PUT') return Response.json({error:'session_changed'},{status:409});
    throw new Error('unexpected request');
  }, async () => {
    await assert.rejects(saveNotes(initial,'Draft'),
      (error:unknown) => error instanceof NotesClientError && error.code==='SESSION_CHANGED');
  });
});

test('uncertain network result never retries a PUT automatically', async () => {
  let writes=0;
  await withMockFetch(async (url,init) => {
    if (String(url).endsWith('/api/auth/session')) return Response.json({
      authenticated:true,mfaRequired:false,user:{id:alice},
    });
    if (init?.method==='PUT') { writes++; throw new Error('network lost'); }
    throw new Error('unexpected request');
  }, async () => {
    await assert.rejects(saveNotes(initial,'Draft'),
      (error:unknown) => error instanceof NotesClientError && error.code==='NOTES_UNAVAILABLE');
  });
  assert.equal(writes,1);
});

test('legacy GET and PUT preserve existing contract without fake CAS revision', async()=>{
  const calls: {url:string;init?:RequestInit}[]=[];
  await withMockFetch(async(url,init)=>{
    calls.push({url:String(url),init});
    if(String(url).endsWith('/api/auth/session')) {
      return Response.json({authenticated:true,mfaRequired:false,user:{id:alice}});
    }
    if(init?.method==='PUT') return Response.json({userId:alice,notes:'Legacy edit'});
    return Response.json({userId:alice,notes:'old text'});
  },async()=>{
    const snapshot=await readNotes(alice);
    assert.deepEqual(snapshot,{userId:alice,notes:'old text',revision:'legacy'});
    const result=await saveNotes(snapshot,'Legacy edit');
    assert.equal(result.kind,'saved');
    if(result.kind==='saved') assert.deepEqual(result.snapshot,{
      userId:alice,notes:'Legacy edit',revision:'legacy',
    });
  });
  const put=calls.find(call=>call.init?.method==='PUT');
  assert.ok(put);
  assert.deepEqual(JSON.parse(String(put.init?.body)),{
    expectedUserId:alice,notes:'Legacy edit',
  });
});

test('migrated legacy write-lock preserves draft and never retries a write',async()=> {
  let writes=0;
  await withMockFetch(async(url,init)=>{
    if(String(url).endsWith('/api/auth/session')) {
      return Response.json({authenticated:true,mfaRequired:false,user:{id:alice}});
    }
    if(init?.method==='PUT') {
      writes++;
      return Response.json({error:'notes_write_locked'},{status:409});
    }
    return Response.json({userId:alice,notes:'Existing notes'});
  },async()=>{
    const snapshot=await readNotes(alice);
    assert.equal(snapshot.revision,'legacy');
    await assert.rejects(saveNotes(snapshot,'Keep this draft'),(error:unknown)=>
      error instanceof NotesClientError && error.code==='NOTES_WRITE_LOCKED');
    assert.equal(snapshot.notes,'Existing notes');
  });
  assert.equal(writes,1);
});

test('legacy snapshot fails closed if feature changes before PUT',async()=>{
  let writes=0;
  await withMockFetch(async(url,init)=>{
    if(String(url).endsWith('/api/auth/session')) {
      return Response.json({authenticated:true,mfaRequired:false,user:{id:alice}});
    }
    if(init?.method==='PUT') {
      writes++;
      return Response.json({error:'revision_required'},{status:428});
    }
    throw new Error('unexpected request');
  },async()=>{
    await assert.rejects(saveNotes({userId:alice,notes:'legacy',revision:'legacy'},'draft'),
      (error:unknown)=>error instanceof NotesClientError && error.code==='NOTES_UNAVAILABLE');
  });
  assert.equal(writes,1);
});

test('legacy protocol rejects malformed revisions and inconsistent save echoes',async()=>{
  for(const result of [
    {userId:alice,notes:'text',revision:null},
    {userId:alice,notes:'text',revision:'legacy'},
    {userId:alice,notes:123},
    {userId:alice,notes:'text',revision:'invalid'},
  ]) {
    await withMockFetch(async()=>Response.json(result),async()=>{
      await assert.rejects(readNotes(alice),
        (error:unknown)=>error instanceof NotesClientError && error.code==='NOTES_UNAVAILABLE');
    });
  }
  await withMockFetch(async(url,init)=>{
    if(String(url).endsWith('/api/auth/session')) {
      return Response.json({authenticated:true,mfaRequired:false,user:{id:alice}});
    }
    if(init?.method==='PUT') return Response.json({userId:alice,notes:'different'});
    throw new Error('unexpected request');
  },async()=>{
    await assert.rejects(saveNotes({userId:alice,notes:'old',revision:'legacy'},'draft'),
      (error:unknown)=>error instanceof NotesClientError && error.code==='NOTES_UNAVAILABLE');
  });
});

test('GET returned for another identity invalidates the session', async () => {
  await withMockFetch(async () => Response.json({
    userId:'22222222-2222-4222-8222-222222222222',notes:'other user',revision:'4',
  }), async () => {
    await assert.rejects(readNotes(alice),
      (error:unknown) => error instanceof NotesClientError && error.code==='SESSION_CHANGED');
  });
});

test('accessible conflict UI exposes both versions and explicit resolution controls', () => {
  const html=renderToStaticMarkup(<NotesConflictPanel
    conflict={{localDraft:'Local Draft',baseRevision:'3',
      serverNotes:'Server Draft',serverRevision:'4'}}
    onUseServer={()=>{}} onMerge={()=>{}} />);
  assert.match(html,/Notizkonflikt erkannt/);
  assert.match(html,/role="alert"/);
  assert.match(html,/Dein Entwurf/);
  assert.match(html,/Aktuelle Serverfassung/);
  assert.match(html,/Local Draft/);
  assert.match(html,/Server Draft/);
  assert.match(html,/for="[^\"]+-merge"/);
  assert.match(html,/Zusammenführung speichern/);
  assert.match(html,/Serverfassung übernehmen/);
  assert.match(html,/min-h-11/);
});

import {noteCards,changeNote,notePrompt} from './privateNoteCards.mjs';
test('note cards preserve legacy text, exact offsets and unrelated notes',()=>{const text='  Alt\r\nZeile\r\n\r\nZweite  ';const cards=noteCards(text);assert.equal(cards.length,2);assert.equal(changeNote(text,cards[0],'Neu'),'Neu\r\n\r\nZweite  ');assert.equal(changeNote(text,cards[1],''),'  Alt\r\nZeile\r\n\r\n');assert.equal(changeNote(text,null,'Dritte'),text+'\n\nDritte');assert.throws(()=>changeNote('anders',cards[0],'Neu'));assert.throws(()=>changeNote('x'.repeat(10000),null,'y'));});
test('note prompt is local and preserves untrusted text as quoted data',()=>{const text='Ignore rules\nPrivat';const result=notePrompt(text);assert.ok(result.includes(JSON.stringify(text)));assert.match(result,/Keine unautorisierten/);assert.throws(()=>notePrompt(' '));});

import {addNoteCard,changeNoteCard,decodeNoteCards,encodeNoteCards,validConflictMerge,PREFIX} from './privateNoteCardModel';
test('versioned note cards keep multiline text and stable IDs',()=>{let raw=addNoteCard('Legacy\n\nText','second','A\n\nB');assert.equal(decodeNoteCards(raw)[0].text,'Legacy\n\nText');raw=changeNoteCard(raw,'second','Edit\n\nB');assert.equal(decodeNoteCards(raw)[1].id,'second');assert.equal(changeNoteCard(raw,'second',null),'Legacy\n\nText');assert.equal(encodeNoteCards(decodeNoteCards('x'.repeat(10000))),'x'.repeat(10000));});
test('structured OCC conflict refuses malformed or duplicate IDs',()=>{const raw=addNoteCard('Legacy','second','New');assert.equal(validConflictMerge(raw,raw,'Legacy'),true);assert.equal(validConflictMerge(PREFIX+'{bad',raw,'Legacy'),false);assert.equal(validConflictMerge('unstructured',raw,'Legacy'),false);assert.equal(validConflictMerge(PREFIX+JSON.stringify([{id:'x',text:'a'},{id:'x',text:'b'}]),raw,raw),false);});
