import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { milestone, milestoneDay, sanitizedTitle, sourcePath, draftBlog, buildMilestoneVlogDraft } from './merge-milestone.mjs';
import { planMilestoneDrafts } from './merge-milestone-pr-plan.mjs';
import { buildGrowthIntelligenceContentDrafts } from '../src/contracts/growthIntelligenceContent.ts';

const make = number => ({
  number, merged_at: new Date(Date.UTC(2026, 9, 1, 0, number)).toISOString(),
  title: 'Change ' + number,
});

test('milestones fire only for complete groups of ten and twenty merges', () => {
  assert.equal(milestone(Array.from({length: 9}, (_, i) => make(i + 1)), 10), null);
  assert.equal(milestone(Array.from({length: 19}, (_, i) => make(i + 1)), 20), null);
  const ten = milestone(Array.from({length: 19}, (_, i) => make(i + 1)), 10);
  assert.equal(ten.last.number, 10);
  assert.equal(ten.batch.length, 10);
  const twenty = milestone(Array.from({length: 25}, (_, i) => make(i + 1)), 20);
  assert.equal(twenty.last.number, 20);
  assert.equal(twenty.batch.length, 20);
});

const scriptTagPattern = /<script\b/i;

test('editorial script tag assertion rejects case variants and attributes', () => {
  for (const tag of ['<script>', '<SCRIPT>', '<ScRiPt>', '<SCRIPT type="text/javascript">', '<script\n>']) {
    assert.throws(() => assert.doesNotMatch(tag, scriptTagPattern), {code: 'ERR_ASSERTION'});
  }
  assert.doesNotMatch('<p>JavaScript methodology</p>', scriptTagPattern);
});

