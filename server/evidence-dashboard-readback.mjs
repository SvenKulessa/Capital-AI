import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_BYTES as BA_MAX_BYTES, parseExecutionSnapshot } from '../packages/benchmark-core/execution-dashboard.mjs';
import { safeGa4FailureReason } from './google-analytics-readback.mjs';
import { readIssueIntelligence, projectIssueKpis } from './issue-intelligence.mjs';
// CAPITAL_AI_EVIDENCE_DASHBOARD_READBACK@1
// Owner-only, server-side, read-only projections. Historical snapshot is a schema reference,
// never a fallback for missing live data. No browser credentials or provider URLs.
import { ACODEX_P1_V2_ARCHIVE } from './acodex-p1-v2-archive.mjs';
const PATH = '/api/profile/evidence-dashboard-readback';

// Read only an explicitly staged, private server-owned copy. Never mount or
// weaken the Python worker's private directory, and never accept a request path.
const BA_PATH = PATH + '/ba-telemetry';
const BA_DIRECTORY = '/var/data/capital-ai-ba-telemetry';
const BA_FILE = 'ba-execution-telemetry.snapshot.json';

export async function readPrivateBaSnapshot(directory = BA_DIRECTORY) {
  if (typeof process.geteuid !== 'function' || typeof constants.O_NOFOLLOW !== 'number' ||
      typeof constants.O_NONBLOCK !== 'number' || await realpath(directory) !== directory) throw Error('BA_UNAVAILABLE');
  const uid = process.geteuid();
  const parent = await lstat(directory);
  if (!parent.isDirectory() || parent.uid !== uid || (parent.mode & 0o7777) !== 0o700) throw Error('BA_UNAVAILABLE');
  const target = join(directory, BA_FILE);
  const st = await lstat(target);
  const valid = value => value.isFile() && value.uid === uid && value.nlink === 1 &&
    (value.mode & 0o7777) === 0o600 && value.size > 0 && value.size <= BA_MAX_BYTES;
  if (!valid(st)) throw Error('BA_UNAVAILABLE');
  const same = (a,b) => a.dev === b.dev && a.ino === b.ino && a.size === b.size &&
    a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
  const file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = await file.stat();
    if (!valid(before) || !same(st,before)) throw Error('BA_UNAVAILABLE');
    const bytes = Buffer.alloc(before.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const result = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!result.bytesRead) break;
      offset += result.bytesRead;
    }
    const after = await file.stat(), current = await lstat(target), currentParent = await lstat(directory);
    if (offset !== before.size || !valid(after) || !valid(current) || !same(before,after) || !same(before,current) ||
        currentParent.dev !== parent.dev || currentParent.ino !== parent.ino ||
        currentParent.uid !== uid || (currentParent.mode & 0o7777) !== 0o700 ||
        await realpath(directory) !== directory) throw Error('BA_UNAVAILABLE');
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0,offset));
  } finally { await file.close(); }
}

const REPOSITORY = 'SvenKulessa/Capital-AI';
const TS7_EVIDENCE = 'docs/security/evidence/dependency-decisions/typescript-7.0.2.json';
const SERVICE_ID = 'srv-dau1rp893c1s73cdhm1g';
const WORKSPACE_ID = 'tea-d90o4rj7uimc739i86ug';
const HEALTH_URL = 'https://capital-ai-uvsl.onrender.com/healthz';
const SHA = /^[a-f0-9]{40}$/;
const MAX_BYTES = 128 * 1024;
const MAX_GITHUB_PR_BYTES = 4 * 1024 * 1024;
const CACHE_MS = 5 * 60 * 1000;
const ERROR_CACHE_MS = 30_000;
const TIMEOUT_MS = 7_000;
const EVENTS = new Set(['page_view', 'session_start', 'first_visit', 'view_item', 'user_engagement', 'generate_lead', 'purchase']);
const N = v => Number.isSafeInteger(v) && v >= 0 ? v : null;

