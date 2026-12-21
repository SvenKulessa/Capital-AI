import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyNewsFiles,nextRelevantNewsBatch } from './merge-milestone-news-policy.mjs';
import { buildNewsRecord,buildPublicMilestone,renderMilestoneGraphic } from './merge-milestone.mjs';
import { runBatch } from './growth/pr-merge-social-batch.mjs';

const file=(filename,patch)=>({filename,status:'modified',patch});
const code=[file('src/features/learning/Player.tsx')];
const dependency=[file('package-lock.json'),file('deploy/Dockerfile.rusti-http.candidate','@@ -1 +1 @@\n-FROM alpine:3.0\n+FROM alpine:3.1')];
const pr=(number,base='main')=>({number,title:'Lernvideos PRIVATE_MARKER',base:{ref:base},
  merged_at:new Date(Date.UTC(2026,11,21,0,number)).toISOString(),merge_commit_sha:number.toString(16).padStart(40,'0')});
const run=(pulls,source,filesFor=async()=>code,extra={})=>nextRelevantNewsBatch({
  pulls,source,filesFor,checkpoint:{number:0,mergedAt:pr(0).merged_at},...extra,
});

test('file evidence separates maintenance, user-facing changes and dependency-only Docker pins',()=>{
  assert.equal(classifyNewsFiles([...dependency,file('scripts/harden-npm-toolchain.mjs'),file('src/data/externalComponentInventory.ts')]),'DEPENDENCY_ONLY');
  assert.equal(classifyNewsFiles([file('src/data/milestoneNews.json'),file('docs/product/news-milestone-checkpoint.json'),file('public/learning/editorial/news-milestone.svg')]),'MAINTENANCE_ONLY');
  assert.equal(classifyNewsFiles([file('scripts/thing.test.mjs')]),'MAINTENANCE_ONLY');
  assert.equal(classifyNewsFiles([...dependency,...code]),'ELIGIBLE');
  assert.throws(()=>classifyNewsFiles([]),/NOT_PROVEN/);
  assert.throws(()=>classifyNewsFiles([file('src/../token.ts')]),/NOT_PROVEN/);
});

test('scoped Docker directives and evidenced manifest changes affect milestone eligibility',()=>{
  const docker='deploy/social-media/Dockerfile.renderer';
  const manifest='package.json';
  assert.equal(classifyNewsFiles([file(docker,'@@ -1 +1 @@\n-CMD old\n+CMD new')]),'ELIGIBLE');
  assert.equal(classifyNewsFiles([file(docker,'@@ -1 +1 @@\n-FROM base:old\n+FROM base:new')]),'DEPENDENCY_ONLY');
  assert.equal(classifyNewsFiles([file(docker)]),'MAINTENANCE_ONLY');
  assert.equal(classifyNewsFiles([file(manifest,'@@ -1,3 +1,3 @@\n   "scripts": {\n-    "build": "old",\n+    "build": "new",\n   },')]),'ELIGIBLE');
  assert.equal(classifyNewsFiles([file(manifest,'@@ -1,3 +1,3 @@\n   "dependencies": {\n-    "build": "1",\n+    "build": "2",\n   },')]),'DEPENDENCY_ONLY');
  assert.equal(classifyNewsFiles([file(manifest)]),'MAINTENANCE_ONLY');
  assert.equal(classifyNewsFiles([file('packages/example/package.json','@@ -1,2 +1,2 @@\n   "dependencies": {\n     "first": "1"\n@@ -12 +12 @@\n-    "build": "1",\n+    "build": "2",')]),'MAINTENANCE_ONLY');
});

test('exactly 20 qualified main merges, deterministically ordered, no separate-branch or future merge counted',async()=>{
  const all=Array.from({length:24},(_,i)=>pr(i+1));
  all.push(pr(25,'preview'), {...pr(26),merged_at:null},pr(21));
  const by=async (p)=>p.number===2?dependency:p.number===3?[file('docs/readme.md')]:code;
  assert.equal(await run([...all].reverse(),pr(21),by),null);
  const a=await run([...all].reverse(),pr(22),by);
  assert.equal(a.batch.length,20);
  assert.equal(a.last.number,22);
  const b=await run(all,pr(24),by);
  assert.deepEqual(b.batch,a.batch);
  assert.equal(await run(all,pr(24),by,{checkpoint:{number:a.last.number,mergedAt:a.last.merged_at}}),null);
  await assert.rejects(run(all,{...pr(24),merge_commit_sha:'f'.repeat(40)},by),/SOURCE_NOT_PROVEN/);
});

test('dependency note requires explicit public-interest and exact security review, never changes count',async()=>{
  const pulls=[pr(1),pr(2),pr(3),pr(4)];
  const review=(number)=>({number,mergeSha:pr(number).merge_commit_sha,publicInterest:'material',securityRelevance:'verified',publicEvidence:'https://example.invalid/synthetic-advisory'});
  const data=await run(pulls,pr(4),async (p)=>p.number<3?dependency:code,{
    interval:2,editorial:[review(1),{...review(2),mergeSha:'a'.repeat(40)}],
  });
  assert.deepEqual(data.batch.map(p=>p.number),[3,4]);
  assert.deepEqual(data.dependencyMentions.map(p=>p.number),[1]);
  const projection=buildPublicMilestone(data);
  assert.equal(projection.dependencyNote,'verified-security-maintenance');
  assert.ok(projection.backgroundTemplateId);
  assert.doesNotMatch(JSON.stringify(projection)+renderMilestoneGraphic(projection),/PRIVATE_MARKER|github|PR #/i);
});

test('full context-bound GIE / local VIE PNG / SPE draft handoff, no live provider call or disclosure',async()=>{
  const pulls=Array.from({length:20},(_,i)=>pr(i+1));
  const data=await run(pulls,pr(20));
  assert.deepEqual(buildPublicMilestone(data).topics,['learning']);
  const sourceSha=pr(20).merge_commit_sha;
  const record=await buildNewsRecord(data,sourceSha);
  assert.equal(record.editorialCandidate.growthDrafts.length,1);
  assert.doesNotMatch(record.article,/PRIVATE_MARKER|LangGraph|github|PR #/i);
  const out=await runBatch(record,{expectedLast:20,mergedSha:sourceSha,env:{
    SOCIAL_BATCH_EXTERNAL_WORKERS:'enabled',OPENAI_API_KEY:'synthetic',
  },fetchImpl:()=>assert.fail('provider call')});
  assert.equal(out.newsGraphicPng.subarray(1,4).toString(),'PNG');
  assert.match(out.html,/Lernen mit Beispielen/);
  assert.doesNotMatch(out.html,/PRIVATE_MARKER|LangGraph|github|PR #/i);
  assert.equal(out.outcome.socialEngine.publicPublishAllowed,false);
  assert.equal(out.outcome.cads.technicalStatus,'PASS');
});
