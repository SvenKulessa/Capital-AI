import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {
  GA4_MCP_ALLOWED_TOOLS,
  createGoogleAnalyticsMcpClient,
} from './google-analytics-mcp.mjs';
import {
  buildGoogleAnalyticsReadback,
  buildGrowthGa4Readback,
  createGoogleAnalyticsReadback,
  safeGa4FailureReason,
  diagnoseGa4RuntimeConfig,
} from './google-analytics-readback.mjs';

const ownerId = '11111111-1111-4111-8111-111111111111';
const env = {
  CAPITAL_AI_RENDER_OWNER_USER_ID: ownerId,
  CAPITAL_AI_RENDER_OWNER_EMAIL: 'owner@example.test',
  GOOGLE_ANALYTICS_PROPERTY_NUMBER: '123456789',
};

function fakeClient(calls = []) {
  return {
    boundary() {
      return Object.freeze({
        provider: 'googleanalytics/google-analytics-mcp',
        package: 'analytics-mcp',
        version: '0.7.0',
        transport: 'stdio',
        command: '/opt/ga4-mcp/bin/analytics-mcp',
        allowedTools: GA4_MCP_ALLOWED_TOOLS,
        rawMcpEndpoint: false,
        mutationCapability: false,
      });
    },
    async listTools() { return GA4_MCP_ALLOWED_TOOLS; },
    async callTool(tool, args) {
      calls.push({ tool, args });
      if (tool === 'get_account_summaries') {
        return {
          account_summaries: [{
            account: 'accounts/secret-account-list-must-not-leak',
            property_summaries: [
              { property: 'properties/123456789' },
              { property: 'properties/999999999' },
            ],
          }],
        };
      }
      if (tool === 'get_property_details') {
        return {
          name: 'properties/123456789',
          display_name: 'Capital AI',
          time_zone: 'Europe/Berlin',
          currency_code: 'EUR',
        };
      }
      if (tool === 'run_realtime_report') {
        return {
          rows: [{
            dimension_values: [{ value: 'page_view' }],
            metric_values: [{ value: '2' }],
          }],
        };
      }
      return {
        rows: [
          { dimension_values: [{ value: 'page_view' }], metric_values: [{ value: '42' }] },
          { dimension_values: [{ value: 'login' }], metric_values: [{ value: '3' }] },
        ],
      };
    },
  };
}

function harness({
  identity = { userId: ownerId, email: 'owner@example.test', emailVerified: true },
  role = true,
  vars = env,
  client = fakeClient(),
  now = () => 1_800_000_000_000,
  readPluginEvidence,
  readCaiActUpdates=async()=>null,
} = {}) {
  const readback = createGoogleAnalyticsReadback({
    env: vars,
    client,
    now,
    readPluginEvidence,
    readCaiActUpdates,
    auth: {
      verify: async () => identity,
      authorizeIamRole: async () => role,
    },
  });

  async function request(method = 'GET', target = '/api/profile/google-analytics-readback') {
    const req = Object.assign(Readable.from([]), { method, headers: {} });
    const headers = {};
    const res = { setHeader: (key, value) => { headers[key.toLowerCase()] = value; } };
    let output;
    const handled = await readback.handle(
      req,
      res,
      new URL(target, 'https://capital-ai.online'),
      (_res, status, body) => { output = { status, body }; },
    );
    return { handled, headers, ...output };
  }

  return { request, readback };
}

test('GA4 MCP client exposes only the pinned read boundary before any process is started', async () => {
  let spawned = false;
  const client = createGoogleAnalyticsMcpClient({
    env: {},
    spawnImpl: () => { spawned = true; throw new Error('unexpected spawn'); },
  });
  assert.equal(client.boundary().version, '0.7.0');
  assert.deepEqual(client.boundary().allowedTools, GA4_MCP_ALLOWED_TOOLS);
  assert.equal(client.boundary().mutationCapability, false);
  await assert.rejects(() => client.callTool('delete_property', {}), /TOOL_NOT_ALLOWED/);
  assert.equal(spawned, false);
});

test('GA4 readback binds the configured property and exposes only aggregated event evidence', async () => {
  const calls = [];
  const snapshot = await buildGoogleAnalyticsReadback({
    client: fakeClient(calls),
    propertyNumber: '123456789',
    now: () => 1_800_000_000_000,
  });
  assert.equal(snapshot.status, 'PROVIDER_READ_VERIFIED');
  assert.equal(snapshot.property.resourceName, 'properties/123456789');
  assert.equal(snapshot.property.displayName, 'Capital AI');
  assert.equal(snapshot.eventEvidence.status, 'PAGE_VIEW_OBSERVED');
  assert.equal(snapshot.eventEvidence.realtimePageView, true);
  assert.equal(snapshot.eventEvidence.sevenDayPageView, true);
  assert.deepEqual(calls.map(entry => entry.tool), [
    'get_account_summaries',
    'get_property_details',
    'run_realtime_report',
    'run_report',
  ]);
  const sevenDayCall = calls.find(entry => entry.tool === 'run_report');
  assert.deepEqual(sevenDayCall?.args.date_ranges, [{ start_date: '6daysAgo', end_date: 'today' }]);
  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /secret-account-list-must-not-leak/);
  assert.doesNotMatch(serialized, /999999999/);
});