async function readJson(fetchImpl, address, token, signal, maxBytes = MAX_BYTES) {
  const url = new URL(address);
  const isHealth = url.href === HEALTH_URL;
  if (url.protocol !== 'https:' || (!isHealth && !['api.github.com', 'api.render.com'].includes(url.hostname))) throw Error('INVALID_PROVIDER_HOST');
  const headers = { Accept: 'application/json' };
  if (url.hostname === 'api.github.com') {
    headers.Accept = 'application/vnd.github+json';
    headers['X-GitHub-Api-Version'] = '2022-11-28';
  }
  if (token && !isHealth) headers.Authorization = `Bearer ${token}`;
  const response = await fetchImpl(url, { method: 'GET', headers, redirect: 'error', cache: 'no-store', signal });
  if (!response?.ok) throw Error('PROVIDER_UNAVAILABLE');
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw Error('RESPONSE_OVERSIZED');
  let raw = '';
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel().catch(() => {});
          throw Error('RESPONSE_OVERSIZED');
        }
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
    } finally { reader.releaseLock(); }
  } else {
    raw = await response.text();
    if (Buffer.byteLength(raw) > maxBytes) throw Error('RESPONSE_OVERSIZED');
  }
  return JSON.parse(raw);
}

// Only an immutable main-SHA GitHub contents read can establish the repository
// decision. The historical scan is NOT a fresh binary scan or an upgrade approval.
function projectTs7Decision(file, mainSha) {
  if (file?.type !== 'file' || file?.path !== TS7_EVIDENCE || file?.encoding !== 'base64' ||
      typeof file?.sha !== 'string' || !SHA.test(file.sha) || typeof file?.content !== 'string' || file.content.length > 60_000)
    throw Error('TS7_INVALID_SOURCE');
  const encoded = file.content.replace(/\s/g, '');
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded) ||
      !encoded.length) throw Error('TS7_INVALID_ENCODING');
  const record = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  const dep = record?.dependency, decision = record?.decision, native = record?.fingerprint?.nativeArtifact;
  const semver = /^[0-9]+\.[0-9]+\.[0-9]+$/;
  const reviewDate = decision?.reviewOnOrAfter;
  const reviewTime = typeof reviewDate === 'string' ? Date.parse(reviewDate + 'T00:00:00Z') : NaN;
  if (record?.schema !== 'CAPITAL_AI_SH_SUPPLY_CHAIN_DEPENDENCY_RECOVERY@1' ||
      dep?.name !== 'typescript' || dep?.candidateVersion !== '7.0.2' ||
      typeof dep?.currentVersion !== 'string' || !semver.test(dep.currentVersion) || decision?.state !== 'BLOCKED' ||
      decision?.classification !== 'BINARY_AFFECTED' ||
      decision?.reasonCode !== 'NATIVE_BUILD_TOOL_BINARY_VULNERABILITY' ||
      !Number.isFinite(reviewTime) || new Date(reviewTime).toISOString().slice(0, 10) !== reviewDate ||
      typeof decision?.evaluatedAt !== 'string' || !Number.isFinite(Date.parse(decision.evaluatedAt)) ||
      typeof native?.binarySha256 !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(native.binarySha256))
    throw Error('TS7_INVALID_DECISION');
  return {
    status: 'VERIFIED_PROVIDER_READ', state: 'BLOCKED', classification: 'BINARY_AFFECTED',
    dependency: 'typescript', currentVersion: dep.currentVersion, candidateVersion: '7.0.2',
    evaluatedAt: decision.evaluatedAt, reviewOnOrAfter: decision.reviewOnOrAfter,
    reasonCode: 'NATIVE_BUILD_TOOL_BINARY_VULNERABILITY',
    binarySha256: native.binarySha256,
    evidenceScope: 'REPOSITORY_DECISION_HISTORICAL_SCAN_NOT_LIVE_BINARY_VERIFICATION',
    evidenceUrl: 'https://github.com/' + REPOSITORY + '/blob/' + mainSha + '/' + TS7_EVIDENCE,
  };
}

