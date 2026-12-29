import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// Text-only transport for owner-approved wallpapers: Base64 source in repo,
// materialized to public/ at build time. Hash-pinned, allowlisted, no network.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export function materializeWallpaperPool(base = root) {
  const manifest = JSON.parse(readFileSync(resolve(base, 'assets-src/editorial-backgrounds/manifest.json'), 'utf8'));
  if (manifest.schema !== 'CAPITAL_AI_WALLPAPER_POOL@1' || !Array.isArray(manifest.entries)) throw new Error('WALLPAPER_MANIFEST');
  const done = [];
  for (const e of manifest.entries) {
    if (!/^[a-z0-9-]+$/.test(e.id) || !/^assets-src\/editorial-backgrounds\/[a-z0-9-]+\.webp\.b64$/.test(e.source) ||
        !/^public\/assets\/editorial-backgrounds\/[a-z0-9-]+\.webp$/.test(e.target) ||
        !/^[a-f0-9]{64}$/.test(e.sha256) || !(e.maxBytes > 0 && e.maxBytes <= 180000)) throw new Error('WALLPAPER_ENTRY');
    const b64 = readFileSync(resolve(base, e.source), 'utf8').replace(/\s/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4) throw new Error('WALLPAPER_BASE64');
    const bytes = Buffer.from(b64, 'base64');
    if (bytes.length > e.maxBytes || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') throw new Error('WALLPAPER_FORMAT');
    if (createHash('sha256').update(bytes).digest('hex') !== e.sha256) throw new Error('WALLPAPER_HASH');
    const target = resolve(base, e.target);
    if (relative(base, target).startsWith('..')) throw new Error('WALLPAPER_PATH');
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target + '.tmp', bytes); renameSync(target + '.tmp', target);
    done.push({ id: e.id, bytes: bytes.length, sha256: e.sha256 });
  }
  return done;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { console.log(JSON.stringify(materializeWallpaperPool())); }
  catch (e) { console.error(/^WALLPAPER_[A-Z]+$/.test(e.message) ? e.message : 'WALLPAPER_INPUT'); process.exitCode = 1; }
}
