import assert from 'node:assert/strict';
import test from 'node:test';

import { VOCABULARY_TERMS, vocabularySkillLevel } from '../vocabularyData';
import videoLesson from '../../../shared/video-learning-demo.json';
import {
  VOCABULARY_CANONICAL_COUNT,
  VOCABULARY_PUBLIC_COUNT,
  vocabularyMetadata,
} from '../../../shared/vocabulary-metadata.mjs';
import researchedVocabulary from '../../../shared/researched-vocabulary.json';
import { ARCHITECTURE_GOVERNANCE_VOCABULARY } from '../../../shared/architecture-governance-vocabulary.mjs';

function normalize(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('de-DE').replace(/[^a-z0-9äöüß]+/g, '');
}

test('every canonical glossary definition is public and the total stays synchronized', () => {
  assert.ok(VOCABULARY_TERMS.length > 0);
  assert.equal(
    VOCABULARY_TERMS.length,
    VOCABULARY_CANONICAL_COUNT,
    'public glossary must cover the complete canonical catalog',
  );
  assert.equal(VOCABULARY_CANONICAL_COUNT, vocabularyMetadata.length);
  assert.ok(VOCABULARY_TERMS.some(term=>term.id==='quant-point-in-time-demo')); 
  assert.equal(VOCABULARY_PUBLIC_COUNT, VOCABULARY_TERMS.length, 'public Vocabulary count matches browser-safe entries');
  assert.equal(VOCABULARY_TERMS.some((term) => term.level === 'Quant / Pro'), true);

  const normalizedTerms = VOCABULARY_TERMS.map((term) => normalize(term.term));
  assert.equal(new Set(normalizedTerms).size, normalizedTerms.length, 'public term names must be deduplicated');

  for (const term of VOCABULARY_TERMS) {
    assert.equal(term.thesaurus.length, 3, `${term.id} must expose exactly three thesaurus entries`);
    for (const equivalent of term.thesaurus) {
      assert.ok(equivalent.trim().length > 0, `${term.id} contains an empty thesaurus entry`);
    }
  }
});

test('presentation vocabulary does not expose repository path provenance', () => {
  for (const term of VOCABULARY_TERMS) {
    assert.equal('sourcePath' in term, false);
    assert.equal('sourceFile' in term, false);
    assert.equal('sourceDocument' in term, false);
  }
});

test('canonical metadata covers all public terms exactly once', () => {
  const vocabularyIds = VOCABULARY_TERMS.map((term) => term.id).sort();
  const seoIds = vocabularyMetadata.map((entry) => entry.id).sort();

  assert.deepEqual(seoIds, vocabularyIds);
  assert.equal(new Set(vocabularyMetadata.map((entry) => entry.path)).size, vocabularyMetadata.length);

  for (const entry of vocabularyMetadata) {
    assert.equal(entry.path, `/vocabulary/${entry.id}`);
    assert.equal(entry.thesaurus.length, 3);
    assert.equal('sourcePath' in entry, false);
    assert.equal('sourceFile' in entry, false);
    assert.equal('sourceDocument' in entry, false);
  }
});


test('researched glossary additions include primary sources, complete lessons and no duplicate IDs',()=>{
  const ids = new Set(VOCABULARY_TERMS.map(term=>term.id));
  assert.equal(ids.size,VOCABULARY_TERMS.length);
  for(const term of researchedVocabulary) {
    assert.ok(ids.has(term.id));
    assert.ok(term.practicalExample.startsWith('Synthetische Demo:'));
    assert.ok(term.shortDefinition && term.detailedExplanation && term.formulaOrRule && term.keyTakeaway);
    assert.equal(term.thesaurus.length,3);
    assert.ok(term.sources.length>0);
    for(const source of term.sources) assert.ok(['arrow.apache.org', 'arxiv.org', 'cheatsheetseries.owasp.org', 'data.ecb.europa.eu', 'developer.mozilla.org', 'digital-strategy.ec.europa.eu', 'docs.github.com', 'docs.nestjs.com', 'duckdb.org', 'eur-lex.europa.eu', 'fastapi.tiangolo.com', 'github.com', 'learn.microsoft.com', 'nextjs.org', 'parquet.apache.org', 'react.dev', 'rpc.cfainstitute.org', 'scikit-learn.org', 'spark.apache.org', 'superset.apache.org', 'svelte.dev', 'vite.dev', 'vuejs.org', 'www.bafin.de', 'www.bis.org', 'www.cfainstitute.org', 'www.ecb.europa.eu', 'www.esma.europa.eu', 'www.fca.org.uk', 'www.finra.org', 'www.gesetze-im-internet.de', 'www.gnu.org', 'www.postgresql.org', 'www.rabbitmq.com', 'www.rfc-editor.org', 'www.typescriptlang.org', 'asq.org', 'www.lean.org', 'www.iiba.org', 'production.iiba.org', 'www.ibm.com', 'stripe.com', 'trailhead.salesforce.com', 'www.salesforce.com', 'support.google.com', 'www.hubspot.com', 'developers.google.com', 'sourceware.org'].includes(new URL(source.url).hostname));
  }
});