async function readGitHub(fetchImpl, env, signal, now) {
  const origin = `https://api.github.com/repos/${REPOSITORY}`;
  const token = typeof env.GITHUB_TOKEN === 'string' ? env.GITHUB_TOKEN.trim() : '';
  const commit = await readJson(fetchImpl, `${origin}/commits/main`, token, signal);
  if (!SHA.test(commit?.sha)) throw Error('INVALID_GITHUB_SHA');
  const prs = await readJson(fetchImpl, `${origin}/pulls?state=open&per_page=100`, token, signal, MAX_GITHUB_PR_BYTES);
  if (!Array.isArray(prs)) throw Error('INVALID_PR_COLLECTION');
  const valid = prs.every(pr => Number.isSafeInteger(pr?.number) && pr.number > 0 && pr?.state === 'open');
  if (!valid) throw Error('INVALID_PR_ENTRY');
  const prItems = prs.length < 100 ? prs.slice(0, 50).map(pr => ({
    number: pr.number,
    title: typeof pr.title === 'string' ? pr.title.slice(0, 160) : 'Unbenannter PR',
    draft: pr.draft === true,
    headSha: SHA.test(pr.head?.sha || '') ? pr.head.sha : null,
    updatedAt: Number.isFinite(Date.parse(pr.updated_at)) ? new Date(pr.updated_at).toISOString() : null,
  })) : [];
  let ci = { status: 'NOT_PROVEN', reason: 'CHECK_RUN_READ_UNAVAILABLE', runs: [] };
  try {
    const checks = await readJson(fetchImpl, origin + '/commits/' + commit.sha + '/check-runs?per_page=100', token, signal);
    if (Number.isSafeInteger(checks?.total_count) && checks.total_count <= 100 && Array.isArray(checks.check_runs)) {
      const matched = checks.check_runs.filter(row => row?.head_sha === commit.sha &&
        typeof row.name === 'string' && row.name.length < 160 &&
        ['completed','queued','in_progress','pending','waiting','requested'].includes(row.status));
      ci = {
        status: matched.length > 0 ? 'VERIFIED_PROVIDER_READ' : 'NOT_PROVEN',
        reason: matched.length > 0 ? null : 'NO_MATCHING_MAIN_CHECK_RUNS',
        scope: 'MAIN_COMMIT_CHECK_RUNS_NOT_PR_MERGE_AUTHORIZATION',
        runs: matched.slice(0, 30).map(row => ({
          name: row.name,
          status: row.status,
          conclusion: row.status === 'completed' && typeof row.conclusion === 'string' ? row.conclusion.slice(0, 40) : null,
          requiredByRootPolicy: row.name === 'Docker Security Gate' || row.name === 'Domain Governance',
        })),
      };
    } else ci = { status: 'NOT_PROVEN', reason: 'CHECK_RUNS_TRUNCATED_OR_INVALID', runs: [] };
  } catch { /* A failed check-run read must not erase independently verified GitHub metadata. */ }
  let typescript = { status: 'NOT_PROVEN', reason: 'TS7_EVIDENCE_UNAVAILABLE' };
  try {
    const source = await readJson(fetchImpl, origin + '/contents/' + TS7_EVIDENCE + '?ref=' + commit.sha, token, signal);
    typescript = projectTs7Decision(source, commit.sha);
  } catch { /* A missing or malformed decision never becomes an approval. */ }
  return {
    status: 'VERIFIED_PROVIDER_READ', observedAt: new Date(now()).toISOString(),
    repository: REPOSITORY, mainSha: commit.sha,
    openPrCount: prs.length < 100 ? prs.length : null,
    openPrCountStatus: prs.length < 100 ? 'VERIFIED' : 'NOT_PROVEN_TRUNCATED',
    pullRequests: prItems,
    pullRequestsStatus: prs.length >= 100 ? 'NOT_PROVEN_TRUNCATED' : prs.length > 50 ? 'PARTIAL_FIRST_50' : 'VERIFIED',
    ci, typescript,
    evidence: 'https://github.com/' + REPOSITORY + '/commit/' + commit.sha,
  };
}

