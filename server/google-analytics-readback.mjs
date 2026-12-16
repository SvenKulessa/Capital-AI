import {readCaiActUpdateStatus} from './tool-update-discovery.mjs';
import {customerAnalytics} from '../shared/cai-act-profile-host-receipt.mjs';
import { projectPluginIntelligence, readPluginEvidenceArtifact } from '../shared/plugin-intelligence-readback.mjs';
import { normalizeGa4DimensionCell } from './google-analytics-mcp.mjs';
// CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1
// Owner-only, read-only, cached GA4 evidence projected through the official Analytics MCP.
import { createGoogleAnalyticsMcpClient, GA4_MCP_ALLOWED_TOOLS } from './google-analytics-mcp.mjs';

const PATH = '/api/profile/google-analytics-readback';
const GROWTH_PATH = '/api/profile/growth-intelligence/ga4-readback';
const CACHE_MS = 5 * 60 * 1000;
const READBACK_TIMEOUT_MS = 8_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROPERTY_NUMBER = /^[1-9][0-9]{0,19}$/;

const OWNER_SAFE_GA4_FAILURES = new Set([
  'GA4_PROPERTY_NUMBER_NOT_CONFIGURED',
  'GA4_PROPERTY_NUMBER_INVALID',
  'GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED',
  'GA4_MCP_CLOUD_PROJECT_NOT_CONFIGURED',
  'GA4_MCP_SERVICE_ACCOUNT_INVALID_JSON',
  'GA4_MCP_SERVICE_ACCOUNT_INVALID',
  'GA4_MCP_PROJECT_MISMATCH',
  'GA4_MCP_PROCESS_START_FAILED',
  'GA4_MCP_PROCESS_EXITED',
  'GA4_MCP_NOT_CONNECTED',
  'GA4_MCP_TOOL_ERROR',
  'GA4_MCP_TOOL_ERROR_PAYLOAD',
  'GA4_MCP_JSONRPC_ERROR',
  'GA4_PROPERTY_NOT_ACCESSIBLE',
  'GA4_PROPERTY_DETAILS_NOT_BOUND',
  'GA4_PROPERTY_DETAIL_MISMATCH',
  'GA4_REQUIRED_TOOL_MISSING',
  'GA4_READBACK_TIMEOUT',
  'GA4_INVALID_EVENT_COUNT',
  'GA4_INVALID_DIMENSION',
  'GA4_GROWTH_INVALID_REPORT',
  'GA4_READBACK_BUSY',
  'GA4_MCP_WRITE_FAILED',
]);

/** Only explicit first-party fixed reason codes cross the authenticated owner boundary. */
export function safeGa4FailureReason(error) {
  const code = error instanceof Error ? error.message : '';
  if (OWNER_SAFE_GA4_FAILURES.has(code)) return code;
  if (/^GA4_MCP_REQUIRED_TOOL_MISSING_(get_account_summaries|get_property_details|run_realtime_report|run_report)$/.test(code))
    return 'GA4_REQUIRED_TOOL_MISSING';
  if (/^GA4_MCP_TIMEOUT_(initialize|tools\/list|tools\/call)$/.test(code))
    return 'GA4_MCP_REQUEST_TIMEOUT';
  return 'GA4_READBACK_FAILED';
}


// Owner-only diagnostic of the already-loaded Render runtime environment.
// No Render API access, credential transport, MCP process spawn, or secret logging.
export function diagnoseGa4RuntimeConfig(env = {}) {
  const raw = env.GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON;
  if (typeof raw !== 'string' || !raw.trim())
    return Object.freeze({ JSON_VALID: null, PROJECT_MATCH: null, reason: 'GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED' });

  let account;
  try { account = JSON.parse(raw); }
  catch {
    return Object.freeze({ JSON_VALID: false, PROJECT_MATCH: null, reason: 'GA4_MCP_SERVICE_ACCOUNT_INVALID_JSON' });
  }

  if (!account || typeof account !== 'object' || Array.isArray(account) ||
      account.type !== 'service_account' ||
      typeof account.project_id !== 'string' || !account.project_id.trim() ||
      typeof account.client_email !== 'string' || !account.client_email.trim() ||
      typeof account.private_key !== 'string' || !account.private_key.trim())
    return Object.freeze({ JSON_VALID: true, PROJECT_MATCH: null, reason: 'GA4_MCP_SERVICE_ACCOUNT_INVALID' });

  const project = env.GOOGLE_ANALYTICS_CLOUD_PROJECT;
  if (typeof project !== 'string' || !project.trim())
    return Object.freeze({ JSON_VALID: true, PROJECT_MATCH: null, reason: 'GA4_MCP_CLOUD_PROJECT_NOT_CONFIGURED' });

  const matches = account.project_id === project.trim();
  return Object.freeze({
    JSON_VALID: true,
    PROJECT_MATCH: matches,
    reason: matches ? 'GA4_CONFIG_VALID' : 'GA4_MCP_PROJECT_MISMATCH',
  });
}

