import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fetchRecipeInputs } from './fetch-os-distfiles.mjs';

const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex');
async function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'source-data-test-'));
  const source = 'original source';
  const build = `pkgver=1.0\npkgrel=0\ntouch NEVER_EXECUTED\nsha512sums="\n${hash('sha512', source)}  example.tar.gz\n"\n`;
  writeFileSync(join(dir, 'APKBUILD'), build);
  const recipe = { version: '1.0-r0', apkbuildGitBlob: hash('sha1', Buffer.concat([Buffer.from(`blob ${Buffer.byteLength(build)}\0`), Buffer.from(build)])) };
  try { await run({ dir, source, recipe }); } finally { rmSync(dir, { recursive: true, force: true }); }
}
test('checksum-bound recipe data downloads once and reuses bytes without executing hooks', async () => fixture(async ({ dir, source, recipe }) => {
  let calls = 0;
  const transfer = (url, output) => { assert.match(url, /^https:\/\/distfiles\.alpinelinux\.org\//); calls++; writeFileSync(output, source); };
  assert.equal((await fetchRecipeInputs(recipe, dir, { transfer })).checkedFiles, 1);
  await fetchRecipeInputs(recipe, dir, { transfer });
  assert.equal(calls, 1);
  assert.equal(existsSync(join(dir, 'NEVER_EXECUTED')), false);
}));
test('hash failure aborts before fallback or persistence', async () => fixture(async ({ dir, recipe }) => {
  let calls = 0;
  await assert.rejects(fetchRecipeInputs(recipe, dir, { transfer: (_, output) => { calls++; writeFileSync(output, 'tampered'); } }), /SHA512 mismatch/);
  assert.equal(calls, 1);
  assert.equal(existsSync(join(dir, 'distfiles/example.tar.gz')), false);
}));
test('existing tampered files and changed recipes fail before network', async () => fixture(async ({ dir, recipe }) => {
  const transfer = () => { throw Error('must not fetch'); };
  writeFileSync(join(dir, 'example.tar.gz'), 'tampered');
  await assert.rejects(fetchRecipeInputs(recipe, dir, { transfer }), /Existing source SHA512 mismatch/);
  writeFileSync(join(dir, 'APKBUILD'), readFileSync(join(dir, 'APKBUILD'), 'utf8') + '#changed');
  await assert.rejects(fetchRecipeInputs(recipe, dir, { transfer }), /Git blob mismatch/);
}));
test('symlinked output directories are rejected', async () => fixture(async ({ dir, recipe }) => {
  mkdirSync(join(dir, 'other'));
  symlinkSync(join(dir, 'other'), join(dir, 'distfiles'));
  await assert.rejects(fetchRecipeInputs(recipe, dir), /Unsafe distfiles/);
}));

test('symlinked APKBUILD and dangling source links are rejected before transfer', async () => fixture(async ({ dir, recipe }) => {
  const original = readFileSync(join(dir, 'APKBUILD'));
  rmSync(join(dir, 'APKBUILD'));
  writeFileSync(join(dir, 'original'), original);
  symlinkSync(join(dir, 'original'), join(dir, 'APKBUILD'));
  const transfer = () => { throw Error('unexpected transfer'); };
  await assert.rejects(fetchRecipeInputs(recipe, dir, { transfer }), /Unsafe source file/);
  rmSync(join(dir, 'APKBUILD'));
  writeFileSync(join(dir, 'APKBUILD'), original);
  symlinkSync(join(dir, 'missing'), join(dir, 'example.tar.gz'));
  await assert.rejects(fetchRecipeInputs(recipe, dir, { transfer }), /Unsafe source file/);
}));