async function readRender(fetchImpl, env, signal, now) {
  const token = typeof env.RENDER_API_KEY === 'string' ? env.RENDER_API_KEY.trim() : '';
  if (!token) return { status: 'NOT_PROVEN', reason: 'RENDER_CREDENTIAL_NOT_CONFIGURED' };
  const origin = `https://api.render.com/v1/services/${SERVICE_ID}`;
  const serviceRaw = await readJson(fetchImpl, origin, token, signal);
  const service = serviceRaw?.service || serviceRaw;
  if (service?.id !== SERVICE_ID || service?.ownerId !== WORKSPACE_ID) throw Error('RENDER_IDENTITY_MISMATCH');
  const deploys = await readJson(fetchImpl, origin + '/deploys?limit=5', token, signal);
  if (!Array.isArray(deploys) || deploys.length === 0 || deploys.length > 5) throw Error('RENDER_DEPLOY_MISSING');
  const deployments = deploys.map(entry => {
    const deploy = entry?.deploy || entry;
    const sourceSha = deploy?.commit?.id;
    if (!SHA.test(sourceSha) || !/^[a-z_]{3,40}$/.test(deploy?.status || '')) throw Error('INVALID_RENDER_DEPLOY');
    return {
      deployId: typeof deploy.id === 'string' ? deploy.id.slice(0, 100) : null,
      deployStatus: deploy.status, sourceCommitSha: sourceSha,
      finishedAt: Number.isFinite(Date.parse(deploy.finishedAt)) ? new Date(deploy.finishedAt).toISOString() : null,
    };
  });
  const first = deployments[0];
  return {
    status: 'VERIFIED_PROVIDER_READ', observedAt: new Date(now()).toISOString(),
    serviceId: SERVICE_ID, workspaceId: WORKSPACE_ID,
    deployId: first.deployId, deployStatus: first.deployStatus, sourceCommitSha: first.sourceCommitSha,
    deployments,
    deploymentIdentityStatus: 'NOT_PROVEN_INDEPENDENT_HEALTH',
  };
}

async function readRuntimeSha(fetchImpl, signal, now) {
  const health = await readJson(fetchImpl, HEALTH_URL, null, signal, 8192);
  const identity = health?.runtimeIdentity;
  if (health?.status !== 'ok' || identity?.evidence !== 'RENDER_DEPLOYMENT_ENVIRONMENT' ||
      typeof identity.sourceSha !== 'string' || !SHA.test(identity.sourceSha))
    throw Error('RUNTIME_SHA_NOT_PROVEN');
  return { sourceSha: identity.sourceSha, observedAt: new Date(now()).toISOString() };
}

// Only allowlisted diagnostic categories may cross the owner-only readback boundary.
// Never serialize raw provider errors, process stderr, credential paths or token hints.
const GA4_SAFE_DIAGNOSTICS = Object.freeze({
  GA4_PROPERTY_NUMBER_NOT_CONFIGURED: 'GA4_PROPERTY_CONFIG_MISSING',
  GA4_MCP_CLOUD_PROJECT_NOT_CONFIGURED: 'GA4_PROJECT_CONFIG_MISSING',
  GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED: 'GA4_CREDENTIAL_CONFIG_MISSING',
  GA4_MCP_SERVICE_ACCOUNT_INVALID_JSON: 'GA4_CREDENTIAL_CONFIG_INVALID',
  GA4_MCP_SERVICE_ACCOUNT_INVALID: 'GA4_CREDENTIAL_CONFIG_INVALID',
  GA4_MCP_PROJECT_MISMATCH: 'GA4_PROJECT_BINDING_MISMATCH',
  GA4_PROPERTY_NOT_ACCESSIBLE: 'GA4_PROPERTY_ACCESS_NOT_PROVEN',
  GA4_PROPERTY_DETAILS_NOT_BOUND: 'GA4_PROPERTY_BINDING_NOT_PROVEN',
  GA4_PROPERTY_DETAIL_MISMATCH: 'GA4_PROPERTY_BINDING_NOT_PROVEN',
  GA4_MCP_PROCESS_START_FAILED: 'GA4_MCP_RUNTIME_UNAVAILABLE',
  GA4_MCP_PROCESS_EXITED: 'GA4_MCP_RUNTIME_UNAVAILABLE',
  GA4_MCP_JSONRPC_ERROR: 'GA4_MCP_PROVIDER_REJECTED',
  GA4_MCP_TOOL_ERROR: 'GA4_MCP_PROVIDER_REJECTED',
  GA4_MCP_TOOL_ERROR_PAYLOAD: 'GA4_MCP_PROVIDER_REJECTED',
  GA4_READBACK_TIMEOUT: 'GA4_READBACK_TIMEOUT',
  GA4_EVENT_COUNT_INVALID: 'GA4_PROVIDER_RESPONSE_INVALID',
  GA4_INVALID_EVENT_COUNT: 'GA4_PROVIDER_RESPONSE_INVALID',
  INVALID_GA4_EVENTS: 'GA4_PROVIDER_RESPONSE_INVALID',
  INVALID_GA4_VALUE: 'GA4_PROVIDER_RESPONSE_INVALID',
  INVALID_GA4_REALTIME_VALUE: 'GA4_PROVIDER_RESPONSE_INVALID',
});
function safeGa4Diagnostic(error) {
  // Preserve the existing owner-only public reason contract before adding new safe categories.
  const existing = safeGa4FailureReason(error);
  if (existing !== 'GA4_READBACK_FAILED') return existing;
  const code = error instanceof Error ? error.message : '';
  if (Object.hasOwn(GA4_SAFE_DIAGNOSTICS, code)) return GA4_SAFE_DIAGNOSTICS[code];
  if (['GA4_MCP_TIMEOUT_initialize', 'GA4_MCP_TIMEOUT_tools/list', 'GA4_MCP_TIMEOUT_tools/call'].includes(code)) return 'GA4_MCP_RUNTIME_TIMEOUT';
  return safeGa4FailureReason(error);
}

