/**
 * Vocabulary-Quest learning cards (750) as a standalone data module.
 *
 * Staged integration: these cards deliberately do NOT merge into the public
 * 507-term glossary (src/data/vocabularyData.ts / shared/vocabulary-metadata.mjs).
 * That glossary deduplicates by term name and carries SEO metadata and hard
 * 507-count tests; forcing quiz cards into it would risk dedupe, SEO, bundle
 * and source-allowlist regressions. This module is the data source for the
 * Vocabulary-Quest game / learning surfaces instead. The public glossary is
 * unchanged by this module.
 *
 * Card texts are original formulations (source_note: "eigene Formulierung").
 * capital_ai cards keep their honest status values (geplant /
 * in_entwicklung / not_proven); they do not claim live functionality.
 * No investment advice, no return promises.
 */
import cardsData from './vocabulary-quest-cards.json' with { type: 'json' };

export const VOCABULARY_QUEST_TOTAL = 750;

export const VOCABULARY_QUEST_CATEGORIES = Object.freeze([
  'fintech',
  'ki',
  'quanten',
  'programmierung',
  'projektmanagement',
  'capital_ai',
  'sicherheit',
]);

export const VOCABULARY_QUEST_CATEGORY_COUNTS = Object.freeze({
  fintech: 130,
  ki: 140,
  quanten: 90,
  programmierung: 130,
  projektmanagement: 100,
  capital_ai: 60,
  sicherheit: 100,
});

export const VOCABULARY_QUEST_SKILL_LEVEL_COUNTS = Object.freeze({
  1: 225,
  2: 225,
  3: 150,
  4: 91,
  5: 59,
});

/** Data/analytics blocks inside the `ki` category (48 cards). */
export const VOCABULARY_QUEST_DATA_SUBCATEGORY_COUNTS = Object.freeze({
  'Business Intelligence': 8,
  'Business Analytics': 8,
  'Big Data': 8,
  'Data Science': 13,
  Analytics: 11,
});

export const VOCABULARY_QUEST_CARD_FIELDS = Object.freeze([
  'id',
  'term',
  'term_en',
  'category',
  'subcategory',
  'skill_level',
  'definition_simple',
  'example',
  'mnemonic',
  'question',
  'answers',
  'correct_index',
  'explanation',
  'status',
  'source_note',
]);

const STRING_FIELDS = VOCABULARY_QUEST_CARD_FIELDS.filter(
  field => !['skill_level', 'answers', 'correct_index'].includes(field),
);
// term_en may be empty for proper names (e.g. CAPITAL-AI); all other
// string fields must carry content.
const OPTIONAL_STRING_FIELDS = new Set(['term_en']);
const ALLOWED_STATUSES = new Set(['verified', 'geplant', 'in_entwicklung', 'not_proven']);

/** Lowercase, strip accents/umlauts and punctuation for uniqueness checks. */
export const normalizeVocabularyQuestTerm = value => String(value ?? '')
  .normalize('NFKD')
  .toLocaleLowerCase('de-DE')
  .replace(/ß/g, 'ss')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

function fail(message) {
  throw new Error(`vocabulary-quest-cards: ${message}`);
}

function assertCounts(actual, expected, label) {
  for (const [key, count] of Object.entries(expected)) {
    if (actual.get(key) !== count) {
      fail(`${label} "${key}" must have ${count} cards, found ${actual.get(key) ?? 0}`);
    }
  }
  for (const key of actual.keys()) {
    if (!Object.hasOwn(expected, key)) fail(`unknown ${label} "${key}"`);
  }
}

/**
 * Fail-fast validation of the full card set. Exported so tests can run
 * negative cases against mutated copies without touching the data file.
 */
