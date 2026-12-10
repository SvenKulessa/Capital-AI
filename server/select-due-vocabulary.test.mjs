import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectDueVocabulary } from './select-due-vocabulary.mjs';

// Explicit synthetic test fixtures; no production profile or KPI.
const pool = ['a','b','c','d'].map(id => ({ id, term: id, description: `fixture ${id}` }));
const at = nextReviewAt => ({ box: 2, nextReviewAt });
const ids = result => result.terms.map(t => t.id);

test('overdue first, exact boundary is due, future excluded', () => {
  const result = selectDueVocabulary(pool, { a: at(101), b: at(100), c: at(50) }, 100);
  assert.deepEqual(ids(result), ['c','b','d']);
  assert.equal(result.dueCount, 2);
  assert.equal(result.newCount, 1);
});
test('limit prioritizes oldest due and breaks ties by id', () => {
  assert.deepEqual(ids(selectDueVocabulary(pool, { a: at(20), b: at(10), c: at(10) }, 100, 2)), ['b','c']);
});
test('future-only profile produces empty round candidate', () => {
  assert.deepEqual(selectDueVocabulary(pool, Object.fromEntries(pool.map(t => [t.id, at(101)])), 100), { terms: [], dueCount: 0, newCount: 0 });
});
test('unseen cards are distinct and never exceed round limit', () => {
  const result = selectDueVocabulary(pool, {}, 100, 2);
  assert.equal(result.terms.length, 2);
  assert.equal(new Set(ids(result)).size, 2);
  assert.equal(result.newCount, 2);
});
test('selection does not mutate pool or persisted state', () => {
  const state = { a: at(5), b: at(200) };
  const before = structuredClone({ pool, state });
  selectDueVocabulary(pool, state, 100);
  assert.deepEqual({ pool, state }, before);
});
test('invalid timestamps and box fail closed', () => {
  assert.throws(() => selectDueVocabulary(pool, { a: at(NaN) }, 100), /INVALID_LEITNER_STATE/);
  assert.throws(() => selectDueVocabulary(pool, { a: { box: 6, nextReviewAt: 0 } }, 100), /INVALID_LEITNER_STATE/);
});
test('invalid limit and duplicate canonical ID fail closed', () => {
  assert.throws(() => selectDueVocabulary(pool, {}, 100, 11), /INVALID_DUE_SELECTION/);
  assert.throws(() => selectDueVocabulary([...pool, pool[0]], {}, 100), /INVALID_VOCABULARY_POOL/);
});
test('removed catalog entries do not produce questions', () => {
  const result = selectDueVocabulary(pool, { removed: at(0), a: at(101) }, 100);
  assert.equal(result.dueCount, 0);
  assert.equal(result.newCount, 3);
  assert.ok(!ids(result).includes('removed'));
});
