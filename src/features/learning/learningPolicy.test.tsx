import React from 'react';
import { GrowthIntelligenceQuiz, GROWTH_QUIZ_QUESTIONS, growthAnswerCorrect } from './GrowthIntelligenceQuiz';
import { QuizzesTab } from './QuizzesTab';
import test from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {VOCABULARY_TERMS} from '../../data/vocabularyData';
import {LEARNING_ARTICLES} from '../../data/learningArticles';
import { LearningJourney } from './LearningJourney';
import { LearningPurchase } from './LearningPurchase';
import { ContactForm } from '../../components/ContactForm';
import { LocaleProvider } from '../../i18n/LocaleProvider';
import { LearningPortalPage } from './LearningPortalPage';
import { MarketVocabularyModal } from './MarketVocabularyModal';
import { LEARNING_JOURNEY, LEARNING_NEXT_STEPS } from '../../../shared/learning-journey.mjs';
import { isSeoIndexable } from '../../../shared/seo-indexing-policy.mjs';
import {berlinDay,dailyLearningQuestions} from './learningPolicy';
import {VocabularyFlashcards, advanceVocabularyDeck, rescheduleMissedVocabulary, vocabularySwipeDirection} from '../../components/VocabularyFlashcards';
import {VocabularyCard,VOCABULARY_CATEGORY_COLORS} from './VocabularyCard';
import {chartQuestion} from './ChartRecognitionQuiz';
import {ChartLessonGraphic} from './ChartLessonGraphic';
import {LearningVideos, FintechMasterclass, LEARNING_VIDEOS, visibleLearningVideos, type LearningVideo} from './LearningVideos';
import { SkillSuiteVideoSection } from '../home/SkillSuiteVideoSection';
import { EXPECTED_YOUTUBE_CHANNEL_ID } from '../../../shared/seo-video.mjs';

test('course CTA opens a dedicated inquiry without relabelling generic support', () => {
  assert.equal(LEARNING_NEXT_STEPS.find(step => step.label === 'Kursanfrage stellen')?.href,
    '/learning#learning-inquiry');
  assert.equal(isSeoIndexable(new URL(LEARNING_NEXT_STEPS.find(step => step.label === 'Kursanfrage stellen')!.href, 'https://capital-ai.online').pathname), true,
    'The course CTA must remain on a public route where consented measurement is permitted.');
  const course = renderToStaticMarkup(<LocaleProvider><ContactForm purpose="learning" /></LocaleProvider>);
  const contact = renderToStaticMarkup(<LocaleProvider><ContactForm /></LocaleProvider>);
  assert.match(course, /id="learning-inquiry"/);
  assert.match(course, /Kursanfrage senden/);
  assert.match(course, /Learning-%2FKursanfrage/);
  assert.doesNotMatch(contact, /id="learning-inquiry"|Kursanfrage senden/);
  assert.match(contact, /Kontaktanfrage/);
});

test('offer explains login and entitlements without preselecting purchase consent', () => {
  const html = renderToStaticMarkup(<LearningPurchase />);
  assert.match(html, /id="learning-offer"/);
  assert.match(html, /angemeldet sein/);
  assert.match(html, /25,00/);
  assert.match(html, /zusätzlich mindestens Starter/);
  assert.match(html, /zusätzlich Pro/);
  assert.match(html, /<button[^>]*disabled=""/);
  assert.doesNotMatch(html, /<input[^>]*checked=""/);
});

