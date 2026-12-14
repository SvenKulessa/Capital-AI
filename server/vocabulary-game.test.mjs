import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { advanceVocabularyGame, projectVocabularyGame, QUESTION_MS, vocabularyGameInitial, nextLeitnerReview, LEITNER_INTERVAL_DAYS } from './vocabulary-game.mjs';
import { createVocabularyCheckout } from './vocabulary-checkout.mjs';
import { vocabularyMetadata } from '../shared/vocabulary-metadata.mjs';

const answerFor = (state, option) => {
  const round = state.round;
  const q = round.questions[round.answers.length];
  return { type: 'answer', round: round.id, word: q.word, option: option(q.options) };
};
const correct = options => options.find(option => option.correct).id;

test('single-player clock is server enforced and starts anew for every question', () => {
  const state = vocabularyGameInitial();
  const now = 1_000;
  advanceVocabularyGame(state, { type: 'start' }, now);
  assert.equal(new Set(state.round.questions.map(q => q.word)).size, 10);
  assert.ok(state.round.questions.every(q => new Set(q.options.map(option => option.label)).size === 4));
  const view = projectVocabularyGame(state, now);
  assert.equal(view.round.question.remainingMs, QUESTION_MS);
  assert.ok(view.round.question.options.every(option => !Object.hasOwn(option, 'correct')));
  assert.equal(advanceVocabularyGame(state, { type: 'start' }, now).status, 409);
  const first = answerFor(state, () => null);
  assert.equal(advanceVocabularyGame(state, first, now + QUESTION_MS - 1).status, 409);
  const late = answerFor(state, correct);
  advanceVocabularyGame(state, late, now + QUESTION_MS);
  assert.equal(state.wrong, 1);
  assert.equal(state.timedOut, 1);
  assert.equal(state.right, 0);
  assert.equal(state.outcomes[late.word].result, 'missed');
  assert.equal(projectVocabularyGame(state, now + QUESTION_MS).round.question.remainingMs, QUESTION_MS);
  assert.equal(advanceVocabularyGame(state, late, now + QUESTION_MS).status, 409);
});

test('earned words deduplicate while real correct answers unlock a persistent 100-answer badge', () => {
  const state = vocabularyGameInitial();
  for (let round = 0; round < 11; round++) {
    advanceVocabularyGame(state, { type: 'start' }, 1_000);
    for (let i = 0; i < 10; i++) advanceVocabularyGame(state, answerFor(state, correct), 1_001 + i);
    if (round === 8) assert.equal(state.badge, null);
    if (round === 9) assert.ok(state.badge.id);
  }
  const summary = projectVocabularyGame(state, 2_000);
  assert.equal(summary.right, 110);
  assert.equal(summary.rounds, 11);
  assert.equal(summary.recent.length, 10);
  assert.equal(summary.badge.earnedAt, 1_010);
  assert.ok(summary.earned.length <= 110);
  const id = summary.earned[0].id;
  const swipe = { type: 'review', word: id, result: 'missed', swipe: true, receipt: randomUUID() };
  assert.equal(advanceVocabularyGame(state, swipe, 2_000).changed, true);
  assert.equal(advanceVocabularyGame(state, swipe, 2_001).changed, false);
  assert.deepEqual(projectVocabularyGame(state, 2_002).reviews[0], { id, at: 2_000, swiped: true, result: 'missed' });
  const unearned = vocabularyMetadata.find(term => !Object.hasOwn(state.earned, term.id) && term.description);
  assert.ok(unearned, 'fixture must include a legitimate term that was not earned');
  const before = JSON.stringify(state);
  assert.deepEqual(advanceVocabularyGame(state, {
    type: 'review', word: unearned.id, result: 'known', swipe: true, receipt: randomUUID(),
  }, 2_003), { status: 403, error: 'card_not_earned' });
  assert.equal(JSON.stringify(state), before, 'forbidden review must not mutate progress');
  assert.equal(state.right, 110);
});

