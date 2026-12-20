import test from 'node:test';
import { readFileSync } from 'node:fs';
import { readFile, mkdtemp, mkdir, writeFile, rm, symlink, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { isBlockedPublicArtifactPath, publicArtifactPolicySnapshot, mayPublishInformation, INFORMATION_CLASSES, assertKnownPublicSourceInventory, enforcePublicBuildInventory } from './public-artifact-policy.mjs';

test('commercial Blueprint static downloads are fail-closed', () => {
  assert.equal(isBlockedPublicArtifactPath('/downloads/blueprints/TIER_1_4_LIVE.md'), true);
  assert.equal(isBlockedPublicArtifactPath('/downloads/blueprints/secret.JSON'), true);
  assert.equal(isBlockedPublicArtifactPath('/downloads/CAPITAL-AI_BYOK_2026-10-05.md'), true);
  assert.equal(isBlockedPublicArtifactPath('/branding/badges/data-pipeline-blueprint.svg'), false);
  assert.deepEqual(publicArtifactPolicySnapshot(), {
    schema: 'CAPITAL_AI_PUBLIC_ARTIFACT_POLICY@1',
    blockedPrefixes: ['/downloads/blueprints/'],
    blueprintFullArtifactsPublic: false,
  });
});

test('public homepage excludes the internal content-engine status panel while preserving the product entry points', () => {
  const source = readFileSync(new URL('../src/features/home/HomePage.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /ContentEngineConcept|SocialContentEngineStatus/);
  assert.match(source, /<Hero\s*\/>/);
  assert.match(source, /onClick=\{onStartProductTour\}/);
  const directory = readFileSync(new URL('../src/components/HomeHubDirectory.tsx', import.meta.url), 'utf8');
  assert.match(source, /<HomeHubDirectory/);
  assert.match(source, /<HomeEditorialNews/);
  assert.match(directory, /keine verifizierten Live-Kurse/);
});

test('classification is explicit and defaults to deny', () => {
  for (const classification of INFORMATION_CLASSES) {
    assert.equal(mayPublishInformation(classification), classification === 'PUBLIC');
  }
  for (const classification of [undefined, null, '', 'UNKNOWN', 'public', {}, true]) {
    assert.equal(mayPublishInformation(classification), false);
  }
});

test('private artifacts, encoded aliases and source maps are blocked', () => {
  for (const path of ['/downloads/blueprints', '/downloads/%62lueprints/a.md',
    '/downloads/blueprints%2fa.md', '/assets/main.js.map', '/assets/main.js%2emap',
    '/bundle-evidence.json', '/assets/%252e%252e/private', '/bad%zz', '/a/../b', '/a//b']) {
    assert.equal(isBlockedPublicArtifactPath(path), true, path);
  }
  assert.equal(isBlockedPublicArtifactPath('/'), false);
  assert.equal(isBlockedPublicArtifactPath('/branding/badges/data-pipeline-blueprint.svg'), false);
});

test('public source and build inventories reject unknown files and non-regular entries', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cai-public-artifacts-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'bootstrap-failure.js'), 'synthetic fixture');
  assert.equal(await assertKnownPublicSourceInventory(root), 1);
  await writeFile(join(root, 'unknown-report.json'), '{}');
  await assert.rejects(assertKnownPublicSourceInventory(root), /Unadmitted public source artifact/);
  await assert.rejects(enforcePublicBuildInventory(root, []), /Unadmitted build artifact/);
  await rm(join(root, 'unknown-report.json'));
  await mkdir(join(root, 'assets'));
  await writeFile(join(root, 'assets', 'generated.js'), 'synthetic fixture');
  assert.deepEqual(await enforcePublicBuildInventory(root, ['assets/generated.js']), { admitted: 2, excluded: 0 });
  await writeFile(join(root, 'assets', 'generated.js.map'), '{}');
  await assert.rejects(enforcePublicBuildInventory(root, ['assets/generated.js', 'assets/generated.js.map']), /Unadmitted build artifact/);
  await rm(join(root, 'assets', 'generated.js.map'));
  await mkdir(join(root, 'downloads', 'blueprints'), { recursive: true });
  const blueprint = join(root, 'downloads', 'blueprints', 'HYBRID.md');
  await writeFile(blueprint, 'synthetic private fixture');
  assert.deepEqual(await enforcePublicBuildInventory(root, ['assets/generated.js']), { admitted: 2, excluded: 1 });
  await assert.rejects(access(blueprint));
  await symlink(join(root, 'bootstrap-failure.js'), join(root, 'alias.js'));
  await assert.rejects(enforcePublicBuildInventory(root, ['assets/generated.js', 'alias.js']), /Non-regular entry/);
});


test('TRUST: legacy internal metadata and runtime evidence are not public assets',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cai-private-static-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const files=['branding/asset-pack/meta/asset-manifest.json','branding/asset-pack/meta/generation-environment.json','branding/asset-pack/meta/validation-report.json','branding/asset-pack/meta/social-render-tokens.json','documentation/presentation-manifest.json','downloads/CAPITAL-AI_BYOK_2026-10-05.md'];
  for(const file of files){assert.equal(isBlockedPublicArtifactPath('/'+file),true);await mkdir(join(root,...file.split('/').slice(0,-1)),{recursive:true});await writeFile(join(root,...file.split('/')),'synthetic');}
  for(const path of ['/evidence','/evidence/growth-owner-engine-snapshot.json','/generated/private.json','/docs/growth/research/report.json','/branding/asset-pack/meta/%76alidation-report.json'])assert.equal(isBlockedPublicArtifactPath(path),true,path);
  const publicLicense='branding/asset-pack/meta/ASSET-LICENSE-AND-PROVENANCE.txt';await writeFile(join(root,...publicLicense.split('/')),'synthetic public license');
  assert.equal(isBlockedPublicArtifactPath('/'+publicLicense),false);assert.equal(await assertKnownPublicSourceInventory(root),files.length+1);
  assert.deepEqual(await enforcePublicBuildInventory(root,[]),{admitted:1,excluded:files.length});
  for(const file of files)await assert.rejects(access(join(root,...file.split('/'))));await access(join(root,...publicLicense.split('/')));
});

