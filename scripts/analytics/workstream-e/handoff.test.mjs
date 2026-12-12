import test from 'node:test';
import {createHash} from 'node:crypto';
import {strictJson,normalizeYamlReceipt} from './receipt-normalization.mjs';
import assert from 'node:assert/strict';
import {previewHandoffs,payloadDigest,SCHEMA,metricCatalog,previewYamlReceipt} from './handoff.mjs';
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
const row={source:'GIT_CI_RECEIPTS',scopeDigest:a,methodDigest:b,evidenceDigests:[c],windowStart:'2026-01-01T00:00:00.000Z',windowEnd:'2026-01-02T00:00:00.000Z',observedAt:'2026-01-03T00:00:00.000Z',numerator:1,denominator:2};
const fixture=(patch={})=>({schema:SCHEMA,repository:'SvenKulessa/Capital-AI',workstream:'A',runId:'a'.repeat(32),sourceSha:'b'.repeat(40),tenantDigest:a,receiptDigest:b,metrics:{sourceIntegrity:row},...patch});
const binding=x=>{const {schema,metrics,...rest}=x;return {...rest,payloadDigest:payloadDigest(x)}};
const run=(items,bindings=[binding(items[0])])=>previewHandoffs(JSON.stringify(items),{enabled:true,bindings});
test('T01 default deny',()=>assert.throws(()=>previewHandoffs('[]'),/DISABLED/));
test('T02 canonical 14 metrics, nonauthorizing preview',()=>{let p=run([fixture()]);assert.equal(Object.keys(metricCatalog).length,14);assert.equal(p.results[0].projection.rows.length,14);assert.equal(p.results[0].projection.rows.find(x=>x.id==='sourceIntegrity').value,.5);assert.equal(p.authorityGranted,false);assert.equal(p.telemetryEnabled,false);});
test('T03 unknown envelope fields rejected',()=>assert.throws(()=>run([fixture({secret:'fixture'})],[binding(fixture())]),/ENVELOPE/));
test('T04 raw metric fields rejected',()=>assert.throws(()=>run([fixture({metrics:{sourceIntegrity:{...row,rawPrompt:'fixture'}}})]),/METRIC_FIELDS/));
test('T05 source and tenant mismatch denied',()=>{for(const patch of [{sourceSha:'c'.repeat(40)},{tenantDigest:c},{repository:'other/repo'}])assert.throws(()=>run([fixture(patch)],[binding(fixture())]),/BINDING_MISMATCH/);});
test('T06 identical receipt deduplicated',()=>assert.equal(run([fixture(),fixture()]).results.length,1));
test('T07 changed replay and reused receipt denied',()=>{assert.throws(()=>run([fixture(),fixture({metrics:{}})]),/PAYLOAD_MISMATCH/);let x=fixture({runId:'d'.repeat(32)});assert.throws(()=>run([fixture(),x],[binding(fixture()),binding(x)]),/RECEIPT_REUSE/);});
test('T08 null retained',()=>assert.equal(run([fixture({metrics:{sourceIntegrity:null}})]).results[0].projection.rows.find(x=>x.id==='sourceIntegrity').value,null));
test('T09 invalid date rejected by canonical core',()=>assert.throws(()=>run([fixture({metrics:{sourceIntegrity:{...row,observedAt:'invalid'}}})]),/PORTFOLIO_DATE/));
test('T10 denominator zero remains null',()=>assert.equal(run([fixture({metrics:{sourceIntegrity:{...row,numerator:0,denominator:0}}})]).results[0].projection.rows.find(x=>x.id==='sourceIntegrity').value,null));
test('T11 missing binding and duplicate bindings denied',()=>{assert.throws(()=>run([fixture()],[]),/BINDING_MISMATCH/);assert.throws(()=>run([fixture()],[binding(fixture()),binding(fixture())]),/BINDING_DUPLICATE/);});
test('T12 consent fields mandatory; no production promotion',()=>{assert.throws(()=>run([fixture({metrics:{landingToLead:{...row,source:'CONSENTED_FUNNEL_JOIN'}}})]),/METRIC_FIELDS/);assert.equal(run([fixture()]).productionEligible,false);});

const yaml=x=>Object.entries(x).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n');
const rawHash=x=>createHash('sha256').update(x).digest('hex');
test('T13 YAML exact source and payload binding',()=>{let x=fixture(),raw=yaml(x);assert.deepEqual(normalizeYamlReceipt(raw),x);assert.equal(previewYamlReceipt(raw,{enabled:true,binding:binding(x),rawDigest:rawHash(raw)}).results.length,1);assert.throws(()=>previewYamlReceipt(raw+'\n',{enabled:true,binding:binding(x),rawDigest:rawHash(raw)}),/RAW_DIGEST_MISMATCH/);});
test('T14 duplicate YAML and JSON keys denied',()=>{for(const raw of ['a: 1\na: 2','a:\n  b: 1\n  b: 2','a: {"x":1,"x":2}','{"a":1,"a":2}'])assert.throws(()=>normalizeYamlReceipt(raw),/RECEIPT_SYNTAX/);assert.throws(()=>strictJson('{"x":1,"\\u0078":2}'),/RECEIPT_SYNTAX/);});
test('T15 aliases, tags, merge keys, tabs and multi-doc denied',()=>{for(const raw of ['a: &x 1','a: *x','a: !tag x','<<: {}','a:\n\tb: 1','---\na: 1','a: |\n  abc'])assert.throws(()=>normalizeYamlReceipt(raw),/RECEIPT_SYNTAX/);});
test('T16 limits and unsafe numbers',()=>{assert.throws(()=>normalizeYamlReceipt('x'.repeat(262145)),/RECEIPT_SIZE/);assert.throws(()=>strictJson('['.repeat(18)+'0'+']'.repeat(18)),/RECEIPT_SYNTAX/);assert.throws(()=>strictJson('9007199254740992'),/RECEIPT_SYNTAX/);});
test('T17 Sunny technical-only advisory projection',()=>{let x=fixture({workstream:'Sunny'});assert.equal(run([x]).results[0].workstream,'Sunny');assert.throws(()=>run([fixture({workstream:'Sunny',metrics:{landingToLead:null}})]),/SUNNY_ADVISORY_ONLY/);});
test('T18 nested block maps and null normalization',()=>assert.deepEqual(normalizeYamlReceipt('metrics:\n  sourceIntegrity: null\n  testPassRate: null'),{metrics:{sourceIntegrity:null,testPassRate:null}}));
test('T19 YAML default deny and payload mismatch',()=>{let raw=yaml(fixture());assert.throws(()=>previewYamlReceipt(raw),/DISABLED/);assert.throws(()=>previewYamlReceipt(raw,{enabled:true,rawDigest:rawHash(raw),binding:binding(fixture({metrics:{}}))}),/PAYLOAD_MISMATCH/);});

test('T20 noncanonical numeric lexemes cannot silently round or underflow',()=>{for(const raw of ['1.0000000000000001','1e-999','-0','1e0','1.0','9007199254740993'])assert.throws(()=>strictJson(raw),/RECEIPT_SYNTAX/);assert.equal(strictJson('9007199254740991'),9007199254740991);assert.throws(()=>normalizeYamlReceipt('x: -0'),/RECEIPT_SYNTAX/);});

import './chat-receipt-mapping.test.mjs';

import './golden-vectors.test.mjs';
