import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleLicenseEvidence, lockInventory } from './license-evidence.mjs';

function fixture(t, license = 'MIT', version = '1.0.0', name = 'example') {
  const root = mkdtempSync(join(tmpdir(), 'license-evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = 'node_modules/' + name;
  const dir = join(root, path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: { '': { name: 'private-app' }, [path]: { version, license } } }));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version, license }));
  writeFileSync(join(dir, 'index.js'), 'export default 1');
  return { root, dir, id: join(dir, 'index.js') };
}

test('retains nested license/NOTICE files and their content hashes', t => {
  const f = fixture(t);
  mkdirSync(join(f.dir, 'vendor'));
  writeFileSync(join(f.dir, 'LICENSE'), 'MIT copyright example');
  writeFileSync(join(f.dir, 'vendor/NOTICE'), 'Additional vendor copyright');
  const evidence = bundleLicenseEvidence(f.root, [f.id, f.id + '?commonjs']);
  assert.equal(evidence.inventory.packages.length, 1);
  assert.equal(evidence.inventory.packages[0].licenseFiles.length, 2);
  assert.match(evidence.text, /Additional vendor copyright/);
  assert.match(evidence.inventory.noticesSha256, /^[a-f0-9]{64}$/);
  assert.equal(evidence.inventory.deployEligible, false);
});

test('does not allow missing license texts', t => {
  const f = fixture(t);
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /Missing license text/);
});

test('does not silently accept an unreviewed bundled license', t => {
  const f = fixture(t, 'AGPL-3.0-only');
  writeFileSync(join(f.dir, 'LICENSE'), 'AGPL text');
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'UNREVIEWED');
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /explicit distribution review/);
});

test('MPL build-tool metadata is not a blanket frontend permission', t => {
  const f = fixture(t, 'MPL-2.0', '1.33.0', 'lightningcss');
  writeFileSync(join(f.dir, 'LICENSE'), 'MPL text');
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'BUILD_TOOL_REVIEW');
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /explicit distribution review/);
});

test('makes the Apache alternative explicit while retaining both license files', t => {
  const f = fixture(t, '(MPL-2.0 OR Apache-2.0)');
  writeFileSync(join(f.dir, 'LICENSE'), 'Apache text');
  writeFileSync(join(f.dir, 'LICENSE-MPL'), 'MPL text');
  const evidence = bundleLicenseEvidence(f.root, [f.id]);
  assert.equal(evidence.inventory.packages[0].selectedLicense, 'Apache-2.0');
  assert.equal(evidence.inventory.packages[0].licenseFiles.length, 2);
});

test('detects an installed version differing from lockfile', t => {
  const f = fixture(t);
  writeFileSync(join(f.dir, 'LICENSE'), 'MIT text');
  writeFileSync(join(f.dir, 'package.json'), JSON.stringify({ name: 'example', version: '2.0.0', license: 'MIT' }));
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /differs from lockfile/);
});

test('does not accept empty bundle evidence or unlocked dependency modules', t => {
  const f = fixture(t);
  assert.throws(() => bundleLicenseEvidence(f.root, []), /cannot be empty/);
  assert.throws(() => bundleLicenseEvidence(f.root, [join(f.root, 'node_modules/unknown/index.js')]), /absent from lockfile/);
});

test('README fallback is version bounded and includes the actual license text', t => {
  const f = fixture(t, 'MIT', '1.0.7', 'cookie-signature');
  writeFileSync(join(f.dir, 'Readme.md'), 'Permission is hereby granted\nTHE SOFTWARE IS PROVIDED');
  assert.match(bundleLicenseEvidence(f.root, [f.id]).text, /Readme.md/);
  writeFileSync(join(f.dir, 'Readme.md'), 'No license text');
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /Missing license text/);
});

test('Nodemailer review requires the exact registry artifact and unchanged license text', t => {
  const f = fixture(t, 'MIT-0', '10.1.0', 'nodemailer');
  const currentLock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url)));
  const reviewed = currentLock.packages['node_modules/nodemailer'];
  const license = readFileSync(new URL('../docs/licenses/nodemailer-10.1.0-MIT-0.txt', import.meta.url));
  mkdirSync(join(f.root, 'docs/licenses'), { recursive: true });
  writeFileSync(join(f.root, 'docs/licenses/nodemailer-10.1.0-MIT-0.txt'), license);
  const writeLock = entry => writeFileSync(join(f.root, 'package-lock.json'), JSON.stringify({
    lockfileVersion: 3, packages: { '': {}, 'node_modules/nodemailer': entry },
  }));
  writeLock(reviewed);
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'DEPENDENCY_DISTRIBUTION_REVIEW');
  assert.equal(lockInventory(f.root).deployEligible, false);
  for (const change of [
    { version: '10.0.15' }, { version: '10.3.2' }, { integrity: 'changed' },
    { resolved: 'https://untrusted.example/nodemailer.tgz' }, { license: 'AGPL-3.0-only' },
  ]) {
    writeLock({ ...reviewed, ...change });
    assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'UNREVIEWED');
  }
  writeLock(reviewed);
  writeFileSync(join(f.root, 'docs/licenses/nodemailer-10.1.0-MIT-0.txt'), 'altered license');
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'UNREVIEWED');
});