function configuredOwner(env) {
  const userId = String(env.CAPITAL_AI_RENDER_OWNER_USER_ID || '').trim();
  const email = String(env.CAPITAL_AI_RENDER_OWNER_EMAIL || '').trim().toLowerCase();
  return UUID.test(userId) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? Object.freeze({ userId, email })
    : null;
}

function requiredPropertyNumber(env) {
  const value = String(env.GOOGLE_ANALYTICS_PROPERTY_NUMBER || '').trim();
  if (!PROPERTY_NUMBER.test(value)) throw new Error('GA4_PROPERTY_NUMBER_NOT_CONFIGURED');
  return value;
}

function containsProperty(value, propertyNumber) {
  const expected = `properties/${propertyNumber}`;
  const pending = [value];
  const seen = new WeakSet();

  while (pending.length > 0) {
    const item = pending.pop();
    if (typeof item === 'string') {
      if (item === expected) return true;
      continue;
    }
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    pending.push(...Object.values(item));
  }
  return false;
}

function findRows(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 4) return [];
  if (Array.isArray(value.rows)) return value.rows;
  for (const key of ['result', 'report', 'data', 'response']) {
    if (value[key] && typeof value[key] === 'object') {
      const rows = findRows(value[key], depth + 1);
      if (rows.length) return rows;
    }
  }
  return [];
}

function readCell(container, camel, snake) {
  const values = container?.[camel] || container?.[snake];
  return Array.isArray(values) ? values[0]?.value : undefined;
}

function eventCounts(payload) {
  return findRows(payload).slice(0, 25).map(row => {
    const dimensions = row?.dimensionValues ?? row?.dimension_values;
    if (!Array.isArray(dimensions) || dimensions.length !== 1) throw new Error('GA4_INVALID_DIMENSION');
    const eventName = normalizeGa4DimensionCell(dimensions[0])?.slice(0, 120) ?? null;
    const rawCount = String(readCell(row, 'metricValues', 'metric_values') ?? '');
    const parsed = /^\d+$/.test(rawCount) ? Number(rawCount) : NaN;
    if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('GA4_INVALID_EVENT_COUNT');
    return Object.freeze({ eventName, eventCount: parsed });
  }).filter(row => row.eventName);
}

function propertyProjection(payload, propertyNumber) {
  const candidate = payload?.result && typeof payload.result === 'object' ? payload.result : payload;
  const name = String(candidate?.name || '');
  if (name && name !== `properties/${propertyNumber}`) throw new Error('GA4_PROPERTY_DETAIL_MISMATCH');
  return Object.freeze({
    resourceName: `properties/${propertyNumber}`,
    displayName: typeof candidate?.display_name === 'string'
      ? candidate.display_name.slice(0, 160)
      : typeof candidate?.displayName === 'string'
        ? candidate.displayName.slice(0, 160)
        : null,
    timeZone: typeof candidate?.time_zone === 'string'
      ? candidate.time_zone.slice(0, 80)
      : typeof candidate?.timeZone === 'string'
        ? candidate.timeZone.slice(0, 80)
        : null,
    currencyCode: typeof candidate?.currency_code === 'string'
      ? candidate.currency_code.slice(0, 16)
      : typeof candidate?.currencyCode === 'string'
        ? candidate.currencyCode.slice(0, 16)
        : null,
  });
}

