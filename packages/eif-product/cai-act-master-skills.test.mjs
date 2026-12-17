import test from 'node:test';import assert from 'node:assert/strict';import {masterSkills,routeMasterSkills} from './cai-act-master-skills.mjs';
test('30 unique planning skills',()=>{assert.equal(masterSkills.length,30);assert.equal(new Set(masterSkills.map(s=>s.id)).size,30);assert.ok(masterSkills.every(s=>s.availability==='PLANNING_ONLY'));});
test('deterministic routing and mandatory gates',()=>{const r=routeMasterSkills('docker render');assert.equal(r.primary,'cloud');assert.deepEqual(r.mandatory,['security','governance','evidence']);assert.equal(r.authorityGranted,false);assert.equal(routeMasterSkills('unknown').primary,null);});

import {readFileSync} from 'node:fs';
test('provider snapshot covers 285 unique entries with valid planning targets',()=>{const p=JSON.parse(readFileSync(new URL('./master-skills/provider-mapping.json',import.meta.url)));assert.equal(p.entries.length,285);assert.equal(new Set(p.entries.map(e=>e.provider+'/'+e.skill)).size,285);assert.ok(p.entries.every(e=>masterSkills.some(s=>s.id===e.master)&&e.availability==='NOT_PROVEN'));});