test('SPDX identifier data review is bounded to 3.0.24', t => {
  const f = fixture(t, 'CC0-1.0', '3.0.24', 'spdx-license-ids');
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'VERSION_BOUNDED_DATA_NOTICE_REQUIRED');
  const lockPath = join(f.root, 'package-lock.json');
  const lock = JSON.parse(readFileSync(lockPath));
  lock.packages['node_modules/spdx-license-ids'].version = '3.0.25';
  writeFileSync(lockPath, JSON.stringify(lock));
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'UNREVIEWED');
});

test('MIT-0 review does not cover arbitrary packages or frontend distribution', t => {
  const f = fixture(t, 'MIT-0');
  writeFileSync(join(f.dir, 'LICENSE'), 'MIT-0');
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'UNREVIEWED');
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /explicit distribution review/);
});

test('installed Nodemailer artifact matches reviewed lock identity and upstream license bytes', {
  skip: process.env.CAPITAL_AI_REQUIRE_INSTALLED_LICENSE_EVIDENCE !== 'true' &&
    !existsSync(new URL('../node_modules/nodemailer/package.json', import.meta.url))
    ? 'Source-only stage: installed artifact is required and verified in the Docker build'
    : false,
}, () => {
  const root = new URL('../', import.meta.url);
  const currentLock = JSON.parse(readFileSync(new URL('package-lock.json', root)));
  const reviewed = JSON.parse(readFileSync(new URL('docs/licenses/nodemailer-license-review.json', root)));
  const locked = currentLock.packages['node_modules/nodemailer'];
  const installed = JSON.parse(readFileSync(new URL('node_modules/nodemailer/package.json', root)));
  const license = readFileSync(new URL('node_modules/nodemailer/LICENSE', root));
  const retained = readFileSync(new URL(reviewed.licenseFile, root));
  assert.equal(installed.name, reviewed.package);
  assert.equal(installed.version, reviewed.version);
  assert.equal(installed.license, reviewed.declaredLicense);
  assert.equal(locked.version, reviewed.version);
  assert.equal(locked.resolved, reviewed.tarball);
  assert.equal(locked.integrity, reviewed.integrity);
  assert.equal(createHash('sha256').update(license).digest('hex'), reviewed.licenseTextSha256);
  assert.deepEqual(license, retained);
  assert.equal(Object.keys(installed.dependencies || {}).length, 0);
  assert.equal(reviewed.deployEligible, false);
});

test('victory-vendor review is bound to package, version, URL, integrity and compound SPDX expression', t => {
  const name = 'victory-vendor';
  const f = fixture(t, 'MIT AND ISC AND BSD-3-Clause', '38.1.1', name);
  const lockPath = join(f.root, 'package-lock.json');
  const path = 'node_modules/' + name;
  const current = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url))).packages[path];
  assert.equal(current.version, '38.1.1');
  const write = (entry, key = path) => writeFileSync(lockPath, JSON.stringify({ lockfileVersion: 3, packages: { '': {}, [key]: entry } }));
  write(current);
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'VERSION_BOUNDED_VENDOR_NOTICE_REQUIRED');
  assert.equal(lockInventory(f.root).deployEligible, false);
  for (const changed of [{ version: '38.1.2' }, { integrity: 'sha512-changed' }, { resolved: 'https://example.invalid/victory.tgz' }, { license: 'AGPL-3.0-only' }]) {
    write({ ...current, ...changed });
    assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'UNREVIEWED');
  }
  write(current, 'node_modules/another-package');
  assert.equal(lockInventory(f.root).packages[0].metadataStatus, 'UNREVIEWED');
  write(current);
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /ENOENT|Invalid victory-vendor/);
  mkdirSync(join(f.dir, 'lib-vendor'));
  assert.throws(() => bundleLicenseEvidence(f.root, [f.id]), /embedded library set/);
});

test('installed victory-vendor archive retains all reviewed original notices', {
  skip: process.env.CAPITAL_AI_REQUIRE_INSTALLED_LICENSE_EVIDENCE !== 'true' &&
    !existsSync(new URL('../node_modules/victory-vendor/package.json', import.meta.url))
    ? 'Source-only stage: installed artifact required in Docker'
    : false,
}, () => {
  const root = new URL('../', import.meta.url);
  const directory = new URL('node_modules/victory-vendor/', root);
  const f = bundleLicenseEvidence(fileURLToPath(root), [fileURLToPath(new URL('es/d3-array.js', directory))]);
  const p = f.inventory.packages.find(p => p.name === 'victory-vendor');
  assert.equal(p.version, '38.1.1');
  assert.equal(p.declaredLicense, 'MIT AND ISC AND BSD-3-Clause');
  assert.equal(p.licenseFiles.filter(n => /^lib-vendor\/[^/]+\/LICENSE$/.test(n.path)).length, 13);
  assert.ok(p.licenseFiles.some(n => n.path === 'LICENSE.txt'));
  assert.equal(f.inventory.deployEligible, false);
});
