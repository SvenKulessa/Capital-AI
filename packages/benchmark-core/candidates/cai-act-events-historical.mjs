// Server-only A/B evidence pilot. No code execution, scheduler or production DDL.
import {
  createHash,
  createHmac,
  scryptSync,
  scrypt,
  randomBytes,
  randomUUID,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { lstatSync, realpathSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';

const repository = 'SvenKulessa/Capital-AI';
const oauthResource = 'https://capital-ai-uvsl.onrender.com/api/cai-act/mcp';
const oauthMetadataPath = '/.well-known/oauth-protected-resource/api/cai-act/mcp';
const oauthIssuer = 'https://ryzywoktpmyhwzxmstyu.supabase.co/auth/v1';
const dbPath = '/var/data/cai-act-events.sqlite';
const sha = (value) => createHash('sha256').update(value).digest('hex');
const hex = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s) && !/^0+$/.test(s);
// Compare existing digests or bounded protocol values directly, never rehash credentials.
const same = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length > 2048) return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
// A keyed, domain-separated enrollment verifier; not the webhook signing primitive.
function enrollmentVerifier(keyHex, purpose, value) {
  check(hex(keyHex) && ['scope', 'webhook-pin'].includes(purpose));
  const salt = Buffer.concat([Buffer.from('CAI-ACT/ENROLLMENT/v2/' + purpose + '\0'), Buffer.from(keyHex, 'hex')]);
  return scryptSync(value, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 }).toString('hex');
}
// Legacy bearer pins are versioned separately from enrollment and evidence digests.
function legacyBearerVerifier(token, keyHex, role) {
  const salt = Buffer.concat([Buffer.from('CAI-ACT/LEGACY-BEARER/v1/' + role + '\0'), Buffer.from(keyHex, 'hex')]);
  return new Promise((resolve, reject) => {
    scrypt(token, salt, 32, { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 },
      (error, derived) => error ? reject(error) : resolve(derived.toString('hex')));
  });
}
const record = (obj) => !!obj && typeof obj === 'object' && !Array.isArray(obj);
const exact = (obj, keys) =>
  record(obj) && Object.keys(obj).length === keys.length && keys.every((k) => Object.hasOwn(obj, k));
const check = (ok) => {
  if (!ok) throw new Error('Rejected');
};
const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const string = { type: 'string' };
const common = { taskId: string, contextId: string };
const evidence = { reference: string, digest: string };
const eventName = (role) => (role === 'A' ? 'cai.result' : 'cai.task');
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

// Provision separately after storage/restore admission. Never executed on startup.
export const eventsSchema = `
CREATE TABLE cai_sub(id TEXT PRIMARY KEY, principal TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL,
  sealed BLOB NOT NULL, generation TEXT NOT NULL) STRICT;
CREATE TABLE cai_task(id TEXT PRIMARY KEY, scope TEXT NOT NULL, context TEXT NOT NULL,
  source TEXT NOT NULL, target TEXT NOT NULL, expires INTEGER NOT NULL, digest TEXT NOT NULL,
  claimed INTEGER NOT NULL DEFAULT 0, result TEXT, ack TEXT UNIQUE) STRICT;`;

function openStore() {
  const stat = lstatSync(dbPath);
  check(
    stat.isFile() &&
      realpathSync(dbPath) === dbPath &&
      stat.nlink === 1 &&
      stat.uid === process.getuid() &&
      !(stat.mode & 0o077) &&
      stat.size > 0,
  );
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  return new DatabaseSync(dbPath, { timeout: 1000, allowExtension: false });
}

// IPv4 only. Pin the validated address, leaving hostname/SNI and certificate checks intact.
export function publicAddress(ip) {
  if (isIP(ip) !== 4) return false;
  const [a, b, c] = ip.split('.').map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}

async function post(url, headers, body, authorize) {
  const signal = AbortSignal.timeout(3500);
  const addresses = await Promise.race([
    lookup(url.hostname, { family: 4, all: true }),
    new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(Error('timeout')), { once: true }),
    ),
  ]);
  check(addresses.length && addresses.every((x) => publicAddress(x.address)));
  await authorize();
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'POST',
        agent: false,
        signal,
        headers,
        family: 4,
        lookup: (_host, _options, done) => done(null, addresses[0].address, 4),
      },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on('error', reject);
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > 4096) res.destroy(Error('oversize'));
          else chunks.push(chunk);
        });
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

