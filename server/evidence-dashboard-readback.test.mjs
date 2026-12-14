import test from 'node:test';
import assert from 'node:assert/strict';
import { createEvidenceDashboardReadback, readPrivateBaSnapshot } from './evidence-dashboard-readback.mjs';
import { mkdtemp, chmod, writeFile, link, symlink, unlink, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGoogleAnalyticsReadback } from './google-analytics-readback.mjs';

const sha = 'a'.repeat(40);
const other = 'b'.repeat(40);
const origin = 'https://capital-ai.online';
const healthUrl = 'https://capital-ai-uvsl.onrender.com/healthz';
const env = { GITHUB_TOKEN: 'github-private-fixture', RENDER_API_KEY: 'render-private-fixture' };
const serviceId = 'srv-dau1rp893c1s73cdhm1g';
const ownerId = 'tea-d90o4rj7uimc739i86ug';
const ts7Path = 'docs/security/evidence/dependency-decisions/typescript-7.0.2.json';
const ts7Evidence = {
  schema: 'CAPITAL_AI_SH_SUPPLY_CHAIN_DEPENDENCY_RECOVERY@1',
  dependency: { name: 'typescript', currentVersion: '6.0.3', candidateVersion: '7.0.2' },
  decision: { state: 'BLOCKED', classification: 'BINARY_AFFECTED',
    reasonCode: 'NATIVE_BUILD_TOOL_BINARY_VULNERABILITY',
    evaluatedAt: '2026-11-19T06:10:46.574Z', reviewOnOrAfter: '2026-12-03' },
  fingerprint: { nativeArtifact: { binarySha256: 'sha256:' + 'f'.repeat(64) } },
};
function ts7Fixture(record = ts7Evidence) {
  return { type: 'file', path: ts7Path, encoding: 'base64', sha: 'c'.repeat(40),
    content: Buffer.from(JSON.stringify(record)).toString('base64') };
}
function fixture(url) {
  const s = String(url);
  if (s === healthUrl) return { status: 'ok', runtimeIdentity: { sourceSha: sha, evidence: 'RENDER_DEPLOYMENT_ENVIRONMENT' } };
  if (s.endsWith('/commits/main')) return { sha };
  if (s.includes('/issues?')) return []; // E03: complete empty issue fixture.
  if (s.includes('/pulls?')) return [{ number: 7, state: 'open', title: '[CAPITAL-AI-PLATFORM] Evidence', draft: false, head: { sha }, updated_at: '2026-11-19T03:30:00Z' }];
  if (s.includes('/contents/' + ts7Path + '?ref=' + sha)) return ts7Fixture();
  if (s.includes('/check-runs?')) return { total_count: 2, check_runs: [
    { name: 'Docker Security Gate', head_sha: sha, status: 'completed', conclusion: 'success' },
    { name: 'Domain Governance', head_sha: sha, status: 'completed', conclusion: 'success' },
  ] };
  if (s.endsWith(`/services/${serviceId}`)) return { id: serviceId, ownerId };
  if (s.endsWith('/deploys?limit=5')) return [{ deploy: { id: 'dep-test', status: 'live', commit: { id: sha }, finishedAt: '2026-11-19T03:30:00Z' } }];
  throw Error('unexpected path');
}
function setup({ allowed = true, role = true, ga4Broken = false, ga4FailureCode = null, invalidRealtime = false, vars = env, provider = fixture, now = () => 1800000000000, authGate = null, readBaSnapshot } = {}) {
  const calls = [];
  let ga4Calls = 0;
  const ga4Readback = {
    authorized: authGate ?? (async () => allowed && role),
    load: async () => {
      ga4Calls++;
      if (ga4Broken) throw Error('confidential_ga4_password');
      if (ga4FailureCode) throw Error(ga4FailureCode);
      return { status: 'PROVIDER_READ_VERIFIED', property: { resourceName: 'properties/123456789' }, realtime: { events: [
        { eventName: 'page_view', eventCount: invalidRealtime ? 'INVALID' : 2 },
        { eventName: 'private-user-id', eventCount: 1 },
      ] }, sevenDay: { events: [
        { eventName: 'page_view', eventCount: 13 },
        { eventName: 'purchase', eventCount: 0 },
        { eventName: 'user@example.test', eventCount: 10 },
      ] } };
    },
  };
  const adapter = createEvidenceDashboardReadback({
    env: vars, ga4Readback, now, readBaSnapshot,
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options });
      const payload = await provider(url, options);
      if (payload instanceof Response) return payload;
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  async function request(method = 'GET', path = '/api/profile/evidence-dashboard-readback') {
    const headers = {};
    const res = { setHeader: (name, value) => { headers[name.toLowerCase()] = value; } };
    let output;
    const handled = await adapter.handle({ method }, res, new URL(path, origin), (_, status, body) => { output = { status, body }; });
    return { handled, headers, ...output };
  }
  return { request, calls, ga4Calls: () => ga4Calls };
}

test('rejects unauthorized identities before any provider data is read', async () => {
  for (const values of [{ allowed: false }, { role: false }]) {
    const h = setup(values);
    const response = await h.request();
    assert.equal(response.status, 404);
    assert.equal(response.body.error, 'not_found');
    assert.equal(h.calls.length, 0);
    assert.equal(h.ga4Calls(), 0);
  }
});

