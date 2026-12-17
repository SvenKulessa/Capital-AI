import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOCABULARY_TERMS, vocabularySkillLevel } from '../vocabularyData';
import researched from '../../../shared/researched-vocabulary.json';
import { vocabularyMetadata } from '../../../shared/vocabulary-metadata.mjs';
import { matchesVocabularySearch,lookupVocabulary,rotateVocabularyDisplay,VOCABULARY_ROTATION_MS } from '../../../shared/vocabulary-lookup.mjs';
import { answerLocally } from '../../../Chat Buddy/src/brain';
import { retrieve } from '../../../Chat Buddy/src/core/graph';
import { planContentCampaign } from '../../contracts/contentEngine';
import { buildDraftContentSocialPackage } from '../../contracts/contentSocialPackage';

test('known definitions beat unrelated financial intent guesses and have a reversible source trace',()=>{
  for(const [question,id] of [['Erkläre Governance as Code','learning-governance-as-code'],['Was ist land graph?','learning-langgraph-architecture'],['Was bedeutet OCC v2?','learning-occ-v2']]) {
    const result=answerLocally(question,'de',false);
    const canonical=VOCABULARY_TERMS.find(t=>t.id===id)!;
    assert.ok(result.answer.includes(canonical.shortDefinition),question);
    assert.ok(result.hits.some(hit=>hit.id===id));
    assert.ok(result.trace.steps.some(step=>step.detail.includes('/vocabulary/'+id)));
    assert.doesNotMatch(result.answer,/DCF|WACC/);
    assert.equal(result.intent,'explain');
  }
});
test('unknown terms cannot manufacture DCF/WACC evidence from the explain intent',()=>{
  assert.deepEqual(retrieve('ZZZunbekannt',2,'de','explain'),[]);
  const answer=answerLocally('Erkläre ZZZunbekannt','de',false);
  assert.equal(answer.hits.length,0);
  assert.match(answer.answer,/keine passende Definition/);
  assert.ok(retrieve('EZB Leitzins',2,'de','explain').length>0);
});
test('Hub and modal use normalized tags and the same lookup without substring evidence for answers',()=>{
  const langgraph=VOCABULARY_TERMS.find(t=>t.id==='learning-langgraph-architecture')!;
  assert.equal(matchesVocabularySearch(langgraph,'  land graph  '),true);
  assert.equal(lookupVocabulary('land graph')[0].id,langgraph.id);
  assert.equal(lookupVocabulary('inferenzfehler').some(t=>t.id==='inference'),false);
  assert.equal(lookupVocabulary('es gibt eine frage').some(t=>t.id==='expected-shortfall'),false);
  assert.equal(lookupVocabulary('Was ist TS?')[0].id,'typescript');
  assert.equal(lookupVocabulary('Was ist Telemetrie?')[0].id,'finance-voc-docmin-0006');
  assert.deepEqual(lookupVocabulary('supression').map(t=>t.id),['suppression-marketing','suppression-security']);
  assert.equal(lookupVocabulary('midi')[0].id,'mifid-ii');
  for(const file of ['src/features/learning/LearningPortalPage.tsx','src/features/learning/MarketVocabularyModal.tsx']) {
    assert.match(readFileSync(file,'utf8'),/matchesVocabularySearch\(term,\s*(?:searchQuery|query)\)/);
  }
});
test('reviewed additions have complete lessons, unique identities and accessible skill categories across consumers',()=>{
  const additions=researched.filter(t=>t.reviewedAt==='2026-11-06');assert.equal(additions.length,61);
  assert.equal(VOCABULARY_TERMS.length,507);assert.equal(vocabularyMetadata.length,507);
  assert.equal(new Set(VOCABULARY_TERMS.map(t=>t.id)).size,507);
  assert.deepEqual(vocabularyMetadata.map(t=>t.id).sort(),VOCABULARY_TERMS.map(t=>t.id).sort());
  for(const [id,query] of [
    ['learning-subshell','Subshell'],
    ['learning-probe','Probe'],
    ['learning-rust-tokio-bridge','Rust-Bridge mit Tokio'],
    ['learning-valkey-vector-search','Valkey Vector Search'],
    ['learning-jamba-mamba-retriever','Jamba-Mamba-Retriever'],
    ['learning-structured-scene-reasoning','Structured Scene Reasoning'],
    ['learning-semantic-state-reading','Semantic State Reading'],
    ['learning-agent-iam','Agent-IAM'],
  ]) {
    const term=VOCABULARY_TERMS.find(t=>t.id===id);
    assert.ok(term);
    assert.ok(lookupVocabulary(query).some(t=>t.id===id));
    assert.ok(answerLocally('Erkläre '+query,'de',false).answer.includes(term.shortDefinition),id);
  }
  for(const term of additions) {
    assert.equal(VOCABULARY_TERMS.filter(t=>t.id===term.id).length,1);
    const ui=VOCABULARY_TERMS.find(t=>t.id===term.id)!;
    assert.ok(['Starter','Elite','Enterprise','Quant'].includes(vocabularySkillLevel(ui)));
    assert.ok(lookupVocabulary(term.term).some(t=>t.id===term.id),term.id);
    assert.ok(answerLocally('Erkläre '+term.term,'de',false).answer.includes(term.shortDefinition),term.id);
    assert.ok(term.sources.length&&term.practicalExample&&term.formulaOrRule&&term.keyTakeaway);
    assert.equal(new Set(term.thesaurus).size,3);
  }
  for (const term of VOCABULARY_TERMS.filter(term=>term.id.startsWith('learning-'))) {
    assert.ok(term.sources?.length,term.id);
    assert.equal(term.thesaurus.length,3,term.id);
    assert.ok(term.practicalExample&&term.formulaOrRule&&term.keyTakeaway,term.id);
  }
  assert.ok(!VOCABULARY_TERMS.some(t=>['langgraph','backpressure','telemetry'].includes(t.id)));
});
test('Content and Social attach identical dictionary definitions without granting publication rights',()=>{
  const campaign={campaignId:'glossary',productId:'learning',sourceSha:'a'.repeat(40),canonicalUrl:'https://capital-ai.online/learning',locale:'de-DE' as const,
    objective:'MiFID II und Firecrawl erklären',audience:['FinTech Teams'],channels:['WEBSITE'] as ['WEBSITE'],outputs:['TEXT'] as ['TEXT'],sourceUrls:[]};
  const plan=planContentCampaign(campaign),social=buildDraftContentSocialPackage({campaign,contentId:'draft',assets:[{assetId:'text',contentId:'draft',sourceSha:campaign.sourceSha,kind:'TEXT',sha256:'b'.repeat(64),mimeType:'text/plain',evidenceRef:'owned:test'}]});
  assert.deepEqual(plan.vocabularyContext,social.vocabularyContext);
  assert.equal(plan.vocabularyContext!.catalogCount,507);
  assert.ok(plan.vocabularyContext!.terms.some(t=>t.id==='mifid-ii'));
  assert.equal(plan.publication.publicPublishAllowed,false);
  assert.deepEqual(social.approvals,[]);assert.deepEqual(social.deliveries,[]);
});

 test('Growth lifecycle terms share canonical vocabulary, SEO path and lookup',()=>{
 const additions=researched.filter(t=>t.reviewedAt==='2026-11-29');
 assert.equal(additions.length,88);
 for(const term of additions){const ui=VOCABULARY_TERMS.find(t=>t.id===term.id); const seo=vocabularyMetadata.find(t=>t.id===term.id);assert.ok(ui&&seo,term.id);assert.equal(seo.path,'/vocabulary/'+term.id);assert.equal(ui.shortDefinition,term.shortDefinition);assert.equal(new Set(term.thesaurus).size,3);assert.ok(lookupVocabulary(term.term).some(t=>t.id===term.id),term.id);}
 });

