import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VOCABULARY_QUEST_CARD_FIELDS,
  VOCABULARY_QUEST_CATEGORIES,
  VOCABULARY_QUEST_CATEGORY_COUNTS,
  VOCABULARY_QUEST_DATA_SUBCATEGORY_COUNTS,
  VOCABULARY_QUEST_SKILL_LEVEL_COUNTS,
  VOCABULARY_QUEST_TOTAL,
  getVocabularyQuestCardsByCategory,
  getVocabularyQuestCardsBySkillLevel,
  getVocabularyQuestCardsBySubcategory,
  normalizeVocabularyQuestTerm,
  validateVocabularyQuestCards,
  vocabularyQuestCards,
} from '../shared/vocabulary-quest-cards.mjs';

const clone = () => structuredClone(vocabularyQuestCards);

test('vocabulary quest data module exposes exactly 750 validated cards', () => {
  assert.equal(vocabularyQuestCards.length, VOCABULARY_QUEST_TOTAL);
  assert.equal(VOCABULARY_QUEST_TOTAL, 750);
  assert.equal(validateVocabularyQuestCards(clone()).length, 750);
});

test('category distribution matches the staged 750-card plan', () => {
  assert.deepEqual(VOCABULARY_QUEST_CATEGORY_COUNTS, {
    fintech: 130,
    ki: 140,
    quanten: 90,
    programmierung: 130,
    projektmanagement: 100,
    capital_ai: 60,
    sicherheit: 100,
  });
  for (const category of VOCABULARY_QUEST_CATEGORIES) {
    assert.equal(
      getVocabularyQuestCardsByCategory(category).length,
      VOCABULARY_QUEST_CATEGORY_COUNTS[category],
      category,
    );
  }
  assert.deepEqual(getVocabularyQuestCardsByCategory('unknown'), []);
});

test('ki category carries the BI/BA/Big Data/Data Science/Analytics blocks', () => {
  assert.deepEqual(VOCABULARY_QUEST_DATA_SUBCATEGORY_COUNTS, {
    'Business Intelligence': 8,
    'Business Analytics': 8,
    'Big Data': 8,
    'Data Science': 13,
    Analytics: 11,
  });
  let total = 0;
  for (const [subcategory, count] of Object.entries(VOCABULARY_QUEST_DATA_SUBCATEGORY_COUNTS)) {
    const cards = getVocabularyQuestCardsBySubcategory(subcategory);
    assert.equal(cards.length, count, subcategory);
    assert.ok(cards.every(card => card.category === 'ki'), subcategory);
    total += count;
  }
  assert.equal(total, 48);
});

test('skill level distribution and getter agree with the data', () => {
  for (const [level, count] of Object.entries(VOCABULARY_QUEST_SKILL_LEVEL_COUNTS)) {
    assert.equal(getVocabularyQuestCardsBySkillLevel(Number(level)).length, count, `level ${level}`);
  }
  assert.deepEqual(getVocabularyQuestCardsBySkillLevel(0), []);
  assert.deepEqual(getVocabularyQuestCardsBySkillLevel(6), []);
});

test('every card follows the 15-field quiz schema', () => {
  for (const card of vocabularyQuestCards) {
    assert.deepEqual(Object.keys(card).sort(), [...VOCABULARY_QUEST_CARD_FIELDS].sort(), card.id);
    assert.equal(card.answers.length, 4, card.id);
    assert.ok(Number.isInteger(card.correct_index) && card.correct_index >= 0 && card.correct_index <= 3, card.id);
    assert.ok(card.answers[card.correct_index].trim(), card.id);
    assert.equal(card.source_note, 'eigene Formulierung', card.id);
  }
});

test('card ids and normalized terms are unique across all categories', () => {
  assert.equal(new Set(vocabularyQuestCards.map(card => card.id)).size, 750);
  assert.equal(new Set(vocabularyQuestCards.map(card => normalizeVocabularyQuestTerm(card.term))).size, 750);
});

test('capital_ai cards keep honest non-live statuses', () => {
  const statuses = new Set(getVocabularyQuestCardsByCategory('capital_ai').map(card => card.status));
  assert.ok(statuses.has('geplant'));
  assert.ok(statuses.has('not_proven'));
  for (const card of vocabularyQuestCards) {
    if (card.category !== 'capital_ai') assert.equal(card.status, 'verified', card.id);
  }
});

test('validation rejects a wrong card count', () => {
  const cards = clone();
  cards.pop();
  assert.throws(() => validateVocabularyQuestCards(cards), /expected 750 cards, found 749/);
});

test('validation rejects duplicate ids and duplicate normalized terms', () => {
  const duplicateId = clone();
  duplicateId[1].id = duplicateId[0].id;
  assert.throws(() => validateVocabularyQuestCards(duplicateId), /duplicate card id/);

  const duplicateTerm = clone();
  duplicateTerm[1].term = duplicateTerm[0].term.toLocaleUpperCase('de-DE');
  assert.throws(() => validateVocabularyQuestCards(duplicateTerm), /duplicate normalized term/);
});

test('validation rejects broken answers and correct_index', () => {
  const threeAnswers = clone();
  threeAnswers[0].answers = threeAnswers[0].answers.slice(0, 3);
  assert.throws(() => validateVocabularyQuestCards(threeAnswers), /exactly 4 non-empty answers/);

  const duplicateAnswers = clone();
  duplicateAnswers[0].answers[1] = duplicateAnswers[0].answers[0];
  assert.throws(() => validateVocabularyQuestCards(duplicateAnswers), /answers must be unique/);

  const badIndex = clone();
  badIndex[0].correct_index = 4;
  assert.throws(() => validateVocabularyQuestCards(badIndex), /correct_index must be an integer 0-3/);
});

test('validation rejects category drift and missing fields', () => {
  const drift = clone();
  const fintech = drift.find(card => card.category === 'fintech');
  fintech.category = 'ki';
  fintech.id = 'ki-999';
  assert.throws(() => validateVocabularyQuestCards(drift), /category "(fintech|ki)"/);

  const missing = clone();
  delete missing[0].mnemonic;
  assert.throws(() => validateVocabularyQuestCards(missing), /exactly the fields/);
});
