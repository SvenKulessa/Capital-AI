import test from 'node:test';
import assert from 'node:assert/strict';
import {collectBacklogCorrelation} from './pr-backlog-correlation.mjs';
const main='a'.repeat(40),head='b'.repeat(40),repo='SvenKulessa/Capital-AI',stamp='2026-12-14T00:00:00Z';
const p={number:11,state:'open',draft:false,head:{sha:head,ref:'capital-ai-trust/test-20261214',repo:{id:1293009324}},base:{sha:main,ref:'main',repo:{id:1293009324}},updated_at:stamp,body:'Refs #12. private-marker'};
const issue={number:12,state:'open',repository_url:`https://api.github.com/repos/${repo}`,updated_at:stamp,body:'PR #11'};
const q={schema:'CAPITAL_AI_PR_QUEUE@1',mainSha:main,mergeAuthority:false,queue:[{number:11,head,base:main,mergeAuthority:false}],shadow:[{number:11,head,main,state:'HOLD',reasons:['HOLD','RULESET'],mergeAuthority:false}]};
function fixture(override=()=>undefined){return async path=>{
  const v=override(path);if(v!==undefined)return v;
  if(path==='/git/ref/heads/main')return {object:{sha:main}};
  if(path.startsWith('/pulls?'))return [p];
  if(path.startsWith('/issues?'))return [issue,{...issue,number:11,pull_request:{}}];
  throw Error('unexpected path');
}}
test('correlates PRs and real issues, not issue API PR rows; no raw content or authority',async()=>{
  const r=await collectBacklogCorrelation(fixture(),q);
  assert.equal(r.openPrs,1);assert.equal(r.openIssues,1);assert.deepEqual(r.links,[{pr:11,issue:12,evidence:'TEXT_REFERENCE_ONLY'}]);
  assert.equal(r.prs[0].mergeAuthority,false);assert.equal(r.issueCloseAuthority,false);assert.equal(r.mergeAuthority,false);
  assert.deepEqual(r.prs[0].shadowReasons,['HOLD','RULESET']);assert.doesNotMatch(JSON.stringify(r),/private-marker/);
});
test('foreign references and Dependabot short refs do not create links',async()=>{
  const r=await collectBacklogCorrelation(fixture(path=>path.startsWith('/pulls?')?[{...p,head:{...p.head,ref:'dependabot/npm/example'},body:'Refs #12 https://github.com/other/repo/issues/12'}]:path.startsWith('/issues?')?[{...issue,body:'foreign/repo#11'}]:undefined),q);
  assert.deepEqual(r.links,[]);
});
test('explicit canonical link is still advisory',async()=>{
  const r=await collectBacklogCorrelation(fixture(path=>path.startsWith('/pulls?')?[{...p,body:`https://github.com/${repo}/issues/12`}]:undefined),q);
  assert.equal(r.links[0].evidence,'TEXT_REFERENCE_ONLY');
});
test('rejects stale queue head and forged merge authority',async()=>{
  await assert.rejects(collectBacklogCorrelation(fixture(),{...q,queue:[{...q.queue[0],head:main}]}),/BACKLOG_QUEUE_DRIFT/);
  await assert.rejects(collectBacklogCorrelation(fixture(),{...q,mergeAuthority:true}),/BACKLOG_QUEUE_INVALID/);
});
test('rejects main, PR and issue drift instead of silently publishing',async()=>{
  for(const prefix of ['/git/ref/heads/main','/pulls?','/issues?']){
    let reads=0;
    await assert.rejects(collectBacklogCorrelation(fixture(path=>{
      if(!path.startsWith(prefix)||++reads===1)return;
      if(prefix.startsWith('/git'))return {object:{sha:head}};
      if(prefix.startsWith('/pulls'))return [{...p,body:'changed'}];
      return [{...issue,body:'changed'}];
    }),q),/BACKLOG_SNAPSHOT_DRIFT/);
  }
});
test('duplicate records and bounded pagination fail closed',async()=>{
  await assert.rejects(collectBacklogCorrelation(fixture(path=>path.startsWith('/issues?')?[issue,issue]:undefined),q),/BACKLOG_IDENTITY/);
  await assert.rejects(collectBacklogCorrelation(fixture(path=>path.startsWith('/issues?')?Array(101).fill(issue):undefined),q),/BACKLOG_PAGINATION/);
});

test('GOV-M03 rejects legacy candidates in live inventory',async()=>{
  const stale=structuredClone(q);
  stale.shadow[0].state='SHADOW_CANDIDATE';
  await assert.rejects(collectBacklogCorrelation(fixture(),stale));
});