test('owner-only route is hidden from other identities and never calls GA4 when denied', async () => {
  const calls = [];
  const h = harness({
    identity: {
      userId: '22222222-2222-4222-8222-222222222222',
      email: 'other@example.test',
      emailVerified: true,
    },
    client: fakeClient(calls),
  });
  const response = await h.request();
  assert.equal(response.handled, true);
  assert.equal(response.status, 404);
  assert.equal(calls.length, 0);
});

test('owner-only route is GET-only, rejects query-driven reports and caches reads for five minutes', async () => {
  const calls = [];
  let closes = 0;
  let nowMs = 1_800_000_000_000;
  const client = fakeClient(calls);
  client.close = () => { closes++; };
  const h = harness({ client, now: () => nowMs });

  assert.equal((await h.request('POST')).status, 405);
  assert.equal((await h.request('GET', '/api/profile/google-analytics-readback?metric=users')).status, 400);

  const first = await h.request();
  assert.equal(first.status, 200);
  assert.equal(first.headers['cache-control'], 'private, no-store, max-age=0');
  assert.equal(calls.length, 4);
  assert.equal(closes, 1);

  nowMs += 299_999;
  assert.equal((await h.request()).status, 200);
  assert.equal(calls.length, 4);
  assert.equal(closes, 1);

  nowMs += 2;
  assert.equal((await h.request()).status, 200);
  assert.equal(calls.length, 8);
  assert.equal(closes, 2);
});

test('configured property mismatch fails closed before event reports', async () => {
  const calls = [];
  const client = fakeClient(calls);
  client.callTool = async (tool, args) => {
    calls.push({ tool, args });
    if (tool === 'get_account_summaries') {
      return { property_summaries: [{ property: 'properties/987654321' }] };
    }
    throw new Error('unexpected call');
  };
  await assert.rejects(
    () => buildGoogleAnalyticsReadback({ client, propertyNumber: '123456789' }),
    /PROPERTY_NOT_ACCESSIBLE/,
  );
  assert.deepEqual(calls.map(entry => entry.tool), ['get_account_summaries']);
});

test('GA4 property checks reject prefix collisions in account summaries', async () => {
  const calls = [];
  const client = fakeClient(calls);
  const original = client.callTool;
  client.callTool = async (tool, args) => {
    if (tool === 'get_account_summaries') {
      calls.push({ tool, args });
      return { account_summaries: [{ property_summaries: [{ property: 'properties/1234567890' }] }] };
    }
    return original(tool, args);
  };
  await assert.rejects(
    () => buildGoogleAnalyticsReadback({ client, propertyNumber: '123456789' }),
    /PROPERTY_NOT_ACCESSIBLE/,
  );
  assert.deepEqual(calls.map(entry => entry.tool), ['get_account_summaries']);
});

test('GA4 property detail checks reject a longer numeric property identifier', async () => {
  const calls = [];
  const client = fakeClient(calls);
  const original = client.callTool;
  client.callTool = async (tool, args) => {
    if (tool === 'get_property_details') {
      calls.push({ tool, args });
      return { name: 'properties/1234567890' };
    }
    return original(tool, args);
  };
  await assert.rejects(
    () => buildGoogleAnalyticsReadback({ client, propertyNumber: '123456789' }),
    /PROPERTY_DETAILS_NOT_BOUND/,
  );
  assert.deepEqual(calls.map(entry => entry.tool), ['get_account_summaries', 'get_property_details']);
});

test('GA4 readback rejects malformed counts rather than inventing measured zero', async () => {
  const client = fakeClient();
  const original = client.callTool;
  client.callTool = async (tool, args) => {
    if (tool === 'run_report' || tool === 'run_realtime_report') {
      return {
        rows: [{
          dimension_values: [{ value: 'page_view' }],
          metric_values: [{ value: '2invalid' }],
        }],
      };
    }
    return original(tool, args);
  };
  await assert.rejects(
    () => buildGoogleAnalyticsReadback({ client, propertyNumber: '123456789' }),
    /GA4_INVALID_EVENT_COUNT/,
  );
});


test('GA4 readback fails closed when provider omits an event count', async () => {
  const client = fakeClient();
  const original = client.callTool;
  client.callTool = async (tool, args) => {
    if (tool === 'run_realtime_report') return { rows: [{ dimension_values: [{ value: 'page_view' }], metric_values: [] }] };
    return original(tool, args);
  };
  await assert.rejects(
    () => buildGoogleAnalyticsReadback({ client, propertyNumber: '123456789' }),
    /GA4_INVALID_EVENT_COUNT/,
  );
});

