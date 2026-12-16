import { pathToFileURL } from 'node:url';
import { openVerificationMedia } from './youtube-verification-media.mjs';

// Recovery only. The existing uploader deliberately targets a different object.
export const GENERATION = '1794546552721401';
export const OBJECT = 'youtube-verification/demo.mp4.enc';
export const ENVELOPE_BYTES = 6921370;
const APPROVED_SHA = 'c9cef2b66e7a80ed37b124fd3d21b29c4ae3a2bfd9b627b0acc6c910e6a2831f';
const HEX = /^[a-f0-9]{64}$/;
const SHA = /^[a-f0-9]{40}$/;
const BUCKET = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const MAX_AGE_MS = 15 * 60 * 1000;

// The cost record must be independently reviewed by an authorized operator and
// configured in the protected environment. This validates scope/freshness, not
// provider provenance or remaining quota. No record is created by this program.
export function requireCostAdmission({ bucket, generation, sourceSha, costReceipt, now = Date.now() }) {
  if (!BUCKET.test(bucket ?? '') || generation !== GENERATION || !SHA.test(sourceSha ?? '')) throw Error('RECOVERY_SCOPE_INVALID');
  if (typeof costReceipt !== 'string' || costReceipt.length > 4096) throw Error('RECOVERY_COST_HOLD');
  let r;
  try { r = JSON.parse(costReceipt); } catch { throw Error('RECOVERY_COST_HOLD'); }
  if (!r || typeof r !== 'object' || Array.isArray(r) ||
      r.schema !== 'CAPITAL_AI_YOUTUBE_RECOVERY_COST@1' ||
      r.repositoryId !== 1293009324 || r.sourceSha !== sourceSha || r.bucket !== bucket ||
      r.object !== OBJECT || r.generation !== GENERATION || r.maxBytes !== ENVELOPE_BYTES ||
      r.ciIncrementalEur !== 0 || r.storageIncrementalEur !== 0 ||
      r.ownerApproved !== true || typeof r.evidenceRef !== 'string' ||
      !/^[A-Za-z0-9._:/-]{1,160}$/.test(r.evidenceRef) ||
      !Number.isSafeInteger(r.observedAtMs) || !Number.isSafeInteger(r.expiresAtMs) ||
      !Number.isSafeInteger(now) || r.observedAtMs > now || now >= r.expiresAtMs ||
      r.expiresAtMs <= r.observedAtMs || r.expiresAtMs - r.observedAtMs > MAX_AGE_MS ||
      now - r.observedAtMs > MAX_AGE_MS) throw Error('RECOVERY_COST_HOLD');
}

export function requireMediaSecrets(key, expectedSha) {
  if (!HEX.test(key ?? '')) throw Error('RECOVERY_KEY_UNAVAILABLE');
  if (!HEX.test(expectedSha ?? '') || expectedSha !== APPROVED_SHA) throw Error('RECOVERY_DIGEST_UNBOUND');
}

export async function readHistoricalObject({ bucket, generation, token, sourceSha, costReceipt, fetchImpl = fetch, now = Date.now() }) {
  requireCostAdmission({ bucket, generation, sourceSha, costReceipt, now });
  if (typeof token !== 'string' || token.length < 9 || /[\s]/.test(token)) throw Error('RECOVERY_STORAGE_AUTH_REQUIRED');
  const url = new URL('https://storage.googleapis.com/storage/v1/b/' + bucket + '/o/' + encodeURIComponent(OBJECT));
  url.searchParams.set('alt', 'media');
  url.searchParams.set('generation', GENERATION);
  const response = await fetchImpl(url.href, { method: 'GET', headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(60000) });
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw Error('RECOVERY_STORAGE_READ_DENIED');
  }
  const reportedGeneration = response.headers.get('x-goog-generation');
  const reportedLength = response.headers.get('content-length');
  if ((reportedGeneration !== null && reportedGeneration !== GENERATION) ||
      (reportedLength !== null && reportedLength !== String(ENVELOPE_BYTES))) {
    await response.body.cancel().catch(() => {});
    throw Error('RECOVERY_STORAGE_BINDING_MISMATCH');
  }
  const envelope = Buffer.alloc(ENVELOPE_BYTES);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > ENVELOPE_BYTES - offset) throw Error('RECOVERY_STORAGE_SIZE_MISMATCH');
      envelope.set(value, offset);
      offset += value.byteLength;
    }
    if (offset !== ENVELOPE_BYTES) throw Error('RECOVERY_STORAGE_SIZE_MISMATCH');
    return envelope;
  } catch (e) {
    envelope.fill(0);
    throw e;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Reuse the canonical envelope implementation. The fixture helper accepts an
// expected digest for unit tests; the production entry point pins the original.
export function verifyEnvelope(envelope, key, expectedSha) {
  const media = openVerificationMedia(envelope, key, expectedSha);
  try {
    return { aes256gcm: 'PASS', sha256: 'PASS', mp4Header: 'PASS' };
  } finally { media.fill(0); }
}

export function recoveryReceipt(sourceSha, checks) {
  if (!SHA.test(sourceSha ?? '') || checks?.aes256gcm !== 'PASS' || checks?.sha256 !== 'PASS' || checks?.mp4Header !== 'PASS') throw Error('RECOVERY_RECEIPT_INVALID');
  return { schema: 'CAPITAL_AI_YOUTUBE_RECOVERY_RECEIPT@1', status: 'VERIFIED_MEDIA', repositoryId: 1293009324,
    sourceSha, generation: GENERATION, encryptedBytes: ENVELOPE_BYTES,
    aes256gcm: 'PASS', sha256: 'PASS', mp4Header: 'PASS', youtubeUploads: 0, storageWrites: 0, mediaArtifacts: 0,
    costAdmission: 'OPERATOR_REVIEWED_RECORD' };
}

export async function verifyHistoricalDemo(options) {
  requireCostAdmission(options);
  requireMediaSecrets(options.key, options.expectedSha);
  const envelope = await readHistoricalObject(options);
  try {
    const checks = verifyEnvelope(envelope, options.key, options.expectedSha);
    return recoveryReceipt(options.sourceSha, checks);
  } finally { envelope.fill(0); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const env = process.env;
    if (env.GITHUB_REPOSITORY !== 'SvenKulessa/Capital-AI' || env.GITHUB_REPOSITORY_ID !== '1293009324' ||
        env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
        env.GITHUB_RUN_ATTEMPT !== '1' || env.RECOVERY_OPERATION !== 'verify-youtube-demo') throw Error('RECOVERY_RUNTIME_SCOPE_DENIED');
    const options = { bucket: env.RECOVERY_BUCKET, generation: env.RECOVERY_GENERATION, sourceSha: env.GITHUB_SHA,
      costReceipt: env.RECOVERY_COST_RECEIPT, token: env.DEMO_STORAGE_ACCESS_TOKEN,
      key: env.YOUTUBE_DEMO_MEDIA_KEY, expectedSha: env.YOUTUBE_DEMO_SHA256 };
    if (process.argv.length === 3 && process.argv[2] === '--admission-only') {
      requireCostAdmission(options);
      requireMediaSecrets(options.key, options.expectedSha);
      console.log('YOUTUBE_RECOVERY_ADMISSION_PASS');
    } else if (process.argv.length === 2) {
      console.log(JSON.stringify(await verifyHistoricalDemo(options)));
    } else throw Error('RECOVERY_ARGUMENT_DENIED');
  } catch {
    // Never log provider bodies, secret values, raw errors or media.
    console.error('YOUTUBE_RECOVERY_STOPPED');
    process.exitCode = 1;
  }
}