test('allows only GET without query parameters and sets private no-store response headers', async () => {
  const h = setup();
  assert.equal((await h.request('POST')).status, 405);
  assert.equal((await h.request('GET', '/api/profile/evidence-dashboard-readback?repo=other')).status, 400);
  assert.equal(h.calls.length, 0);
  assert.equal((await h.request('GET', '/some-other-route')).handled, false);
  const result = await h.request();
  assert.equal(result.status, 200);
  assert.equal(result.headers['cache-control'], 'private, no-store, max-age=0');
  assert.equal(result.headers.vary, 'Cookie');
  assert.equal(result.body.private, true);
  assert.equal(result.body.syntheticDataUsed, false);
});

test('binds provider URLs, identity and properties; produces only verified projections', async () => {
  const h = setup();
  const { body } = await h.request();
  assert.equal(h.calls.length, 8);
  assert.ok(h.calls.every(c => c.options.method === 'GET' && c.options.redirect === 'error' && c.options.cache === 'no-store'));
  assert.ok(h.calls.every(c => c.url === healthUrl || c.url.startsWith('https://api.github.com/repos/SvenKulessa/Capital-AI/') || c.url.startsWith(`https://api.render.com/v1/services/${serviceId}`)));
  assert.equal(body.comparison.runtimeSha.sourceSha, sha);
  assert.deepEqual(h.calls.find(c => c.url === healthUrl).options.headers, { Accept: 'application/json' });
  assert.equal(body.github.mainSha, sha);
  assert.equal(body.github.openPrCount, 1);
  assert.equal(body.github.pullRequests[0].headSha, sha);
  assert.equal(body.github.ci.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.github.ci.runs.length, 2);
  assert.equal(body.render.sourceCommitSha, sha);
  assert.equal(body.comparison.mainVsDeploy, 'MATCH_PROVIDER_CLAIMS_ONLY');
  assert.equal(body.ga4.events.length, 2);
  assert.equal(body.ga4.period, 'LAST_7_CALENDAR_DAYS_INCLUDING_TODAY');
  assert.equal(body.ga4.realtimeStatus, 'VERIFIED_PROVIDER_READ');
  assert.deepEqual(body.ga4.realtimeEvents, [{ eventName: 'page_view', eventCount: 2 }]);
  assert.equal(body.ga4.revenue, null);
  assert.equal(body.ga4.revenueStatus, 'NOT_PROVEN_NOT_QUERIED');
  assert.equal(body.baseline.status, 'HISTORICAL_REFERENCE_ONLY');
  assert.equal(body.baseline.valuesImported, false);
  assert.doesNotMatch(JSON.stringify(body), /fixture|user@example.test|github-private|render-private|6998|3525|private-user-id/);
});

test('failed, malformed and oversized health reads leave independent provider evidence intact', async () => {
  for (const invalid of [
    new Response('unavailable', { status: 503 }),
    { status: 'ok', runtimeIdentity: { sourceSha: sha, evidence: 'NOT_PROVEN' } },
    { status: 'ok', runtimeIdentity: { sourceSha: [sha], evidence: 'RENDER_DEPLOYMENT_ENVIRONMENT' } },
    { ...fixture(healthUrl), extra: 'x'.repeat(8192) },
  ]) {
    const h = setup({ provider: url => String(url) === healthUrl ? invalid : fixture(url) });
    const { body } = await h.request();
    assert.equal(body.comparison.runtimeSha, undefined);
    assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
    assert.equal(body.ga4.status, 'VERIFIED_PROVIDER_READ');
  }
});