export async function buildGoogleAnalyticsReadback({
  client,
  propertyNumber,
  now = Date.now,
} = {}) {
  if (!client) throw new Error('GA4_CLIENT_REQUIRED');
  if (!PROPERTY_NUMBER.test(String(propertyNumber || ''))) throw new Error('GA4_PROPERTY_NUMBER_INVALID');

  const tools = await client.listTools();
  for (const tool of GA4_MCP_ALLOWED_TOOLS) {
    if (!tools.includes(tool)) throw new Error(`GA4_REQUIRED_TOOL_MISSING_${tool}`);
  }

  const accountSummaries = await client.callTool('get_account_summaries', {});
  if (!containsProperty(accountSummaries, propertyNumber)) throw new Error('GA4_PROPERTY_NOT_ACCESSIBLE');

  const detailsRaw = await client.callTool('get_property_details', { property_id: propertyNumber });
  if (!containsProperty(detailsRaw, propertyNumber)) throw new Error('GA4_PROPERTY_DETAILS_NOT_BOUND');

  const realtimeRaw = await client.callTool('run_realtime_report', {
    property_id: propertyNumber,
    dimensions: ['eventName'],
    metrics: ['eventCount'],
    limit: 25,
    return_property_quota: true,
  });
  const sevenDayRaw = await client.callTool('run_report', {
    property_id: propertyNumber,
    date_ranges: [{ start_date: '6daysAgo', end_date: 'today' }],
    dimensions: ['eventName'],
    metrics: ['eventCount'],
    limit: 25,
    return_property_quota: true,
  });

  const realtimeEvents = eventCounts(realtimeRaw);
  const sevenDayEvents = eventCounts(sevenDayRaw);
  const realtimePageView = realtimeEvents.some(row => row.eventName === 'page_view' && row.eventCount > 0);
  const sevenDayPageView = sevenDayEvents.some(row => row.eventName === 'page_view' && row.eventCount > 0);

  return Object.freeze({
    schema: 'CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1',
    private: true,
    readOnly: true,
    status: 'PROVIDER_READ_VERIFIED',
    observedAt: new Date(now()).toISOString(),
    property: propertyProjection(detailsRaw, propertyNumber),
    realtime: Object.freeze({ events: realtimeEvents }),
    sevenDay: Object.freeze({ events: sevenDayEvents }),
    eventEvidence: Object.freeze({
      status: realtimePageView || sevenDayPageView ? 'PAGE_VIEW_OBSERVED' : 'NO_PAGE_VIEW_OBSERVED',
      realtimePageView,
      sevenDayPageView,
    }),
    boundary: Object.freeze({
      executionHost: 'RENDER_CAPITAL_AI_WEB',
      cacheTtlSeconds: CACHE_MS / 1000,
      browserMeasurementAuthority: 'SEPARATE',
      credentialsExposed: false,
      rawAccountInventoryExposed: false,
      provider: client.boundary(),
    }),
  });
}


