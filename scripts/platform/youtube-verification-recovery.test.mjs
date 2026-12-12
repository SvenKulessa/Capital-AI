import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createCipheriv, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sealVerificationMedia } from './youtube-verification-media.mjs';
import { GENERATION, OBJECT, ENVELOPE_BYTES, requireCostAdmission, requireMediaSecrets,
  readHistoricalObject, verifyEnvelope, verifyHistoricalDemo, recoveryReceipt } from './youtube-verification-recovery.mjs';

// Synthetic inputs; no provider credentials, media, real cost receipt or network.
const NOW = 1796925600000;
const KEY = '11'.repeat(32);
const WRONG_KEY = '22'.repeat(32);
const HISTORICAL_SHA = 'c9cef2b66e7a80ed37b124fd3d21b29c4ae3a2bfd9b627b0acc6c910e6a2831f';
const base = { bucket: 'private-test-bucket', generation: GENERATION, sourceSha: 'a'.repeat(40), now: NOW,
  token: 'synthetic-storage-token', key: KEY, expectedSha: HISTORICAL_SHA };
const record = { schema: 'CAPITAL_AI_YOUTUBE_RECOVERY_COST@1', repositoryId: 1293009324,
  sourceSha: base.sourceSha, bucket: base.bucket, object: OBJECT, generation: GENERATION,
  maxBytes: ENVELOPE_BYTES, ciIncrementalEur: 0, storageIncrementalEur: 0, ownerApproved: true,
  evidenceRef: 'SYNTHETIC_TEST_ONLY', observedAtMs: NOW - 1000, expiresAtMs: NOW + 1000 };
const options = (patch = {}, recordPatch = {}) => ({ ...base, costReceipt: JSON.stringify({ ...record, ...recordPatch }), ...patch });
const noRequest = async () => assert.fail('unexpected network request');
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 16]), Buffer.from('ftypisom'), Buffer.alloc(20, 0x31)]);
const digest = b => createHash('sha256').update(b).digest('hex');
const sealed = () => sealVerificationMedia(mp4, KEY, digest(mp4));
const workflow = readFileSync(new URL('../../.github/workflows/google-cloud-admin.yml', import.meta.url), 'utf8');
const jobStart = workflow.indexOf('  youtube-verification-recovery:\n');
assert.ok(jobStart >= 0, 'missing recovery job');
const recoveryJob = workflow.slice(jobStart);
const oldWorkflow = workflow.slice(0, jobStart);
const recoveryModule = readFileSync(new URL('./youtube-verification-recovery.mjs', import.meta.url), 'utf8');

// T01: URL, method, exact generation, length, no redirect, no extra requests.
test('T01 historical object and generation are fixed; wrong generation never sends GET', async () => {
  let calls = 0;
  const data = Buffer.alloc(ENVELOPE_BYTES, 7);
  const result = await readHistoricalObject(options({ fetchImpl: async (url, init) => {
    calls++;
    const u = new URL(url);
    assert.equal(u.origin, 'https://storage.googleapis.com');
    assert.equal(u.pathname, '/storage/v1/b/private-test-bucket/o/youtube-verification%2Fdemo.mp4.enc');
    assert.deepEqual([...u.searchParams], [['alt', 'media'], ['generation', '1794546552721401']]);
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, 'Bearer synthetic-storage-token');
    return new Response(data, { headers: { 'x-goog-generation': GENERATION, 'content-length': String(ENVELOPE_BYTES) } });
  } }));
  assert.equal(calls, 1);
  assert.deepEqual(result, data);
  await assert.rejects(() => readHistoricalObject(options({ generation: '1', fetchImpl: noRequest })), /RECOVERY_SCOPE_INVALID/);
  await assert.rejects(() => readHistoricalObject(options({ fetchImpl: async () => new Response(data, {headers:{'x-goog-generation':'1'}}) })), /BINDING_MISMATCH/);
  for (const n of [0, ENVELOPE_BYTES - 1, ENVELOPE_BYTES + 1]) {
    await assert.rejects(() => readHistoricalObject(options({ fetchImpl: async () => new Response(Buffer.alloc(n)) })), /SIZE_MISMATCH/);
  }
});