test('projects only sha-pinned BLOCKED TypeScript evidence; no live scan assertion', async () => {
  const h = setup();
  const { body } = await h.request();
  const t = body.github.typescript;
  assert.equal(t.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(t.state, 'BLOCKED');
  assert.equal(t.classification, 'BINARY_AFFECTED');
  assert.equal(t.currentVersion, '6.0.3');
  assert.equal(t.candidateVersion, '7.0.2');
  assert.equal(t.reviewOnOrAfter, '2026-12-03');
  assert.equal(t.binarySha256, 'sha256:' + 'f'.repeat(64));
  assert.equal(t.evidenceScope, 'REPOSITORY_DECISION_HISTORICAL_SCAN_NOT_LIVE_BINARY_VERIFICATION');
  assert.equal(t.evidenceUrl, 'https://github.com/SvenKulessa/Capital-AI/blob/' + sha + '/' + ts7Path);
  assert.ok(h.calls.some(c => c.url.endsWith('/contents/' + ts7Path + '?ref=' + sha)));
});

test('TypeScript evidence fails closed on missing, manipulated or cross-path provider data', async () => {
  const cases = [
    () => new Response('missing', { status: 404 }),
    () => ts7Fixture({ ...ts7Evidence, decision: { ...ts7Evidence.decision, state: 'APPROVED' } }),
    () => ts7Fixture({ ...ts7Evidence, dependency: { ...ts7Evidence.dependency, currentVersion: ['6.0.3'] } }),
    () => ts7Fixture({ ...ts7Evidence, fingerprint: { nativeArtifact: { binarySha256: [ts7Evidence.fingerprint.nativeArtifact.binarySha256] } } }),
    () => ts7Fixture({ ...ts7Evidence, decision: { ...ts7Evidence.decision, reviewOnOrAfter: '2026-02-31' } }),
    () => ts7Fixture({ ...ts7Evidence, fingerprint: { nativeArtifact: { binarySha256: 'not-a-digest' } } }),
    () => ({ ...ts7Fixture(), path: 'docs/security/evidence/foreign.json' }),
    () => ({ ...ts7Fixture(), encoding: 'utf-8' }),
    () => ({ ...ts7Fixture(), content: '*invalid*' }),
    () => ({ ...ts7Fixture(), content: 'a'.repeat(100000) }),
  ];
  for (const make of cases) {
    const h = setup({ provider: url => String(url).includes('/contents/' + ts7Path) ? make() : fixture(url) });
    const { body } = await h.request();
    assert.deepEqual(body.github.typescript, { status: 'NOT_PROVEN', reason: 'TS7_EVIDENCE_UNAVAILABLE' });
    assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
    assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
    assert.equal(body.github.ci.status, 'VERIFIED_PROVIDER_READ');
  }
});

test('uses five-minute cache and deduplicates concurrent reads', async () => {
  let time = 1800000000000;
  const h = setup({ now: () => time });
  await Promise.all([h.request(), h.request()]);
  assert.equal(h.calls.length, 8);
  time += 299_999;
  await h.request();
  assert.equal(h.calls.length, 8);
  time += 2;
  await h.request();
  assert.equal(h.calls.length, 16);
});

test('does not let missing Render credential erase independently verified GitHub/GA4 evidence', async () => {
  const h = setup({ vars: { GITHUB_TOKEN: 'fixture' } });
  const { body } = await h.request();
  assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.ga4.status, 'VERIFIED_PROVIDER_READ');
  assert.deepEqual(body.render, { status: 'NOT_PROVEN', reason: 'RENDER_CREDENTIAL_NOT_CONFIGURED' });
  assert.equal(body.comparison.mainVsDeploy, 'NOT_PROVEN');
  assert.equal(h.calls.length, 6);
});

test('rejects wrong Render workspace and keeps raw errors/secrets private', async () => {
  const h = setup({ provider: (url) => String(url).includes(`/services/${serviceId}`) && !String(url).includes('deploys') ? { id: serviceId, ownerId: 'tea-incorrect' } : fixture(url) });
  const { body } = await h.request();
  assert.equal(body.render.status, 'NOT_PROVEN');
  assert.equal(body.render.reason, 'PROVIDER_READ_FAILED');
  assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
});

test('rejects unknown GitHub SHA, truncated PR listing, GA4 failure and incomplete history', async () => {
  const invalid = setup({ provider: url => String(url).endsWith('/commits/main') ? { sha: 'not-sha' } : fixture(url), ga4Broken: true });
  const { body } = await invalid.request();
  assert.equal(body.github.status, 'NOT_PROVEN');
  assert.equal(body.ga4.status, 'NOT_PROVEN');
  assert.equal(body.ga4.reason, 'GA4_READBACK_FAILED');
  const truncated = setup({ provider: url => String(url).includes('/pulls?') ? Array.from({ length: 100 }, (_, i) => ({ number: i + 1, state: 'open' })) : fixture(url) });
  const res = await truncated.request();
  assert.equal(res.body.github.openPrCount, null);
  assert.equal(res.body.github.openPrCountStatus, 'NOT_PROVEN_TRUNCATED');
});

test('accepts a realistic GitHub PR payload and projects only dashboard fields', async () => {
  const unusedBody = 'unused body '.repeat(20000);
  const h = setup({ provider: url => String(url).includes('/pulls?')
    ? [{ ...fixture(url)[0], body: unusedBody }] : fixture(url) });
  const { body } = await h.request();
  assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.github.openPrCount, 1);
  assert.equal(body.github.pullRequests[0].number, 7);
  assert.equal(body.github.pullRequests[0].body, undefined);
});

test('bounds the larger GitHub PR response independently of other evidence', async () => {
  const h = setup({ provider: url => String(url).includes('/pulls?')
    ? [{ ...fixture(url)[0], body: 'x'.repeat(4 * 1024 * 1024) }] : fixture(url) });
  const { body } = await h.request();
  assert.equal(body.github.status, 'NOT_PROVEN');
  assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.ga4.status, 'VERIFIED_PROVIDER_READ');
});

test('rejects large responses even when content-length is missing', async () => {
  const h = setup({ provider: url => String(url).endsWith('/commits/main')
    ? new Response(JSON.stringify({ sha, huge: 'x'.repeat(150000) }), { status: 200 }) : fixture(url) });
  const { body } = await h.request();
  assert.equal(body.github.status, 'NOT_PROVEN');
  assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
});

test('classifies different main and deploy claims as drift, never as independently attested identity', async () => {
  const h = setup({ provider: url => String(url).includes('/deploys?')
    ? [{ deploy: { id: 'dep-test', status: 'live', commit: { id: other } } }] : fixture(url) });
  const { body } = await h.request();
  assert.equal(body.comparison.mainVsDeploy, 'DRIFT_PROVIDER_CLAIMS');
  assert.equal(body.comparison.runtimeBuildIdentity, 'NOT_PROVEN_INDEPENDENT_READBACK');
});

test('missing check-run access cannot invent passing security gates', async () => {
  const h = setup({ provider: url => String(url).includes('/check-runs?') ?
    new Response('not authorized', { status: 403 }) : fixture(url) });
  const { body } = await h.request();
  assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.github.ci.status, 'NOT_PROVEN');
  assert.deepEqual(body.github.ci.runs, []);
});