/** Fixed, aggregate-only GA4 acquisition evidence. Never maps GA4 to UMAMI or grants publication. */
export async function buildGrowthGa4Readback({ client, propertyNumber, now = Date.now } = {}) {
  if (!client) throw new Error('GA4_CLIENT_REQUIRED');
  if (!PROPERTY_NUMBER.test(String(propertyNumber || ''))) throw new Error('GA4_PROPERTY_NUMBER_INVALID');
  const tools = await client.listTools();
  for (const tool of ['get_account_summaries', 'get_property_details', 'run_report']) {
    if (!tools.includes(tool)) throw new Error(`GA4_MCP_REQUIRED_TOOL_MISSING_${tool}`);
  }
  if (!containsProperty(await client.callTool('get_account_summaries', {}), propertyNumber))
    throw new Error('GA4_PROPERTY_NOT_ACCESSIBLE');
  const raw = await client.callTool('get_property_details', { property_id: propertyNumber });
  if (!containsProperty(raw, propertyNumber)) throw new Error('GA4_PROPERTY_DETAILS_NOT_BOUND');
  const property = propertyProjection(raw, propertyNumber);
  const observedAt = new Date(now()).toISOString();
  const period = { start: '7daysAgo', end: 'yesterday', timeZone: property.timeZone };
  const report = await client.callTool('run_report', {
    property_id: propertyNumber,
    date_ranges: [{ start_date: period.start, end_date: period.end }],
    dimensions: [],
    metrics: ['sessions', 'engagedSessions'],
    limit: 1,
    return_property_quota: true,
  });
  // Only recognize an explicit report envelope and exact metric names/order.
  function findReport(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 4) return null;
    if (Array.isArray(value.metricHeaders) || Array.isArray(value.metric_headers)) return value;
    for (const key of ['result', 'report', 'data', 'response']) {
      const candidate = findReport(value[key], depth + 1);
      if (candidate) return candidate;
    }
    return null;
  }
  const body = findReport(report);
  const headers = body?.metricHeaders ?? body?.metric_headers;
  if (!headers || headers.length !== 2 || headers[0]?.name !== 'sessions'
    || headers[1]?.name !== 'engagedSessions') throw new Error('GA4_GROWTH_INVALID_REPORT');
  const rows = body.rows ?? [];
  const rowCount = body.rowCount ?? body.row_count ?? rows.length;
  if (!Array.isArray(rows) || rows.length > 1 || Number(rowCount) !== rows.length)
    throw new Error('GA4_GROWTH_INVALID_REPORT');
  const count = value => {
    const s = String(value ?? '');
    const n = /^\d+$/.test(s) ? Number(s) : NaN;
    if (!Number.isSafeInteger(n) || n < 0) throw new Error('GA4_GROWTH_INVALID_REPORT');
    return n;
  };
  let metrics = null;
  if (rows.length) {
    const values = rows[0]?.metricValues ?? rows[0]?.metric_values;
    if (!Array.isArray(values) || values.length !== 2) throw new Error('GA4_GROWTH_INVALID_REPORT');
    const sessions = count(values[0]?.value);
    const engagedSessions = count(values[1]?.value);
    if (engagedSessions > sessions) throw new Error('GA4_GROWTH_INVALID_REPORT');
    metrics = { sessions, engagedSessions };
  }
  return Object.freeze({
    schema: 'CAPITAL_AI_GROWTH_GA4_READBACK@1',
    source: 'GA4_DATA_API',
    private: true, readOnly: true, observedAt, property, period,
    status: metrics ? 'PROVIDER_READ_VERIFIED' : 'NOT_PROVEN_NO_ROWS',
    metrics,
    attributionAuthority: 'SEPARATE_FROM_UMAMI_GSC_SOCIAL',
    publicPublishAllowed: false,
  });
}