test('owner-safe GA4 reasons never disclose raw provider errors or user content', async () => {
  assert.equal(safeGa4FailureReason(new Error('GA4_PROPERTY_NOT_ACCESSIBLE')), 'GA4_PROPERTY_NOT_ACCESSIBLE');
  assert.equal(safeGa4FailureReason(new Error('GA4_MCP_TIMEOUT_tools/call')), 'GA4_MCP_REQUEST_TIMEOUT');
  assert.equal(safeGa4FailureReason(new Error('GA4_MCP_REQUIRED_TOOL_MISSING_run_report')), 'GA4_REQUIRED_TOOL_MISSING');
  assert.equal(safeGa4FailureReason(new Error('GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED')), 'GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED');
  assert.equal(safeGa4FailureReason(new Error('GA4_MCP_SERVICE_ACCOUNT_JSON_KEY=private')), 'GA4_READBACK_FAILED');
  assert.equal(safeGa4FailureReason(new Error('contact owner@example.test')), 'GA4_READBACK_FAILED');
  assert.equal(safeGa4FailureReason({ message:'GA4_PROPERTY_NOT_ACCESSIBLE' }), 'GA4_READBACK_FAILED');
});

test('authenticated GA4 503 returns only the safe reason code', async () => {
  const h = harness({ vars: { ...env, GOOGLE_ANALYTICS_PROPERTY_NUMBER: '' } });
  const result = await h.request();
  assert.equal(result.status, 503);
  assert.equal(result.body.reason, 'GA4_PROPERTY_NUMBER_NOT_CONFIGURED');
  assert.equal(result.body.status, 'EVIDENCE_UNAVAILABLE');
  assert.doesNotMatch(JSON.stringify(result.body), /owner@example.test|123456789/);
});

test('unauthorized requests never expose GA4 diagnostics or start the provider', async () => {
  const calls = [];
  const h = harness({ identity: null, client: fakeClient(calls), vars: { ...env, GOOGLE_ANALYTICS_PROPERTY_NUMBER: '' } });
  const result = await h.request();
  assert.equal(result.status, 404);
  assert.equal(result.body.reason, undefined);
  assert.equal(calls.length, 0);
});

test('owner-only runtime config diagnostic returns only fixed codes and booleans without MCP calls', async () => {
  let calls = 0;
  const h = harness({
    vars: {
      ...env,
      GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON: '{"broken":"SECRET_VALUE"',
      GOOGLE_ANALYTICS_CLOUD_PROJECT: 'test-project',
      RENDER_API_KEY: 'SENSITIVE_RENDER_API_KEY',
    },
    client: {
      listTools: async () => { calls++; throw Error('must not run MCP'); },
      close: () => { calls++; },
    },
  });
  const result = await h.request('GET', '/api/profile/google-analytics-config-diagnostic');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    schema: 'CAPITAL_AI_GA4_OWNER_CONFIG_DIAGNOSTIC@1',
    status: 'CONFIG_DIAGNOSTIC_ONLY',
    JSON_VALID: false,
    PROJECT_MATCH: null,
    reason: 'GA4_MCP_SERVICE_ACCOUNT_INVALID_JSON',
  });
  assert.equal(result.headers['cache-control'], 'private, no-store, max-age=0');
  assert.equal(calls, 0);
  assert.doesNotMatch(JSON.stringify(result.body), /SECRET_VALUE|RENDER_API_KEY|test-project|email|private_key/);
});

test('owner config diagnostic fails closed for unauthorized, unverified, wrong role, unsafe method and query', async () => {
  const route = '/api/profile/google-analytics-config-diagnostic';
  assert.equal((await harness({identity: null}).request('GET', route)).status, 404);
  assert.equal((await harness({identity: {userId: ownerId, email: 'owner@example.test', emailVerified: false}}).request('GET', route)).status, 404);
  assert.equal((await harness({role: false}).request('GET', route)).status, 404);
  assert.equal((await harness().request('POST', route)).status, 405);
  assert.equal((await harness().request('GET', route + '?include=private_key')).status, 400);
  assert.equal((await harness().request('GET', '/api/profile/ga4-config-diagnostic')).handled, false);
});