function fixture() {
  const records = new Map();
  const writes = [];
  const calls = [];
  const handler = createVocabularyCheckout({
    env: { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SECRET_KEY: 'x'.repeat(32) },
    auth: { sameOrigin: req => req.sameOrigin, verify: async req => req.session },
    fetchImpl: async (url, { body }) => {
      assert.equal(url.pathname, '/rest/v1/rpc/capital_ai_vocabulary_game');
      const request = JSON.parse(body);
      calls.push(request._user_id);
      const row = records.get(request._user_id) ?? { revision: null, state: null };
      if (!request._state) return Response.json(row);
      if (row.revision !== request._expected) return Response.json(false);
      records.set(request._user_id, { revision: randomUUID(), state: request._state });
      writes.push(request._user_id);
      return Response.json(true);
    },
  });
  async function request(path = '', userId, body, sameOrigin = true, expectedUserId = userId) {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    req.method = body ? 'POST' : 'GET';
    req.headers = { 'content-type': 'application/json', ...(expectedUserId ? { 'x-capital-ai-expected-user': expectedUserId } : {}) };
    req.sameOrigin = sameOrigin;
    req.session = userId && { userId };
    const out = {};
    const res = { setHeader() {}, writeHead(status, headers) { Object.assign(out, { status, headers }); },
      end(payload) { out.payload = payload; } };
    await handler.handle(req, res, new URL('https://capital-ai.online' + (path.startsWith('/api/') ? path : '/api/learning/word-game' + path)),
      (_res, status, payload) => Object.assign(out, { status, payload }));
    return out;
  }
  return { records, writes, calls, request };
}

test('account isolation, origin, duplicate writes and download authorization hold at the HTTP handler', async () => {
  const { request, writes, records } = fixture();
  assert.equal((await request()).status, 401);
  assert.equal((await request('', 'alice', { type: 'start' }, false)).status, 403);
  assert.equal((await request('', 'alice', { type: 'start', userId: 'bob' })).status, 400);
  const starts = await Promise.all([request('', 'alice', { type: 'start' }), request('', 'alice', { type: 'start' })]);
  assert.deepEqual(starts.map(result => result.status).sort(), [200, 409]);
  assert.deepEqual(writes, ['alice']);
  assert.equal((await request('?view=quiz', 'bob')).payload.round, null);
  assert.equal((await request('', 'alice')).payload.round, undefined);
  assert.equal((await request('/badge', 'alice')).status, 403);
  assert.equal((await request('', 'bob', {
    type: 'review', word: vocabularyMetadata[0].id,
    result: 'known', swipe: false, receipt: randomUUID(),
  })).status, 403);
  const row = records.get('alice');
  row.state.badge = { id: randomUUID(), earnedAt: 1_234 };
  const certificate = await request('/certificate', 'alice');
  assert.equal(certificate.status, 200);
  assert.equal(certificate.headers['Cache-Control'], 'no-store');
  assert.equal(JSON.parse(certificate.payload).certificateId, row.state.badge.id);
  const badge = await request('/badge', 'alice');
  assert.equal(badge.status, 200);
  assert.match(badge.headers['Content-Disposition'], /attachment/);
  const preview = await request('/preview', 'alice');
  assert.equal(preview.payload, badge.payload);
  assert.equal(preview.headers['Content-Disposition'], undefined);
  assert.equal((await request('/license', 'alice')).status, 200);
  assert.equal((await request('/certificate', 'bob')).status, 403);
});


test('Leitner schedule follows approved five boxes and refuses accelerated promotion', () => {
  const day = 86_400_000;
  assert.deepEqual(LEITNER_INTERVAL_DAYS, [1,2,4,8,16]);
  let at = 1000;
  let entry = nextLeitnerReview(undefined, false, at);
  assert.deepEqual(entry, {box:1, nextReviewAt:at+day, answeredAt:at});
  const early = nextLeitnerReview(entry,true,at+1);
  assert.equal(early.box,1);
  assert.equal(early.nextReviewAt,entry.nextReviewAt);
  for (let box=2;box<=5;box++) {
    at=entry.nextReviewAt;
    entry=nextLeitnerReview(entry,true,at);
    assert.equal(entry.box,box);
    assert.equal(entry.nextReviewAt,at+LEITNER_INTERVAL_DAYS[box-1]*day);
  }
  assert.equal(nextLeitnerReview(entry,true,entry.nextReviewAt).box,5);
  assert.equal(nextLeitnerReview(entry,false,at+1).box,1);
  assert.throws(()=>nextLeitnerReview({box:6},true,at));
  assert.throws(()=>nextLeitnerReview(entry,'true',at));
});