test('cross-commit check-runs never count as verified CI', async () => {
  const h = setup({ provider: url => String(url).includes('/check-runs?') ? {
    total_count: 1, check_runs: [{ name: 'Docker Security Gate', head_sha: other, status: 'completed', conclusion: 'success' }],
  } : fixture(url) });
  const { body } = await h.request();
  assert.equal(body.github.ci.status, 'NOT_PROVEN');
  assert.equal(body.github.ci.reason, 'NO_MATCHING_MAIN_CHECK_RUNS');
});

test('bounded PR and deployment projections exclude credentials and user data', async () => {
  const h = setup();
  const { body } = await h.request();
  assert.equal(body.github.pullRequests.length, 1);
  assert.equal(body.render.deployments.length, 1);
  assert.equal(body.render.deployments[0].finishedAt, '2026-11-19T03:30:00.000Z');
  assert.doesNotMatch(JSON.stringify(body), /github-private-fixture|render-private-fixture|owner@example.test/);
});

test('rejects malformed realtime counts without inventing GA4 events or breaking other providers', async () => {
  const h = setup({ invalidRealtime: true });
  const { body } = await h.request();
  assert.equal(body.ga4.status, 'NOT_PROVEN');
  assert.equal(body.ga4.reason, 'GA4_PROVIDER_RESPONSE_INVALID');
  assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
  assert.doesNotMatch(JSON.stringify(body), /private-user-id/);
});

test('owner-only GA4 diagnostics identify known boundary failures without exposing raw errors', async () => {
  const allowed = [
    ['GA4_PROPERTY_NUMBER_NOT_CONFIGURED', 'GA4_PROPERTY_NUMBER_NOT_CONFIGURED'],
    ['GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED', 'GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED'],
    ['GA4_MCP_PROJECT_MISMATCH', 'GA4_MCP_PROJECT_MISMATCH'],
    ['GA4_MCP_PROCESS_START_FAILED', 'GA4_MCP_PROCESS_START_FAILED'],
    ['GA4_MCP_TIMEOUT_tools/call', 'GA4_MCP_REQUEST_TIMEOUT'],
    ['GA4_PROPERTY_NOT_ACCESSIBLE', 'GA4_PROPERTY_NOT_ACCESSIBLE'],
    ['GA4_PROPERTY_DETAILS_NOT_BOUND', 'GA4_PROPERTY_DETAILS_NOT_BOUND'],
    ['GA4_READBACK_TIMEOUT', 'GA4_READBACK_TIMEOUT'],
    ['GA4_EVENT_COUNT_INVALID', 'GA4_PROVIDER_RESPONSE_INVALID'],
  ];
  for (const [input, expected] of allowed) {
    const h = setup({ ga4FailureCode: input });
    const { body } = await h.request();
    assert.deepEqual(body.ga4, { status: 'NOT_PROVEN', reason: expected });
    assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
    assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
    assert.equal((await setup({ allowed: false, ga4FailureCode: input }).request()).status, 404);
  }
  const secret = 'GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED token=confidential-live-token';
  const { body } = await setup({ ga4FailureCode: secret }).request();
  assert.deepEqual(body.ga4, { status: 'NOT_PROVEN', reason: 'GA4_READBACK_FAILED' });
  assert.doesNotMatch(JSON.stringify(body), /confidential-live-token|SERVICE_ACCOUNT_NOT_CONFIGURED/);
});

test('AcodeX P1-v2 is archived owner-only evidence, never a live device probe', async () => {
  const h = setup();
  const denied = setup({ allowed: false });
  assert.equal((await denied.request()).status, 404);
  assert.equal(denied.calls.length, 0);
  const { body } = await h.request();
  const archive = body.acodex;
  assert.equal(archive.classification, 'HISTORICAL_REFERENCE_ONLY');
  assert.equal(archive.provenance, 'OWNER_TERMINAL_OUTPUT_AND_DRIVE_SHA256_READBACK');
  assert.equal(archive.archiveStatus, 'VERIFIED');
  assert.equal(archive.currentDeviceStatus, 'NOT_PROVEN');
  assert.equal(archive.baselineUtc, '2026-11-18T23:11:25Z');
  assert.equal(archive.expectedStartUtc, '2026-11-19T00:41:03Z');
  assert.equal(archive.latestSuccessUtc, '2026-11-19T00:41:28Z');
  assert.equal(archive.checkedUtc, '2026-11-19T00:43:05Z');
  for (const code of ['healthExit', 'outerExit', 'guardAuditExit', 'newOAuthFailures', 'newPullFailures'])
    assert.equal(archive[code], 0);
  assert.equal(archive.lockClear, true);
  assert.equal(archive.evidence.v11.sha256, '89b2215cf85420928c70271dffa38ee4ad51ccd07d1832b4bb35192e28c892a3');
  assert.equal(archive.evidence.v1.sha256, '991b97eef4f31a69ece605347d9b6aeebc8405f0fcd30ee7e96d03869c5e5afd');
  assert.equal(archive.evidence.standard.sha256, 'be03a2c479eddc1a40d4bad133e34b41e20039aa27ee5a776b05a24571d9eb17');
  assert.equal(h.calls.length, 8);
  assert.ok(h.calls.every(c => {
    const url = new URL(c.url);
    return c.url === healthUrl || (url.protocol === 'https:' && new Set(['api.github.com', 'api.render.com']).has(url.hostname));
  }));
  assert.doesNotMatch(JSON.stringify(body), /github-private-fixture|render-private-fixture|password|secret_value/i);
});