test('GA4 config diagnostic checks JSON syntax, shape, and project binding without leaking any values', () => {
  const secret = 'SYNTHETIC_PRIVATE_KEY_NEVER_OUTPUT';
  const account = JSON.stringify({
    type: 'service_account', project_id: 'test-project',
    client_email: 'secret@example.invalid', private_key: secret,
  });
  assert.deepEqual(diagnoseGa4RuntimeConfig({
    GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON: account,
    GOOGLE_ANALYTICS_CLOUD_PROJECT: 'test-project',
  }), {JSON_VALID:true, PROJECT_MATCH:true, reason:'GA4_CONFIG_VALID'});
  assert.deepEqual(diagnoseGa4RuntimeConfig({
    GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON: account,
    GOOGLE_ANALYTICS_CLOUD_PROJECT: 'wrong-project',
  }), {JSON_VALID:true, PROJECT_MATCH:false, reason:'GA4_MCP_PROJECT_MISMATCH'});
  const tests = [
    [{}, 'GA4_MCP_SERVICE_ACCOUNT_NOT_CONFIGURED'],
    [{GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON: '{invalid'}, 'GA4_MCP_SERVICE_ACCOUNT_INVALID_JSON'],
    [{GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON: JSON.stringify(account)}, 'GA4_MCP_SERVICE_ACCOUNT_INVALID'],
    [{GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON: JSON.stringify({type:'authorized_user'})}, 'GA4_MCP_SERVICE_ACCOUNT_INVALID'],
    [{GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON: account}, 'GA4_MCP_CLOUD_PROJECT_NOT_CONFIGURED'],
  ];
  for (const [values, reason] of tests) {
    const output = diagnoseGa4RuntimeConfig(values);
    assert.equal(output.reason, reason);
    assert.deepEqual(Object.keys(output).sort(), ['JSON_VALID', 'PROJECT_MATCH', 'reason'].sort());
    assert.doesNotMatch(JSON.stringify(output), /SYNTHETIC_PRIVATE_KEY|secret@example|test-project|private_key/);
  }
});

const growthRoute = '/api/profile/growth-intelligence/ga4-readback';
function growthClient(calls = [], report = {
  metric_headers: [{ name: 'sessions' }, { name: 'engagedSessions' }],
  row_count: 1, rows: [{ metric_values: [{ value: '10' }, { value: '3' }] }],
}) {
  const client = fakeClient(calls);
  const original = client.callTool;
  client.callTool = async (tool, args) => {
    if (tool === 'run_report' && args.metrics?.[0] === 'sessions') {
      calls.push({ tool, args });
      return report;
    }
    return original(tool, args);
  };
  return client;
}
test('growth GA4 route is owner-only, fixed aggregate query, and independently cached', async () => {
  const calls = [];
  const h = harness({ client: growthClient(calls) });
  assert.equal((await harness({ identity: null, client: growthClient(calls) }).request('GET', growthRoute)).status, 404);
  assert.equal((await h.request('POST', growthRoute)).status, 405);
  assert.equal((await h.request('GET', growthRoute + '?property=999')).status, 400);
  assert.equal(calls.length, 0);
  const result = await h.request('GET', growthRoute);
  assert.equal(result.status, 200);
  assert.equal(result.headers['cache-control'], 'private, no-store, max-age=0');
  assert.equal(result.body.schema, 'CAPITAL_AI_GROWTH_GA4_READBACK@1');
  assert.deepEqual(result.body.metrics, { sessions: 10, engagedSessions: 3 });
  assert.equal(result.body.publicPublishAllowed, false);
  assert.equal(result.body.attributionAuthority, 'SEPARATE_FROM_UMAMI_GSC_SOCIAL');
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2].args.date_ranges, [{ start_date: '7daysAgo', end_date: 'yesterday' }]);
  assert.deepEqual(calls[2].args.dimensions, []);
  assert.doesNotMatch(JSON.stringify(result.body), /secret-account-list-must-not-leak|999999999/);
  await h.request('GET', growthRoute);
  assert.equal(calls.length, 3);
  assert.equal((await h.request()).status, 200);
  assert.equal(calls.length, 7);
});
test('growth GA4 missing rows are unknown, not a synthetic zero', async () => {
  const report = { metricHeaders: [{ name: 'sessions' }, { name: 'engagedSessions' }], rowCount: 0 };
  const result = await buildGrowthGa4Readback({ client: growthClient([], report), propertyNumber: '123456789' });
  assert.equal(result.status, 'NOT_PROVEN_NO_ROWS');
  assert.equal(result.metrics, null);
});
test('growth GA4 rejects malformed, inconsistent and unexpected metric responses', async () => {
  for (const report of [
    {},
    { metricHeaders: [{ name: 'engagedSessions' }, { name: 'sessions' }], rows: [] },
    { metricHeaders: [{ name: 'sessions' }, { name: 'engagedSessions' }], rowCount: 2, rows: [] },
    { metricHeaders: [{ name: 'sessions' }, { name: 'engagedSessions' }], rows: [{ metricValues: [{ value: '1' }, { value: '2' }] }] },
    { metricHeaders: [{ name: 'sessions' }, { name: 'engagedSessions' }], rows: [{ metricValues: [{ value: '1' }, { value: 'private-secret' }] }] },
  ]) {
    const h = harness({ client: growthClient([], report) });
    const result = await h.request('GET', growthRoute);
    assert.equal(result.status, 503);
    assert.equal(result.body.reason, 'GA4_GROWTH_INVALID_REPORT');
    assert.doesNotMatch(JSON.stringify(result.body), /private-secret/);
  }
});
test('growth GA4 refuses cross-property reads before querying metrics', async () => {
  const calls = [];
  await assert.rejects(() => buildGrowthGa4Readback({
    client: growthClient(calls), propertyNumber: '1234567890',
  }), /PROPERTY_NOT_ACCESSIBLE/);
  assert.equal(calls.length, 1);
});
test('growth GA4 and legacy readback never share a concurrent client session', async () => {
  const calls = [];
  const h = harness({ client: growthClient(calls) });
  const pending = h.request('GET', growthRoute);
  // Start both through the same authenticated handler.
  const [growth, events] = await Promise.all([pending, h.request()]);
  assert.equal(growth.status, 200);
  assert.equal(events.status, 503);
  assert.equal(events.body.reason, 'GA4_READBACK_BUSY');
  assert.equal((await h.request()).status, 200);
});