test('TerminalCopy source and build admission requires exact owner asset bytes', async t => {
  const root=await mkdtemp(join(tmpdir(),'cai-terminalcopy-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const dir=join(root,'branding','products');await mkdir(dir,{recursive:true});
  const file=join(dir,'terminalcopy.webp');const bytes=readFileSync(new URL('../public/branding/products/terminalcopy.webp',import.meta.url));
  await writeFile(file,bytes);assert.equal(await assertKnownPublicSourceInventory(root),1);
  assert.deepEqual(await enforcePublicBuildInventory(root,[]),{admitted:1,excluded:0});
  const altered=Buffer.from(bytes);altered[100]^=1;await writeFile(file,altered);
  await assert.rejects(assertKnownPublicSourceInventory(root),/SHA256 mismatch/);
  await assert.rejects(enforcePublicBuildInventory(root,[]),/SHA256 mismatch/);
  await writeFile(file,bytes);await writeFile(join(dir,'unknown.webp'),bytes);
  await assert.rejects(assertKnownPublicSourceInventory(root),/Unadmitted public source artifact/);
});

test('Skill Suite source and generated build reject modified poster and video bytes', async t => {
  for (const [file, size] of [
    ['capital-ai-skill-suite-cover.jpg', 578664],
    ['capital-ai-skill-suite-video.mp4', 1412996],
  ]) {
    const root = await mkdtemp(join(tmpdir(), 'cai-skill-suite-'));
    t.after(() => rm(root, {recursive: true, force: true}));
    const target = join(root, 'assets', file);
    await mkdir(join(root, 'assets'));
    await writeFile(target, Buffer.alloc(size));
    await assert.rejects(assertKnownPublicSourceInventory(root), /Public media asset SHA256 mismatch/);
    await assert.rejects(enforcePublicBuildInventory(root, []), /Public media asset SHA256 mismatch/);
    await writeFile(target, Buffer.alloc(size - 1));
    await assert.rejects(assertKnownPublicSourceInventory(root), /Public media asset size mismatch/);
  }
});

test('architecture cover is restricted to the reviewed WebP bytes', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cai-architecture-cover-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const directory = join(root, 'learning', 'videos');
  await mkdir(directory, {recursive: true});
  for (const [file, size] of [
    ['architektur-pipeline-filter.webp', 127666],
    ['daten-architektur-kapitel-02.webp', 114894],
    ['daten-pipeline-architektur-cover.webp', 43922],
  ]) {
    const target = join(directory, file);
    await writeFile(target, Buffer.alloc(size));
    await assert.rejects(assertKnownPublicSourceInventory(root), /Public media asset SHA256 mismatch/);
    await assert.rejects(enforcePublicBuildInventory(root, []), /Public media asset SHA256 mismatch/);
    await rm(target);
  }
});

test('website background candidate admits only the exact reviewed skyline JPEG', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cai-skyline-candidate-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'assets'));
  const target = join(root, 'assets', 'ny-skyline-hell.jpg');
  const bytes = await readFile(new URL('../public/assets/ny-skyline-hell.jpg', import.meta.url));
  await writeFile(target, bytes);
  assert.equal(await assertKnownPublicSourceInventory(root), 1);
  assert.equal((await enforcePublicBuildInventory(root, [])).admitted, 1);
  bytes[bytes.length - 1] ^= 1;
  await writeFile(target, bytes);
  await assert.rejects(assertKnownPublicSourceInventory(root), /Public media asset SHA256 mismatch/);
  await assert.rejects(enforcePublicBuildInventory(root, []), /Public media asset SHA256 mismatch/);
});

test('editorial background inventory admits all four exact WebP files and no substitutes', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cai-editorial-backgrounds-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, 'assets', 'editorial-backgrounds');
  await mkdir(directory, { recursive: true });
  const names = ['dolomiten-wolkenmeer', 'golden-gate-nebel', 'marina-bay-nacht', 'tokio-blaue-stunde'];
  for (const name of names) {
    const bytes = await readFile(new URL('../public/assets/editorial-backgrounds/' + name + '.webp', import.meta.url));
    await writeFile(join(directory, name + '.webp'), bytes);
  }
  assert.equal(await assertKnownPublicSourceInventory(root), 4);
  assert.equal((await enforcePublicBuildInventory(root, [])).admitted, 4);
  const target = join(directory, names[0] + '.webp');
  const bytes = await readFile(target);
  bytes[bytes.length - 1] ^= 1;
  await writeFile(target, bytes);
  await assert.rejects(assertKnownPublicSourceInventory(root), /Public media asset SHA256 mismatch/);
  await rm(target);
  await writeFile(join(directory, 'not-approved.webp'), bytes);
  await assert.rejects(assertKnownPublicSourceInventory(root), /Unadmitted public source artifact/);
});