export function validateVocabularyQuestCards(cards) {
  if (!Array.isArray(cards)) fail('card data must be an array');
  if (cards.length !== VOCABULARY_QUEST_TOTAL) {
    fail(`expected ${VOCABULARY_QUEST_TOTAL} cards, found ${cards.length}`);
  }

  const ids = new Set();
  const terms = new Set();
  const categoryCounts = new Map();
  const skillLevelCounts = new Map();
  const dataSubcategoryCounts = new Map();

  for (const card of cards) {
    if (!card || typeof card !== 'object' || Array.isArray(card)) fail('every card must be an object');
    const fields = Object.keys(card).sort();
    const expectedFields = [...VOCABULARY_QUEST_CARD_FIELDS].sort();
    if (fields.length !== expectedFields.length || fields.some((field, i) => field !== expectedFields[i])) {
      fail(`card ${card.id ?? '<missing id>'} must have exactly the fields: ${expectedFields.join(', ')}`);
    }
    for (const field of STRING_FIELDS) {
      if (typeof card[field] !== 'string'
        || (!OPTIONAL_STRING_FIELDS.has(field) && !card[field].trim())) {
        fail(`card ${card.id} field "${field}" must be a ${OPTIONAL_STRING_FIELDS.has(field) ? '' : 'non-empty '}string`);
      }
    }
    if (!VOCABULARY_QUEST_CATEGORIES.includes(card.category)) {
      fail(`card ${card.id} has unknown category "${card.category}"`);
    }
    if (!card.id.startsWith(`${card.category}-`)) {
      fail(`card id "${card.id}" must start with its category "${card.category}-"`);
    }
    if (!Number.isInteger(card.skill_level) || card.skill_level < 1 || card.skill_level > 5) {
      fail(`card ${card.id} skill_level must be an integer 1-5`);
    }
    if (!Array.isArray(card.answers) || card.answers.length !== 4
      || card.answers.some(answer => typeof answer !== 'string' || !answer.trim())) {
      fail(`card ${card.id} must have exactly 4 non-empty answers`);
    }
    if (new Set(card.answers.map(normalizeVocabularyQuestTerm)).size !== 4) {
      fail(`card ${card.id} answers must be unique`);
    }
    if (!Number.isInteger(card.correct_index) || card.correct_index < 0 || card.correct_index > 3) {
      fail(`card ${card.id} correct_index must be an integer 0-3`);
    }
    if (!ALLOWED_STATUSES.has(card.status)) {
      fail(`card ${card.id} has unknown status "${card.status}"`);
    }
    if (ids.has(card.id)) fail(`duplicate card id "${card.id}"`);
    ids.add(card.id);
    const normalizedTerm = normalizeVocabularyQuestTerm(card.term);
    if (terms.has(normalizedTerm)) fail(`duplicate normalized term "${card.term}"`);
    terms.add(normalizedTerm);

    categoryCounts.set(card.category, (categoryCounts.get(card.category) ?? 0) + 1);
    const skillKey = String(card.skill_level);
    skillLevelCounts.set(skillKey, (skillLevelCounts.get(skillKey) ?? 0) + 1);
    if (card.category === 'ki' && Object.hasOwn(VOCABULARY_QUEST_DATA_SUBCATEGORY_COUNTS, card.subcategory)) {
      dataSubcategoryCounts.set(card.subcategory, (dataSubcategoryCounts.get(card.subcategory) ?? 0) + 1);
    }
  }

  assertCounts(categoryCounts, VOCABULARY_QUEST_CATEGORY_COUNTS, 'category');
  assertCounts(skillLevelCounts, VOCABULARY_QUEST_SKILL_LEVEL_COUNTS, 'skill_level');
  assertCounts(dataSubcategoryCounts, VOCABULARY_QUEST_DATA_SUBCATEGORY_COUNTS, 'ki data subcategory');
  return cards;
}

validateVocabularyQuestCards(cardsData);

/** All 750 validated cards, in data-file order. Treat as read-only. */
export const vocabularyQuestCards = Object.freeze([...cardsData]);

export const getVocabularyQuestCardsByCategory = category =>
  vocabularyQuestCards.filter(card => card.category === category);

export const getVocabularyQuestCardsBySkillLevel = skillLevel =>
  vocabularyQuestCards.filter(card => card.skill_level === skillLevel);

export const getVocabularyQuestCardsBySubcategory = subcategory =>
  vocabularyQuestCards.filter(card => card.subcategory === subcategory);
