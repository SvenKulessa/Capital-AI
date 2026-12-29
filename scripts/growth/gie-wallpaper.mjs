import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { extname } from 'node:path';

const root = new URL('../../', import.meta.url);
const load = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const config = load('docs/branding/gie-wallpaper.json');
const routing = load('docs/branding/universe7-media-routing.json');

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

export function validateProfile(c) {
  const validLines = a => Array.isArray(a) && a.length > 0 &&
    a.every(x => typeof x === 'string' && x.trim().length > 0);
  const contexts = routing.planets.map(x => x.context).sort();
  requireValue(c.schema === 'CAPITAL_AI_GIE_WALLPAPER@1' &&
    /^1\.\d+\.\d+$/.test(c.version) && c.production === false &&
    c.site === 'capital-ai.online' && c.origin === 'ai-generated' &&
    c.scope === 'decorative-editorial-background' &&
    c.failure === 'REVIEW_REQUIRED' && c.route.join('/') === 'EIF/GIE/VIE/SPE' &&
    c.selection === routing.dna.selection &&
    c.mediaRouting === 'docs/branding/universe7-media-routing.json', 'GIE_CONFIG');
  requireValue(Object.keys(c.profiles).sort().join('/') === contexts.join('/') &&
    validLines(Object.values(c.profiles)) && validLines(c.contentTypes) &&
    validLines(c.look) && validLines(c.exclude) && validLines(c.review), 'GIE_CONTEXTS');
  const f = c.file;
  requireValue(f.mime === 'image/webp' && f.ratio.join('/') === '16/9' &&
    f.ratioTolerance > 0 && f.ratioTolerance <= .01 &&
    Number.isInteger(f.minWidth) && f.minWidth >= 1600 &&
    Number.isInteger(f.maxBytes) && f.maxBytes > 0 && f.maxBytes <= 180000 &&
    f.animation === false && f.metadata === false &&
    c.display.alt === '' && c.display.headlineContrast >= 4.5 &&
    [360,393,412,1366].every(w => c.display.viewports.includes(w)), 'GIE_LAYOUT');
}
validateProfile(config);

// Only reviewed scene descriptions are sent to the image author. No article text or provider call.
export function wallpaperBrief(context, contentType) {
  requireValue(typeof context === 'string' && Object.hasOwn(config.profiles, context), 'GIE_CONTEXT');
  requireValue(config.contentTypes.includes(contentType), 'GIE_CONTENT_TYPE');
  return {
    version: config.version, route: config.route, context, contentType,
    prompt: [config.profiles[context], ...config.look, config.file.ratio.join(':') +
      ' horizontal composition.', 'Exclude ' + config.exclude.join(', ') + '.'].join(' '),
    review: config.review, display: config.display, origin: config.origin,
    status: config.failure, publish: false,
  };
}

// The approved export format is a single opaque WebP frame. A structural check
// cannot establish complete decoding, authenticity, image quality or rights.
export function inspectWallpaper(bytes) {
  const f = config.file;
  requireValue(Buffer.isBuffer(bytes) && bytes.length >= 32 && bytes.length <= f.maxBytes, 'GIE_SIZE');
  const tag = pos => bytes.toString('latin1', pos, pos + 4);
  requireValue(tag(0) === 'RIFF' && tag(8) === 'WEBP' &&
    bytes.readUInt32LE(4) + 8 === bytes.length, 'GIE_RIFF');
  const length = bytes.readUInt32LE(16);
  requireValue(length + 20 + (length % 2) === bytes.length &&
    (!(length % 2) || bytes.at(-1) === 0), 'GIE_CHUNKS');
  let width, height;
  if (tag(12) === 'VP8 ') {
    requireValue((bytes[20] & 17) === 16 && bytes.readUIntLE(23, 3) === 0x2a019d &&
      (bytes.readUIntLE(20, 3) >>> 5) < length - 10, 'GIE_FRAME');
    width = bytes.readUInt16LE(26) & 16383;
    height = bytes.readUInt16LE(28) & 16383;
  } else {
    requireValue(tag(12) === 'VP8L' && bytes[20] === 47 && (bytes[24] & 240) === 0, 'GIE_FRAME');
    const size = bytes.readUInt32LE(21);
    width = 1 + (size & 16383);
    height = 1 + ((size >>> 14) & 16383);
  }
  requireValue(width >= f.minWidth && height > 0 &&
    Math.abs(width / height - f.ratio[0] / f.ratio[1]) <= f.ratioTolerance, 'GIE_DIMENSIONS');
  return {
    version: config.version, width, height, bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    structure: 'PASS', status: config.failure, review: config.review, publish: false,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [mode, ...args] = process.argv.slice(2);
    let result;
    if (mode === 'brief' && args.length === 2) result = wallpaperBrief(...args);
    else {
      requireValue(mode === 'check' && args.length === 1 && extname(args[0]) === '.webp', 'GIE_ARGUMENTS');
      const s = statSync(args[0]);
      requireValue(s.isFile() && s.size <= config.file.maxBytes, 'GIE_SIZE');
      result = inspectWallpaper(readFileSync(args[0]));
    }
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    console.error(/^GIE_[A-Z_]+$/.test(e.message) ? e.message : 'GIE_INPUT');
    process.exitCode = 1;
  }
}