test('ELF parser lesson is canonical and available to learning and local explanation', () => {
  const term = VOCABULARY_TERMS.find(item => item.id === 'learning-elf-parser');
  assert.ok(term);
  assert.equal(term.category, 'SECURITY_COMPLIANCE');
  assert.equal(vocabularySkillLevel(term), 'Enterprise');
  assert.equal(vocabularyMetadata.find(item => item.id === term.id)?.path, '/vocabulary/learning-elf-parser');
  assert.equal(matchesVocabularySearch(term, 'ELF Parser'), true);
  assert.equal(lookupVocabulary('Was ist ein ELF Parser?')[0].id, term.id);
  assert.ok(answerLocally('Erkläre ELF-Parser', 'de', false).answer.includes(term.shortDefinition));
  assert.equal(new Set(term.thesaurus).size, 3);
  assert.ok(term.sources?.length === 2);
});

 test('display rotation is stable within four hours and preserves all filtered entries',()=>{
  assert.equal(VOCABULARY_ROTATION_MS,14400000);
  const terms=VOCABULARY_TERMS.slice(0,12), ids=terms.map(t=>t.id);
  const a=rotateVocabularyDisplay(terms,100),b=rotateVocabularyDisplay(terms,101);
  assert.deepEqual(a,rotateVocabularyDisplay(terms,100));
  assert.notEqual(a[0].id,b[0].id);
  assert.deepEqual(a.map(t=>t.id).sort(),[...ids].sort());
  assert.deepEqual(terms.map(t=>t.id),ids);
  assert.deepEqual(rotateVocabularyDisplay([],100),[]);
  assert.deepEqual(rotateVocabularyDisplay(terms.slice(0,1),101),terms.slice(0,1));
 });
