import { audioMetadataUrl, resolveAudioLfsMetadata, isSafeAudioMetadataPath } from './AudioArtifactMetadata';

const pins = Object.freeze({
  'zonos3-mini': ['Zyphra/ZONOS3-Mini','2921b8821772b0bd10a04456863d21abf9d2f283'],
  'ming-3-tts': ['inclusionAI/Ming-3.0-tts-0.5B','ffd36ab5764c39c7e5565dfed66a3aeeced58ab9'],
  'voxcpm2': ['openbmb/VoxCPM2','7936080b41163874f38610f46f438e2c0757f9fd'],
  'moss-soundeffect-2': ['OpenMOSS-Team/MOSS-SoundEffect-v2.0','517659da401f2702565ddafda9379efc7ccfc6ab'],
  'ace-step-1.5': ['ACE-Music/Ace-Step1.5','19671f406d603126926c1b7e2adc169acbcade22'],
  'moss-tts-1.5': ['OpenMOSS-Team/MOSS-TTS-v1.5','e67c3af90c539c7cd018ea9d11563b93126a5423']
} as const);
export const AUDIO_METADATA_LIMITS = Object.freeze({ pageBytes: 4*1024*1024, totalBytes: 16*1024*1024, pages: 20, timeoutMs: 10000, totalTimeoutMs: 60000, entries: 10000 });
type FetchMetadata = (url: string, init: RequestInit) => Promise<Response>;
type CollectionLimits = { [K in keyof typeof AUDIO_METADATA_LIMITS]: number };
function boundedLimits(overrides: Partial<CollectionLimits>): CollectionLimits {
  const limits = {...AUDIO_METADATA_LIMITS,...overrides};
  for (const key of Object.keys(AUDIO_METADATA_LIMITS) as (keyof CollectionLimits)[]) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] <= 0 || limits[key] > AUDIO_METADATA_LIMITS[key]) throw Error('METADATA_LIMIT_INVALID');
  }
  return limits;
}
function deadline(ms: number, parent?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort(Error('METADATA_TIMEOUT'));
  const timer = setTimeout(abort,ms);
  if (parent?.aborted) abort();
  else parent?.addEventListener('abort',abort,{once:true});
  return {signal:controller.signal, close(){clearTimeout(timer);parent?.removeEventListener('abort',abort);}};
}
async function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  let abort!: () => void;
  const cancelled = new Promise<never>((_,reject) => {
    abort = () => reject(Error('METADATA_TIMEOUT'));
    if (signal.aborted) abort();
    else signal.addEventListener('abort',abort,{once:true});
  });
  try { return await Promise.race([operation,cancelled]); }
  finally { signal.removeEventListener('abort',abort); }
}
function nextPage(link: string | null, base: string): string | null {
  if (!link) return null;
  const matches = [...link.matchAll(/<([^>]+)>\s*;\s*rel="next"/g)];
  if (matches.length === 0) { if (/rel\s*=\s*"?next/i.test(link)) throw Error('METADATA_LINK_INVALID'); return null; }
  if (matches.length !== 1) throw Error('METADATA_LINK_INVALID');
  const next = new URL(matches[0][1], base), original = new URL(base);
  if (next.origin !== original.origin || next.pathname !== original.pathname || next.username || next.password || next.hash
      || next.searchParams.getAll('recursive').length !== 1 || next.searchParams.get('recursive') !== 'true'
      || next.searchParams.getAll('expand').length !== 1 || next.searchParams.get('expand') !== 'false'
      || next.searchParams.getAll('cursor').length !== 1 || !next.searchParams.get('cursor')
      || [...next.searchParams.keys()].some(k => !['recursive','expand','cursor'].includes(k))
      || next.href.length > 4096) throw Error('METADATA_LINK_INVALID');
  return next.href;
}
async function boundedJson(response: Response, max: number, signal: AbortSignal) {
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') || !response.body) throw Error('METADATA_CONTENT_TYPE');
  const length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > max)) throw Error('METADATA_BYTE_LIMIT');
  const reader = response.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      if (signal.aborted) throw Error('METADATA_TIMEOUT');
      const {done,value} = await abortable(reader.read(),signal);
      if (done) break;
      size += value.byteLength;
      if (size > max) throw Error('METADATA_BYTE_LIMIT');
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
    const entries: unknown = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if (!Array.isArray(entries)) throw Error('METADATA_JSON_INVALID');
    return {entries,size};
  } finally { void reader.cancel().catch(() => undefined); reader.releaseLock(); }
}
/** Explicit research call only; no automatic invocation, credentials, model bytes or admission. */
export async function collectAudioMetadata(id: string, fetchMetadata: FetchMetadata = fetch, overrides: Partial<CollectionLimits> = {}) {
  if (typeof id !== 'string' || !Object.hasOwn(pins,id)) throw Error('METADATA_UNKNOWN_CANDIDATE');
  const [repository,revision] = pins[id as keyof typeof pins];
  const base = audioMetadataUrl({repository,revision,path:'metadata'});
  const seen = new Set<string>(), paths = new Set<string>(), pointers: ReturnType<typeof resolveAudioLfsMetadata>[] = [];
  const limits = boundedLimits(overrides);
  const overall = deadline(limits.totalTimeoutMs);
  let url: string | null = base, total = 0, count = 0;
  try {
  while (url !== null) {
    if (seen.has(url) || seen.size >= limits.pages) throw Error('METADATA_PAGE_LIMIT');
    seen.add(url);
    const page = deadline(limits.timeoutMs,overall.signal);
    const signal = page.signal;
    let response: Response | undefined;
    try {
    if (signal.aborted) throw Error('METADATA_TIMEOUT');
    const pending = fetchMetadata(url,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',headers:{Accept:'application/json'},signal});
    void pending.then(late => { if (signal.aborted) void late.body?.cancel().catch(()=>undefined); },()=>undefined);
    response = await abortable(pending,signal);
    if (response.status !== 200 || response.redirected || response.url !== url) { void response.body?.cancel().catch(()=>undefined); throw Error('METADATA_RESPONSE_INVALID'); }
    const {entries,size} = await boundedJson(response,Math.min(limits.pageBytes,limits.totalBytes-total),signal);
    total += size; count += entries.length;
    if (count > limits.entries) throw Error('METADATA_ENTRY_LIMIT');
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' || !isSafeAudioMetadataPath(entry.path) || paths.has(entry.path)) throw Error('METADATA_ENTRY_INVALID');
      paths.add(entry.path);
      if (entry.type !== 'file' || entry.lfs == null) continue;
      const lfs = entry.lfs;
      if (typeof lfs !== 'object' || Array.isArray(lfs) || (lfs.oid !== undefined && lfs.sha256 !== undefined && lfs.oid !== lfs.sha256)) throw Error('METADATA_DIGEST_CONFLICT');
      const normalized = {...entry,lfs:{...lfs,oid:lfs.oid ?? lfs.sha256}};
      pointers.push(resolveAudioLfsMetadata({repository,revision,path:entry.path},base,[normalized]));
    }
    url = nextPage(response.headers.get('link'),base);
    } finally { page.close(); if (response?.body && !response.body.locked) void response.body.cancel().catch(()=>undefined); }
  }
  if (overall.signal.aborted) throw Error('METADATA_TIMEOUT');
  if (!pointers.length) throw Error('METADATA_INVENTORY_EMPTY');
  return Object.freeze({repository,revision,pages:seen.size,bytes:total,pointers:Object.freeze(pointers),state:'UNVERIFIED_CAPTURE' as const,admitted:false,weightsDownloaded:false, inventoryComplete:false});
  } finally { overall.close(); }
}