test('server grading updates legacy profile schedule, stale answer cannot update it twice', () => {
  const state=vocabularyGameInitial();
  delete state.leitner;
  advanceVocabularyGame(state,{type:'start'},1000);
  const action=answerFor(state,correct);
  advanceVocabularyGame(state,action,1001);
  const first=structuredClone(state.leitner);
  assert.equal(first[action.word].box,2);
  assert.equal(projectVocabularyGame(state,1001).leitner[0].id,action.word);
  assert.equal(advanceVocabularyGame(state,action,1002).status,409);
  assert.deepEqual(state.leitner,first);
});

import './select-due-vocabulary.test.mjs';
import { handleVocabularyGame } from './vocabulary-game.mjs';

// E50: synthetic timestamps, actual catalog, no provider or production access.
const e50Pool = [...new Map([...new Map(vocabularyMetadata.map(term => [term.id, term])).values()]
  .filter(term => term.description && term.term).map(term => [term.description, term])).values()];
const e50At = 100_000;
function e50Profile(dueIds = [], newIds = []) {
  const state = vocabularyGameInitial();
  state.leitner = Object.fromEntries(e50Pool.filter(t => !newIds.includes(t.id)).map(t => [t.id, {
    box: 2, nextReviewAt: dueIds.includes(t.id) ? e50At : e50At + 1_000_000, answeredAt: 0,
  }]));
  return state;
}

test('E50 selects due then unseen, serves four options, completes short round and rejects replay', () => {
  const [a,b] = e50Pool;
  const state = e50Profile([a.id], [b.id]);
  assert.equal(advanceVocabularyGame(state, {type:'start'}, e50At).changed, true);
  assert.deepEqual(state.round.questions.map(q=>q.word), [a.id,b.id]);
  assert.equal(projectVocabularyGame(state,e50At).round.size,2);
  assert.equal(advanceVocabularyGame(state,{type:'start'},e50At).status,409);
  for (let i=0;i<2;i++) {
    const view=projectVocabularyGame(state,e50At+i);
    assert.equal(view.round.question.options.length,4);
    assert.equal(new Set(view.round.question.options.map(o=>o.label)).size,4);
    assert.ok(view.round.question.options.every(o=>!Object.hasOwn(o,'correct')));
    const action=answerFor(state,correct);
    assert.equal(advanceVocabularyGame(state,action,e50At+i).changed,true);
    const before=structuredClone(state);
    assert.equal(advanceVocabularyGame(state,action,e50At+i).status,409);
    assert.deepEqual(state,before);
  }
  assert.equal(state.rounds,1);
  assert.equal(projectVocabularyGame(state,e50At+2).round.question,undefined);
  assert.deepEqual(state.recent,[{correct:2,size:2}]);
  const before=structuredClone(state);
  assert.equal(advanceVocabularyGame(state,{type:'start'},e50At+2).changed,false);
  assert.deepEqual(state,before);
});

test('E50 empty profile is read-only and exposes next review', () => {
  const state=e50Profile();
  const before=structuredClone(state);
  assert.deepEqual(projectVocabularyGame(state,e50At).availability,{dueCount:0,newCount:0,nextReviewAt:e50At+1_000_000});
  assert.deepEqual(advanceVocabularyGame(state,{type:'start'},e50At),{changed:false});
  assert.deepEqual(state,before);
  assert.equal(projectVocabularyGame(state,e50At+1_000_000).availability.dueCount,e50Pool.length);
});

test('E50 resumes legacy in-flight round and normalizes old history without writing', () => {
  const state=vocabularyGameInitial();
  state.recent=[{correct:7}];
  advanceVocabularyGame(state,{type:'start'},e50At);
  delete state.leitner; // simulate an existing legacy in-flight round
  assert.equal(state.round.questions.length,10);
  const before=structuredClone(state);
  assert.deepEqual(projectVocabularyGame(state,e50At).recent,[{correct:7,size:10}]);
  assert.deepEqual(state,before);
  for(let i=0;i<10;i++) advanceVocabularyGame(state,answerFor(state,correct),e50At+i);
  assert.equal(state.rounds,1);
  assert.deepEqual(state.recent.at(-1),{correct:10,size:10});
});

