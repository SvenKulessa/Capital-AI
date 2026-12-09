import test from 'node:test';
import assert from 'node:assert/strict';
import {collectQueue} from './pr-queue-reader.mjs';
const main='a'.repeat(40),head='b'.repeat(40), repo='SvenKulessa/Capital-AI';
const p={number:1,head:{sha:head,repo:{full_name:repo}},base:{sha:main},changed_files:1,state:'open',draft:false,mergeable:true,mergeable_state:'clean',labels:[],title:'test'};
function fixture(override=()=>undefined){return async path=>{const x=override(path);if(x!==undefined)return x;if(path==='/git/ref/heads/main')return {object:{sha:main}};if(path.startsWith('/pulls?'))return [p];if(path==='/pulls/1')return p;if(path.startsWith('/pulls/1/files?'))return [{filename:'new',previous_filename:'old'}];if(path.startsWith('/compare/'))return {behind_by:0};if(path.startsWith('/commits/'))return {total_count:2,check_runs:['Docker Security Gate','Domain Governance'].map(name=>({name,head_sha:head,status:'completed',conclusion:'success'}))};throw Error('unexpected path')}}
test('reader remains advisory even with green CI',async()=>{const r=await collectQueue(fixture(),async()=>0);assert.equal(r.mergeAuthority,false);assert.ok(r.queue[0].reasons.includes('HOLD_NOT_CLEARED'))});
test('reader rejects incomplete file listing',async()=>assert.rejects(collectQueue(fixture(p=>p.startsWith('/pulls/1/files?')?[]:undefined),async()=>0)));
test('reader rejects wrong check SHA',async()=>assert.rejects(collectQueue(fixture(p=>p.startsWith('/commits/')?{total_count:1,check_runs:[{head_sha:main}]}:undefined),async()=>0)));
test('reader rejects stale main',async()=>{let calls=0;await assert.rejects(collectQueue(fixture(p=>p==='/git/ref/heads/main'?{object:{sha:++calls===1?main:head}}:undefined),async()=>0))});
test('reader rejects unavailable review evidence',async()=>assert.rejects(collectQueue(fixture(),async()=>null)));
test('reader rejects duplicate PR listing',async()=>assert.rejects(collectQueue(fixture(path=>path.startsWith('/pulls?')?[p,p]:undefined),async()=>0)));
