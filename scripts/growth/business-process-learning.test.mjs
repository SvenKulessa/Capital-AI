import test from 'node:test';
import '../customer-success-onboarding.test.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { listBusinessLearning, businessLearningProfile, lifecycleLearningNextStep, explicitChatLearning, isBusinessLearningRequest, buildBusinessLearningPrompt, speakBusinessTerm } from '../../shared/business-process-learning.mjs';
import { vocabularyMetadataById } from '../../shared/vocabulary-metadata.mjs';
import { lookupVocabulary } from '../../shared/vocabulary-lookup.mjs';
import { QUANT_PRO_IDS } from '../../shared/vocabulary-access-policy.mjs';
import { evaluateLifecycle } from './adaptive-product-lifecycle.mjs';
import { evaluateLifecycleLearning } from './adaptive-product-lifecycle-learning.mjs';
import { suggestHandoffLearning } from '../../packages/eif-product/handoff-learning.mjs';
import { validateOwnerHandoff } from '../../packages/eif-product/handoff.mjs';

const fixture = {contractVersion:'CAPITAL_AI_HYGIENE_HANDOFF@1',threadId:'offline-'+'1'.repeat(40),
  runId:'hygiene-'+'a'.repeat(64),sourceSha:'b'.repeat(40),observedAt:'2026-11-28T10:00:00.000Z',
  scopeDigest:'c'.repeat(64),sourceDigest:'a'.repeat(64),contentDigest:'d'.repeat(64),
  methodId:'doc-drift-claims-v1',checked:4,affected:1,missing:1,score:75,coverage:15,status:'NOT_PROVEN',authorityGranted:false};
const source = path => readFileSync(new URL(path,import.meta.url),'utf8');

test('seven profiles reuse existing public glossary IDs, paths and unchanged policy',()=>{
 const entries=listBusinessLearning();
 assert.equal(entries.length,7);
 for(const p of entries){
   assert.equal(vocabularyMetadataById.get(p.id).path,p.href);
   assert.equal(vocabularyMetadataById.get(p.id).term,p.term);
   assert.equal(QUANT_PRO_IDS.has(p.id),false);
   assert.equal(p.authorityGranted,false);
   assert.match(p.source.url,/^https:\/\//);
 }
 assert.equal(lookupVocabulary('PDCA (Plan-Do-Check-Act)')[0].id,'growth-pdca');
 assert.equal(businessLearningProfile('constructor'),null);
});
test('canonical phase recommendations are deterministic and never escalate skill level',()=>{
 assert.equal(lifecycleLearningNextStep('P1','Starter').id,'growth-product-lifecycle');
 assert.equal(lifecycleLearningNextStep('P3','Starter').id,'growth-sipoc');
 assert.equal(lifecycleLearningNextStep('P5','Starter').id,'growth-pdca');
 assert.equal(lifecycleLearningNextStep('P3','Elite').id,'growth-value-stream-mapping');
 assert.equal(lifecycleLearningNextStep('P6','Elite').id,'growth-conversion-rate');
 assert.equal(lifecycleLearningNextStep('P7','Enterprise').id,'growth-dmaic');
 assert.equal(lifecycleLearningNextStep('P2','Quant'),null);
 assert.equal(lifecycleLearningNextStep('P8','Starter'),null);
});
test('chat learning is opt-in, exact and never infers which SSR was meant',()=>{
 assert.equal(explicitChatLearning('Lernpfad: PDCA').id,'growth-pdca');
 assert.equal(explicitChatLearning('Lernpfad: Server-Side Rendering').id,'server-side-rendering');
 assert.equal(explicitChatLearning('Lernpfad: SSR'),null);
 assert.equal(explicitChatLearning('Lernpfad: PDCA und Änderungen vornehmen'),null);
 assert.equal(explicitChatLearning('Bitte PDCA ausführen'),null);
 assert.equal(isBusinessLearningRequest('Lernpfad: SSR'),true);
 assert.match(buildBusinessLearningPrompt('growth-pdca'),/keine Tools, keine Ausführung/);
 assert.equal(buildBusinessLearningPrompt('untrusted'),null);
});
test('browser speech uses the right local voice and fixed text only',()=>{
 let actual, failure=false;
 const voices=[{lang:'de-DE',localService:false},{lang:'en-US',localService:true},{lang:'de-DE',localService:true}];
 class Utterance { constructor(value) {this.text=value;} }
 const synthesis={getVoices:()=>voices,speak:x=>{actual=x;}};
 assert.equal(speakBusinessTerm('growth-pdca',synthesis,Utterance,()=>{failure=true}),true);
 assert.equal(actual.text,'P D C A');
 assert.equal(actual.voice,voices[2]);
 assert.equal(actual.lang,'de-DE');
 actual.onerror();assert.equal(failure,true);
 assert.equal(speakBusinessTerm('growth-pdca',{...synthesis,getVoices:()=>[voices[0],voices[1]]},Utterance),false);
 assert.equal(speakBusinessTerm('unknown',synthesis,Utterance),false);
 assert.equal(speakBusinessTerm('growth-pdca',undefined,undefined),false);
});
test('GIE educational result is parallel to an unchanged HOLD receipt',()=>{
 const original=evaluateLifecycle({});
 const r=evaluateLifecycleLearning({},'P5','Starter');
 assert.deepEqual(r.receipt,original);
 assert.equal(r.receipt.recommendation,'HOLD');
 assert.equal(r.receipt.publicationAllowed,false);
 assert.equal(r.lesson.id,'growth-pdca');
 assert.equal(r.authorityGranted,false);
});
test('EIF companion validates original receipt without changing bytes or promoting claims',()=>{
 const raw=JSON.stringify(fixture,null,2)+'\n';
 assert.equal(validateOwnerHandoff(raw),raw);
 const result=suggestHandoffLearning(raw,'P3','Starter');
 assert.equal(result.importSha256,createHash('sha256').update(raw).digest('hex'));
 assert.equal(result.lesson.id,'growth-sipoc');
 assert.equal(result.authorityGranted,false);
 assert.equal(result.commercialEligible,false);
 assert.equal(result.evidenceStatus,'NOT_PROVEN');
 assert.throws(()=>suggestHandoffLearning(JSON.stringify({...fixture,authorityGranted:true}),'P3','Starter'));
});
test('component seams preserve existing access and separate learning from execution',()=>{
 const card=source('../../src/features/learning/VocabularyCard.tsx');
 const actions=source('../../src/components/ChatNextStepActions.tsx');
 assert.match(card,/lesson&&\(!flashcard\|\|expanded\)/);
 assert.match(card,/onClick=\{pronounce\}/);
 assert.doesNotMatch(card,/useEffect.*speakBusinessTerm/);
 assert.match(actions,/learningRequested \? \[\] : buildChatFollowUps/);
 assert.match(actions,/Lernfrage kopiert\. Nichts gesendet/);
});