const xCampaignRoute='/api/profile/growth-intelligence/x-campaign-readback';
const xReport=()=>({dimensionHeaders:['sessionManualSource','sessionManualMedium','sessionManualCampaignName','sessionManualAdContent'].map(name=>({name})),
  metricHeaders:[{name:'sessions'},{name:'engagedSessions'}],rowCount:2,rows:[
    {dimensionValues:['x','social','capital-ai-growth-20261120','CAP-GROW-005'].map(value=>({value})),metricValues:[{value:'10'},{value:'3'}]},
    {dimensionValues:['other','social','unrelated','other-content'].map(value=>({value})),metricValues:[{value:'200'},{value:'100'}]}]});
test('X GA4 cohort readback is owner-only, bounded, exact and separately cached',async()=>{
  const calls=[],h=harness({client:growthClient(calls,xReport())});
  assert.equal((await harness({identity:null,client:growthClient(calls,xReport())}).request('GET',xCampaignRoute)).status,404);
  assert.equal((await h.request('GET',xCampaignRoute+'?campaign=other')).status,400);
  assert.equal((await h.request('POST',xCampaignRoute)).status,405);
  assert.equal(calls.length,0);
  const r=await h.request('GET',xCampaignRoute);
  assert.equal(r.status,200);assert.deepEqual(r.body.metrics,{sessions:10,engagedSessions:3});
  assert.equal(r.body.registrations,null);assert.equal(r.body.paidSubscriptions,null);
  assert.equal(r.body.attributionAuthority,'SESSION_UTM_ONLY');assert.equal(r.body.publicPublishAllowed,false);
  assert.doesNotMatch(JSON.stringify(r.body),/unrelated|other-content/);
  assert.equal(calls[2].args.limit,100);
  await h.request('GET',xCampaignRoute);assert.equal(calls.length,3);
});
test('X campaign GA4 readback rejects partial, duplicate, thresholded and malformed reports',async()=>{
  const base=xReport();
  for(const raw of [{...base,rowCount:101},{...base,rows:[base.rows[0],base.rows[0]]},
    {...base,metadata:{subjectToThresholding:true}},
    {...base,dimensionHeaders:base.dimensionHeaders.slice(1)},
    {...base,rows:[{...base.rows[0],metricValues:[{value:'1'},{value:'2'}]},base.rows[1]]}]){
    const r=await harness({client:growthClient([],raw)}).request('GET',xCampaignRoute);
    assert.equal(r.status,503);assert.equal(r.body.reason,'GA4_GROWTH_INVALID_REPORT');
  }
  const r=await harness({client:growthClient([],{...base,rowCount:1,rows:[base.rows[1]]})}).request('GET',xCampaignRoute);
  assert.equal(r.status,200);assert.equal(r.body.status,'NOT_PROVEN_NO_ROWS');assert.equal(r.body.metrics,null);
});