test('milestone editorial text never includes raw repository input', () => {
  const batch = milestone(Array.from({length:20},(_,i)=>make(i+1)),20);
  batch.batch[0].title = 'PRIVATE_MARKER SUPABASE_SERVICE_ROLE_KEY <script>attack</script>';
  const article = draftBlog(batch,'a'.repeat(40));
  assert.match(article,/Entwurf – nicht veröffentlicht/);
  assert.match(article,/LangGraph/);
  assert.match(article,/RAG/);
  assert.match(article,/Lernpfade und Begriffskarten/);
  assert.match(article,/Schutz vor Doppelzählung/);
  assert.match(article,/Blueprint beschreibt/);
  assert.match(article,/authentifizierte Identität/);
  assert.match(article,/veraltete Komponenten kontrolliert ablösen/);
  assert.doesNotMatch(article,/PRIVATE_MARKER|SUPABASE_SERVICE_ROLE_KEY|github\.com|PR #/);
  assert.doesNotMatch(article,scriptTagPattern);
  assert.ok(!sanitizedTitle('Rotate SUPABASE_SERVICE_ROLE_KEY').includes('SUPABASE_SERVICE_ROLE_KEY'));
});
test('existing GIE adapter produces an accessible seven-color vlog draft without publication rights',()=>{
  const candidate=buildMilestoneVlogDraft('2026-12-09');
  assert.equal(candidate.publicPublishAllowed,false);
  assert.equal(candidate.palette.length,7);
  assert.equal(candidate.routing.length,3);
  assert.equal(candidate.storyboard.length,5);
  assert.equal(candidate.growthDrafts.length,1);
  assert.equal(candidate.growthDrafts[0].publicPublishAllowed,false);
  assert.equal(candidate.growthDrafts[0].visualScene.exportTarget,'VIDEO_DRAFT');
  assert.equal(candidate.growthDrafts[0].socialPackage.assets[0].evidenceRef,'scripts/merge-milestone.mjs#CAP-GROW-008');
  assert.equal(candidate.videoTarget.durationSeconds,55);
  assert.equal(candidate.renderedVideo,'NOT_PROVEN');
  assert.doesNotMatch(JSON.stringify(candidate),/github\.com|SvenKulessa/);
});
test('retired control center news surface cannot import the internal news record',()=>{
  const page=readFileSync('src/components/ControlCenterPage.tsx','utf8');
  const catalog=readFileSync('src/components/HubCatalog.tsx','utf8');
  const navigation=readFileSync('src/utils/appNavigation.ts','utf8');
  assert.doesNotMatch(page,/ControlCenterNewsPanel|controlCenterNews/);
  assert.doesNotMatch(catalog,/\/control-center\/news/);
  assert.doesNotMatch(navigation.match(/CONTROL_CENTER_SECTION_IDS = \[[\s\S]*?\] as const/)[0],/'news'/);
});
test('file evidence cannot escape the repository root', () => {
  assert.equal(sourcePath('../secrets'), null);
  assert.equal(sourcePath('/dev/null'), null);
  assert.equal(sourcePath('src/data/roadmapData.ts'), 'src/data/roadmapData.ts');
});

test('milestone date is stable across retries and rejects invalid merge timestamps', () => {
  assert.equal(milestoneDay('2026-10-08T05:48:16Z'), '20261008');
  assert.equal(milestoneDay('2026-10-08T23:59:59.500Z'), '20261008');
  assert.throws(() => milestoneDay('20261008'), /INVALID_MILESTONE_MERGED_AT/);
  assert.throws(() => milestoneDay('2026-13-08T05:48:16Z'), /INVALID_MILESTONE_MERGED_AT/);
});

test('different roadmap and news milestones are processed independently', () => {
  assert.deepEqual(planMilestoneDrafts({
    roadmapNumber: '482', roadmapDate: '20261014', newsNumber: '470', newsDate: '20261013',
  }), [
    { scope: 'roadmap', number: '482', date: '20261014' },
    { scope: 'news', number: '470', date: '20261013' },
  ]);
});

test('matching milestones remain one consolidated PR; single and empty milestones work', () => {
  assert.deepEqual(planMilestoneDrafts({
    roadmapNumber: '470', roadmapDate: '20261013', newsNumber: '470', newsDate: '20261013',
  }), [{ scope: 'combined', number: '470', date: '20261013' }]);
  assert.deepEqual(planMilestoneDrafts({ newsNumber: '470', newsDate: '20261013' }),
    [{ scope: 'news', number: '470', date: '20261013' }]);
  assert.deepEqual(planMilestoneDrafts({ roadmapNumber: '482', roadmapDate: '20261014' }),
    [{ scope: 'roadmap', number: '482', date: '20261014' }]);
  assert.deepEqual(planMilestoneDrafts(), []);
});

test('invalid scope inputs and malformed dates fail closed before writing any PR', () => {
  assert.throws(() => planMilestoneDrafts({ roadmapNumber: '482' }), /INVALID_MILESTONE_IDENTITY/);
  assert.throws(() => planMilestoneDrafts({ newsDate: '20261013' }), /INVALID_MILESTONE_IDENTITY/);
  assert.throws(() => planMilestoneDrafts({ roadmapNumber: '4; rm -rf /', roadmapDate: '20261014' }), /INVALID_MILESTONE_IDENTITY/);
  assert.throws(() => planMilestoneDrafts({ roadmapNumber: '482', roadmapDate: '20260230' }), /INVALID_MILESTONE_DATE/);
  assert.throws(() => planMilestoneDrafts({ newsNumber: '470', newsDate: '2026101x' }), /INVALID_MILESTONE_IDENTITY/);
});

test('workflow keeps independent provenance, dedicated App authority, legacy idempotency and no publication', () => {
  const workflow = readFileSync('.github/workflows/merge-milestones.yml', 'utf8');
  assert.match(workflow, /Open provenance-scoped milestone draft PRs/);
  assert.match(workflow, /node scripts\/merge-milestone-pr-plan\.mjs/);
  assert.match(workflow, /while IFS='\|' read -r scope number date_suffix/);
  assert.match(workflow, /milestone-merge-pr-\$number-\$date_suffix/);
  assert.match(workflow, /milestone-\$scope-pr-\$number-\$date_suffix/);
  assert.match(workflow, /targets\+=\("src\/data\/roadmapMergeReconciliation\.json"/);
  assert.match(workflow, /targets\+=\("src\/data\/milestoneNews\.json"/);
  assert.match(workflow, /gh pr list --repo/);
  assert.match(workflow, /remote_status != 2/);
  assert.match(workflow, /steps\.milestone_app\.outputs\.token != ''/);
  assert.match(workflow, /--draft --title/);
  assert.equal((workflow.match(/gh pr create --repo/g) ?? []).length, 1);
  assert.doesNotMatch(workflow, /Roadmap and news milestones have different source PRs/);
  assert.doesNotMatch(workflow, /^\s*(?:gh\s+pr\s+merge|gh\s+release\s+create|node\s+scripts\/[^\n]*publish)/m);
});

test('curated public news sources do not contain raw milestone repository references',()=>{
  const catalog=readFileSync('shared/blog-articles.mjs','utf8');
  const news=readFileSync('src/features/home/homeEditorialEdition.json','utf8');
  for(const copy of [catalog,news])assert.doesNotMatch(copy,/github\.com\/SvenKulessa|CAPITAL_AI_CONTROL_CENTER_NEWS@1|PR #\d+/);
});

// The two previously diverged adapter APIs must coexist after main synchronization.
test('canonical selection remains intact and cannot be relabelled as a milestone',()=>{
  const fixture=JSON.parse(readFileSync('CAPITAL-AI-GROWTH/growth-intelligence/content-plan-v1.json','utf8'));
  const all=buildGrowthIntelligenceContentDrafts(fixture);
  const id=all[0].contentId;
  assert.deepEqual(buildGrowthIntelligenceContentDrafts(fixture,[id]),[all[0]]);
  assert.throws(()=>buildGrowthIntelligenceContentDrafts(fixture,[id,id]),/GROWTH_DRAFT_SELECTION_INVALID/);
  assert.throws(()=>buildGrowthIntelligenceContentDrafts(fixture,['CAP-GROW-999']),/GROWTH_DRAFT_SELECTION_INVALID/);
  assert.throws(()=>buildGrowthIntelligenceContentDrafts(fixture,[id],'MILESTONE'),/GROWTH_MILESTONE_CONTENT_ID_INVALID/);
});
test('consolidated historical news record retains latest batch identity and safe editorial text',()=>{
  const record=JSON.parse(readFileSync('docs/product/cai-act-news-editorial-archive-1275.json','utf8'));
  assert.ok(Number.isSafeInteger(record.lastBatchPr) && record.lastBatchPr > 0);
  assert.ok(record.mergeCount >= 940 && record.mergeCount % 20 === 0);
  assert.match(record.sourceSha,/^[0-9a-f]{40}$/);
  assert.equal(record.sourcePrs.length,20);
  assert.equal(record.article,draftBlog());
  assert.equal(record.state,'DRAFT_NOT_PUBLISHED');
  assert.equal(record.socialMediaEngine.published,false);
  assert.equal(record.contentEnginePlan.publication.publicPublishAllowed,false);
  assert.doesNotMatch(record.article,/github\.com|PR #|SvenKulessa/);
});

test('canonical projection preserves exact archived milestone identity',()=>{
 const raw=JSON.parse(readFileSync('docs/product/milestone-news-archive-1275.json','utf8'));const active=JSON.parse(readFileSync('docs/product/cai-act-news-editorial-archive-1275.json','utf8'));
 for(const key of ['sourceSha','lastBatchPr','mergeCount','fromPr','generatedAt','sourcePrs'])assert.deepEqual(active[key],raw[key]);
 assert.equal(active.article,draftBlog());assert.doesNotMatch(JSON.stringify(active.contentEnginePlan.campaign),/github\.com|SvenKulessa/);
 assert.equal(active.contentEnginePlan.cadsQuality.publicationApproval,false);
});

test('public milestone projects only approved themes; render never copies PR text or metadata', async () => {
  const { buildPublicMilestone, renderMilestoneGraphic } = await import('./merge-milestone.mjs');
  const secret = 'PRIVATE_MARKER X-Secret=example #13579 https://internal.example/org <script>x</script>';
  const last = { number: 13579, merged_at: '2026-12-20T21:46:11Z', base: { ref: 'main' }, title: 'Stripe-Kauflinks ' + secret, body: secret };
  const entry = buildPublicMilestone({ last, batch: [
    last, { ...last, title: 'Lernvideos ' + secret },
    { ...last, base: { ref: 'experiment' }, title: 'Workbench' },
    { ...last, merged_at: null, title: 'Wiederanlauf' },
  ] });
  const { backgroundTemplateId, ...editorial } = entry;
  const { assignWebsiteContentBackground } = await import('../src/data/assignWebsiteContentBackground.mjs');
  assert.equal(backgroundTemplateId, assignWebsiteContentBackground('milestone:13579'));
  assert.deepEqual(editorial, { edition: '2026-12-20', topics: ['compact', 'learning'] });
  assert.throws(() => renderMilestoneGraphic({ ...entry, backgroundTemplateId: 'https://internal.example' }), /INVALID_PUBLIC_MILESTONE/);
  const image = renderMilestoneGraphic(entry);
  assert.match(image, /<svg.*<title.*Klarere Angebotsübersicht.*Lernen mit Beispielen/);
  assert.doesNotMatch(JSON.stringify(entry) + image, /13579|PRIVATE_MARKER|X-Secret|internal\.example|<script/i);
  assert.notEqual(image, renderMilestoneGraphic({ ...entry, edition: '2026-12-21' }));
  assert.throws(() => renderMilestoneGraphic({ ...entry, body: secret }), /INVALID_PUBLIC_MILESTONE/);
  assert.throws(() => renderMilestoneGraphic({ ...entry, topics: ['__proto__'] }), /INVALID_PUBLIC_MILESTONE/);
  assert.throws(() => renderMilestoneGraphic({ ...entry, edition: '2026-02-31' }), /INVALID_PUBLIC_MILESTONE/);
});

test('shipped graphic matches the current News HUB edition and is not routed to the Control Center', async () => {
  const { renderMilestoneGraphic } = await import('./merge-milestone.mjs');
  const edition = JSON.parse(readFileSync('src/data/milestoneNews.json', 'utf8'));
  assert.equal(readFileSync('public/learning/editorial/news-milestone.svg', 'utf8'), renderMilestoneGraphic(edition));
  const workflow = readFileSync('.github/workflows/merge-milestones.yml', 'utf8');
  assert.match(workflow, /targets\+=\("src\/data\/milestoneNews\.json" "public\/learning\/editorial\/news-milestone\.svg"\)/);
  assert.doesNotMatch(workflow, /controlCenterNews\.json|editorial-review\.json/);
  const page = readFileSync('src/features/social/SocialHubPage.tsx', 'utf8');
  assert.match(page, /<img src=\{MILESTONE_GRAPHIC\}/);
});

// Guard the shared build-source stage used for both validation and production.
test('Docker copies the explicit News HUB graphic into build-source', () => {
  const docker = readFileSync('Dockerfile', 'utf8');
  const sourceStage = docker.split('FROM crypto-base AS build-source')[1]?.split(/^FROM /m)[0];
  assert.ok(sourceStage?.split('\n').includes('COPY public/learning/editorial/news-milestone.svg ./public/learning/editorial/news-milestone.svg'));
});

test('new website content receives one stable assignment from the full five-template pool', async () => {
  const { assignWebsiteContentBackground } = await import('../src/data/assignWebsiteContentBackground.mjs');
  const { WEBSITE_CONTENT_BACKGROUND_POOL_V1, resolveWebsiteContentBackground } = await import('../src/data/websiteBackgroundTemplates.ts');
  const ids = Array.from({ length: 500 }, (_, i) => 'example-content:' + i);
  const draws = ids.map(assignWebsiteContentBackground);
  assert.deepEqual(new Set(draws), new Set(WEBSITE_CONTENT_BACKGROUND_POOL_V1));
  assert.deepEqual(ids.map(assignWebsiteContentBackground), draws);
  for (const id of draws) assert.ok(resolveWebsiteContentBackground(id));
  assert.equal(resolveWebsiteContentBackground('/assets/arbitrary.webp'), null);
  assert.throws(() => assignWebsiteContentBackground(''), /WEBSITE_CONTENT_ID_INVALID/);
  const source = readFileSync('Dockerfile', 'utf8').split('FROM crypto-base AS build-source')[1]?.split(/^FROM /m)[0];
  assert.ok(source.includes('COPY public/assets/editorial-backgrounds ./public/assets/editorial-backgrounds'));
  assert.match(readFileSync('.dockerignore', 'utf8'), /!public\/assets\/editorial-backgrounds\/\*\.webp/);
});