// Fixed acquisition cohort; no client-supplied dimensions, filters or identity.
const X_CAMPAIGN = Object.freeze(['x','social','capital-ai-growth-20261120','CAP-GROW-005']);
const X_DIMENSIONS = Object.freeze(['sessionManualSource','sessionManualMedium','sessionManualCampaignName','sessionManualAdContent']);
export async function buildXCampaignGa4Readback({client, propertyNumber, now=Date.now}={}) {
  if (!client || !PROPERTY_NUMBER.test(String(propertyNumber || ''))) throw Error('GA4_PROPERTY_NUMBER_INVALID');
  const tools = await client.listTools();
  for (const tool of ['get_account_summaries','get_property_details','run_report'])
    if (!tools.includes(tool)) throw Error('GA4_MCP_REQUIRED_TOOL_MISSING_'+tool);
  if (!containsProperty(await client.callTool('get_account_summaries',{}),propertyNumber)) throw Error('GA4_PROPERTY_NOT_ACCESSIBLE');
  const raw=await client.callTool('get_property_details',{property_id:propertyNumber});
  if (!containsProperty(raw,propertyNumber)) throw Error('GA4_PROPERTY_DETAILS_NOT_BOUND');
  const property=propertyProjection(raw,propertyNumber);
  const period={start:'7daysAgo',end:'yesterday',timeZone:property.timeZone};
  const report=await client.callTool('run_report',{property_id:propertyNumber,
    date_ranges:[{start_date:period.start,end_date:period.end}],dimensions:[...X_DIMENSIONS],
    metrics:['sessions','engagedSessions'],limit:100,return_property_quota:true});
  function find(value,depth=0) {
    if(!value||typeof value!=='object'||depth>4)return null;
    if(Array.isArray(value.metricHeaders??value.metric_headers))return value;
    for(const key of ['result','report','data','response']){const r=find(value[key],depth+1);if(r)return r;}
    return null;
  }
  const body=find(report);
  const dims=body?.dimensionHeaders??body?.dimension_headers;
  const metrics=body?.metricHeaders??body?.metric_headers;
  const rows=body?.rows??[];
  const total=body?.rowCount??body?.row_count;
  if(!Array.isArray(dims)||dims.length!==4||dims.some((d,i)=>d.name!==X_DIMENSIONS[i])||
    !Array.isArray(metrics)||metrics.length!==2||metrics[0]?.name!=='sessions'||metrics[1]?.name!=='engagedSessions'||
    !Array.isArray(rows)||rows.length>100||total===undefined||!Number.isSafeInteger(Number(total))||Number(total)!==rows.length)
    throw Error('GA4_GROWTH_INVALID_REPORT');
  const meta=body.metadata??{};
  if(meta.subjectToThresholding===true||meta.subject_to_thresholding===true||meta.dataLossFromOtherRow===true||meta.data_loss_from_other_row===true)
    throw Error('GA4_GROWTH_INVALID_REPORT');
  let matched=null;
  for(const row of rows){
    const values=row.dimensionValues??row.dimension_values;
    if(!Array.isArray(values)||values.length!==4)throw Error('GA4_GROWTH_INVALID_REPORT');
    let normalized;
    try { normalized=values.map(normalizeGa4DimensionCell); }
    catch { throw Error('GA4_GROWTH_INVALID_REPORT'); }
    if(normalized.includes('(other)'))throw Error('GA4_GROWTH_INVALID_REPORT');
    if(!normalized.every((v,i)=>v===X_CAMPAIGN[i]))continue;
    if(matched!==null)throw Error('GA4_GROWTH_INVALID_REPORT');
    const cells=row.metricValues??row.metric_values;
    const count=v=>{const s=String(v??'');const n=/^\d+$/.test(s)?Number(s):NaN;if(!Number.isSafeInteger(n)||n<0)throw Error('GA4_GROWTH_INVALID_REPORT');return n;};
    if(!Array.isArray(cells)||cells.length!==2)throw Error('GA4_GROWTH_INVALID_REPORT');
    const sessions=count(cells[0]?.value),engagedSessions=count(cells[1]?.value);
    if(engagedSessions>sessions)throw Error('GA4_GROWTH_INVALID_REPORT');
    matched={sessions,engagedSessions};
  }
  return Object.freeze({schema:'CAPITAL_AI_X_CAMPAIGN_GA4_READBACK@1',source:'GA4_DATA_API',
    private:true,readOnly:true,publicPublishAllowed:false,observedAt:new Date(now()).toISOString(),period,
    campaignId:X_CAMPAIGN[2],contentId:X_CAMPAIGN[3],utmSource:X_CAMPAIGN[0],utmMedium:X_CAMPAIGN[1],
    status:matched?'PROVIDER_READ_VERIFIED':'NOT_PROVEN_NO_ROWS',metrics:matched,
    attributionAuthority:'SESSION_UTM_ONLY',registrations:null,paidSubscriptions:null});
}

