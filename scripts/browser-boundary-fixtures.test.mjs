import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { verifyBrowserBoundary } from './verify-browser-boundary.mjs';

async function fixture(files, run) {
  const root = await mkdtemp(path.join(tmpdir(), 'capital-ai-boundary-'));
  try {
    for (const [name, source] of Object.entries(files)) {
      const target = path.join(root, name);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, source);
    }
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('accepts safe executable browser code', () => fixture({
  'assets/app.js': 'const env = { mode: "browser" }; console.log(env.mode);',
  'index.html': '<main>CAPITAL-AI</main>'
}, async root => {
  const result = await verifyBrowserBoundary(root);
  assert.equal(result.status, 'PASS');
  assert.equal(result.checked, 2);
}));

test('documentation strings containing process.env stay allowed', () => fixture({
  'assets/docs.js': 'const example = "Use process.env on the server only";'
}, async root => {
  assert.equal((await verifyBrowserBoundary(root)).status, 'PASS');
}));

for (const [name, source, expected] of [
  ['dot access', 'console.log(process.env.API_KEY);', /Executable process\.env/],
  ['element access', 'console.log(process["env"].API_KEY);', /Executable process\.env/],
  ['server symbol', 'const x = "GEMINI_API_KEY";', /Server-only symbol/],
  ['server endpoint', 'fetch("https://api.telegram.org/bot");', /Server-only symbol/],
  ['server package', 'import("@google/genai");', /Server-only symbol/],
  ['server handler', 'window.x = handleAdvisorRequest;', /Server-only symbol/]
]) {
  test('rejects ' + name, () => fixture({ 'assets/app.js': source }, async root => {
    await assert.rejects(() => verifyBrowserBoundary(root), expected);
  }));
}

test('fails closed when no browser artifacts exist', () => fixture({
  'README.txt': 'not a browser artifact'
}, async root => {
  await assert.rejects(() => verifyBrowserBoundary(root), /No browser artifacts found/);
}));

for(const [file,body,id] of [
  ['assets/raw.json','{"schema":"CAPITAL_AI_CONTROL_CENTER_NEWS@1"}','INTERNAL_NEWS_RECORD'],
  ['metadata.xml','<loc>https://github.com/SvenKulessa</loc>','PERSONAL_PROFILE_LINK'],
  ['asset.svg','<svg><desc>Owner-Angabe zum Guthaben</desc></svg>','INTERNAL_PILOT_BUDGET'],
  ['discovery.md','https://threads.net/@svenkulessa','PERSONAL_PROFILE_LINK'],
  ['assets/pilot.js','const x="ownerReportedCreditUsd";','INTERNAL_PILOT_BUDGET'],
  ['index.html','<a href="/api/social-media/x/milestone">publish</a>','INTERNAL_PILOT_ENDPOINT'],
]) test('public boundary rejects '+file,()=>fixture({'index.html':'<main>Example</main>',[file]:body},async root=>{
  await assert.rejects(()=>verifyBrowserBoundary(root),new RegExp(id));
}));
test('public boundary preserves legal and upstream notices and checks non-JS text',()=>fixture({
  'index.html':'<main>Impressum – Anbieterkennzeichnung</main>',
  'THIRD_PARTY_NOTICES.txt':'Copyright; upstream https://github.com/example/project',
  'frontend-license-inventory.json':'{"license":"MIT"}',
},async root=>assert.equal((await verifyBrowserBoundary(root)).checked,3)));


// D1102-01: every counted JS/MJS extension receives identical security gates.
for (const extension of ['js', 'mjs', 'JS', 'MJS']) {
  for (const [kind, source, expected] of [
    ['server symbol', 'const marker = "GEMINI_API_KEY";', /Server-only symbol/],
    ['executable environment', 'console.log(process.env.TEST_ONLY);', /Executable process\.env/],
  ]) {
    test('D1102-01 rejects ' + kind + ' in .' + extension, () => fixture({
      ['assets/app.' + extension]: source,
    }, async root => {
      await assert.rejects(() => verifyBrowserBoundary(root), expected);
    }));
  }
  test('D1102-01 accepts safe code and documentation in .' + extension, () => fixture({
    ['assets/app.' + extension]: 'const example = "Use process.env on the server only"; console.log(example);',
  }, async root => {
    assert.equal((await verifyBrowserBoundary(root)).status, 'PASS');
  }));
}
for (const extension of ['HTML', 'MAP']) {
  test('D1102-01 rejects server symbols in .' + extension, () => fixture({
    ['assets/app.' + extension]: 'GEMINI_API_KEY',
  }, async root => {
    await assert.rejects(() => verifyBrowserBoundary(root), /Server-only symbol/);
  }));
}
