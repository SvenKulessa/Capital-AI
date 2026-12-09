import test from 'node:test';
import assert from 'node:assert/strict';
import {collectQueue,scopedChecks} from './pr-queue-reader.mjs';
const main='a'.repeat(40),head='b'.repeat(40), repo='SvenKulessa/Capital-AI';
const p={number:1,head:{sha:head,repo:{full_name:repo}},base:{sha:main},changed_files:1,state:'open',draft:false,mergeable:true,mergeable_state:'clean',labels:[],title:'test'};
function fixture(override=()=>undefined){return async path=>{const x=override(path);if(x!==undefined)return x;if(path==='/git/ref/heads/main')return {object:{sha:main}};if(path.startsWith('/pulls?'))return [p];if(path==='/pulls/1')return p;if(path.startsWith('/pulls/1/files?'))return [{filename:'new',previous_filename:'old'}];if(path.startsWith('/compare/'))return {behind_by:0};if(path.startsWith('/commits/'))return {total_count:2,check_runs:['Docker Security Gate','Domain Governance'].map(name=>({name,head_sha:head,status:'completed',conclusion:'success'}))};throw Error('unexpected path')}}
test('reader remains advisory even with green CI',async()=>{const r=await collectQueue(fixture(),async()=>0);assert.equal(r.mergeAuthority,false);assert.ok(r.queue[0].reasons.includes('HOLD_NOT_CLEARED'))});
test('reader rejects incomplete file listing',async()=>assert.rejects(collectQueue(fixture(p=>p.startsWith('/pulls/1/files?')?[]:undefined),async()=>0)));
test('reader rejects wrong check SHA',async()=>assert.rejects(collectQueue(fixture(p=>p.startsWith('/commits/')?{total_count:1,check_runs:[{head_sha:main}]}:undefined),async()=>0)));
test('reader rejects stale main',async()=>{let calls=0;await assert.rejects(collectQueue(fixture(p=>p==='/git/ref/heads/main'?{object:{sha:++calls===1?main:head}}:undefined),async()=>0))});
test('reader rejects unavailable review evidence',async()=>assert.rejects(collectQueue(fixture(),async()=>null)));
test('reader rejects duplicate PR listing',async()=>assert.rejects(collectQueue(fixture(path=>path.startsWith('/pulls?')?[p,p]:undefined),async()=>0)));

const actualHead='063f921894b867cf8e80762a3b8db4c7964cb574';
const actualBase='18c64317527f38936ba162be3d97320773d9e9fc';
const repoId={id:1293009324};
const successor={number:1125,head:{sha:actualHead,ref:'capital-ai-trust/pr-queue-correlation-20261209',repo:repoId},base:{sha:actualBase,ref:'main',repo:repoId}};
const predecessor={...successor,number:1124,head:{...successor.head,ref:'trust/1123-pr-queue-correlation'}};
const check=(id,pr,conclusion='success')=>({id,name:'Domain Governance',head_sha:actualHead,app:{id:15368},status:'completed',conclusion,pull_requests:[pr]});
test('PR1124 failure and PR1125 success on identical head remain distinct',()=>{
  const runs=[check(148079140630,predecessor,'failure'),check(148078568020,predecessor,'failure'),check(148078476994,successor)];
  assert.deepEqual(scopedChecks(runs,successor).map(c=>c.id),[148078476994]);
  assert.deepEqual(scopedChecks(runs,predecessor).map(c=>c.id),[148079140630,148078568020]);
});
test('unassociated or ambiguous check is not evidence',()=>{
  const good=check(148078476994,successor);
  assert.deepEqual(scopedChecks([{...good,pull_requests:[]},{...good,pull_requests:[successor,predecessor]},{...good,pull_requests:undefined}],successor),[]);
});
test('wrong provider, branch, repository, base or SHA cannot be admitted',()=>{
  const good=check(148078476994,successor);
  const variants=[{...good,app:{id:1}},{...good,head_sha:'a'.repeat(40)},check(1,{...successor,head:{...successor.head,ref:predecessor.head.ref}}),check(2,{...successor,head:{...successor.head,repo:{id:1}}}),check(3,{...successor,base:{...successor.base,sha:'a'.repeat(40)}})];
  assert.deepEqual(scopedChecks(variants,successor),[]);
});
test('same-context duplicates are retained for fail-closed projection',()=>{
  assert.equal(scopedChecks([check(1,successor,'failure'),check(2,successor)],successor).length,2);
});

test('end-to-end queue retains exact PR checks without granting authority',async()=>{
  const target={...p,...successor,head:{...successor.head,repo:{...repoId,full_name:repo}},base:successor.base};
  const good=[check(148078476994,successor),{...check(148078476896,successor),name:'Docker Security Gate'}];
  const historical=check(148079140630,predecessor,'failure');
  const read=async runs=>collectQueue(async path=>{
    if(path==='/git/ref/heads/main')return {object:{sha:actualBase}};
    if(path.startsWith('/pulls?'))return [target];
    if(path==='/pulls/1125')return target;
    if(path.startsWith('/pulls/1125/files?'))return [{filename:'new'}];
    if(path.startsWith('/compare/'))return {behind_by:0};
    if(path.startsWith('/commits/'))return {total_count:runs.length,check_runs:runs};
    throw Error('unexpected path');
  },async()=>0);
  const report=await read([historical,...good]);
  assert.deepEqual(report.queue[0].reasons,['HOLD_NOT_CLEARED']);
  assert.equal(report.queue[0].mergeAuthority,false);
  assert.equal(report.mergeAuthority,false);
  const missing=await read([historical,good[1]]);
  assert.ok(missing.queue[0].reasons.includes('CI_NOT_PROVEN'));
});