test('owner evidence reports an allowlisted GA4 property failure without leaking source data', async () => {
  const h = setup({ ga4FailureCode: 'GA4_PROPERTY_NOT_ACCESSIBLE' });
  const { body } = await h.request();
  assert.deepEqual(body.ga4, { status: 'NOT_PROVEN', reason: 'GA4_PROPERTY_NOT_ACCESSIBLE' });
  assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
  assert.doesNotMatch(JSON.stringify(body), /service.account|private.key|owner@example.test/);
});

test('unknown GA4 error strings remain opaque in owner evidence', async () => {
  const h = setup({ ga4FailureCode: 'private_key=DO_NOT_EXPOSE' });
  const { body } = await h.request();
  assert.deepEqual(body.ga4, { status: 'NOT_PROVEN', reason: 'GA4_READBACK_FAILED' });
  assert.doesNotMatch(JSON.stringify(body), /DO_NOT_EXPOSE/);
});

test('AcodeX recovery is a separate owner snapshot, not a live probe', async () => {
  const {body} = await setup().request();
  const r = body.acodex.recovery;
  assert.deepEqual(r, {"classification":"OWNER_TERMINAL_RECOVERY_SNAPSHOT","provenance":"OWNER_TERMINAL_OUTPUT","status":"VERIFIED","historicalIncidentStatus":"BLOCKED_OBSERVED","currentDeviceStatus":"NOT_PROVEN","baselineUtc":"2026-11-25T17:03:15Z","expectedStartUtc":"2026-11-25T17:08:56Z","latestSuccessUtc":"2026-11-25T17:09:01Z","checkedUtc":"2026-11-25T17:10:23Z","healthExit":0,"outerExit":0,"guardAuditExit":0,"acopyCommandExit":0,"lockClear":true,"newOAuthFailures":0,"newPullFailures":0,"postBaselineSuccessCount":1,"pullShaMatch":true,"guardShaMatch":true,"filtersPresent":true,"bridgeAckStatus":"NOT_PROVEN"});
  assert.equal(body.acodex.evidenceVersion, '1.1.0');
  assert.equal(body.acodex.currentDeviceStatus, 'NOT_PROVEN');
  const denied = await setup({allowed:false}).request();
  assert.equal(denied.status,404);
  assert.equal(denied.body.acodex,undefined);
});

// E03 integration regressions: all provider responses are isolated fixtures.
const issueFixture = (number, extra = {}) => ({
  number, state: 'open', created_at: '2026-11-19T03:30:00Z',
  updated_at: '2026-11-19T03:30:00Z', closed_at: null, ...extra,
});
const issuePage = url => new URL(String(url)).pathname.endsWith('/issues')
  ? Number(new URL(String(url)).searchParams.get('page')) : null;
const issueCalls = h => h.calls.filter(c => issuePage(c.url) !== null);