test('E50 one-card timeout completes round and sets next review', () => {
  const state=e50Profile([e50Pool[0].id]);
  advanceVocabularyGame(state,{type:'start'},e50At);
  assert.equal(projectVocabularyGame(state,e50At).round.size,1);
  const action=answerFor(state,()=>null);
  assert.equal(advanceVocabularyGame(state,action,e50At+QUESTION_MS-1).status,409);
  advanceVocabularyGame(state,action,e50At+QUESTION_MS);
  assert.equal(state.rounds,1);assert.equal(state.wrong,1);assert.equal(state.timedOut,1);
  assert.deepEqual(state.recent,[{correct:0,size:1}]);
  assert.equal(state.leitner[action.word].box,1);
});

test('HTTP empty start makes no store write and response excludes answer keys',async()=>{
  const state=e50Profile();let writes=0;
  const result={};
  await handleVocabularyGame({req:{method:'POST',headers:{'x-capital-ai-expected-user':'fixture-user'}},res:{},url:new URL('https://example.invalid/api/learning/word-game'),userId:'fixture-user',now:()=>e50At,
    readJson:async()=>({type:'start'}),store:async input=>{assert.equal(input._user_id,'fixture-user');if(input._state){writes++;return true;}return {revision:'fixture-revision',state:structuredClone(state)}},
    json:(_res,status,body)=>Object.assign(result,{status,body})});
  assert.equal(result.status,200);assert.equal(writes,0);assert.equal(result.body.round,null);assert.equal(result.body.availability.dueCount,0);
});

test('HTTP optimistic concurrency failure remains 409 with no successful projection',async()=>{
  const state=e50Profile([e50Pool[0].id]);const result={};let writes=0;
  await handleVocabularyGame({req:{method:'POST',headers:{'x-capital-ai-expected-user':'fixture-user'}},res:{},url:new URL('https://example.invalid/api/learning/word-game'),userId:'fixture-user',now:()=>e50At,
    readJson:async()=>({type:'start'}),store:async input=>{assert.equal(input._user_id,'fixture-user');if(input._state){writes++;assert.equal(input._expected,'fixture-revision');return false;}return {revision:'fixture-revision',state:structuredClone(state)}},
    json:(_res,status,body)=>Object.assign(result,{status,body})});
  assert.equal(writes,1);assert.deepEqual(result,{status:409,body:{error:'progress_changed'}});
});

test('account-switch guard rejects stale vocabulary reads and writes before any RPC', async () => {
  const { request, writes, records, calls } = fixture();
  const alice = await request('', 'alice', { type: 'start' });
  assert.equal(alice.status, 200);
  assert.equal(alice.payload.userId, 'alice');
  const before = structuredClone([...records]);
  const count = calls.length;
  for (const [path, body] of [
    ['', { type: 'start' }],
    ['?view=quiz', undefined],
    ['', { type: 'review', word: vocabularyMetadata[0].id, result: 'known', swipe: true, receipt: randomUUID() }],
  ]) {
    const stale = await request(path, 'bob', body, true, 'alice');
    assert.equal(stale.status, 409);
    assert.deepEqual(stale.payload, { error: 'session_changed' });
  }
  assert.equal((await request('', 'bob', { type: 'start' }, true, null)).status, 400);
  assert.equal((await request('?view=quiz', 'bob', undefined, true, null)).status, 400);
  assert.equal(calls.length, count);
  assert.deepEqual([...records], before);
  assert.deepEqual(writes, ['alice']);
  const bob = await request('?view=quiz', 'bob');
  assert.equal(bob.payload.userId, 'bob');
  assert.equal(bob.payload.round, null);
});

test('account-bound earned-card favorites cannot read or mutate the next session', async () => {
  const { request, calls, writes } = fixture();
  for (const body of [undefined, {}]) {
    const stale = await request('/api/learning/favorites?id=orderbuch', 'bob', body, true, 'alice');
    assert.equal(stale.status, 409);
    assert.deepEqual(stale.payload, { error: 'session_changed' });
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(writes, []);
});
