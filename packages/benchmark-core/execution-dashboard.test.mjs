import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseExecutionSnapshot, projectExecution, MAX_BYTES } from './execution-dashboard.mjs';
const event = {schema:'CAPITAL_AI_EXECUTION_TELEMETRY@1',run_id:'a'.repeat(32),sequence:1,timestamp:'2026-12-09T12:00:00.000000+00:00',step:'analyze',previous_step:null,status:'ANALYZED',domain:'PLATFORM',authority_granted:false};
const next = {...event,sequence:2,step:'evidence',previous_step:'analyze',status:'READ_ONLY_COMPLETE',timestamp:'2026-12-09T12:01:00+00:00'};
const snapshot = events=>JSON.stringify({schema:'CAPITAL_AI_BA_TELEMETRY_SNAPSHOT@1',events,authority_granted:false,evidence_status:'REVIEW_REQUIRED'});
test('valid snapshot and observed transitions remain non-authorizing',()=>{
 const rows=parseExecutionSnapshot(snapshot([event,next]));
 const p=projectExecution(rows);
 assert.equal(p.runs,1);assert.deepEqual(p.edges,[['analyze → evidence',1]]);
 assert.equal(p.authorityGranted,false);assert.equal(p.evidenceStatus,'REVIEW_REQUIRED');
 assert.equal(Object.isFrozen(rows[0]),true);
});
test('domain, run, status and time filters are conjunctive',()=>{
 const rows=parseExecutionSnapshot(snapshot([event,next,{...event,run_id:'b'.repeat(32),domain:'TRUST'}]));
 assert.equal(projectExecution(rows,{domain:'TRUST'}).rows.length,1);
 assert.equal(projectExecution(rows,{run:event.run_id,status:next.status,since:Date.parse(next.timestamp)}).rows.length,1);
 assert.equal(projectExecution(rows,{domain:'TRUST',run:event.run_id}).rows.length,0);
});
test('rejects unknown fields, authority escalation, invalid enum and timestamps',()=>{
 for(const patch of [{secret:'x'},{authority_granted:true},{domain:'unknown'},{status:'fake'},{timestamp:'2026-02-30T12:00:00+00:00'},{run_id:'bad'},{sequence:true}]) assert.throws(()=>parseExecutionSnapshot(snapshot([{...event,...patch}])));
 assert.throws(()=>parseExecutionSnapshot(snapshot([event]).replace('"authority_granted":false,"evidence_status"','"authority_granted":true,"evidence_status"')));
});
test('rejects duplicates, gaps and wrong predecessors',()=>{
 for(const rows of [[event,event],[next],[event,{...next,previous_step:'repair'}],[event,{...next,sequence:3}]])assert.throws(()=>parseExecutionSnapshot(snapshot(rows)));
});
test('bounded input and empty observation set',()=>{
 assert.throws(()=>parseExecutionSnapshot(' '.repeat(MAX_BYTES+1)));
 assert.throws(()=>parseExecutionSnapshot(snapshot(Array(10001).fill(event))));
 assert.deepEqual(projectExecution(parseExecutionSnapshot(snapshot([]))).rows,[]);
});
test('owner mount and browser-only import preserve branding and no transport',()=>{
 const dashboard=readFileSync(new URL('../../src/features/analysis/PortfolioBenchmarkDashboard.tsx',import.meta.url),'utf8');
 const component=readFileSync(new URL('../../src/features/analysis/ExecutionTelemetryDashboard.tsx',import.meta.url),'utf8');
 assert.ok(dashboard.indexOf('if(!owner)return null;')<dashboard.indexOf('<ExecutionTelemetryDashboard />'));
 assert.match(component,/Object.entries\(BRAND_COLORS\)/);
 assert.match(component,/parseExecutionSnapshot\(await file.text\(\)\)/);
 assert.doesNotMatch(component,/localStorage|sessionStorage|dangerouslySetInnerHTML/);
 assert.equal((component.match(/fetch\(/g)||[]).length,1);
 assert.match(component,/fetch\('\/api\/profile\/evidence-dashboard-readback\/ba-telemetry'/);
 assert.match(component,/credentials:'same-origin',cache:'no-store',redirect:'error'/);
 assert.match(component,/useState\(false\)/);
 assert.match(component,/if\(!syncEnabled\)return/);
 assert.match(component,/bytes>MAX_BYTES/);
 assert.match(component,/pending.current\?\.abort\(\)/);
});