// Compatibility regressions; independent IDs (original EDDY mapping not recovered).
test('GA4 compatibility: missing event dimensions are equivalent; real zero preserved', async () => {
  for (const value of ['(not set)', '', null]) {
    const client = fakeClient();
    const original = client.callTool;
    client.callTool = async (tool, args) => tool === 'run_report' || tool === 'run_realtime_report'
      ? { rows: [
        {dimensionValues:[{value}],metricValues:[{value:'9'}]},
        {dimensionValues:[{value:'page_view'}],metricValues:[{value:'0'}]},
        {dimensionValues:[{value:'(other)'}],metricValues:[{value:'1'}]},
      ] } : original(tool,args);
    const out = await buildGoogleAnalyticsReadback({client,propertyNumber:'123456789'});
    assert.deepEqual(out.sevenDay.events,[{eventName:'page_view',eventCount:0},{eventName:'(other)',eventCount:1}]);
    assert.equal(out.eventEvidence.sevenDayPageView,false);
  }
});
test('GA4 compatibility: omitted dimension fails closed and absent metric is never zero', async () => {
  for (const [dimension,metric,reason] of [[{}, {value:'1'}, /GA4_INVALID_DIMENSION/],[{value:''},{},/GA4_INVALID_EVENT_COUNT/]]) {
    const client=fakeClient(), original=client.callTool;
    client.callTool=async(tool,args)=>tool==='run_realtime_report'
      ? {rows:[{dimensionValues:[dimension],metricValues:[metric]}]} : original(tool,args);
    await assert.rejects(buildGoogleAnalyticsReadback({client,propertyNumber:'123456789'}),reason);
  }
});
test('GA4 compatibility: empty unrelated X dimensions do not suppress a valid cohort', async () => {
  for(const value of ['(not set)','',null]){
    const raw=xReport();
    raw.rows[1].dimensionValues[0]={value};
    const r=await harness({client:growthClient([],raw)}).request('GET',xCampaignRoute);
    assert.equal(r.status,200);
    assert.deepEqual(r.body.metrics,{sessions:10,engagedSessions:3});
  }
  for(const cell of [{},{value:'(other)'}]){
    const raw=xReport();raw.rows[1].dimensionValues[0]=cell;
    assert.equal((await harness({client:growthClient([],raw)}).request('GET',xCampaignRoute)).status,503);
  }
});

test('plugin intelligence denies foreign owner, role and query before provider calls', async()=>{
  const route='/api/profile/analytics-hub/plugin-intelligence', calls=[];
  for(const options of [{identity:null},{identity:{userId:'other',email:'owner@example.test',emailVerified:true}},{role:false}]){
    assert.equal((await harness({...options,client:fakeClient(calls)}).request('GET',route)).status,404);
  }
  const h=harness({client:fakeClient(calls)});
  assert.equal((await h.request('POST',route)).status,405);
  assert.equal((await h.request('GET',route+'?sourceSha=forged')).status,400);
  assert.equal(calls.length,0);
});
test('plugin intelligence reuses GA4 cache and never promotes runtime SHA to host proof',async()=>{
  const calls=[], sha='a'.repeat(40), route='/api/profile/analytics-hub/plugin-intelligence';
  const h=harness({vars:{...env,RENDER_GIT_COMMIT:sha},client:fakeClient(calls)});
  await h.request();
  const result=await h.request('GET',route);
  assert.equal(result.status,200);assert.equal(calls.length,4);
  assert.equal(result.body.authorityGranted,false);assert.equal(result.body.analytics.state,'CURRENT');
  assert.equal(result.body.rows.length,6);
  assert.equal(result.body.rows[1].sourceSha,sha);
  assert.ok(result.body.rows.every(row=>row.state==='RELEASE_NOT_PROVEN'&&row.clientCatalog==='NOT_PROVEN'&&row.automaticHostRefresh===false));
  assert.equal(result.body.rows[0].sourceSha,null);assert.equal(result.body.rows[2].sourceSha,null);
});
test('plugin intelligence rejects malformed SHA and missing provider evidence',async()=>{
  const h=harness({vars:{...env,RENDER_GIT_COMMIT:'forged',GOOGLE_ANALYTICS_PROPERTY_NUMBER:''}});
  const r=await h.request('GET','/api/profile/analytics-hub/plugin-intelligence');
  assert.equal(r.status,200);assert.equal(r.body.analytics.state,'NOT_PROVEN');
  assert.ok(r.body.rows.every(row=>row.sourceSha===null&&row.authorityGranted!==true));
});