export function createGoogleAnalyticsReadback({
  env = process.env,
  auth,
  client = createGoogleAnalyticsMcpClient({ env }),
  now = Date.now,
  readPluginEvidence = readPluginEvidenceArtifact,
  readCaiActUpdates = readCaiActUpdateStatus,
  // Only trusted server composition may provide these; never request parameters.
  customerReceiptAdapters = undefined,
} = {}) {
  const owner = configuredOwner(env);
  const caches = new Map();
  let inflight = null;
  let activeKind = null;

  async function authorized(req, res) {
    if (!owner) return false;
    const user = await auth?.verify?.(req, res);
    if (
      !user?.userId ||
      user.userId !== owner.userId ||
      user.emailVerified !== true ||
      String(user.email || '').trim().toLowerCase() !== owner.email
    ) return false;
    return await auth?.authorizeIamRole?.(req, res, 'owner') === true;
  }

  async function load(kind = 'events') {
    const timestamp = now();
    const cache = caches.get(kind);
    if (cache && timestamp - cache.at < CACHE_MS) return cache.value;
    if (inflight) {
      if (activeKind === kind) return inflight;
      throw new Error('GA4_READBACK_BUSY');
    }
    const propertyNumber = requiredPropertyNumber(env);
    activeKind = kind;
    let timeout;
    const builder = kind === 'x-campaign' ? buildXCampaignGa4Readback : kind === 'growth' ? buildGrowthGa4Readback : buildGoogleAnalyticsReadback;
    const providerRead = builder({
      client,
      propertyNumber,
      now: () => timestamp,
    });
    const deadline = new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('GA4_READBACK_TIMEOUT')), READBACK_TIMEOUT_MS);
      timeout.unref?.();
    });

    inflight = Promise.race([providerRead, deadline]).then(value => {
      caches.set(kind, { at: timestamp, value });
      return value;
    }).finally(() => {
      clearTimeout(timeout);
      client.close?.();
      inflight = null;
      activeKind = null;
    });
    return inflight;
  }

  async function handle(req, res, url, json) {
    const customer = url.pathname === '/api/profile/analytics-hub/customer';
    const pluginIntelligence = url.pathname === '/api/profile/analytics-hub/plugin-intelligence';
    const diagnostic = url.pathname === '/api/profile/google-analytics-config-diagnostic';
    const growth = url.pathname === GROWTH_PATH;
    const campaign = url.pathname === '/api/profile/growth-intelligence/x-campaign-readback';
    if (url.pathname !== PATH && !diagnostic && !growth && !campaign && !pluginIntelligence && !customer) return false;
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Cookie');

    if(customer){
      if(req.method!=='GET'||url.search){json(res,404,{error:'not_found'});return true;}
      const result=await customerAnalytics(auth,req,res,{...customerReceiptAdapters,now});
      json(res,result?200:404,result??{error:'not_found'});return true;
    }
    if (!await authorized(req, res)) {
      json(res, 404, { error: 'not_found' });
      return true;
    }
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      json(res, 405, { error: 'method_not_allowed' });
      return true;
    }
    if (url.search) {
      json(res, 400, { error: 'unexpected_query' });
      return true;
    }

    if (pluginIntelligence) {
      // Only a configured owner reaches this branch. Existing GA4 cache is reused.
      let analytics = null;
      try { analytics = await load(); } catch { /* Missing evidence stays unknown. */ }
      let engineEvidence = null;
      try { engineEvidence = await readPluginEvidence({sourceSha:env.RENDER_GIT_COMMIT,token:env.GITHUB_TOKEN,now}); } catch { /* No evidence on failure. */ }
      if (!await authorized(req, res)) { json(res, 404, { error: 'not_found' }); return true; }
      let caiActUpdate=null;
      try { caiActUpdate=await readCaiActUpdates({now}); } catch { /* No fabricated update evidence. */ }
      if (!await authorized(req,res)) { json(res,404,{error:'not_found'}); return true; }
      json(res, 200, {...projectPluginIntelligence({
        runtimeIdentity: {sourceSha: env.RENDER_GIT_COMMIT, evidence:'RENDER_DEPLOYMENT_ENVIRONMENT'},
        analytics, engineEvidence, now: now(),
      }),caiActUpdate});
      return true;
    }

    if (diagnostic) {
      json(res, 200, Object.freeze({
        schema: 'CAPITAL_AI_GA4_OWNER_CONFIG_DIAGNOSTIC@1',
        status: 'CONFIG_DIAGNOSTIC_ONLY',
        ...diagnoseGa4RuntimeConfig(env),
      }));
      return true;
    }

    try {
      json(res, 200, await load(campaign ? 'x-campaign' : growth ? 'growth' : 'events'));
    } catch (error) {
      json(res, 503, {
        schema: campaign ? 'CAPITAL_AI_X_CAMPAIGN_GA4_READBACK@1' : growth ? 'CAPITAL_AI_GROWTH_GA4_READBACK@1' : 'CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1',
        status: 'EVIDENCE_UNAVAILABLE',
        error: 'google_analytics_readback_unavailable',
        reason: safeGa4FailureReason(error),
      });
    }
    return true;
  }

  return Object.freeze({ authorized, handle, load });
}