test('simple video lesson uses an actual Elite glossary term and no repository instructions',()=>{
 const term=VOCABULARY_TERMS.find(term=>term.term===videoLesson.term);
 assert.ok(term);assert.equal(vocabularySkillLevel(term),videoLesson.skillLevel);
 assert.equal(videoLesson.skillLevel,'Elite');
 assert.doesNotMatch(JSON.stringify(videoLesson),/PR #|github|supabase|repo|npm |git |api[_ -]?key|secret/i);
});

test('architecture, governance and OCC-v2 skills reach glossary and SEO from the same source', () => {
  assert.equal(ARCHITECTURE_GOVERNANCE_VOCABULARY.length, 52);
  const glossary = new Map(VOCABULARY_TERMS.map(term => [term.id, term]));
  const metadata = new Map(vocabularyMetadata.map(entry => [entry.id, entry]));
  for (const item of ARCHITECTURE_GOVERNANCE_VOCABULARY) {
    const term = glossary.get(item.id);
    const seo = metadata.get(item.id);
    assert.ok(term, `Learning Hub glossary is missing ${item.id}`);
    assert.ok(seo, `SEO projection is missing ${item.id}`);
    assert.equal(term?.shortDefinition, item.shortDefinition);
    assert.equal(seo?.description, item.shortDefinition);
    assert.equal(seo?.path, `/vocabulary/${item.id}`);
    assert.equal(term?.categoryLabel, item.categoryLabel);
    assert.equal(term?.thesaurus.length, 3);
    assert.ok(term?.searchTags.length);
    assert.ok(term?.practicalExample);
    assert.ok(term?.sources?.length);
    assert.ok(['Elite','Enterprise','Quant'].includes(vocabularySkillLevel(term!)));
  }
  const expected = new Map([
    ['learning-governance-as-code', 'Enterprise'],
    ['learning-kappa-architecture', 'Enterprise'],
    ['learning-langgraph-architecture', 'Elite'],
    ['learning-occ-v2', 'Enterprise'],
    ['learning-subshell', 'Enterprise'],
    ['learning-probe', 'Enterprise'],
  ]);
  for (const [id, level] of expected) {
    assert.equal(vocabularySkillLevel(glossary.get(id)!), level);
  }
  assert.ok(ARCHITECTURE_GOVERNANCE_VOCABULARY.every(term => term.sources.every(source => source.url.startsWith('https://'))));
});

test('runtime additions include flashcard content and three searchable equivalents', () => {
  for (const [id, expected] of [['learning-subshell', 'Untershell'], ['learning-probe', 'Diagnoseprüfung']]) {
    const term = VOCABULARY_TERMS.find(item => item.id === id);
    assert.ok(term);
    assert.equal(term.category, 'MOBILE_RUNTIME');
    assert.ok(term.shortDefinition && term.detailedExplanation && term.practicalExample && term.keyTakeaway);
    assert.ok(term.thesaurus.includes(expected));
    assert.ok(term.searchTags.includes(expected));
    assert.equal(vocabularyMetadata.find(item => item.id === id)?.description, term.shortDefinition);
  }
});
