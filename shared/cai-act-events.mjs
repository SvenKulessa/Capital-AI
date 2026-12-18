// Production CAI-ACT OAuth connection and opt-in owner-only read-only UI. Retired agent enrollment and transport cannot be enabled by environment flags.
import { scrypt } from 'node:crypto';
const oauthResource = 'https://capital-ai-uvsl.onrender.com/api/cai-act/mcp';
const oauthMetadataPath = '/.well-known/oauth-protected-resource/api/cai-act/mcp';
const oauthIssuer = 'https://ryzywoktpmyhwzxmstyu.supabase.co/auth/v1';
const hex = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s) && !/^0+$/.test(s);
const record = (obj) => !!obj && typeof obj === 'object' && !Array.isArray(obj);
const exact = (obj, keys) =>
  record(obj) && Object.keys(obj).length === keys.length && keys.every((k) => Object.hasOwn(obj, k));
const check = (ok) => {
  if (!ok) throw new Error('Rejected');
};
const modernVersion = '2026-07-28';
const legacyVersions = ['2025-03-26','2025-06-18','2025-11-25'];
const protocolKey = 'io.modelcontextprotocol/protocolVersion';
const capabilitiesKey = 'io.modelcontextprotocol/clientCapabilities';
const clientInfoKey = 'io.modelcontextprotocol/clientInfo';
function modernRequest(req, msg) {
  const header = req.headers['mcp-protocol-version'];
  const version = msg.params?._meta?.[protocolKey];
  return msg.method === 'server/discover' ||
    (header !== undefined && !legacyVersions.includes(header)) ||
    (version !== undefined && !legacyVersions.includes(version)) ||
    (header === undefined && version === undefined &&
      (req.headers['mcp-method'] !== undefined || req.headers['mcp-name'] !== undefined));
}
// HTTP mirrors are consistency checks only, never platform or role evidence.
function singleHeader(req, name) {
  const value = req.headers[name];
  if (typeof value !== 'string' || value.length > 2048 ||
      (req.headersDistinct && req.headersDistinct[name]?.length !== 1)) return null;
  return value;
}
function decodeMcpName(value) {
  if (value === null) return null;
  if (!value.startsWith('=?base64?') || !value.endsWith('?=')) return value;
  const encoded = value.slice(9,-2);
  if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  const bytes = Buffer.from(encoded,'base64');
  if (bytes.toString('base64') !== encoded) return null;
  try { return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes); } catch { return null; }
}