test('public lesson content is rendered with exact server-source text and real conversion targets', () => {
  const html = renderToStaticMarkup(<LearningJourney />);
  assert.equal(LEARNING_JOURNEY.length, 6);
  for (const lesson of LEARNING_JOURNEY) {
    assert.ok(html.includes(`id="${lesson.id}"`));
    assert.ok(html.includes(lesson.title));
    assert.ok(html.includes(lesson.example));
    for (const paragraph of lesson.paragraphs) assert.ok(html.includes(paragraph));
    assert.ok(lesson.intent && lesson.goal);
  }
  for (const step of LEARNING_NEXT_STEPS) assert.ok(html.includes(`href="${step.href}"`));
  assert.match(html, /synthetisch/);
  assert.match(html, /Freigegebene kostenlose Videovorschauen findest du unter Lernvideos/);
  assert.match(html, /kein einzelnes Blueprint-Kaufangebot/);
  assert.equal((101 - 99) / ((101 + 99) / 2) * 100, 2);
  assert.equal((30 - 10) / (50 - 10), 0.5);
  assert.equal(0.5 * 0.8 + 0.3 * 0.4 + 0.2 * 0.6, 0.64);
  assert.equal(Math.sqrt((1 + 0 + 1) / (3 - 1)), 1);
});
const publicVideoFixture: LearningVideo = {
  id: 'fixture-video', category: 'Fintech Deepdive', title: 'Synthetic public preview fixture',
  youtubeId: 'abcdefghijk', externalYouTubeId: 'abcdefghijk',
  providerChannelId: EXPECTED_YOUTUBE_CHANNEL_ID,
  providerReadbackVerified: true, processingStatus: 'SUCCEEDED', embeddable: true,
  assetSha256: 'a'.repeat(64), providerEvidenceRef: 'evidence://mock-provider-readback',
  publicationState: 'PUBLISHED', visibility: 'PUBLIC', licenseState: 'VERIFIED',
  editorialApproval: 'APPROVED', searchEligible: true, isFreePreview: true,
  description: 'Synthetic learning-video fixture solely for regression testing.',
  thumbnailUrl: 'https://capital-ai.online/mock-preview.jpg',
  uploadDate: '2026-10-11T10:00:00+02:00', rightsEvidenceRef: 'evidence://mock-rights',
};
test('only public, verified, free video previews appear once per category',()=>{
  const videos: LearningVideo[] = ['Architektur','Fintech Deepdive','Social'].flatMap((category,index) =>
    [1,2].map(n => {
      const youtubeId = `abcdefghi${index + 1}${n}`;
      return {...publicVideoFixture, id:`${category}-${n}`, category:category as LearningVideo['category'],
        youtubeId, externalYouTubeId: youtubeId};
    }));
  assert.deepEqual(visibleLearningVideos(videos).map(video=>video.id),
    ['Architektur-1','Fintech Deepdive-1','Social-1']);
  assert.deepEqual(visibleLearningVideos([...videos, videos[0]]).map(video=>video.id),
    ['Architektur-1','Fintech Deepdive-1','Social-1']);
});
test('release manifest approval, Quant-Pro entitlement and a syntactic ID never authorize a video', () => {
  const draft = {...publicVideoFixture, publicationState:'NOT_PUBLISHED', licenseState:'REVIEW_REQUIRED',
    providerReadbackVerified:false, processingStatus:'NOT_UPLOADED'};
  assert.deepEqual(visibleLearningVideos([draft]), []);
  for (const invalid of [
    {youtubeId:'invalid'}, {externalYouTubeId:'mismatched1'}, {providerReadbackVerified:false},
    {licenseState:'REVIEW_REQUIRED'}, {visibility:'UNLISTED'}, {isFreePreview:false},
    {processingStatus:'PROCESSING'}, {embeddable:false}, {assetSha256:'invalid'}
  ]) assert.deepEqual(visibleLearningVideos([{...publicVideoFixture,...invalid}]), [], JSON.stringify(invalid));
  assert.deepEqual(visibleLearningVideos(LEARNING_VIDEOS).map(video => video.youtubeId), ['msfyAwCkzOM', 'AMeuY4P11Gw']);
});
test('no unlicensed videos are marketed as available and public learning CTA stays reachable', () => {
  const html = renderToStaticMarkup(<LearningVideos />);
  assert.match(html, /Öffentlich freigegebene YouTube-Vorschau/);
  assert.doesNotMatch(html, /Noch keine veröffentlichten Lernvideos/);
  assert.match(html, /href="\/learning#learning-offer"/);
  assert.match(html, /href="https:\/\/youtube.com\/@capital-ai.online"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /iframe|VideoObject|Kostenlos: ein freigegebenes Video/);
});