// Python stdlib zipfile-generated fixtures: stored, deflate, streaming data descriptor.
const realZipFixtures=[
'UEsDBBQAAAAAAABgj13+zV+7BwEAAAcBAAAaAAAAcGx1Z2luLWxpdmUtZGlzY292ZXJ5Lmpzb257InJlbGVhc2UiOnsic2NoZW1hIjoiQ0FQSVRBTF9BSV9FTkdJTkVfUkVMRUFTRV9FVklERU5DRUAxIiwic291cmNlU2hhIjoiYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYSIsIm9ic2VydmVkQXQiOiIyMDI3LTAxLTE1VDA4OjAwOjAwWiIsImF1dG9tYXRpY0luc3RhbGwiOmZhbHNlLCJhdXRvbWF0aWNBY3RpdmF0aW9uIjpmYWxzZSwiYXV0b01lcmdlIjpmYWxzZSwiYWRkaXRpb25hbEJ1ZGdldEV1ciI6MCwiY2FuZGlkYXRlcyI6W119fVBLAQIUAxQAAAAAAABgj13+zV+7BwEAAAcBAAAaAAAAAAAAAAAAAACAAQAAAABwbHVnaW4tbGl2ZS1kaXNjb3ZlcnkuanNvblBLBQYAAAAAAQABAEgAAAA/AQAAAAA=',
'UEsDBBQAAAAIAABgj13+zV+7rgAAAAcBAAAaAAAAcGx1Z2luLWxpdmUtZGlzY292ZXJ5Lmpzb26Ni8EKwjAQRP9lzwqpIEpORl0kUIuoeFCkrMmqhdhCkvZS/HfjSb05zGGYmdeDZ8cUGGQPwdz5QSBhoTZ6r/JS6RKLlS6w3GKOaoclHvQSiwXOMhhAaFpveHd/I/SnEtZcAvuOrYqJG4nRZCiyYTbei6kUIvmYPtTG5kGxMroOkZwDeSUX+GtQJlZdCk39s63Z3/jTWFu9L+Tmrb1xxNaDFAMwVNvKUuQA8nR+Pl9QSwECFAMUAAAACAAAYI9d/s1fu64AAAAHAQAAGgAAAAAAAAAAAAAAgAEAAAAAcGx1Z2luLWxpdmUtZGlzY292ZXJ5Lmpzb25QSwUGAAAAAAEAAQBIAAAA5gAAAAAA',
'UEsDBBQACAAIAABgj10AAAAAAAAAAAAAAAAaAAAAcGx1Z2luLWxpdmUtZGlzY292ZXJ5Lmpzb26Ni8EKwjAQRP9lzwqpIEpORl0kUIuoeFCkrMmqhdhCkvZS/HfjSb05zGGYmdeDZ8cUGGQPwdz5QSBhoTZ6r/JS6RKLlS6w3GKOaoclHvQSiwXOMhhAaFpveHd/I/SnEtZcAvuOrYqJG4nRZCiyYTbei6kUIvmYPtTG5kGxMroOkZwDeSUX+GtQJlZdCk39s63Z3/jTWFu9L+Tmrb1xxNaDFAMwVNvKUuQA8nR+Pl9QSwcI/s1fu64AAAAHAQAAUEsBAhQDFAAIAAgAAGCPXf7NX7uuAAAABwEAABoAAAAAAAAAAAAAAIABAAAAAHBsdWdpbi1saXZlLWRpc2NvdmVyeS5qc29uUEsFBgAAAAABAAEASAAAAPYAAAAAAA=='
].map(x=>Buffer.from(x,'base64'));
test('CV07 real ZIP digest, CRC, single entry and bounds',async()=>{
 const {decodePluginEvidenceZip}=await import('../shared/plugin-intelligence-readback.mjs');
 const {createHash}=await import('node:crypto');const hash=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
 for(const zip of realZipFixtures)assert.equal(decodePluginEvidenceZip(zip,hash(zip)).release.sourceSha,'a'.repeat(40));
 const zip=realZipFixtures[0];assert.throws(()=>decodePluginEvidenceZip(zip,'sha256:'+'0'.repeat(64)));
 const bad=Buffer.from(zip);bad[60]^=1;assert.throws(()=>decodePluginEvidenceZip(bad,hash(bad)));
 const multi=Buffer.from(zip);multi.writeUInt16LE(2,multi.length-12);assert.throws(()=>decodePluginEvidenceZip(multi,hash(multi)));
 const descriptor=Buffer.from(realZipFixtures[2]);descriptor[234]^=1;assert.throws(()=>decodePluginEvidenceZip(descriptor,hash(descriptor)));
 assert.throws(()=>decodePluginEvidenceZip(Buffer.alloc(262145),hash(Buffer.alloc(262145))));
});
test('CV08 exact source and freshness enforced',async()=>{
 const {projectEngineArtifact}=await import('../shared/plugin-intelligence-readback.mjs');
 const now=1800000000000,sourceSha='a'.repeat(40),release={schema:'CAPITAL_AI_ENGINE_RELEASE_EVIDENCE@1',sourceSha,observedAt:new Date(now).toISOString(),automaticInstall:false,automaticActivation:false,autoMerge:false,additionalBudgetEur:0,candidates:[]};
 assert.equal(projectEngineArtifact({release},sourceSha,now).state,'ARTIFACT_OBSERVED');
 assert.equal(projectEngineArtifact({release},'b'.repeat(40),now).state,'NOT_PROVEN');
 assert.equal(projectEngineArtifact({release},sourceSha,now+86400001).state,'NOT_PROVEN');
 assert.equal(projectEngineArtifact({release},sourceSha,now-1).state,'NOT_PROVEN');
});
test('CV09 foreign owner cannot trigger artifact reader',async()=>{
 let calls=0;const h=harness({identity:null,readPluginEvidence:async()=>{calls++;return null;}});
 assert.equal((await h.request('GET','/api/profile/analytics-hub/plugin-intelligence')).status,404);assert.equal(calls,0);
});
test('CV10 artifact projection cannot grant installation or authority',async()=>{
 const {projectEngineArtifact}=await import('../shared/plugin-intelligence-readback.mjs');const now=1800000000000,sourceSha='a'.repeat(40),release={schema:'CAPITAL_AI_ENGINE_RELEASE_EVIDENCE@1',sourceSha,observedAt:new Date(now).toISOString(),automaticInstall:true,automaticActivation:false,autoMerge:false,additionalBudgetEur:0,candidates:[]};
 const out=projectEngineArtifact({release},sourceSha,now);assert.equal(out.state,'NOT_PROVEN');assert.equal(out.installationAllowed,false);assert.equal(out.authorityGranted,false);
});

