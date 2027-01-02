import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const docker=readFileSync(new URL('../Dockerfile',import.meta.url),'utf8');
const workflow=readFileSync(new URL('../.github/workflows/build-security.yml',import.meta.url),'utf8');
const stage=(name)=>docker.split(/^FROM /m).find(s=>s.split('\n')[0].endsWith(' AS '+name));
test('production build retains evidence and excludes full test suite',()=>{
 const build=stage('build');
 assert.ok(build.startsWith('build-source AS build'));
 for(const marker of ['node --run build','license-evidence.mjs','owner-engine-snapshot.mjs','verify-browser-boundary.mjs','benchmark-scoring-capacity.mjs']) assert.ok(build.includes(marker),marker);
 assert.doesNotMatch(build,/node --run test|node --run lint|node --test/);
});
test('CI validation remains mandatory and runtime does not depend on it',()=>{
 const ci=stage('ci-validation');
 assert.match(ci,/node --run lint && node --run test/);
 assert.match(ci,/license-evidence.test.mjs/);
 assert.match(ci,/growth-owner-engine-readback.test.mjs/);
 assert.match(workflow,/target: ci-validation/);
 assert.match(workflow,/target: build/);
 assert.doesNotMatch(docker,/FROM ci-validation AS|--from=ci-validation/);
 assert.match(stage('runtime'),/sqlite-libs>=3\.54\.1-r2(?=')/);
 for(const name of ['scoring-capacity.json','growth-owner-engine-snapshot.json']) assert.ok(stage('runtime').includes(name));
});
