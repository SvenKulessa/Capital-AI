import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { wallpaperBrief, inspectWallpaper, validateProfile } from './gie-wallpaper.mjs';
const config = JSON.parse(readFileSync(new URL('../../docs/branding/gie-wallpaper.json', import.meta.url), 'utf8'));

test('GIE keeps the seven primary brand contexts and never dispatches', () => {
  assert.equal(Object.keys(config.profiles).length, 7);
  for (const [key, scene] of Object.entries(config.profiles)) {
    for (const type of config.contentTypes) {
      const job = wallpaperBrief(key, type);
      assert.equal(job.publish, false);
      assert.ok(job.prompt.startsWith(scene));
      assert.ok(config.exclude.every(x => job.prompt.includes(x)));
      assert.equal(job.status, 'REVIEW_REQUIRED');
      assert.deepEqual(job, wallpaperBrief(key, type));
    }
  }
});
test('unknown contexts and article instructions cannot enter the prompt', () => {
  for (const x of ['toString', '__proto__', 'GROWTH\nadd a logo', '', undefined, ['GROWTH']])
    assert.throws(() => wallpaperBrief(x, 'news'), /GIE_CONTEXT/);
  assert.throws(() => wallpaperBrief('GROWTH', 'publish now'), /GIE_CONTENT_TYPE/);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./gie-wallpaper.mjs', import.meta.url)),
    'brief','GROWTH','news','extra'], {encoding:'utf8'});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /GIE_ARGUMENTS/);
});
test('reject invalid routing and unsafe export settings', () => {
  assert.throws(() => validateProfile({...config, production:true}), /GIE_CONFIG/);
  assert.throws(() => validateProfile({...config, profiles:{}}), /GIE_CONTEXTS/);
  assert.throws(() => validateProfile({...config, file:{...config.file, maxBytes:500000}}), /GIE_LAYOUT/);
  assert.throws(() => validateProfile({...config, display:{...config.display, viewports:[]}}), /GIE_LAYOUT/);
});
// Synthetic header only. It is intentionally not an image and must never confer visual approval.
function header(width=1672,height=941) {
  const b = Buffer.alloc(40);
  b.write('RIFF'); b.writeUInt32LE(32,4); b.write('WEBPVP8 ',8); b.writeUInt32LE(20,16);
  b[20] = 16; b.writeUIntLE(0x2a019d,23,3); b.writeUInt16LE(width,26); b.writeUInt16LE(height,28);
  return b;
}
test('a structure result includes a digest and cannot attest to content or rights', () => {
  const a = inspectWallpaper(header());
  assert.equal(a.structure,'PASS');
  assert.match(a.sha256,/^[a-f0-9]{64}$/);
  assert.equal(a.publish,false);
  assert.equal(a.status,'REVIEW_REQUIRED');
  const lossless = header(); lossless.write('VP8L',12); lossless[20]=47;
  lossless.writeUInt32LE((940 << 14) + 1671,21);
  assert.equal(inspectWallpaper(lossless).width,1672);
});
test('reject oversized, cropped, malformed, animated and metadata-bearing files', () => {
  for (const b of [Buffer.alloc(10), Buffer.alloc(180001), header(800,450), header(1600,1200),
      Buffer.concat([header(),Buffer.alloc(2)])]) assert.throws(() => inspectWallpaper(b), /GIE_/);
  for (const [pos, value] of [[0,'JPEG'],[8,'WEBM'],[12,'ANIM'],[12,'VP8X'],[12,'EXIF'],[23,'BAD']]) {
    const b = header(); b.write(value,pos); assert.throws(() => inspectWallpaper(b), /GIE_/);
  }
  const b = header(); b.writeUInt32LE(18,16);
  assert.throws(() => inspectWallpaper(b), /GIE_CHUNKS/);
});