async function readGa4(ga4Readback, now) {
  const source = await ga4Readback.load();
  if (source?.status !== 'PROVIDER_READ_VERIFIED' || !/^properties\/[1-9]\d{0,19}$/.test(source?.property?.resourceName || '')) throw Error('GA4_NOT_VERIFIED');
  if (!Array.isArray(source?.sevenDay?.events)) throw Error('INVALID_GA4_EVENTS');
  const filtered = source.sevenDay.events.filter(row => EVENTS.has(row?.eventName));
  if (filtered.some(row => N(row.eventCount) === null)) throw Error('INVALID_GA4_VALUE');
  // Real-time measurements have their own scope; never replace absent real-time
  // reads with zero, or mix them into the seven-day event totals.
  const hasRealtime = Array.isArray(source.realtime?.events);
  const realtime = hasRealtime ? source.realtime.events.filter(row => EVENTS.has(row?.eventName)) : [];
  if (realtime.some(row => N(row.eventCount) === null)) throw Error('INVALID_GA4_REALTIME_VALUE');
  return {
    status: 'VERIFIED_PROVIDER_READ', observedAt: new Date(now()).toISOString(),
    property: source.property.resourceName,
    period: 'LAST_7_CALENDAR_DAYS_INCLUDING_TODAY',
    events: filtered.map(({ eventName, eventCount }) => ({ eventName, eventCount })),
    realtimeStatus: hasRealtime ? 'VERIFIED_PROVIDER_READ' : 'NOT_PROVEN',
    realtimeEvents: realtime.map(({ eventName, eventCount }) => ({ eventName, eventCount })),
    eventCoverage: 'ALLOWLIST_ONLY_NOT_ALL_EVENTS',
    revenue: null, revenueStatus: 'NOT_PROVEN_NOT_QUERIED',
    historical30DayValues: null,
  };
}