export function createEventsEndpoint(env, { now = Date.now, admitOAuth, privateWorkbench } = {}) {
  let pendingObservationDigests = 0;
  const prefix = 'CAI_ACT_';
  const config = (name) => env[prefix + name];
  // Bootstrap is discovery only, never token validation or transport admission.
  // Keep the legacy pilot inaccessible while this separate mode is selected.
  const oauthBootstrap = () => config('OAUTH_BOOTSTRAP_ENABLED') === 'true';
  function metadata(req, res) {
    if (req.url?.split('?')[0] !== oauthMetadataPath) return false;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    if (!oauthBootstrap() || req.url !== oauthMetadataPath) {
      res.writeHead(404);
      res.end();
    } else if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      res.writeHead(405);
      res.end();
    } else {
      res.writeHead(200);
      res.end(JSON.stringify({ resource: oauthResource, authorization_servers: [oauthIssuer] }));
    }
    return true;
  }
  // A diagnostic only: MCP metadata is request data, not a trusted chat or role claim.
  const conversationProbe = () => oauthBootstrap() &&
    config('OAUTH_ADMISSION_ENABLED') === 'true' &&
    config('OAUTH_CONVERSATION_PROBE_ENABLED') === 'true';
  async function observeConversation(params, admission) {
    const proof = admission.verifiedIdentity;
    check(proof && hex(proof.sha256) && Number.isSafeInteger(proof.expiresAtMs) && proof.expiresAtMs > now());
    const meta = params._meta;
    const valid = value => typeof value === 'string' && value.length > 0 &&
      value.length <= 512 && value.trim() === value && value.isWellFormed() &&
      !/[\u0000-\u001f\u007f-\u009f]/.test(value);
    const subject = record(meta) && Object.hasOwn(meta, 'openai/subject') ? meta['openai/subject'] : null;
    const session = record(meta) && Object.hasOwn(meta, 'openai/session') ? meta['openai/session'] : null;
    const observed = valid(subject) && valid(session);
    let conversationObservationSha256 = null;
    if (observed) {
      // Connection-scoped metadata correlation, not an OAuth password verifier.
      // Use a versioned, bounded KDF rather than a fast hash of the admission proof.
      check(pendingObservationDigests < 2);
      pendingObservationDigests++;
      try {
        const salt = Buffer.from('CAI-ACT/CONVERSATION-OBSERVATION/v2\0' + proof.sha256, 'utf8');
        conversationObservationSha256 = await new Promise((resolve, reject) => {
          scrypt(JSON.stringify([subject, session]), salt, 32,
            { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 },
            (error, derived) => error ? reject(error) : resolve(derived.toString('hex')));
        });
        check(proof.expiresAtMs > now());
      } finally {
        pendingObservationDigests--;
      }
    }
    return {
      observationStatus: observed ? 'UNTRUSTED_METADATA_OBSERVED' : 'NOT_PROVEN',
      connectionIdentitySha256: proof.sha256,
      conversationObservationSha256,
      conversationObservationAlgorithm: 'SCRYPT_N16384_R8_P5_V2',
      metadataAuthenticity: 'NOT_PROVEN',
      targetChatBinding: 'NOT_PROVEN',
      authorityGranted: false,
      transportAllowed: false,
      receipt: 'DIAGNOSTIC_ONLY_NOT_CHAT_BINDING'
    };
  }
  const workbenchFor = admission => config('PRIVATE_WORKBENCH_ENABLED') === 'true' &&
    admission?.privateWorkbenchAllowed === true && admission?.verifiedIdentity?.expiresAtMs > now()
    ? privateWorkbench : undefined;
  const capabilitiesFor = workbench => workbench ? {tools:{},resources:{}} : {tools:{}};
  function oauthToolCatalog(workbench) {
    const tools = [{ name: 'cai_act_connection_status',
      description: 'Read verified OAuth connection state and allowlisted runtime flags, source SHA and server tool names. Does not grant roles, execute actions, send prompts or acknowledge delivery.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }];
    if (conversationProbe()) tools.push({
      name:'cai_act_conversation_probe',
      description:'Read an untrusted conversation correlation digest. No chat identity, role, subscription or transport is granted.',
      inputSchema:{type:'object',properties:{},additionalProperties:false},
      annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
    });
    if (workbench) tools.push(workbench.tool());
    return tools;
  }
  const oauthStatus = () => ({ authenticated: true, authorityGranted: false, transportAllowed: false,
    targetChatBinding: 'NOT_PROVEN', receipt: 'CONNECTION_CHECK_ONLY' });
  // Only authenticated status calls receive this fixed, non-authorizing projection.
  // Never serialize the environment, request metadata, tokens or enrollment pins.
  function oauthRuntimeStatus(modern = false, workbench) {
    const flagNames = ['OAUTH_BOOTSTRAP_ENABLED','OAUTH_ADMISSION_ENABLED',
      'OAUTH_MCP2_DISCOVERY_ENABLED','OAUTH_MCP2_ENROLLMENT_ENABLED','OAUTH_CONVERSATION_PROBE_ENABLED',
      'OAUTH_BINDING_ENABLED','ENABLED'];
    const flags = Object.fromEntries(flagNames.map(name => {
      const value = config(name);
      return [prefix + name, value === 'true' || value === 'false' ? value :
        value === undefined ? 'UNSET' : 'INVALID'];
    }));
    const source = env.RENDER_GIT_COMMIT;
    const sourceSha = typeof source === 'string' && source.length === 40 &&
      /^[a-f0-9]{40}$/.test(source) && !/^0+$/.test(source) ? source : null;
    return {...oauthStatus(), runtimeReadback:{
      schema:'CAI_ACT_RUNTIME_READBACK@1',
      sourceSha, sourceShaStatus:sourceSha === null ? 'NOT_PROVEN' : 'REPORTED_BY_RUNTIME_ENV',
      protocolLane:modern ? 'MCP2' : 'LEGACY_OAUTH',
      flags,
      effective:{
        conversationProbe:conversationProbe(),
        mcp2Discovery:oauthBootstrap() && config('OAUTH_ADMISSION_ENABLED') === 'true' &&
          config('OAUTH_MCP2_DISCOVERY_ENABLED') === 'true',
        legacyEnrollmentFlagGate:false,
        mcp2EnrollmentFlagGate:false,
        optionalLaneConflict:false,
        agentTenantAuthority:'RETIRED',
        orchesterAutotransport:'RETIRED'
      },
      offeredTools:oauthToolCatalog(workbench).map(tool => tool.name),
      catalogScope:'SERVER_CURRENT_PROTOCOL_ONLY',
      clientCatalogVerified:false
    }};
  }

  async function modernOAuth(req, msg, admission, respond) {
    if (!oauthBootstrap() || config('OAUTH_ADMISSION_ENABLED') !== 'true' ||
        config('OAUTH_MCP2_DISCOVERY_ENABLED') !== 'true') {
      return respond(400,{error:'mcp_modern_disabled'});
    }
    const id = typeof msg.id === 'string' || Number.isSafeInteger(msg.id) ? msg.id : null;
    const fail = (status,code,message,data) => respond(status,{jsonrpc:'2.0',id,error:{
      code,message,...(data ? {data} : {})
    }});
    if (id === null) return fail(400,-32600,'Invalid request');
    const p = msg.params;
    const meta = p?._meta;
    const headerVersion = singleHeader(req,'mcp-protocol-version');
    const methodHeader = singleHeader(req,'mcp-method');
    if (!record(meta) || typeof meta[protocolKey] !== 'string' || !record(meta[capabilitiesKey])) {
      return fail(400,-32602,'Missing or invalid request metadata');
    }
    if (headerVersion === null || headerVersion !== meta[protocolKey] || methodHeader !== msg.method) {
      return fail(400,-32020,'Header mismatch');
    }
    if (headerVersion !== modernVersion) {
      return fail(400,-32022,'Unsupported protocol version',{supported:[modernVersion],requested:headerVersion});
    }
    if (Object.hasOwn(meta,clientInfoKey) && (!record(meta[clientInfoKey]) ||
        typeof meta[clientInfoKey].name !== 'string' || !meta[clientInfoKey].name ||
        typeof meta[clientInfoKey].version !== 'string' || !meta[clientInfoKey].version)) {
      return fail(400,-32602,'Invalid client metadata');
    }
    if (['tools/call','resources/read','prompts/get'].includes(msg.method)) {
      const expected = msg.method === 'resources/read' ? p.uri : p.name;
      if (typeof expected !== 'string' || !expected || decodeMcpName(singleHeader(req,'mcp-name')) !== expected) {
        return fail(400,-32020,'Header mismatch');
      }
    }
    const workbench = workbenchFor(admission);
    let result;
    if (['server/discover','ping','tools/list','resources/list','resources/templates/list'].includes(msg.method)) {
      if (!exact(p,['_meta'])) return fail(400,-32602,'Invalid params');
      if (msg.method === 'server/discover') {
        result = {supportedVersions:[modernVersion],capabilities:capabilitiesFor(workbench)};
      }
      else if (msg.method === 'tools/list') result = {tools:oauthToolCatalog(workbench)};
      else if (msg.method === 'ping') result = {};
      else if (!workbench) return fail(404,-32601,'Method not found');
      else result = msg.method === 'resources/list' ? {resources:workbench.resources?.()??[workbench.resource()]} : {resourceTemplates:[]};
    } else if (msg.method === 'resources/read' && workbench) {
      if (!exact(p,['_meta','uri']) || ![workbench.uri,workbench.manifestUri].includes(p.uri) || typeof p.uri !== 'string') return fail(400,-32602,'Unknown resource');
      result = workbench.readResource(msg.params.uri);
    } else if (msg.method === 'tools/call') {
      const privateCall=workbench && p.name===workbench.name;
      if (!Object.keys(p).every(k=>['_meta','name','arguments'].includes(k)) ||
          (Object.hasOwn(p,'arguments') && !(privateCall
            ? workbench.acceptsArguments(p.arguments) : exact(p.arguments,[])))) {
        return fail(400,-32602,'Invalid params');
      }
      let value;
      if (privateCall) result = workbench.callTool(p.arguments);
      else if (p.name === 'cai_act_connection_status') value = oauthRuntimeStatus(true,workbench);
      else if (p.name === 'cai_act_conversation_probe' && conversationProbe()) value = await observeConversation(p,admission);
      else return fail(400,-32602,'Tool not available');
      result ??= {content:[{type:'text',text:JSON.stringify(value)}],isError:false};
    } else return fail(404,-32601,'Method not found');
    // MCP 2026-07-28 CacheableResult: owner-specific responses must never be shared.
    const cacheable = ['server/discover','tools/list','resources/list','resources/templates/list','resources/read'].includes(msg.method);
    return respond(200,{jsonrpc:'2.0',id,result:{
      resultType:'complete',...result,...(cacheable ? {ttlMs:0,cacheScope:'private'} : {}),
      _meta:{'io.modelcontextprotocol/serverInfo':{name:'capital-intelligence-mcp',version:'1.0.0'}}
    }});
  }

  async function handle(req, res) {
    const respond = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(value === undefined ? undefined : JSON.stringify(value));
    };
    if (oauthBootstrap() || config('OAUTH_ADMISSION_ENABLED') === 'true') {
      if (req.url !== '/api/cai-act/mcp') return respond(404);
      res.setHeader('WWW-Authenticate', `Bearer resource_metadata="https://capital-ai-uvsl.onrender.com${oauthMetadataPath}"`);
      if (config('OAUTH_ADMISSION_ENABLED') !== 'true' || typeof admitOAuth !== 'function') {
        return respond(401, { error: 'oauth_transport_not_configured' });
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return respond(405);
      }
      if (req.headers.origin) return respond(403);
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return respond(415);
      // Authenticated connection diagnostics only; no subscription or task handlers.
      let admission;
      try { admission = await admitOAuth(req.headers.authorization); } catch { /* deny */ }
      if (admission?.authenticated !== true || admission.authorityGranted !== false || admission.transportAllowed !== false) {
        return respond(401, { error: 'invalid_token' });
      }
      let id = null;
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32768) return respond(413);
          chunks.push(chunk);
        }
        const msg = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
        check(msg?.jsonrpc === '2.0' && typeof msg.method === 'string' && record(msg.params ?? {}));
        if (modernRequest(req,msg)) return await modernOAuth(req,msg,admission,respond);
        if (msg.method === 'notifications/initialized' && msg.id === undefined) return respond(202);
        check(typeof msg.id === 'string' || Number.isSafeInteger(msg.id));
        id = msg.id;
        const workbench = workbenchFor(admission);
        let result;
        if (msg.method === 'initialize') {
          const version = msg.params?.protocolVersion;
          result = { protocolVersion: ['2025-03-26','2025-06-18','2025-11-25'].includes(version) ? version : '2025-03-26',
            serverInfo: { name: 'capital-intelligence-mcp', version: '1.0.0' }, capabilities: capabilitiesFor(workbench) };
        } else if (msg.method === 'ping') result = {};
        else if (msg.method === 'tools/list') result = {tools:oauthToolCatalog(workbench)};
        else if (workbench && ['resources/list','resources/templates/list'].includes(msg.method) &&
          Object.keys(msg.params ?? {}).every(k=>k==='_meta')) {
          result = msg.method === 'resources/list' ? {resources:workbench.resources?.()??[workbench.resource()]} : {resourceTemplates:[]};
        } else if (workbench && msg.method === 'resources/read' && typeof msg.params?.uri === 'string' && [workbench.uri,workbench.manifestUri].includes(msg.params.uri) &&
          Object.keys(msg.params).every(k=>k==='uri'||k==='_meta')) {
          result = workbench.readResource(msg.params.uri);
        } else if (workbench && msg.method === 'tools/call' && msg.params?.name === workbench.name &&
          Object.keys(msg.params).every(k=>['name','arguments','_meta'].includes(k)) &&
          workbench.acceptsArguments(msg.params.arguments)) {
          result = workbench.callTool(msg.params.arguments);
        }
        if (msg.method === 'tools/call' && msg.params?.name === 'cai_act_conversation_probe' && conversationProbe() &&
            record(msg.params.arguments ?? {}) && Object.keys(msg.params.arguments ?? {}).length === 0) {
          result = {content:[{type:'text',text:JSON.stringify(await observeConversation(msg.params, admission))}],isError:false};
        }
        else if (result !== undefined) { /* initialize or discovery result */ }
        else if (msg.method === 'tools/call' && msg.params?.name === 'cai_act_connection_status' &&
          record(msg.params.arguments ?? {}) && Object.keys(msg.params.arguments ?? {}).length === 0) {
          result = { content: [{ type: 'text', text: JSON.stringify(oauthRuntimeStatus(false,workbench)) }], isError: false };
        } else return respond(200, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not available in OAuth connection mode' } });
        return respond(200, { jsonrpc: '2.0', id, result });
      } catch {
        return respond(200, { jsonrpc: '2.0', id, error: { code: -32602, message: 'Request rejected' } });
      }
    }
    return respond(404);
  }
  return { handle, metadata, close: () => {} };
}
