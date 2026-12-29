import test from 'node:test'; import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { materializeWallpaperPool } from './materialize-wallpaper-pool.mjs';
test('materializes hash-pinned base64 webp and rejects tampering', () => {
  const base = mkdtempSync(join(tmpdir(), 'wallpool-'));
  mkdirSync(join(base, 'assets-src/editorial-backgrounds'), { recursive: true });
  const bytes = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(20)]);
  const sha = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(base, 'assets-src/editorial-backgrounds/x.webp.b64'), bytes.toString('base64'));
  const entry = { id: 'x', source: 'assets-src/editorial-backgrounds/x.webp.b64', target: 'public/assets/editorial-backgrounds/x.webp', sha256: sha, maxBytes: 180000 };
  writeFileSync(join(base, 'assets-src/editorial-backgrounds/manifest.json'), JSON.stringify({ schema: 'CAPITAL_AI_WALLPAPER_POOL@1', entries: [entry] }));
  assert.equal(materializeWallpaperPool(base)[0].sha256, sha);
  assert.deepEqual(readFileSync(join(base, entry.target)), bytes);
  writeFileSync(join(base, entry.source), Buffer.from('tampered').toString('base64'));
  assert.throws(() => materializeWallpaperPool(base), /WALLPAPER_/);
});