function webhookKey(value) {
  check(typeof value === 'string' && value.startsWith('whsec_'));
  const key = Buffer.from(value.slice(6), 'base64');
  check(key.length >= 24 && key.length <= 64 && 'whsec_' + key.toString('base64') === value);
  return key;
}

function seal(key, id, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(id));
  const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}
function unseal(key, row) {
  const bytes = Buffer.from(row.sealed);
  const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(row.id));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString());
}

function catalog(role) {
  const actions =
    role === 'A'
      ? {
          offer: [
            { ...common, ...evidence },
            'Offer a repository evidence reference to B for read-only review',
          ],
          status: [common, 'Read the broker-recorded result for this task; not proof of receiver delivery'],
        }
      : {
          claim: [{ ...common, digest: string }, 'Claim a matching task once before review'],
          ack: [
            { ...common, taskDigest: string, ...evidence },
            'Return a result reference for a claimed task',
          ],
        };
  return Object.entries(actions).map(([name, [args, description]]) => ({
    name,
    description,
    inputSchema: object(args),
  }));
}

function validateEvidence(args) {
  // Only immutable repository references, never prompt text, provider data or credentials.
  check(
    typeof args.reference === 'string' &&
      /^git:[0-9a-f]{40}$/.test(args.reference) &&
      !args.reference.startsWith('git:' + '0'.repeat(40)) &&
      args.digest === sha(Buffer.from(args.reference, 'utf8')),
  );
}