function assertIndependentProviders(body) {
  assert.equal(body.github.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.render.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(body.ga4.status, 'VERIFIED_PROVIDER_READ');
}

test('E03: actual existing owner IAM gate rejects unauthenticated, foreign, unverified and non-owner sessions before provider reads', async () => {
  const ownerId = '12345678-1234-4234-8234-123456789abc';
  const ownerEmail = 'owner@example.test';
  const owner = { userId: ownerId, email: ownerEmail, emailVerified: true };
  let actor = null;
  let role = true;
  let iamChecks = 0;
  const originalGate = createGoogleAnalyticsReadback({
    env: { CAPITAL_AI_RENDER_OWNER_USER_ID: ownerId, CAPITAL_AI_RENDER_OWNER_EMAIL: ownerEmail },
    auth: {
      verify: async () => actor,
      authorizeIamRole: async (_req, _res, wanted) => { iamChecks++; assert.equal(wanted, 'owner'); return role; },
    },
    client: {}, // No GA4 MCP process or provider call is possible from this gate fixture.
  });
  const h = setup({ authGate: originalGate.authorized });
  for (const invalid of [null, { ...owner, userId: 'foreign-user' }, { ...owner, emailVerified: false }, { ...owner, email: 'foreign@example.test' }]) {
    actor = invalid;
    assert.equal((await h.request()).status, 404);
  }
  assert.equal(iamChecks, 0);
  actor = owner;
  for (const invalidRole of [false, 1, 'owner', null]) {
    role = invalidRole;
    assert.equal((await h.request()).status, 404);
  }
  assert.equal(h.calls.length, 0);
  assert.equal(h.ga4Calls(), 0);
  role = true;
  assert.equal((await h.request()).body.issueIntelligence.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(issueCalls(h).length, 1);
  // Revocation also applies to an existing cached owner result.
  role = false;
  const denied = await h.request();
  assert.equal(denied.status, 404);
  assert.equal(denied.body.issueIntelligence, undefined);
  assert.equal(h.calls.length, 8);
  assert.equal(h.ga4Calls(), 1);
});

test('E03: route rejects truthy non-boolean authorization and invalid methods or query before issue read', async () => {
  const h = setup({ authGate: async () => 1 });
  assert.equal((await h.request()).status, 404);
  assert.equal(h.calls.length, 0);
  const owner = setup();
  assert.equal((await owner.request('POST')).status, 405);
  assert.equal((await owner.request('GET', '/api/profile/evidence-dashboard-readback?state=all')).status, 400);
  assert.equal(owner.calls.length, 0);
});

test('E03: fixture matching observed combined volume completes 12 pages, excludes PRs and projects only allowed fields', async () => {
  const rows = [
    ...Array.from({ length: 1089 }, (_, i) => ({ number: i + 1, pull_request: {} })),
    ...Array.from({ length: 36 }, (_, i) => issueFixture(i + 1090, i < 6
      ? { state: 'closed', closed_at: '2026-11-19T03:30:00Z', body: 'private-test-body' }
      : { body: 'private-test-body', title: 'private-test-title', user: { email: 'private-test-email' }, labels: [{ name: 'private-test-label' }] })),
  ];
  const h = setup({ provider: url => issuePage(url) === null ? fixture(url) : rows.slice((issuePage(url) - 1) * 100, issuePage(url) * 100) });
  const response = await h.request();
  const result = response.body.issueIntelligence;
  assertIndependentProviders(response.body);
  assert.equal(result.status, 'VERIFIED_PROVIDER_READ');
  assert.equal(result.issues.length, 36);
  assert.equal(result.kpis.openBacklog, 30);
  assert.equal(result.kpis.closedIssues, 6);
  assert.equal(result.kpis.verifiedDone, null);
  assert.equal(result.kpis.cycleTime, null);
  assert.equal(result.kpis.blockedTime, null);
  assert.equal(result.coverage, 'BOUNDED_COMPLETE_PAGINATION_NOT_ATOMIC_SNAPSHOT');
  assert.deepEqual(issueCalls(h).map(c => issuePage(c.url)), Array.from({ length: 12 }, (_, i) => i + 1));
  const signals = new Set(h.calls.map(c => c.options.signal));
  assert.equal(signals.size, 1);
  for (const c of issueCalls(h)) {
    const u = new URL(c.url);
    assert.equal(u.origin, 'https://api.github.com');
    assert.equal(u.pathname, '/repos/SvenKulessa/Capital-AI/issues');
    assert.equal(u.searchParams.get('state'), 'all');
    assert.equal(u.searchParams.get('per_page'), '100');
    assert.equal(c.options.method, 'GET');
    assert.equal(c.options.redirect, 'error');
    assert.equal(c.options.cache, 'no-store');
    assert.equal(c.options.headers.Authorization, 'Bearer github-private-fixture');
  }
  assert.deepEqual(Object.keys(result.issues[0]).sort(), ['closedAt','createdAt','number','state','updatedAt']);
  assert.doesNotMatch(JSON.stringify(result), /private-test-|github-private-fixture|render-private-fixture/);
  assert.equal(response.headers['cache-control'], 'private, no-store, max-age=0');
  assert.equal(response.headers.vary, 'Cookie');
});

test('E03: sixteen full pages fail closed without partial counts or further requests', async () => {
  const h = setup({ provider: url => issuePage(url) === null ? fixture(url)
    : Array.from({ length: 100 }, (_, i) => issueFixture((issuePage(url) - 1) * 100 + i + 1)) });
  const { body } = await h.request();
  assertIndependentProviders(body);
  assert.deepEqual(body.issueIntelligence, { status: 'NOT_PROVEN', reason: 'PAGINATION_LIMIT', issues: [], kpis: null });
  assert.equal(issueCalls(h).length, 16);
});

test('E03: identical duplicates across pages count once; conflicting duplicates invalidate the entire projection', async () => {
  for (const conflicting of [false, true]) {
    const h = setup({ provider: url => issuePage(url) === null ? fixture(url) : issuePage(url) === 1
      ? Array.from({ length: 100 }, (_, i) => issueFixture(i + 1))
      : [issueFixture(100, conflicting ? { updated_at: '2026-11-20T03:30:00Z' } : {}), issueFixture(101)] });
    const { body } = await h.request();
    assertIndependentProviders(body);
    assert.equal(issueCalls(h).length, 2);
    if (conflicting) assert.deepEqual(body.issueIntelligence, { status: 'NOT_PROVEN', reason: 'CONFLICTING_DUPLICATE', issues: [], kpis: null });
    else assert.equal(body.issueIntelligence.kpis.openBacklog, 101);
  }
});

test('E03: second-page failure is isolated, not partial success; error cache expires at thirty seconds and recovers', async () => {
  let time = 1800000000000;
  let fail = true;
  const h = setup({ now: () => time, provider: url => {
    if (issuePage(url) === null) return fixture(url);
    if (issuePage(url) === 1) return Array.from({ length: 100 }, (_, i) => issueFixture(i + 1));
    if (fail) throw Error('private-test-provider-failure');
    return [issueFixture(101)];
  } });
  const [a, b] = await Promise.all([h.request(), h.request()]);
  assertIndependentProviders(a.body);
  assert.deepEqual(a.body.issueIntelligence, { status: 'NOT_PROVEN', reason: 'PROVIDER_READ_FAILED', issues: [], kpis: null });
  assert.deepEqual(b.body.issueIntelligence, a.body.issueIntelligence);
  assert.equal(issueCalls(h).length, 2);
  assert.doesNotMatch(JSON.stringify(a.body), /private-test-provider-failure/);
  time += 29_999;
  assert.equal((await h.request()).body.issueIntelligence.status, 'NOT_PROVEN');
  assert.equal(issueCalls(h).length, 2);
  fail = false;
  time += 1;
  const recovered = await h.request();
  assert.equal(recovered.body.issueIntelligence.kpis.openBacklog, 101);
  assert.equal(issueCalls(h).length, 4);
  time += 299_999;
  assert.equal((await h.request()).body.issueIntelligence.kpis.openBacklog, 101);
  assert.equal(issueCalls(h).length, 4);
  time += 1;
  assert.equal((await h.request()).body.issueIntelligence.kpis.openBacklog, 101);
  assert.equal(issueCalls(h).length, 6);
});

test('E03: malformed, moving and oversized issue pages never erase other providers', async () => {
  const cases = [
    [{ ...issueFixture(1), updated_at: 'not-a-date' }],
    [issueFixture(1, { updated_at: '2099-01-01T00:00:00Z' })],
    new Response('x', { status: 200, headers: { 'content-length': String(4 * 1024 * 1024 + 1) } }),
    [issueFixture(1, { body: 'x'.repeat(4 * 1024 * 1024) })],
    new Response('private-test-raw-body', { status: 403 }),
    { unexpected: 'private-test-invalid-payload' },
  ];
  for (const invalid of cases) {
    const h = setup({ provider: url => issuePage(url) === null ? fixture(url) : invalid });
    const { body } = await h.request();
    assertIndependentProviders(body);
    assert.equal(body.issueIntelligence.status, 'NOT_PROVEN');
    assert.equal(body.issueIntelligence.kpis, null);
    assert.deepEqual(body.issueIntelligence.issues, []);
    assert.doesNotMatch(JSON.stringify(body), /private-test-raw-body|private-test-invalid-payload/);
  }
});

test('E03: issue result survives independent GitHub PR, Render or GA4 failure', async () => {
  for (const options of [
    { ga4Broken: true },
    { provider: url => String(url).includes('/pulls?') ? new Response('denied', { status: 403 }) : fixture(url) },
    { vars: { GITHUB_TOKEN: 'fixture' } },
  ]) {
    const fallback = options.provider ?? fixture;
    const h = setup({ ...options, provider: url => issuePage(url) === null ? fallback(url) : [issueFixture(4)] });
    const { body } = await h.request();
    assert.equal(body.issueIntelligence.status, 'VERIFIED_PROVIDER_READ');
    assert.equal(body.issueIntelligence.kpis.openBacklog, 1);
    assert.ok([body.github, body.render, body.ga4].some(p => p.status === 'NOT_PROVEN'));
  }
});

test('E03: wall-clock rollback invalidates a future cached observation', async () => {
  let time = 1800000000000;
  const h = setup({ now: () => time });
  const initial = await h.request();
  assert.equal(issueCalls(h).length, 1);
  time -= 1_000;
  const refreshed = await h.request();
  assert.equal(issueCalls(h).length, 2);
  assert.notEqual(refreshed.body.issueIntelligence.observedAt, initial.body.issueIntelligence.observedAt);
  assert.equal(Date.parse(refreshed.body.issueIntelligence.observedAt), time);
});

test('E03: stale observation at snapshot assembly is not returned as current KPI evidence', async () => {
  let time = 1800000000000;
  let releaseRender;
  let issueReadStarted;
  const renderWait = new Promise(resolve => { releaseRender = resolve; });
  const issueStarted = new Promise(resolve => { issueReadStarted = resolve; });
  const h = setup({ now: () => time, provider: async url => {
    if (issuePage(url) !== null) { issueReadStarted(); return [issueFixture(1)]; }
    if (String(url).endsWith('/deploys?limit=5')) await renderWait;
    return fixture(url);
  } });
  const pending = h.request();
  await issueStarted;
  await new Promise(resolve => setImmediate(resolve));
  time += 300_000;
  releaseRender();
  const { body } = await pending;
  assertIndependentProviders(body);
  assert.deepEqual(body.issueIntelligence, { status: 'NOT_PROVEN', reason: 'STALE_OR_INVALID_OBSERVATION', issues: [], kpis: null });
});

test('E03: existing shared seven-second abort deadline stops hanging issue read and preserves other results', { timeout: 10_000 }, async () => {
  const h = setup({ provider: (url, opts) => issuePage(url) === null ? fixture(url) : new Promise((resolve, reject) => {
    opts.signal.addEventListener('abort', () => reject(new Error('private-test-aborted')), { once: true });
  }) });
  const keepAlive = setTimeout(() => {}, 9_000);
  try {
    const { body } = await h.request();
    assertIndependentProviders(body);
    assert.deepEqual(body.issueIntelligence, { status: 'NOT_PROVEN', reason: 'ABORTED', issues: [], kpis: null });
    assert.equal(issueCalls(h).length, 1);
    assert.equal(issueCalls(h)[0].options.signal.aborted, true);
  } finally { clearTimeout(keepAlive); }
});

test('E04: owner response and cache preserve bounded lifecycle metadata without promoting evidence', async () => {
  const h = setup({provider: url => issuePage(url) === null ? fixture(url) : [issueFixture(1200, {title:'[CAPITAL-AI-PRODUCT] CAP-124', body:'Priority: P1; primary workstream C. State: PRODUCTION_VERIFIED. PR #1099. private-test-secret'})]});
  const a=await h.request(); const b=await h.request();
  const p=a.body.issueIntelligence.lifecycle;
  assert.equal(p.rows[0].domain,'PRODUCT'); assert.equal(p.rows[0].workstream,'C');
  assert.equal(p.rows[0].declaredState,'PRODUCTION_VERIFIED'); assert.equal(p.rows[0].verifiedLifecycle,null);
  assert.equal(p.rows[0].evidenceStatus,'NOT_PROVEN'); assert.equal(p.process.verifiedDone,null);
  assert.deepEqual(b.body.issueIntelligence.lifecycle,p); assert.equal(issueCalls(h).length,1);
  assert.doesNotMatch(JSON.stringify(a.body),/private-test-secret/);
});

const baPath = '/api/profile/evidence-dashboard-readback/ba-telemetry';
const baEnv = { CAPITAL_AI_BA_SNAPSHOT_READBACK_ENABLED: 'true' };
const baEvent = { schema:'CAPITAL_AI_EXECUTION_TELEMETRY@1', run_id:'a'.repeat(32),
  sequence:1, timestamp:'2026-12-09T12:00:00+00:00', step:'analyze',
  previous_step:null, status:'ANALYZED', domain:'PLATFORM', authority_granted:false };
const baSnapshot = { schema:'CAPITAL_AI_BA_TELEMETRY_SNAPSHOT@1', events:[baEvent],
  authority_granted:false, evidence_status:'REVIEW_REQUIRED' };

test('BA readback denies non-owner and disabled flag before filesystem or provider I/O', async () => {
  let reads = 0;
  const reader = async () => { reads++; return JSON.stringify(baSnapshot); };
  for (const opts of [{allowed:false,vars:baEnv},{role:false,vars:baEnv},{vars:{}},{vars:{CAPITAL_AI_BA_SNAPSHOT_READBACK_ENABLED:'TRUE'}}]) {
    const h = setup({...opts, readBaSnapshot:reader});
    const result = await h.request('GET',baPath);
    assert.equal(result.status, opts.allowed===false||opts.role===false?404:503);
    assert.equal(h.calls.length,0);
  }
  assert.equal(reads,0);
});

test('BA readback only permits GET without query and retains non-authorizing snapshot', async () => {
  let reads = 0;
  const h = setup({vars:baEnv, readBaSnapshot:async()=>{reads++;return JSON.stringify(baSnapshot);}});
  assert.equal((await h.request('POST',baPath)).status,405);
  assert.equal((await h.request('GET',baPath+'?file=other')).status,400);
  assert.equal(reads,0);
  const result = await h.request('GET',baPath);
  assert.equal(result.status,200);
  assert.deepEqual(result.body,baSnapshot);
  assert.equal(result.headers['cache-control'],'private, no-store, max-age=0');
  assert.equal(result.headers['x-content-type-options'],'nosniff');
  assert.equal(h.calls.length,0);
  assert.equal(h.ga4Calls(),0);
  assert.equal(reads,1);
});

test('BA readback rejects forged authority, secrets, broken chains and unavailable staging', async () => {
  for (const raw of [
    {...baSnapshot,authority_granted:true},
    {...baSnapshot,events:[{...baEvent,raw_prompt:'private'}]},
    {...baSnapshot,events:[{...baEvent,sequence:2}]},
    {...baSnapshot,events:[baEvent,baEvent]},
    {...baSnapshot,evidence_status:'VERIFIED'}
  ]) {
    const h=setup({vars:baEnv,readBaSnapshot:async()=>JSON.stringify(raw)});
    const result=await h.request('GET',baPath);
    assert.equal(result.status,503);
    assert.deepEqual(result.body,{status:'NOT_PROVEN',reason:'BA_SNAPSHOT_UNAVAILABLE'});
  }
  const h=setup({vars:baEnv,readBaSnapshot:async()=>{throw Error('private-path');}});
  assert.equal((await h.request('GET',baPath)).status,503);
});

test('private BA file read rejects public modes, hardlinks, symlinks and oversize', async () => {
  const root=await realpath(await mkdtemp(join(tmpdir(),'caiba-')));
  const path=join(root,'ba-execution-telemetry.snapshot.json'), other=join(root,'other');
  try {
    await chmod(root,0o700);
    await writeFile(path,JSON.stringify(baSnapshot),{mode:0o600});
    assert.deepEqual(JSON.parse(await readPrivateBaSnapshot(root)),baSnapshot);
    await chmod(path,0o644);
    await assert.rejects(readPrivateBaSnapshot(root));
    await chmod(path,0o600);
    await link(path,other);
    await assert.rejects(readPrivateBaSnapshot(root));
    await unlink(other);
    await chmod(root,0o755);
    await assert.rejects(readPrivateBaSnapshot(root));
    await chmod(root,0o700);
    await writeFile(path,Buffer.alloc(4*1024*1024+1));
    await assert.rejects(readPrivateBaSnapshot(root));
    await unlink(path);
    await writeFile(other,'unchanged',{mode:0o600});
    await symlink(other,path);
    await assert.rejects(readPrivateBaSnapshot(root));
  } finally { await rm(root,{recursive:true,force:true}); }
});