test('Fintech cover opens series cover then admitted episode list; no provider frame before consent', () => {
  const stageMarkup = (stage: 'cover' | 'series' | 'episodes', videos: readonly LearningVideo[] = []) =>
    renderToStaticMarkup(<FintechMasterclass stage={stage} onNavigate={()=>{}} videos={videos}/>);
  const start = renderToStaticMarkup(<LearningVideos />);
  const cover = stageMarkup('cover');
  const series = stageMarkup('series');
  const empty = stageMarkup('episodes');
  const approved = stageMarkup('episodes', [publicVideoFixture]);
  const blocked = stageMarkup('episodes', [{...publicVideoFixture, licenseState:'REVIEW_REQUIRED'}]);
  const livePreview = stageMarkup('episodes', LEARNING_VIDEOS);
  assert.match(livePreview, /Masterclass Chartanalyse und Grundlagen/);
  assert.match(livePreview, /Masterclass Realitätscheck/);
  assert.equal((livePreview.match(/aria-label="Video abspielen:/g) ?? []).length, 2);
  assert.match(livePreview, /Video abspielen/);
  assert.doesNotMatch(livePreview, /Noch keine freigegebenen Masterclass-Videos|<iframe|youtube-nocookie\.com\/embed/);
  assert.match(start, /fintech-deepdive-universe\.webp/);
  assert.match(cover, /Fintech Deepdive entdecken/);
  assert.match(series, /masterclass-universe\.webp/);
  assert.match(series, /Zur Masterclass-Videoliste/);
  assert.match(series, /Zurück zu den Videokategorien/);
  assert.match(empty, /Noch keine freigegebenen Masterclass-Videos/);
  assert.match(blocked, /Noch keine freigegebenen Masterclass-Videos/);
  assert.match(approved, /Synthetic public preview fixture/);
  assert.match(approved, /Video abspielen/);
  assert.match(approved, /Keine Anlageberatung/);
  for (const html of [start, cover, series, empty, approved, blocked]) {
    assert.doesNotMatch(html, /<iframe|youtube-nocookie\.com\/embed/);
  }
});

test('approved Universe covers are local, digest-bound WebP derivatives', async () => {
  const { readFileSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  for (const [name, expected] of [
    ['fintech-deepdive-universe.webp', '322ac3920482dc2304e4e0d19e4beb45c4807bc271e72dba55b1ec589a9c7940'],
    ['masterclass-universe.webp', '1c9a4c682bd37c2c193ccb95ae13413aa025229c0cff8ca6c789102de863cd9c'],
  ]) {
    const bytes = readFileSync(new URL('../../../public/learning/videos/' + name, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
  }
});

test('anonymous glossary surfaces render every canonical definition, including Quant level',()=>{
 const page=renderToStaticMarkup(<LearningPortalPage initialTab="glossar" />);
 const modal=renderToStaticMarkup(<MarketVocabularyModal isOpen onClose={()=>{}}/>);
 for(const html of [page,modal]) {
   assert.equal((html.match(/data-vocabulary-category=/g)??[]).length,VOCABULARY_TERMS.length);
   assert.match(html,/VWAP/);
   assert.match(html,/Brier Score/);
   assert.doesNotMatch(html,/Sieben feste Begriffe|sieben feste Einträge/);
 }
 assert.doesNotMatch(page,/id="quant-demo-title"|Quant-Karteikarte · kostenlose Demo/);
 const flashcards=renderToStaticMarkup(<LearningPortalPage initialTab="flashcards"/>);
 assert.doesNotMatch(flashcards,/id="quant-demo-title"|Quant-Karteikarte · kostenlose Demo/);
});
test('free flashcards contain five words; paid cards retain all supplied words',()=>{
 const free=renderToStaticMarkup(<VocabularyFlashcards onNavigate={()=>{}} terms={VOCABULARY_TERMS}/>);
 assert.equal((free.match(/data-vocabulary-category=/g)??[]).length,1);assert.match(free,/Karte 1 von 5/);assert.match(free,/Weiß ich nicht, im Lernfeld speichern und wiederholen/);
 const paid=renderToStaticMarkup(<VocabularyFlashcards onNavigate={()=>{}} terms={VOCABULARY_TERMS} entitled/>);
 assert.equal((paid.match(/data-vocabulary-category=/g)??[]).length,1);assert.match(paid,new RegExp('Karte 1 von '+VOCABULARY_TERMS.length));
});
test('a missed card reappears after two other cards even when the deck wraps',()=>{
 const initial=['a','b','c','d','e'];
 for(let offset=0;offset<initial.length;offset++){
  let shifted=initial;
  for(let step=0;step<offset;step++) shifted=advanceVocabularyDeck(shifted);
  const missed=shifted[0];
  const repeated=rescheduleMissedVocabulary(shifted);
  assert.equal(repeated.length,initial.length);
  assert.notEqual(repeated[0],missed);
  assert.notEqual(advanceVocabularyDeck(repeated)[0],missed);
  assert.equal(advanceVocabularyDeck(advanceVocabularyDeck(repeated))[0],missed);
 }
 assert.deepEqual(rescheduleMissedVocabulary(['only']),['only']);
 assert.deepEqual(rescheduleMissedVocabulary(['first','second']),['second','first']);
});
test('mobile vocabulary is part of the complete public glossary',()=>{
 assert.ok(VOCABULARY_TERMS.some(term=>term.category==='MOBILE_RUNTIME'));

});
test('category accents remain readable and card controls have accessible names',()=>{
 const luminance=(hex:string)=>{const channels=hex.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;};
 for(const {accent,background} of Object.values(VOCABULARY_CATEGORY_COLORS)) assert.ok((luminance(accent)+.05)/(luminance(background)+.05)>=4.5);
 const html=renderToStaticMarkup(<VocabularyCard term={VOCABULARY_TERMS[0]} onFavorite={()=>{}}/>);assert.match(html,/<article/);assert.match(html,/im Profil speichern/);assert.match(html,/Definition kopieren/);assert.match(html,/Details &amp; Beispiel/);
});
test('daily question rotates using Berlin calendar dates and references only public new articles',()=>{
 assert.equal(berlinDay(new Date('2026-10-09T21:59:59Z')),'2026-10-09');assert.equal(berlinDay(new Date('2026-10-09T22:00:00Z')),'2026-10-10');
 const today=dailyLearningQuestions(new Date('2026-10-09T12:00:00Z'),false);const tomorrow=dailyLearningQuestions(new Date('2026-10-10T12:00:00Z'),false);assert.equal(today.length,1);assert.notEqual(today[0].question,tomorrow[0].question);assert.equal(dailyLearningQuestions(new Date(),true).length,5);
 for(const question of dailyLearningQuestions(new Date(),true)) assert.ok(LEARNING_ARTICLES.some(article=>article.id===question.reference.id));
});
test('random chart recognition has four distinct answers and does not reveal title in graphic',()=>{
 const question=chartQuestion(()=>.25);assert.equal(question.options.length,4);assert.equal(new Set(question.options.map(item=>item.id)).size,4);assert.equal(question.options.filter(item=>item.id===question.lesson.id).length,1);
 const graphic=renderToStaticMarkup(<ChartLessonGraphic lesson={question.lesson} quiz/>);assert.ok(!graphic.includes(question.lesson.title));assert.match(graphic,/Chart-Erkennungstraining/);
});

test('horizontal swipes have an intentional threshold and ignore vertical page scroll',()=>{
 assert.equal(vocabularySwipeDirection(-80,4),'left');assert.equal(vocabularySwipeDirection(80,-4),'right');
 assert.equal(vocabularySwipeDirection(30,0),null);assert.equal(vocabularySwipeDirection(60,80),null);
});


test('PR 522: Quizzes route retains the server-authorized Quant quiz and renders 15 synthetic portfolio risk questions', async () => {
  const { QuizzesTab } = await import('./QuizzesTab');
  const { PORTFOLIO_RISK_QUESTIONS, portfolioRiskScore, PortfolioRiskQuiz } = await import('./PortfolioRiskQuiz');
  const { HUB_ROUTES } = await import('../../../shared/hub-routes.mjs');
  const { renderToStaticMarkup } = await import('react-dom/server');
  assert.equal(PORTFOLIO_RISK_QUESTIONS.length, 15);
  assert.equal(new Set(PORTFOLIO_RISK_QUESTIONS.map(item => item.question)).size, 15);
  const perfect = Object.fromEntries(PORTFOLIO_RISK_QUESTIONS.map((item, index) => [index, item.correct]));
  assert.equal(portfolioRiskScore(perfect), 15);
  assert.equal(portfolioRiskScore({}), 0);
  assert.ok(HUB_ROUTES.some(route => route.path === '/learning/quizzes' && route.tab === 'quizzes'));
  const html = renderToStaticMarkup(<QuizzesTab onOpenQuant={() => {}} />);
  assert.match(html, /Quizzes &amp; Skill-Checks/);
  assert.match(html, /serverseitig|Server/);
  assert.match(html, /Portfolio-Risiko/);
  const quiz = renderToStaticMarkup(<PortfolioRiskQuiz />);
  assert.equal((quiz.match(/<fieldset/g) ?? []).length, 15);
  assert.match(quiz, /kein offiziell anerkanntes Zertifikat/);
  const portal = renderToStaticMarkup(<LearningPortalPage initialTab="quizzes" />);
  assert.match(portal, /Quizzes &amp; Skill-Checks/);
});

test('PR 522: Buddy note text is human-readable, account-scoped via existing API, and main exports survive', async () => {
  const { readFileSync } = await import('node:fs');
  const { formatBuddyNote, parseBuddyNotes } = await import('../../components/BuddyStickyNotes');
  const text = formatBuddyNote('🟨', false, 'Spread   und Liquidität');
  assert.equal(text, 'JaJa Buddy · 🟨 ☐ Spread und Liquidität');
  assert.deepEqual(parseBuddyNotes('Andere private Notizen\n' + text).map(item => [item.line, item.text, item.checked]),
    [[1, 'Spread und Liquidität', false]]);
  assert.equal(parseBuddyNotes(formatBuddyNote('🟦', true, 'Risiko'))[0].checked, true);
  assert.throws(() => formatBuddyNote('invalid', false, 'Test'), /INVALID_COLOR/);
  assert.throws(() => formatBuddyNote('🟦', false, ''), /INVALID_TEXT/);
  const buddy = readFileSync(new URL('../../components/HeroBuddy.tsx', import.meta.url), 'utf8');
  const notes = readFileSync(new URL('../../components/BuddyStickyNotes.tsx', import.meta.url), 'utf8');
  const heroSource = readFileSync(new URL('../../components/HeroBuddy.tsx', import.meta.url), 'utf8');
  const learning = readFileSync(new URL('./LearningPortalPage.tsx', import.meta.url), 'utf8');
  // Public HeroBuddy API stays exported; its implementation moves to a tiny lazy-safe event bridge.
  const buddyEvents = readFileSync(new URL('../../components/heroBuddyEvents.ts', import.meta.url), 'utf8');
  assert.match(buddy, /export \{ HERO_BUDDY_EVENT, openHeroBuddy \} from '\.\/heroBuddyEvents';/);
  assert.match(buddyEvents, /export function openHeroBuddy\(\)/);
  assert.match(buddyEvents, /takePendingHeroBuddyOpen/);
  assert.match(buddy, /Als Notiz übernehmen/);
  const occClient = readFileSync(new URL('../account/privateNotesOcc.ts', import.meta.url), 'utf8');
  // The OCC editor must be absent from the initial home bundle, yet remain accessible on demand.
  assert.match(heroSource, /lazy\(\(\) => import\('\.\/BuddyStickyNotes'\)/);
  assert.match(heroSource, /<Suspense fallback=\{<p role="status"/);
  assert.doesNotMatch(heroSource, /^import \{ BuddyStickyNotes \} from/m);
  assert.match(notes, /saveNotes\(snapshot, updated\)/);
  assert.match(notes, /verifiedNotesUser/);
  assert.match(occClient, /expectedUserId: snapshot\.userId/);
  assert.match(occClient, /expectedRevision: snapshot\.revision/);
  assert.match(occClient, /verifyNotesSession/);
  assert.doesNotMatch(notes, /localStorage/);
  assert.match(learning, /api\/learning\/vocabulary\/quiz\/consume/);
});

test('owner-only frontend prompt selection and screen capture remain local and fail closed', async () => {
  const {readFileSync} = await import('node:fs');
  const {buildFrontendDesignPrompt, FRONTEND_FEATURES} = await import('../../components/buddyFrontendPrompt.mjs');
  const brief = buildFrontendDesignPrompt({notes:['Globus beibehalten'],featureIds:['responsive','universe'],images:['markierung.png']});
  assert.match(brief,/CSS Grid/);
  assert.match(brief,/Globus beibehalten/);
  assert.match(brief,/markierung.png/);
  assert.throws(()=>buildFrontendDesignPrompt({notes:[],featureIds:['responsive']}));
  assert.ok(FRONTEND_FEATURES.every(feature=>feature.label&&feature.spec));
  const buddy = readFileSync(new URL('../../components/BuddyStickyNotes.tsx',import.meta.url),'utf8');
  const capture = readFileSync(new URL('../../components/BuddyCapturePanel.tsx',import.meta.url),'utf8');
  const hero = readFileSync(new URL('../../components/HeroBuddy.tsx',import.meta.url),'utf8');
  assert.match(buddy,/session\.account\?\.available === true && session\.account\?\.iamRole === 'owner'/);
  assert.match(buddy,/ownerPromptAllowed&&<section aria-label="Owner Frontend-Prompt"/);
  assert.match(buddy,/setSelectedLines/);
  assert.match(buddy,/clearPrivateImages/);
  assert.doesNotMatch(buddy,/window\.localStorage|localStorage\.setItem/);
  assert.match(capture,/navigator\.mediaDevices\.getDisplayMedia/);
  assert.match(capture,/getTracks\(\)\.forEach\(track=>track\.stop\(\)\)/);
  assert.match(capture,/new Set\(\['image\/png','image\/jpeg','image\/webp'\]\)/);
  assert.match(hero,/JaJa CAM: Screenshot aufnehmen/);
  assert.match(hero,/JaJa Stift: Bereiche markieren/);
  assert.match(buddy,/Kein automatischer Export/);
});

test('Masterclass pair renders two separately consent-gated previews and rejects a third', () => {
  const first = LEARNING_VIDEOS[0];
  // Synthetic approval fixture; not a real provider or rights attestation.
  const second = {...first, id: 'synthetic-ep02', title: 'Synthetic episode two fixture', youtubeId: 'AMeuY4P11Gw', externalYouTubeId: 'AMeuY4P11Gw'};
  const third = {...first, id: 'synthetic-third', youtubeId: 'abcdefghijk', externalYouTubeId: 'abcdefghijk'};
  const html = renderToStaticMarkup(<FintechMasterclass stage="episodes" onNavigate={()=>{}} videos={[first, second, third]}/>);
  assert.equal((html.match(/aria-label="Video abspielen:/g) ?? []).length, 2);
  assert.match(html, /Synthetic episode two fixture/);
  assert.doesNotMatch(html, /<iframe|youtube-nocookie\.com\/embed|abcdefghijk/);
});

test('growth intelligence catalog has three complete learning levels and unique questions', () => {
  assert.equal(GROWTH_QUIZ_QUESTIONS.length, 30);
  assert.equal(new Set(GROWTH_QUIZ_QUESTIONS.map(item => item.id)).size, 30);
  assert.equal(new Set(GROWTH_QUIZ_QUESTIONS.map(item => item.question)).size, 30);
  for (const level of ['notebook', 'specialist', 'universal']) {
    const questions = GROWTH_QUIZ_QUESTIONS.filter(item => item.level === level);
    assert.equal(questions.length, 10);
    assert.equal(new Set(questions.map(item => item.domain)).size, 10);
    assert.ok(questions.some(item => item.correct.length > 1));
    for (const item of questions) {
      assert.equal(item.options.length, 4);
      assert.equal(new Set(item.options).size, 4);
      assert.ok(item.question.trim() && item.explanation.trim());
      assert.ok(item.options.every(option => option.trim()));
      assert.ok(item.correct.length >= 1 && item.correct.length < 4);
      assert.equal(new Set(item.correct).size, item.correct.length);
      assert.ok(item.correct.every(index => Number.isInteger(index) && index >= 0 && index < 4));
      assert.equal(growthAnswerCorrect(item, item.correct), true);
      assert.equal(growthAnswerCorrect(item, [...item.correct].reverse()), true);
      assert.equal(growthAnswerCorrect(item, []), false);
      assert.equal(growthAnswerCorrect(item, [...item.correct, item.correct[0]]), false);
      assert.equal(growthAnswerCorrect(item, [...item.correct, 99]), false);
      assert.equal(growthAnswerCorrect(item, [0,1,2,3]), false);
      if (item.correct.length > 1) {
        assert.equal(growthAnswerCorrect(item, item.correct.slice(1)), false);
        assert.equal(growthAnswerCorrect(item, [item.correct[0], item.correct[0]]), false);
      }
      for (let index = 0; index < 4; index++) {
        if (!item.correct.includes(index)) assert.equal(growthAnswerCorrect(item, [index]), false);
      }
    }
  }
});

test('growth intelligence quiz exposes accessible controls without a provider or persisted badge', () => {
  const html = renderToStaticMarkup(<GrowthIntelligenceQuiz />);
  assert.match(html, /id="growth-quiz-title"/);
  assert.match(html, /for="growth-quiz-level"/);
  assert.match(html, /<fieldset/);
  assert.match(html, /<legend/);
  assert.match(html, /type="radio"/);
  assert.match(html, /0 von 10 Fragen beantwortet/);
  assert.match(html, /keine Anrechnung auf das private Vocabulary-Abzeichen/);
  assert.doesNotMatch(html, /<iframe/);
});

test('initial quiz navigation keeps inactive question catalogs deferred', () => {
  const html = renderToStaticMarkup(<QuizzesTab onOpenQuant={() => {}} />);
  assert.match(html, /id="quizzes-tab-quant"[^>]*aria-selected="true"/);
  assert.match(html, /id="quizzes-tab-growth"/);
  assert.match(html, /id="quizzes-tab-portfolio"/);
  assert.match(html, /id="quizzes-panel-growth"[^>]*hidden/);
  assert.doesNotMatch(html, /id="growth-quiz-title"|id="portfolio-quiz-title"|Quiz wird geladen/);
});

test('product video is click-to-load, Daten Architektur has ordered chapters and local covers', () => {
  const homepage = renderToStaticMarkup(<SkillSuiteVideoSection />);
  assert.match(homepage, /Vier neue CAPITAL-AI Produkte/);
  assert.match(homepage, /watch\?v=rYTwC4RPYbM/);
  assert.match(homepage, /Video abspielen/);
  assert.match(homepage, /<img[^>]+src="\/assets\/capital-ai-products-video-cover\.webp"/);
  assert.doesNotMatch(homepage, /<iframe|youtube-nocookie\.com|<video/);
  const learning = renderToStaticMarkup(<LearningVideos />);
  assert.match(learning, /architektur-pipeline-filter\.webp/);
  assert.match(learning, /<option value="Architektur">Daten Architektur<\/option>/);
  assert.match(learning, /<h3 id="data-architecture-heading"[^>]*>Daten Architektur<\/h3>[\s\S]*watch\?v=BLwe64Jf9XM[\s\S]*watch\?v=ofUx3O38G_4/);
  assert.match(learning, /<h4[^>]*>Kapitel 02: Datenqualität &amp; BLOCKED<\/h4>/);
  assert.match(learning, /<img[^>]+src="\/learning\/videos\/daten-architektur-kapitel-02\.webp"/);
  assert.match(learning, /watch\?v=ofUx3O38G_4[\s\S]*<video[^>]*controls[^>]*playsInline[^>]*preload="none"[^>]*poster="\/learning\/videos\/daten-architektur-kapitel-03\.webp"/i);
  assert.match(learning, /<source[^>]*src="\/learning\/videos\/daten-architektur-kapitel-03\.mp4"[^>]*type="video\/mp4"/);
  assert.doesNotMatch(learning, /<video[^>]*autoplay/i);
  assert.doesNotMatch(learning, /i\.ytimg\.com/);
  assert.doesNotMatch(learning, /<iframe|youtube-nocookie\.com/);
});
