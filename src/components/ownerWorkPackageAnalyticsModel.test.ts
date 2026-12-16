import test from 'node:test';
import assert from 'node:assert/strict';
import { readWorkSnapshot, filterWorkRows, groupWorkRows } from './ownerWorkPackageAnalyticsModel';
const observedAt='2026-12-10T00:00:00.000Z',now=Date.parse(observedAt)+1000;
const row={number:1,state:'closed',workstream:'A',domain:'PLATFORM',capIds:['CAP-130'],packageIds:['SSR05','ACTI'],declaredState:'MERGED',prCandidates:[1059],classification:'DECLARED_NOT_VERIFIED',verifiedLifecycle:null,evidenceStatus:'NOT_PROVEN'};
const snapshot=(rows:unknown[])=>({status:'VERIFIED_PROVIDER_READ',observedAt,lifecycle:{schema:'CAPITAL_AI_ISSUE_LIFECYCLE@1',observedAt,rows}});
test('valid projection filters CAP SSR ACTI and workstream without declaring completion',()=>{const s=readWorkSnapshot(snapshot([row]),now)!;assert.ok(s);for(const q of ['CAP-130','SSR05','ACTI','PR#1059'])assert.equal(filterWorkRows(s.rows,q,'A','closed').length,1);assert.equal(filterWorkRows(s.rows,'ACTI','B','ALL').length,0);assert.deepEqual(groupWorkRows(s.rows)[0],{id:'A',open:0,closed:1});});
test('stale future duplicate and invented lifecycle fail closed',()=>{assert.equal(readWorkSnapshot(snapshot([row]),now+300000),null);assert.equal(readWorkSnapshot(snapshot([row]),now-2000),null);assert.equal(readWorkSnapshot(snapshot([row,row]),now),null);assert.equal(readWorkSnapshot(snapshot([{...row,verifiedLifecycle:'MERGED'}]),now),null);assert.equal(readWorkSnapshot(snapshot([{...row,packageIds:['<script>']}]),now),null);});

test('package identifiers preserve compact and segmented forms without ambiguous repetition',()=>{for(const id of ['LG','LG00','LG-00-01','SSR05','ACTI_A1','WPI-11','RUSTI_2','WS1-ABC'])assert.ok(readWorkSnapshot(snapshot([{...row,packageIds:[id]}]),now),id);for(const id of ['LGABC','LG-','LG--01','LG_','LG-00!','LG'+ '0'.repeat(20000)+'!','LG-'+ '00-'.repeat(10000)+'!'])assert.equal(readWorkSnapshot(snapshot([{...row,packageIds:[id]}]),now),null);});