test('T02 rejects unbound or malformed bucket before any request', async () => {
  await assert.rejects(() => readHistoricalObject(options({bucket:'different-bucket', fetchImpl:noRequest})), /RECOVERY_COST_HOLD/);
  await assert.rejects(() => readHistoricalObject(options({bucket:'other/b/path', fetchImpl:noRequest})), /RECOVERY_SCOPE_INVALID/);
});

test('T03 no credential or provider denial fails closed, no retry or fallback', async () => {
  await assert.rejects(() => readHistoricalObject(options({token:'',fetchImpl:noRequest})), /STORAGE_AUTH_REQUIRED/);
  for (const status of [403, 404, 429, 500]) {
    let calls=0;
    await assert.rejects(() => readHistoricalObject(options({fetchImpl:async()=>{calls++;return new Response('synthetic private provider detail',{status});}})), /STORAGE_READ_DENIED/);
    assert.equal(calls,1);
  }
});

test('T04 missing key or unbound secret digest stops before fetch', async () => {
  await assert.rejects(() => verifyHistoricalDemo(options({key:'',fetchImpl:noRequest})), /RECOVERY_KEY_UNAVAILABLE/);
  await assert.rejects(() => verifyHistoricalDemo(options({expectedSha:'0'.repeat(64),fetchImpl:noRequest})), /RECOVERY_DIGEST_UNBOUND/);
  assert.doesNotThrow(() => requireMediaSecrets(KEY,HISTORICAL_SHA));
});

test('T05 real AES-GCM opens correct synthetic envelope and rejects wrong key', () => {
  assert.deepEqual(verifyEnvelope(sealed(),KEY,digest(mp4)), {aes256gcm:'PASS',sha256:'PASS',mp4Header:'PASS'});
  assert.throws(() => verifyEnvelope(sealed(),WRONG_KEY,digest(mp4)));
});

test('T06 tampered tag, nonce, magic or ciphertext is rejected', () => {
  const magicBytes=Buffer.byteLength('CAPITAL-AI-YOUTUBE-MEDIA@1\n');
  for (const i of [0,magicBytes,magicBytes+12,magicBytes+12+16]) {
    const bytes=sealed(); bytes[i]^=1;
    assert.throws(() => verifyEnvelope(bytes,KEY,digest(mp4)));
  }
});

test('T07 correct key and envelope but wrong digest fails', () => {
  assert.throws(() => verifyEnvelope(sealed(),KEY,'0'.repeat(64)), /HASH_MISMATCH/);
});

test('T08 authentic envelope with invalid MP4 signature fails', () => {
  const bad=Buffer.from('not an MP4 fixture');
  const magic=Buffer.from('CAPITAL-AI-YOUTUBE-MEDIA@1\n');
  const nonce=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(KEY,'hex'),nonce);
  cipher.setAAD(magic);
  const encrypted=Buffer.concat([cipher.update(bad),cipher.final()]);
  const envelope=Buffer.concat([magic,nonce,cipher.getAuthTag(),encrypted]);
  assert.throws(() => verifyEnvelope(envelope,KEY,digest(bad)), /MP4_REQUIRED/);
});