export function createEventsEndpoint(env, { open = openStore, send = post, now = Date.now, admitOAuth } = {}) {
  let pendingObservationDigests = 0;
  let db;
  // Single-entry cache of derived scope only. Fresh manifest/expiry checks still run.
  let enrollmentScopeCache;
  let pendingLegacyVerifications = 0;
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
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
  // Both optional lanes fail closed on conflicting flags; connection status stays available.
  const oauthEnrollment = () => oauthBootstrap() && config('OAUTH_ADMISSION_ENABLED') === 'true' &&
    config('OAUTH_BINDING_ENABLED') === 'true' &&
    config('OAUTH_CONVERSATION_PROBE_ENABLED') !== 'true';
  // A diagnostic only: MCP metadata is request data, not a trusted chat or role claim.
  const conversationProbe = () => oauthBootstrap() &&
    config('OAUTH_ADMISSION_ENABLED') === 'true' &&
    config('OAUTH_CONVERSATION_PROBE_ENABLED') === 'true' &&
    config('OAUTH_BINDING_ENABLED') !== 'true';
  const modernEnrollment = () => oauthEnrollment() &&
    config('OAUTH_MCP2_DISCOVERY_ENABLED') === 'true' &&
    config('OAUTH_MCP2_ENROLLMENT_ENABLED') === 'true';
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
  function enrollmentConfig() {
    check(oauthEnrollment());
    const raw = config('OAUTH_TARGET_BINDINGS_JSON');
    check(typeof raw === 'string' && Buffer.byteLength(raw) <= 8192);
    const grant = JSON.parse(raw);
    check(exact(grant, ['repository','contextId','sourceSha','tenantSha256','issuedAtMs','expiresAtMs','roles']) &&
      grant.repository === repository && grant.contextId === 'CAI-ORCH-20261213-7F42A1' &&
      /^[0-9a-f]{40}$/.test(grant.sourceSha || '') && grant.sourceSha === env.RENDER_GIT_COMMIT &&
      hex(grant.tenantSha256) && Number.isSafeInteger(grant.issuedAtMs) && grant.issuedAtMs <= now() &&
      Number.isSafeInteger(grant.expiresAtMs) && grant.expiresAtMs > now() &&
      grant.expiresAtMs > grant.issuedAtMs && grant.expiresAtMs - grant.issuedAtMs <= 3600000 && exact(grant.roles, ['A','B']));
    for (const role of ['A','B']) check(exact(grant.roles[role], ['identitySha256','targetSha256','callbackSha256','secretScryptHex']) &&
      hex(grant.roles[role].identitySha256) && hex(grant.roles[role].targetSha256) &&
      ((grant.roles[role].callbackSha256 === null && grant.roles[role].secretScryptHex === null) ||
       (hex(grant.roles[role].callbackSha256) && hex(grant.roles[role].secretScryptHex))));
    for (const field of ['identitySha256','targetSha256','callbackSha256','secretScryptHex'])
      if (grant.roles.A[field] !== null && grant.roles.B[field] !== null)
        check(grant.roles.A[field] !== grant.roles.B[field]);
    check(hex(config('SEAL_KEY_HEX')));
    return grant;
  }
  function enrollmentActor(admission) {
    const proof = admission.verifiedIdentity;
    check(proof && hex(proof.sha256) && Number.isSafeInteger(proof.expiresAtMs) && proof.expiresAtMs > now());
    const grant = enrollmentConfig();
    const role = ['A','B'].find(r => same(proof.sha256, grant.roles[r].identitySha256));
    check(role);
    const actor = identity(role);
    return {...actor, expires:Math.min(actor.expires, proof.expiresAtMs)};
  }
  function ensureStore() {
    if (db) return;
    let candidate;
    try {
      candidate = open();
      candidate.prepare('SELECT principal,generation,sealed FROM cai_sub LIMIT 0').all();
      candidate.prepare('SELECT id,claimed,ack FROM cai_task LIMIT 0').all();
      db = candidate;
    } catch (error) { candidate?.close(); throw error; }
  }
  function legacyConfig() {
    const a = config('A_SCRYPT_HEX'), b = config('B_SCRYPT_HEX');
    const tenant = config('TENANT_SHA256'), key = config('SEAL_KEY_HEX');
    const expires = Number(config('EXPIRES_MS'));
    check(!oauthBootstrap() && config('ENABLED') === 'true' &&
      [a, b, tenant, key].every(hex) && new Set([a, b, tenant, key]).size === 4 &&
      Number.isSafeInteger(expires) && expires > now());
    return { a, b, tenant, key, expires };
  }
  function unchangedLegacyConfig(snapshot) {
    const fresh = legacyConfig();
    return Object.keys(snapshot).every(k => fresh[k] === snapshot[k]);
  }
  function identity(role) {
    if (oauthEnrollment()) {
      const grant = enrollmentConfig();
      check(['A','B'].includes(role));
      // Pins are operator configuration, never a request-supplied role grant.
      const material = JSON.stringify([repository,grant.contextId,grant.sourceSha,grant.tenantSha256,
        ...['A','B'].map(r => ['identitySha256','targetSha256','callbackSha256','secretScryptHex'].map(k => grant.roles[r][k])),
        grant.issuedAtMs,grant.expiresAtMs]);
      const sealKey = config('SEAL_KEY_HEX');
      if (!enrollmentScopeCache || enrollmentScopeCache.material !== material ||
          !same(enrollmentScopeCache.sealKey, sealKey)) {
        enrollmentScopeCache = { material, sealKey, scope: enrollmentVerifier(sealKey, 'scope', material) };
      }
      const scope = enrollmentScopeCache.scope;
      return {role,scope,expires:grant.expiresAtMs,principal:sha(scope+role),key:Buffer.from(config('SEAL_KEY_HEX'),'hex')};
    }
    const { a, b, tenant, key, expires } = legacyConfig();
    const scope = sha(JSON.stringify([repository, 'legacy-bearer-v1', tenant, a, b]));
    return { role, scope, expires, principal: sha(scope + role), key: Buffer.from(key, 'hex') };
  }
  function callback(value) {
    check(typeof value === 'string' && value.length <= 2048);
    const url = new URL(value);
    check(
      url.protocol === 'https:' &&
        url.hostname === config('CALLBACK_HOST') &&
        !isIP(url.hostname) &&
        url.hostname.includes('.') &&
        !url.port &&
        !url.username &&
        !url.password &&
        !url.hash &&
        url.href === value,
    );
    return url;
  }
  async function deliver(id, delivery, event, authorize) {
    const body = Buffer.from(JSON.stringify(event));
    const time = String(Math.floor(now() / 1000));
    const eventId = event.eventId || randomUUID();
    const signature = createHmac('sha256', webhookKey(delivery.secret))
      .update(eventId + '.' + time + '.')
      .update(body)
      .digest('base64');
    const reply = await send(
      callback(delivery.url),
      {
        'content-type': 'application/json',
        'webhook-id': eventId,
        'webhook-timestamp': time,
        'webhook-signature': 'v1,' + signature,
        'X-MCP-Subscription-Id': id,
      },
      body,
      authorize,
    );
    if (reply.status < 200 || reply.status >= 300) {
      throw Object.assign(Error('Webhook failed'), { retry: reply.status >= 500 || reply.status === 429 });
    }
    return reply.body;
  }
  function active(role) {
    const actor = identity(role);
    const row = get('SELECT * FROM cai_sub WHERE principal=? AND expires>?', actor.principal, now());
    check(row);
    return { ...row, delivery: unseal(actor.key, row) };
  }
  async function subscription(actor, p, remove) {
    check(
      p.name === eventName(actor.role) &&
        exact(p.arguments, ['repository']) &&
        p.arguments.repository === repository &&
        p.delivery?.mode === 'webhook' &&
        p.cursor == null,
    );
    const { url, secret } = p.delivery;
    callback(url);
    if (oauthEnrollment()) {
      // Do not infer the chat URL from a webhook URL or its OAuth redirect.
      const approved = enrollmentConfig().roles[actor.role];
      check(hex(approved.callbackSha256) && same(sha(url), approved.callbackSha256));
      if (!remove) check(hex(approved.secretScryptHex) && same(enrollmentVerifier(config('SEAL_KEY_HEX'), 'webhook-pin', webhookKey(secret)), approved.secretScryptHex));
    }
    const id = sha(JSON.stringify([actor.principal, url, p.name, repository]));
    if (remove) {
      run('DELETE FROM cai_sub WHERE id=? AND principal=?', id, actor.principal);
      return {};
    }
    webhookKey(secret);
    const ttl = p.ttlMs ?? 3600000;
    check(Number.isSafeInteger(ttl) && ttl > 0);
    const expires = Math.min(now() + Math.min(ttl, 3600000), actor.expires);
    const prior = get('SELECT * FROM cai_sub WHERE principal=?', actor.principal);
    check(!prior || prior.id === id || prior.expires <= now());
    const delivery = { url, secret };
    // Reserve an inactive row before awaiting HTTPS. Unsubscribe can then cancel
    // even the first challenge, across connections, without a new table or queue.
    const reservation = prior ? null : seal(actor.key, id, delivery);
    if (reservation)
      run('INSERT INTO cai_sub VALUES(?,?,?,?,?)', id, actor.principal, 0, reservation, randomUUID());
    try {
      if (!prior || prior.id !== id || prior.expires <= now() || unseal(actor.key, prior).secret !== secret) {
        const challenge = randomBytes(32).toString('hex');
        try {
          const response = JSON.parse(
            await deliver(id, delivery, { type: 'verification', challenge }, async () => {
              check(identity(actor.role).principal === actor.principal && now() < expires);
              await actor.recheck?.();
              check(identity(actor.role).principal === actor.principal && now() < expires);
            }),
          );
          check(typeof response.challenge === 'string' && same(challenge, response.challenge));
        } catch {
          throw Object.assign(Error('CallbackEndpointError'), { callback: true });
        }
      }
      await actor.recheck?.();
      check(expires > now() && identity(actor.role).principal === actor.principal);
      const sealed = seal(actor.key, id, delivery);
      // Compare-and-swap prevents a late refresh from reviving a removed subscription.
      const generation = prior?.id === id && prior.expires > now() ? prior.generation : randomUUID();
      if (prior)
        check(
          run(
            'UPDATE cai_sub SET expires=?,sealed=?,id=?,generation=? WHERE principal=? AND sealed=?',
            expires,
            sealed,
            id,
            generation,
            actor.principal,
            prior.sealed,
          ).changes === 1,
        );
      else
        check(
          run(
            'UPDATE cai_sub SET expires=?,sealed=?,generation=? WHERE id=? AND principal=? AND expires=0 AND sealed=?',
            expires,
            sealed,
            generation,
            id,
            actor.principal,
            reservation,
          ).changes === 1,
        );
      return { id, refreshBefore: new Date(expires).toISOString(), cursor: null, truncated: false };
    } finally {
      // Remove only this failed reservation; never delete a newer registration.
      if (reservation)
        run('DELETE FROM cai_sub WHERE id=? AND principal=? AND expires=0 AND sealed=?', id, actor.principal, reservation);
    }
  }
  async function tool(actor, { name, arguments: args }) {
    const spec = catalog(actor.role).find((t) => t.name === name);
    check(spec && exact(args, spec.inputSchema.required));
    const { taskId, contextId, digest, reference } = args;
    // This pilot is confined to the canonical ORCHESTER context; a caller cannot select another project.
    check(typeof taskId === 'string' && /^[A-Za-z0-9_-]{8,96}$/.test(taskId) &&
      contextId === 'CAI-ORCH-20261213-7F42A1');
    const a = active('A'),
      b = active('B');
    check(a.delivery.url !== b.delivery.url && !same(a.delivery.secret, b.delivery.secret));
    const scope = actor.scope;
    const source = a.generation,
      target = b.generation;
    const binding = [taskId, scope, contextId, source, target, now()];
    const where = 'id=? AND scope=? AND context=? AND source=? AND target=? AND expires>?';
    const result = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
    if (name === 'status') {
      const row = get('SELECT claimed,result,ack,digest FROM cai_task WHERE ' + where, ...binding);
      check(row);
      return result({ ...row, resultDigest: row.result && sha(row.result) });
    }
    if (name === 'claim') {
      check(
        hex(digest) &&
          run(
            'UPDATE cai_task SET claimed=1 WHERE ' + where + ' AND claimed=0 AND digest=?',
            ...binding,
            digest,
          ).changes === 1,
      );
      return result({ taskId, contextId, digest, claimed: true });
    }
    validateEvidence(args);
    const data = { repository, taskId, contextId, reference, digest };
    const ack = name === 'ack';
    const eventId = randomUUID();
    let expires;
    if (ack) {
      check(hex(args.taskDigest));
      data.taskDigest = args.taskDigest;
      const row = get(
        'UPDATE cai_task SET result=?,ack=? WHERE ' +
          where +
          ' AND claimed=1 AND result IS NULL AND digest=? RETURNING expires',
        reference,
        eventId,
        ...binding,
        args.taskDigest,
      );
      check(row);
      expires = row.expires;
    } else {
      expires = Math.min(now() + 300000, a.expires, b.expires, actor.expires);
      run(
        'INSERT INTO cai_task(id,scope,context,source,target,expires,digest) VALUES(?,?,?,?,?,?,?)',
        taskId,
        scope,
        contextId,
        source,
        target,
        expires,
        digest,
      );
    }
    // Commit first. An ambiguous delivery cannot authorize a second claim or result.
    const dest = ack ? a : b;
    const event = {
      eventId,
      name: eventName(ack ? 'A' : 'B'),
      timestamp: new Date(now()).toISOString(),
      data: { ...data, expiresAt: new Date(expires).toISOString() },
    };
    const authorize = () => {
      const currentA = active('A'),
        currentB = active('B');
      check(
        now() < expires &&
          currentA.generation === source &&
          currentB.generation === target &&
          same(dest.delivery.secret, (ack ? currentA : currentB).delivery.secret),
      );
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        authorize();
        await deliver(dest.id, dest.delivery, event, authorize);
        return result({ eventId, accepted: true, webhook: 'accepted' });
      } catch (error) {
        if (!error.retry || attempt === 2) break;
        await delay(100 * 2 ** attempt);
      }
    }
    return result({ eventId, accepted: true, webhook: 'unconfirmed' });
  }

  async function rpc(actor, method, p) {
    switch (method) {
      case 'initialize':
        return {
          protocolVersion: '2025-11-25',
          serverInfo: { name: 'cai-act-evidence', version: '1.0.0' },
          capabilities: { events: {}, tools: {} },
        };
      case 'ping':
        return {};
      case 'tools/list':
        return { tools: catalog(actor.role) };
      case 'events/list':
        return {
          events: [
            {
              name: eventName(actor.role),
              description: actor.role === 'A' ? 'Review receipt from B' : 'Evidence reference from A',
              delivery: ['webhook'],
              inputSchema: object({ repository: { type: 'string', enum: [repository] } }),
              payloadSchema: object({
                repository: string,
                ...common,
                ...evidence,
                expiresAt: string,
                ...(actor.role === 'A' ? { taskDigest: string } : {}),
              }),
            },
          ],
        };
      case 'events/subscribe':
        return subscription(actor, p, false);
      case 'events/unsubscribe':
        return subscription(actor, p, true);
      case 'tools/call':
        return tool(actor, p);
      default:
        throw Object.assign(Error('Unknown method'), { unknown: true });
    }
  }

  async function oauthReceiverRpc(req, admission, method, params, modern = false) {
    let result, actor;
    const enabled = modern ? modernEnrollment : oauthEnrollment;
    check(enabled());
    try {
      actor = enrollmentActor(admission);
      actor.recheck = async () => {
        check(enabled());
        const fresh = await admitOAuth(req.headers.authorization);
        check(enabled());
        check(fresh?.authenticated === true && fresh.authorityGranted === false && fresh.transportAllowed === false);
        const current = enrollmentActor(fresh);
        check(current.principal === actor.principal && current.expires > now());
      };
    } catch {
      return {error:{code:-32602,message:'Approved separate target bindings required'}};
    }
    if (method === 'events/subscribe' && enrollmentConfig().roles[actor.role].callbackSha256 === null) {
      // Collect only hashes from the real platform-supplied request. No
      // receiver contact, stored reservation, secret output or authority.
      const p = params;
      check(p.name === eventName(actor.role) && exact(p.arguments,['repository']) &&
        p.arguments.repository === repository && p.delivery?.mode === 'webhook' && p.cursor == null);
      callback(p.delivery.url); webhookKey(p.delivery.secret);
      return {error:{code:-32602,
        message:'Operator callback approval required before subscription',data:{
          roleLabel:actor.role,callbackSha256:sha(p.delivery.url),secretScryptHex:enrollmentVerifier(config('SEAL_KEY_HEX'), 'webhook-pin', webhookKey(p.delivery.secret)),
          receipt:'HASH_COLLECTION_ONLY_NOT_SUBSCRIPTION',transportAllowed:false}}};
    }
    if (method !== 'events/list') {
      try { ensureStore(); } catch { return {status:503,error:{code:-32603,message:'Subscription store unavailable'}}; }
    }
    try {
      result = await rpc(actor,method,params ?? {});
      if (method === 'events/list') result.events[0].description =
        'Receiver enrollment only. No application events or task execution are enabled.';
    } catch (error) {
      return {error:error.callback ?
        {code:-32015,message:'CallbackEndpointError',data:{reason:'challenge_failed'}} :
        {code:-32602,message:'Subscription rejected'}};
    }
    return {result};
  }

  function oauthToolCatalog(modern = false) {
    const tools = [{ name: 'cai_act_connection_status',
      description: 'Read verified OAuth connection state and allowlisted runtime flags, source SHA and server tool names. Does not grant roles, execute actions, send prompts or acknowledge delivery.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }];
    if ((!modern && oauthEnrollment()) || (modern && modernEnrollment())) tools.push({
      name:'cai_act_binding_identity',
      description:'Read this verified OAuth connection digest for operator enrollment. It is not a chat identity or role grant; separate A/B connection digests are required.',
      inputSchema:{type:'object',properties:{},additionalProperties:false},
      annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
    });
    if (conversationProbe()) tools.push({
      name:'cai_act_conversation_probe',
      description:'Read an untrusted conversation correlation digest. No chat identity, role, subscription or transport is granted.',
      inputSchema:{type:'object',properties:{},additionalProperties:false},
      annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
    });
    return tools;
  }
  const oauthStatus = () => ({ authenticated: true, authorityGranted: false, transportAllowed: false,
    targetChatBinding: 'NOT_PROVEN', receipt: 'CONNECTION_CHECK_ONLY' });
  // Only authenticated status calls receive this fixed, non-authorizing projection.
  // Never serialize the environment, request metadata, tokens or enrollment pins.
  function oauthRuntimeStatus(modern = false) {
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
        legacyEnrollmentFlagGate:oauthEnrollment(),
        mcp2EnrollmentFlagGate:modernEnrollment(),
        optionalLaneConflict:config('OAUTH_CONVERSATION_PROBE_ENABLED') === 'true' &&
          config('OAUTH_BINDING_ENABLED') === 'true'
      },
      offeredTools:oauthToolCatalog(modern).map(tool => tool.name),
      catalogScope:'SERVER_CURRENT_PROTOCOL_ONLY',
      clientCatalogVerified:false
    }};
  }

  // Read-only by default. Receiver enrollment is a separate explicit opt-in;
  // task tools, application delivery and native host authority remain unavailable.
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
    let result;
    if (['server/discover','ping','tools/list'].includes(msg.method)) {
      if (!exact(p,['_meta'])) return fail(400,-32602,'Invalid params');
      if (msg.method === 'server/discover') {
        result = {supportedVersions:[modernVersion],capabilities:{tools:{}}};
        if (modernEnrollment()) {
          try { enrollmentActor(admission); result.capabilities.events = {}; } catch { /* connection only */ }
        }
      }
      else if (msg.method === 'tools/list') result = {tools:oauthToolCatalog(true)};
      else result = {};
    } else if (msg.method === 'tools/call') {
      if (!Object.keys(p).every(k=>['_meta','name','arguments'].includes(k)) ||
          (Object.hasOwn(p,'arguments') && !exact(p.arguments,[]))) {
        return fail(400,-32602,'Invalid params');
      }
      let value;
      if (p.name === 'cai_act_connection_status') value = oauthRuntimeStatus(true);
      else if (p.name === 'cai_act_conversation_probe' && conversationProbe()) value = await observeConversation(p,admission);
      else if (p.name === 'cai_act_binding_identity' && modernEnrollment()) {
        const proof = admission.verifiedIdentity;
        check(proof && hex(proof.sha256) && proof.expiresAtMs > now());
        value = {...oauthStatus(),connectionIdentitySha256:proof.sha256,
          expiresAt:new Date(proof.expiresAtMs).toISOString(),receipt:'CONNECTION_IDENTITY_ONLY_NOT_CHAT_BINDING'};
      }
      else return fail(400,-32602,'Tool not available');
      result = {content:[{type:'text',text:JSON.stringify(value)}],isError:false};
    } else if (['events/list','events/subscribe','events/unsubscribe'].includes(msg.method) && modernEnrollment()) {
      const allowed = msg.method === 'events/list' ? ['_meta','cursor'] :
        ['_meta','name','arguments','delivery','cursor',...(msg.method === 'events/subscribe' ? ['ttlMs'] : [])];
      if (!Object.keys(p).every(k=>allowed.includes(k)) || p.cursor != null) return fail(400,-32602,'Invalid params');
      const {_meta, ...params} = p;
      const outcome = await oauthReceiverRpc(req,admission,msg.method,params,true);
      if (outcome.error) return respond(outcome.status ?? 400,{jsonrpc:'2.0',id,error:outcome.error});
      result = outcome.result;
    } else return fail(404,-32601,'Method not found');
    return respond(200,{jsonrpc:'2.0',id,result:{
      resultType:'complete',...result,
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
      // OAuth enrollment can reuse subscription RPCs only; legacy task tools stay unreachable.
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
        const status = oauthStatus();
        let result;
        if (msg.method === 'initialize') {
          const version = msg.params?.protocolVersion;
          result = { protocolVersion: ['2025-03-26','2025-06-18','2025-11-25'].includes(version) ? version : '2025-03-26',
            serverInfo: { name: 'capital-intelligence-mcp', version: '1.0.0' }, capabilities: { tools: {} } };
          if (oauthEnrollment()) {
            try { enrollmentActor(admission); result.capabilities.events = {}; } catch { /* connection only */ }
          }
        } else if (msg.method === 'ping') result = {};
        else if (msg.method === 'tools/list') result = {tools:oauthToolCatalog()};
        if (msg.method === 'tools/call' && msg.params?.name === 'cai_act_conversation_probe' && conversationProbe() &&
            record(msg.params.arguments ?? {}) && Object.keys(msg.params.arguments ?? {}).length === 0) {
          result = {content:[{type:'text',text:JSON.stringify(await observeConversation(msg.params, admission))}],isError:false};
        } else if (msg.method === 'tools/call' && msg.params?.name === 'cai_act_binding_identity' && oauthEnrollment() &&
            record(msg.params.arguments ?? {}) && Object.keys(msg.params.arguments ?? {}).length === 0) {
          const proof = admission.verifiedIdentity;
          check(proof && hex(proof.sha256) && Number.isSafeInteger(proof.expiresAtMs) && proof.expiresAtMs > now());
          result = {content:[{type:'text',text:JSON.stringify({...status,
            connectionIdentitySha256:proof.sha256,expiresAt:new Date(proof.expiresAtMs).toISOString(),
            receipt:'CONNECTION_IDENTITY_ONLY_NOT_CHAT_BINDING'})}],isError:false};
        } else if (['events/list','events/subscribe','events/unsubscribe'].includes(msg.method) && oauthEnrollment()) {
          const outcome = await oauthReceiverRpc(req,admission,msg.method,msg.params ?? {});
          if (outcome.status === 503) return respond(503,{error:'subscription_store_unavailable'});
          if (outcome.error) return respond(outcome.status ?? 200,{jsonrpc:'2.0',id,error:outcome.error});
          result = outcome.result;
        }
        else if (result !== undefined) { /* initialize, discovery or enrollment result */ }
        else if (msg.method === 'tools/call' && msg.params?.name === 'cai_act_connection_status' &&
          record(msg.params.arguments ?? {}) && Object.keys(msg.params.arguments ?? {}).length === 0) {
          result = { content: [{ type: 'text', text: JSON.stringify(oauthRuntimeStatus()) }], isError: false };
        } else return respond(200, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not available in OAuth connection mode' } });
        return respond(200, { jsonrpc: '2.0', id, result });
      } catch {
        return respond(200, { jsonrpc: '2.0', id, error: { code: -32602, message: 'Request rejected' } });
      }
    }
    if (config('ENABLED') !== 'true') return respond(404);
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return respond(405);
    }
    if (req.headers.origin || req.url !== '/api/cai-act/mcp') return respond(403);
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return respond(415);
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
    if (!token || !hex(token)) return respond(401);
    let binding;
    try { binding = legacyConfig(); } catch { return respond(401); }
    // Bound expensive unauthenticated work; no unbounded KDF queue or credential cache.
    if (pendingLegacyVerifications >= 2) return respond(503);
    pendingLegacyVerifications++;
    let role;
    try {
      const matchA = same(await legacyBearerVerifier(token, binding.key, 'A'), binding.a);
      const matchB = same(await legacyBearerVerifier(token, binding.key, 'B'), binding.b);
      if (matchA === matchB || !unchangedLegacyConfig(binding)) return respond(401);
      role = matchA ? 'A' : 'B';
    } catch { return respond(401); }
    finally { pendingLegacyVerifications--; }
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
      if (modernRequest(req,msg)) return respond(400,{error:'mcp_modern_requires_oauth'});
      const actor = identity(role);
      check(unchangedLegacyConfig(binding));
      if (msg.method === 'notifications/initialized' && msg.id === undefined) return respond(202);
      check(typeof msg.id === 'string' || Number.isSafeInteger(msg.id));
      id = msg.id;
      if (!db) {
        let candidate;
        try {
          candidate = open();
        } catch {
          return respond(503);
        }
        try {
          candidate.prepare('SELECT principal,generation,sealed FROM cai_sub LIMIT 0').all();
          candidate.prepare('SELECT id,claimed,ack FROM cai_task LIMIT 0').all();
          db = candidate;
        } catch {
          candidate.close();
          return respond(503);
        }
      }
      const result = await rpc(actor, msg.method, msg.params ?? {});
      return respond(200, { jsonrpc: '2.0', id, result });
    } catch (error) {
      const failure = error.callback
        ? { code: -32015, message: 'CallbackEndpointError', data: { reason: 'challenge_failed' } }
        : error.unknown
          ? { code: -32601, message: 'Method not found' }
          : { code: -32602, message: 'Request rejected' };
      return respond(200, { jsonrpc: '2.0', id, error: failure });
    }
  }
  return {
    handle,
    metadata,
    close: () => {
      db?.close();
      db = undefined;
    },
  };
}