test('CV11 provider HTTP full chain and credential isolation',async()=>{
 const {readPluginEvidenceArtifact}=await import('../shared/plugin-intelligence-readback.mjs');const {createHash}=await import('node:crypto');
 const zip=realZipFixtures[2],now=1800000000000,sourceSha='a'.repeat(40),stamp=new Date(now).toISOString(),repoId=1293009324;
 const run={id:123,head_sha:sourceSha,head_branch:'main',repository:{id:repoId},head_repository:{id:repoId},path:'.github/workflows/daily-dependency-security-watch.yml',event:'schedule',status:'completed',conclusion:'success',updated_at:stamp};
 const artifact={id:456,name:'plugin-live-discovery-123',expired:false,size_in_bytes:zip.length,digest:'sha256:'+createHash('sha256').update(zip).digest('hex'),created_at:stamp,workflow_run:{id:123,head_sha:sourceSha,repository_id:repoId,head_repository_id:repoId,head_branch:'main'}};
 const target='https://fixture.blob.core.windows.net/path?signature=fixture';
 async function scenario(change={}){
  const calls=[];const out=await readPluginEvidenceArtifact({sourceSha,token:'fixture-token',now:()=>now,fetchImpl:async(url,opts)=>{
   calls.push({url,opts});const n=calls.length;
   if(n===1)return new Response(JSON.stringify({workflow_runs:[{...run,...change.run}]}),{status:change.status||200});
   if(n===2)return new Response(JSON.stringify({total_count:1,artifacts:[{...artifact,...change.artifact}]}));
   if(n===3)return new Response(null,{status:302,headers:{location:change.target||target}});
   if(n===4)return new Response(change.zip||zip);
   throw Error('unexpected request');
  }});return {out,calls};
 }
 const ok=await scenario();assert.equal(ok.out.state,'ARTIFACT_OBSERVED');assert.equal(ok.calls.length,4);
 assert.equal(ok.calls[0].url,'https://api.github.com/repos/SvenKulessa/Capital-AI/actions/workflows/daily-dependency-security-watch.yml/runs?branch=main&head_sha='+sourceSha+'&status=completed&per_page=5');
 assert.equal(ok.calls[1].url,'https://api.github.com/repos/SvenKulessa/Capital-AI/actions/runs/123/artifacts?name=plugin-live-discovery-123&per_page=10');
 assert.equal(ok.calls[2].url,'https://api.github.com/repos/SvenKulessa/Capital-AI/actions/artifacts/456/zip');
 assert.equal(ok.calls[3].url,target);assert.equal(ok.calls[2].opts.redirect,'manual');assert.equal(ok.calls[3].opts.redirect,'error');
 for(const c of ok.calls.slice(0,3))assert.equal(c.opts.headers.Authorization,'Bearer fixture-token');
 assert.equal(ok.calls[3].opts.headers,undefined);assert.equal(JSON.stringify(ok.out).includes('fixture-token'),false);
 for(const [change,count] of [[{status:403},1],[{run:{head_sha:'b'.repeat(40)}},1],[{run:{updated_at:new Date(now-86400001).toISOString()}},1],[{artifact:{expired:true}},2],[{artifact:{workflow_run:null}},2],[{target:'https://evil.example/zip'},3],[{target:'https://fixture.blob.core.windows.net.evil.example/zip'},3],[{artifact:{digest:'sha256:'+'0'.repeat(64)}},4],[{zip:Buffer.alloc(262145)},4]]){
  const bad=await scenario(change);assert.equal(bad.out.state,'NOT_PROVEN');assert.equal(bad.calls.length,count);assert.equal(bad.out.authorityGranted,false);
 }
});

test('R05 owner update readback is authorized and never invoked for foreign profile',async()=>{let calls=0;const readCaiActUpdates=async()=>{calls++;return {schema:'CAI_ACT_UPDATE_STATUS@1',hostState:'NOT_PROVEN'};};const route='/api/profile/analytics-hub/plugin-intelligence';assert.equal((await harness({identity:null,readCaiActUpdates}).request('GET',route)).status,404);assert.equal(calls,0);const out=await harness({readCaiActUpdates}).request('GET',route);assert.equal(out.status,200);assert.equal(out.body.caiActUpdate.hostState,'NOT_PROVEN');assert.equal(calls,1);});