test('T09 actual recovery job only receives designated media secrets and exact main dispatch', () => {
  assert.ok(oldWorkflow.includes("inputs.operation == 'upload-youtube-demo'"));
  assert.ok(recoveryJob.includes("inputs.operation == 'verify-youtube-demo'"));
  assert.ok(recoveryJob.includes("github.ref == 'refs/heads/main'"));
  assert.ok(recoveryJob.includes("github.repository_id == '1293009324'"));
  assert.ok(recoveryJob.includes("github.event_name == 'workflow_dispatch'"));
  assert.ok(recoveryJob.includes('github.run_attempt == 1'));
  const secrets=[...recoveryJob.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(m=>m[1]);
  assert.deepEqual([...new Set(secrets)].sort(),['YOUTUBE_DEMO_MEDIA_KEY','YOUTUBE_DEMO_SHA256']);
  assert.doesNotMatch(recoveryJob,/YOUTUBE_OAUTH_|actions:\s*write|contents:\s*write/);
  assert.match(recoveryJob,/environment: youtube-verification/);
});

test('T10 no uploader, write scopes, uploads or legacy fallback in recovery job', () => {
  assert.match(recoveryJob,/access_token_scopes: https:\/\/www\.googleapis\.com\/auth\/devstorage\.read_only/);
  assert.match(recoveryJob,/service_account: capital-ai-youtube-demo@aifinancial-500208\.iam\.gserviceaccount\.com/);
  assert.doesNotMatch(recoveryJob,/youtube-verification-upload\.mjs|upload-artifact|storage cp|secrets\.YOUTUBE_OAUTH|iam\.set|claim_name/);
  assert.doesNotMatch(recoveryModule,/youtube\.googleapis|youtube\/v3|writeFile|createWriteStream|method:\s*['"](?:POST|PUT|PATCH|DELETE)/);
  assert.ok(oldWorkflow.includes('demo-key-rotation-01.mp4.enc'));
});

test('T11 receipt allowlist and real CLI failure output contain no key, digest or provider body', () => {
  const receipt=recoveryReceipt(base.sourceSha,{aes256gcm:'PASS',sha256:'PASS',mp4Header:'PASS'});
  assert.deepEqual(Object.keys(receipt).sort(), ['schema','status','repositoryId','sourceSha','generation','encryptedBytes','aes256gcm','sha256','mp4Header','youtubeUploads','storageWrites','mediaArtifacts','costAdmission'].sort());
  assert.equal(receipt.status,'VERIFIED_MEDIA');
  assert.equal(receipt.youtubeUploads,0); assert.equal(receipt.storageWrites,0); assert.equal(receipt.mediaArtifacts,0);
  assert.doesNotMatch(JSON.stringify(receipt), new RegExp(KEY+'|'+HISTORICAL_SHA+'|synthetic-storage-token|private-test-bucket'));
  const file=fileURLToPath(new URL('./youtube-verification-recovery.mjs',import.meta.url));
  const run=spawnSync(process.execPath,[file,'--admission-only'],{encoding:'utf8',env:{
    GITHUB_REPOSITORY:'SvenKulessa/Capital-AI',GITHUB_REPOSITORY_ID:'1293009324',GITHUB_REF:'refs/heads/main',
    GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',RECOVERY_OPERATION:'verify-youtube-demo',
    RECOVERY_BUCKET:base.bucket,RECOVERY_GENERATION:GENERATION,GITHUB_SHA:base.sourceSha,
    YOUTUBE_DEMO_MEDIA_KEY:KEY,YOUTUBE_DEMO_SHA256:HISTORICAL_SHA,RECOVERY_COST_RECEIPT:'synthetic-secret-provider-detail'
  }});
  assert.equal(run.status,1); assert.equal(run.stdout,''); assert.equal(run.stderr,'YOUTUBE_RECOVERY_STOPPED\n');
});

test('T12 missing, stale, future, mismatched and positive-cost receipts stop before request/federation', async () => {
  assert.doesNotThrow(() => requireCostAdmission(options()));
  const cases=[{costReceipt:undefined},{costReceipt:'{}'}, {costReceipt:JSON.stringify(null)}];
  for(const p of cases) await assert.rejects(() => readHistoricalObject(options({...p,fetchImpl:noRequest})),/RECOVERY_COST_HOLD/);
  for(const p of [{ciIncrementalEur:0.01},{storageIncrementalEur:0.01},{ownerApproved:false},{sourceSha:'b'.repeat(40)},
      {repositoryId:1},{generation:'1'},{maxBytes:1},{object:'other'},{evidenceRef:''},{expiresAtMs:NOW},
      {observedAtMs:NOW+1},{expiresAtMs:NOW+16*60*1000}]) {
    await assert.rejects(() => readHistoricalObject(options({fetchImpl:noRequest},p)),/RECOVERY_COST_HOLD/);
  }
  assert.ok(recoveryJob.indexOf('--admission-only') < recoveryJob.indexOf('id: storage_auth'));
  assert.match(recoveryJob,/RECOVERY_COST_RECEIPT: \$\{\{ vars\.YOUTUBE_RECOVERY_COST_RECEIPT \}\}/);
});
