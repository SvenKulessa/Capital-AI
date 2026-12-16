import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  assertBatch, openAiWorker,runBatch,renderDraftHtml,toolSuitability,readWorkerJson,
  BRAND_ASSET,BRAND_SHA256,
} from './pr-merge-social-batch.mjs';

const source=JSON.parse(readFileSync('docs/product/cai-act-news-editorial-archive-1275.json','utf8'));
const sha=source.sourceSha,last=source.lastBatchPr;
const opts={expectedLast:last,mergedSha:sha,env:{}};

const budgetEnv = {
  SOCIAL_CONTENT_OPENAI_MAX_REQUEST_MICROUSD: '100000',
  SOCIAL_CONTENT_OPENAI_INPUT_MICROUSD_PER_MTOKEN: '1000000',
  SOCIAL_CONTENT_OPENAI_OUTPUT_MICROUSD_PER_MTOKEN: '2000000',
};

test('handoff validates existing 20-merge milestone and blocks stale, tampered or publishable evidence',()=>{
  assert.equal(assertBatch(source,last,sha),source);
  assert.throws(()=>assertBatch(source,last+1,sha),/SOCIAL_BATCH_SOURCE_OR_AUTHORITY_INVALID/);
  assert.throws(()=>assertBatch(source,last,'a'.repeat(40)),/SOCIAL_BATCH_SOURCE_OR_AUTHORITY_INVALID/);
  for(const mutation of [
    x=>x.state='PUBLISHED', x=>x.socialMediaEngine.published=true,
    x=>x.article+='\nPRIVATE_MARKER',x=>x.title='PRIVATE_MARKER',
    x=>x.contentEnginePlan.publication.publicPublishAllowed=true,
    x=>x.sourcePrs=x.sourcePrs.slice(1),x=>x.mergeCount=419,
    x=>x.sourcePrs[0].url='https://evil.example/pull/1',
    x=>x.sourcePrs[0].number=x.sourcePrs[1].number,
  ]){
    const x=structuredClone(source);mutation(x);
    assert.throws(()=>assertBatch(x,last,sha),/SOCIAL_BATCH_SOURCE_OR_AUTHORITY_INVALID/);
  }
});
test('real canonical watermark is digest-pinned and public-domain-facing but drafts remain unpublishable',async()=>{
  const {outcome,html}=await runBatch(source,opts);
  assert.equal(outcome.watermark.asset,BRAND_ASSET);
  assert.equal(outcome.watermark.sha256,BRAND_SHA256);
  assert.equal(outcome.watermark.opacity,0.09);
  assert.equal(outcome.manifest.assets[0].sha256,BRAND_SHA256);
  assert.deepEqual(outcome.manifest.approvals,[]);
  assert.deepEqual(outcome.manifest.deliveries,[]);
  assert.equal(outcome.manifest.publicationAuthority,'SOCIAL_MEDIA_ENGINE_ONLY');
  assert.equal(outcome.state,'DRAFT_ONLY');
  assert.equal(outcome.cads.technicalStatus,'PASS');
  assert.equal(outcome.cads.publicationApproval,false);
  assert.equal(outcome.workerIntegration.openapi?.status,undefined);
  assert.equal(outcome.workerIntegration.openai.status,'SKIPPED_NOT_AUTHORIZED');
  assert.equal(outcome.workerIntegration.firecrawl.status,'SKIPPED_NOT_AUTHORIZED');
  assert.deepEqual(outcome.workerIntegration.accessibility.skillRefs,
    ['accessibility-engineering','accessibility-advisory']);
  assert.match(html, /class="watermark"/);
  assert.match(html, /src="data:image\/webp;base64,/);
  assert.match(html, /img-src data:/);
  assert.ok(!html.includes('src="https://capital-ai.online/branding/'));
  assert.match(html, /opacity:.09/);
  assert.match(html, /sources-heading/);
  assert.doesNotMatch(html, /GitHub Pull Request #|github\.com\/SvenKulessa/);
  assert.match(html,/alt="" aria-hidden="true"/);
  assert.match(html,/ENTWURF/);
  assert.doesNotMatch(html,/<script/);
});
test('resvg draft is deterministic, dimension-bound and included in the CADS package', async () => {
  const fetchImpl = () => { throw Error('Unexpected network request'); };
  const first = await runBatch(source,{...opts,fetchImpl});
  const second = await runBatch(source,{...opts,fetchImpl});
  assert.deepEqual(first.png,second.png);
  assert.deepEqual(first.newsGraphicPng,second.newsGraphicPng);
  assert.equal(first.newsGraphicPng.readUInt32BE(16),1440);
  assert.equal(first.newsGraphicPng.readUInt32BE(20),960);
  assert.equal(first.outcome.newsGraphic.sha256,createHash('sha256').update(first.newsGraphicPng).digest('hex'));
  assert.equal(first.outcome.newsGraphic.publicationAllowed,false);
  assert.ok(!first.outcome.manifest.assets.some(asset=>asset.assetId===first.outcome.newsGraphic.assetId));
  assert.doesNotMatch(JSON.stringify(first.outcome.manifest.campaign),/github\.com|SvenKulessa|PR #/);
  assert.equal(first.outcome.vlogDraft.publicPublishAllowed,false);
  assert.equal(first.outcome.cads.editorialGraphic.technicalStatus,'PASS');
  assert.ok(first.html.includes(first.newsGraphicPng.toString('base64')));
  assert.equal(first.png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(first.png.readUInt32BE(16),1440);
  assert.equal(first.png.readUInt32BE(20),810);
  const graphic = first.outcome.graphic;
  assert.equal(graphic.sha256,createHash('sha256').update(first.png).digest('hex'));
  assert.equal(first.outcome.manifest.assets.find(asset=>asset.assetId===graphic.assetId)?.sha256,graphic.sha256);
  assert.equal(first.outcome.cads.graphic.technicalStatus,'PASS');
  assert.ok(first.html.includes(first.png.toString('base64')));
  assert.ok(first.html.includes(graphic.alt));
  assert.equal(first.outcome.socialEngine.publicPublishAllowed,false);
});

test('real parallel network adapters use fixed endpoints, limited public GitHub URLs and no auto-publication',async()=>{
  const urls=[];
  const fetchImpl=async (url,request)=>{
    urls.push(url);
    if(url === 'https://api.openai.com/v1/responses') {
      assert.equal(request.method,'POST');
      const payload=JSON.parse(request.body);
      assert.equal(payload.store,false);
      assert.equal(payload.model,'test-social-model');
      assert.equal(payload.reasoning,undefined);
      assert.equal(payload.max_output_tokens,550);
      return new Response(JSON.stringify({status:'completed',output_text:'Transparenter Entwicklungsbericht: PR-Merges nachlesen.'}));
    }
    assert.equal(url,'https://api.firecrawl.dev/v2/scrape');
    const body=JSON.parse(request.body);
    assert.match(body.url,/^https:\/\/github\.com\/SvenKulessa\/Capital-AI\/pull\/\d+$/);
    return new Response(JSON.stringify({data:{markdown:'# Official PR page'}}));
  };
  const {outcome}=await runBatch(source,{...opts,
    env:{...budgetEnv,SOCIAL_BATCH_EXTERNAL_WORKERS:'enabled',OPENAI_API_KEY:'not-real',SOCIAL_CONTENT_OPENAI_MODEL:'test-social-model',FIRECRAWL_API_KEY:'not-real'},fetchImpl});
  assert.equal(urls.length,3);
  assert.equal(outcome.workerIntegration.openai.status,'DRAFT_ONLY');
  assert.equal(outcome.workerIntegration.firecrawl.status,'ADVISORY_READBACK');
  assert.equal(outcome.workerIntegration.firecrawl.checkedUrls.length,2);
  assert.equal(outcome.channelDrafts.length,3);
  assert.equal(outcome.socialEngine.publicPublishAllowed,false);
  assert.equal(outcome.cads.editorialReview,'REVIEW_REQUIRED');
});
test('OpenAI news worker refuses unset or malformed model without calling provider',async()=>{
  const calls=[];
  for(const model of ['', 'model with space', '../unsafe']) {
    const {outcome}=await runBatch(source,{...opts,env:{
      SOCIAL_BATCH_EXTERNAL_WORKERS:'enabled',OPENAI_API_KEY:'test-only',
      SOCIAL_CONTENT_OPENAI_MODEL:model,
    },fetchImpl:async url=>{calls.push(url);throw Error('unexpected network');}});
    assert.equal(outcome.workerIntegration.openai.status,'SKIPPED_MODEL_NOT_CONFIGURED');
    assert.equal(outcome.cads.publicationApproval,false);
  }
  assert.equal(calls.length,0);
});

test('OpenAI refuses a personal-only credential, an unset budget and an oversized input without egress',async()=>{
  const base = {SOCIAL_BATCH_EXTERNAL_WORKERS:'enabled', SOCIAL_CONTENT_OPENAI_MODEL:'test-social-model'};
  const fetchImpl = () => assert.fail('Unexpected provider request');
  assert.equal((await openAiWorker(source, {env:{...base,...budgetEnv,OPENAI_API_KEY_PERSONAL:'personal-only'},fetchImpl})).status,
    'SKIPPED_NOT_AUTHORIZED');
  assert.equal((await openAiWorker(source, {env:{...base,OPENAI_API_KEY:'production-key'},fetchImpl})).status,
    'SKIPPED_BUDGET');
  assert.equal((await openAiWorker({...source,article:'漢'.repeat(9500)}, {
    env:{...base,...budgetEnv,OPENAI_API_KEY:'production-key'},fetchImpl,
  })).status,'SKIPPED_BUDGET');
});

test('provider failure is fail-closed and never grants publication',async()=>{
  const {outcome}=await runBatch(source,{...opts,
    env:{...budgetEnv,SOCIAL_BATCH_EXTERNAL_WORKERS:'enabled',OPENAI_API_KEY:'x',SOCIAL_CONTENT_OPENAI_MODEL:'test-social-model',FIRECRAWL_API_KEY:'x'},
    fetchImpl:async()=>({ok:false,status:403,text:async()=>''})});
  assert.equal(outcome.workerIntegration.openai.status,'FAILED_CLOSED');
  assert.equal(outcome.workerIntegration.firecrawl.status,'FAILED_CLOSED');
  assert.equal(outcome.cads.publicationApproval,false);
});
test('watermark modifications, missing skills and preview XSS are blocked',async()=>{
  await assert.rejects(()=>runBatch(source,{...opts,loadFile:async file=>file===BRAND_ASSET?Buffer.from('evil'):readFileSync(file)}),/SOCIAL_BATCH_WATERMARK_DIGEST_MISMATCH/);
  const html=renderDraftHtml({headline:'<img src=x onerror=evil()>',article:'</pre><script>attack()</script>'},readFileSync(BRAND_ASSET));
  assert.throws(()=>renderDraftHtml({headline:'test',article:'test'},Buffer.from('tampered')),/SOCIAL_BATCH_WATERMARK_DIGEST_MISMATCH/);
  assert.doesNotMatch(html,/<\s*script\b/i);
  assert.match(html,/&lt;script&gt;/);
  assert.equal(toolSuitability().length,3);
  assert.equal(toolSuitability()[2].decision,'NOT_ENABLED');
});

test('workflow is count-scoped to the existing milestone and never invokes a publisher',()=>{
  const workflow=readFileSync('.github/workflows/merge-milestones.yml','utf8');
  assert.match(workflow,/if: \$\{\{ steps\.milestones\.outputs\.news != '' \}\}/);
  assert.match(workflow,/NEWS_MILESTONE_PR: \$\{\{ steps\.milestones\.outputs\.news \}\}/);
  assert.match(workflow,/node --import tsx scripts\/growth\/pr-merge-social-batch\.mjs/);
  assert.match(workflow,/social-merge-batch-\$\{\{ steps\.milestones\.outputs\.news \}\}/);
  assert.doesNotMatch(workflow,/node scripts\/growth\/pr-merge-social-batch\.mjs.*publish/);
});

test('worker byte budget rejects a multibyte oversized stream before buffering the remainder', async () => {
  let cancelled = false;
  const response = new Response(new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode('ä'.repeat(12001))); },
    cancel() { cancelled = true; },
  }));
  await assert.rejects(readWorkerJson(response, 24000), /WORKER_RESPONSE_OVERSIZE/);
  assert.equal(cancelled, true);
  assert.deepEqual(await readWorkerJson(new Response('{"ok":true}'), 64), {ok:true});
  await assert.rejects(readWorkerJson(new Response('invalid'), 64), SyntaxError);
});

test('historical raw snapshot stays archived and cannot pass editorial authority',()=>{
 const raw=JSON.parse(readFileSync('docs/product/milestone-news-archive-1275.json','utf8'));
 assert.equal(raw.sourceSha,source.sourceSha);assert.equal(raw.lastBatchPr,source.lastBatchPr);assert.deepEqual(raw.sourcePrs,source.sourcePrs);
 assert.throws(()=>assertBatch(raw,last,sha),/SOCIAL_BATCH_SOURCE_OR_AUTHORITY_INVALID/);
 assert.equal(assertBatch(source,last,sha),source);
 for(const mutate of [x=>x.contentEnginePlan.campaign.sourceSha='0'.repeat(40),x=>x.contentEnginePlan.cadsQuality.publicationApproval=true,x=>x.contentEnginePlan.publication.adapter='OTHER']){const x=structuredClone(source);mutate(x);assert.throws(()=>assertBatch(x,last,sha),/SOCIAL_BATCH_SOURCE_OR_AUTHORITY_INVALID/);}
});