export function createEvidenceDashboardReadback({ env = process.env, auth, ga4Readback, fetchImpl = fetch, now = Date.now, readBaSnapshot = readPrivateBaSnapshot } = {}) {
  if (!ga4Readback?.authorized || !ga4Readback?.load) throw Error('GA4_READBACK_BOUNDARY_REQUIRED');
  let cached = null;
  let inflight = null;
  async function getSnapshot() {
    const ts = now();
    // A backwards wall-clock change must not turn a future observation into a cache hit.
    if (cached && ts >= cached.since && ts < cached.until &&
        (cached.value.issueIntelligence.status !== 'VERIFIED_PROVIDER_READ' ||
          ts >= Date.parse(cached.value.issueIntelligence.observedAt))) return cached.value;
    if (inflight) return inflight;
    const attempt = async (producer, classify = () => 'PROVIDER_READ_FAILED') => {
      try { return await producer(); }
      catch (error) { return { status: 'NOT_PROVEN', reason: classify(error) }; }
    };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    timeout.unref?.();
    const githubToken = typeof env.GITHUB_TOKEN === 'string' ? env.GITHUB_TOKEN.trim() : '';
    inflight = Promise.all([
      attempt(() => readGitHub(fetchImpl, env, controller.signal, now)),
      attempt(() => readRender(fetchImpl, env, controller.signal, now)),
      attempt(() => readGa4(ga4Readback, now), safeGa4Diagnostic),
      readRuntimeSha(fetchImpl, controller.signal, now).catch(() => null),
      readIssueIntelligence({
        readJson: (address, signal) => readJson(fetchImpl, address, githubToken, signal, MAX_GITHUB_PR_BYTES),
        // The repo issue endpoint also returns PRs: current combined search count exceeds 1,000.
        // Bound the integration to 1,600 raw entries; share the existing seven-second deadline.
        signal: controller.signal, now, maxPages: 16,
      }).catch(() => ({ status: 'NOT_PROVEN', reason: 'PROVIDER_READ_FAILED', issues: [], kpis: null })),
    ]).then(([github, render, ga4, runtimeSha, issueRead]) => {
      // The independent read may have finished before another provider. Recheck at assembly.
      const issueIntelligence = issueRead.status === 'VERIFIED_PROVIDER_READ'
        ? projectIssueKpis(issueRead.issues, issueRead.observedAt, now(), Object.fromEntries(issueRead.lifecycle.rows.map(row => [row.number, {domain:row.domain,workstream:row.workstream,capIds:row.capIds,packageIds:row.packageIds,priority:row.priority,declaredState:row.declaredState,prCandidates:row.prCandidates,classification:row.classification,verifiedLifecycle:row.verifiedLifecycle,evidenceStatus:row.evidenceStatus}])))
        : issueRead;
      const value = Object.freeze({
        schema: 'CAPITAL_AI_EVIDENCE_DASHBOARD_READBACK@1',
        readOnly: true, private: true, syntheticDataUsed: false,
        generatedAt: new Date(ts).toISOString(),
        baseline: { schema: 'CAPITAL_AI_EVIDENCE_SNAPSHOT_V1', date: '2026-11-19', status: 'HISTORICAL_REFERENCE_ONLY', valuesImported: false },
        github, render, ga4, issueIntelligence,
        // Historical device evidence only. No live Android/Drive fetch or current health claim.
        acodex: ACODEX_P1_V2_ARCHIVE,
        comparison: {
          mainVsDeploy: github.status === 'VERIFIED_PROVIDER_READ' && render.status === 'VERIFIED_PROVIDER_READ'
            ? (github.mainSha === render.sourceCommitSha ? 'MATCH_PROVIDER_CLAIMS_ONLY' : 'DRIFT_PROVIDER_CLAIMS')
            : 'NOT_PROVEN',
          ...(runtimeSha && { runtimeSha }),
          runtimeBuildIdentity: 'NOT_PROVEN_INDEPENDENT_READBACK',
        },
      });
      const live = render.deployments?.filter(deployment => deployment.deployStatus === 'live') ?? [];
      const runtimeMatches = live.length === 1 && runtimeSha?.sourceSha === live[0].sourceCommitSha;
      cached = { since: ts, until: ts + (github.status === 'VERIFIED_PROVIDER_READ' && render.status === 'VERIFIED_PROVIDER_READ' && ga4.status === 'VERIFIED_PROVIDER_READ' && issueIntelligence.status === 'VERIFIED_PROVIDER_READ' && runtimeMatches ? CACHE_MS : ERROR_CACHE_MS), value };
      return value;
    }).finally(() => { clearTimeout(timeout); inflight = null; });
    return inflight;
  }
  async function handle(req, res, url, json) {
    if (url.pathname !== PATH && url.pathname !== BA_PATH) return false;
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Cookie');
    if (await ga4Readback.authorized(req, res) !== true) { json(res, 404, { error: 'not_found' }); return true; }
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); json(res, 405, { error: 'method_not_allowed' }); return true; }
    if (url.search) { json(res, 400, { error: 'unexpected_query' }); return true; }
    if (url.pathname === BA_PATH) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      if (env.CAPITAL_AI_BA_SNAPSHOT_READBACK_ENABLED !== 'true') {
        json(res, 503, { status: 'NOT_PROVEN', reason: 'BA_READBACK_DISABLED' }); return true;
      }
      try {
        const events = parseExecutionSnapshot(await readBaSnapshot());
        json(res, 200, { schema: 'CAPITAL_AI_BA_TELEMETRY_SNAPSHOT@1', events,
          authority_granted: false, evidence_status: 'REVIEW_REQUIRED' });
      } catch {
        json(res, 503, { status: 'NOT_PROVEN', reason: 'BA_SNAPSHOT_UNAVAILABLE' });
      }
      return true;
    }
    json(res, 200, await getSnapshot());
    return true;
  }
  return Object.freeze({ handle });
}
