import test from 'node:test';
import '../shared/cai-act-public.test.mjs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash, createHmac, randomBytes, scryptSync } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEventsEndpoint, eventsSchema, publicAddress } from '../packages/benchmark-core/candidates/cai-act-events-historical.mjs';

const hash = (v) => createHash('sha256').update(v).digest('hex');
const random = () => randomBytes(32).toString('hex');
const legacyPin = (token, key, role) => scryptSync(token,
  Buffer.concat([Buffer.from('CAI-ACT/LEGACY-BEARER/v1/' + role + '\0'), Buffer.from(key, 'hex')]),
  32, { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 }).toString('hex');
const ids = { taskId: 'CAI-ACT-TEST-01', contextId: 'CAI-ORCH-20261213-7F42A1' };
const input = 'git:' + '1'.repeat(40),
  output = 'git:' + '2'.repeat(40);
const offer = { ...ids, reference: input, digest: hash(input) };
const claim = { ...ids, digest: offer.digest };
const ack = { ...ids, taskDigest: offer.digest, reference: output, digest: hash(output) };
const repo = 'SvenKulessa/Capital-AI';
const rejected = (value) => assert.ok(value.error || value.status >= 400, JSON.stringify(value));
async function listen(t, server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port + '/api/cai-act/mcp';
}
async function fixture(t, setup = true) {
  const tokens = { A: random(), B: random() };
  const secrets = { A: randomBytes(32), B: randomBytes(32) };
  const sealKey = random();
  const env = {
    CAI_ACT_ENABLED: 'true',
    CAI_ACT_A_SCRYPT_HEX: legacyPin(tokens.A, sealKey, 'A'),
    CAI_ACT_B_SCRYPT_HEX: legacyPin(tokens.B, sealKey, 'B'),
    CAI_ACT_EXPIRES_MS: String(Date.now() + 86400000),
    CAI_ACT_TENANT_SHA256: random(),
    CAI_ACT_SEAL_KEY_HEX: sealKey,
    CAI_ACT_CALLBACK_HOST: 'callbacks.example.org',
  };
  const dir = mkdtempSync(join(tmpdir(), 'events-'));
  const path = join(dir, 'fixture.sqlite');
  const db = new DatabaseSync(path);
  if (setup) db.exec(eventsSchema);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let clock = Date.now();
  const state = {
    env,
    tokens,
    db,
    events: [],
    advance: (ms) => {
      clock += ms;
    },
  };
  const transport = {
    now: () => clock,
    open: () => new DatabaseSync(path),
    send: async (url, headers, bytes) => {
      const role = url.pathname.slice(1);
      const event = JSON.parse(bytes);
      const expected = createHmac('sha256', secrets[role])
        .update(headers['webhook-id'] + '.' + headers['webhook-timestamp'] + '.')
        .update(bytes)
        .digest('base64');
      assert.equal(headers['webhook-signature'], 'v1,' + expected);
      assert.match(headers['X-MCP-Subscription-Id'], /^[0-9a-f]{64}$/);
      if (event.challenge) {
        await state.challenge?.(role);
        return { status: 200, body: JSON.stringify({ challenge: state.bad ? 'wrong' : event.challenge }) };
      }
      assert.equal(event.eventId, headers['webhook-id']);
      state.events.push({ role, event });
      return { status: state.fail ? 503 : 204 };
    },
  };
  state.connect = async () => {
    const endpoint = createEventsEndpoint(env, transport);
    const server = createServer(endpoint.handle);
    server.once('close', endpoint.close);
    const url = await listen(t, server);
    const rpc = async (role, method, params = {}, extra = {}) => {
      const r = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + (tokens[role] || random()),
          ...extra,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      return r.status === 200 ? r.json() : { status: r.status };
    };
    const call = (role, name, args) => rpc(role, 'tools/call', { name, arguments: args });
    return { rpc, call, close: endpoint.close };
  };
  Object.assign(state, await state.connect());
  state.params = (role) => ({
    name: role === 'A' ? 'cai.result' : 'cai.task',
    arguments: { repository: repo },
    delivery: {
      mode: 'webhook',
      url: 'https://callbacks.example.org/' + role,
      secret: 'whsec_' + secrets[role].toString('base64'),
    },
  });
  state.subscribe = (role) => state.rpc(role, 'events/subscribe', state.params(role));
  state.both = async () => {
    for (const r of ['A', 'B']) assert.ok((await state.subscribe(r)).result);
  };
  state.offer = async () => {
    await state.both();
    assert.ok((await state.call('A', 'offer', offer)).result);
  };
  return state;
}
const scenario = (name, fn) => test(name, async (t) => fn(await fixture(t)));
scenario('T01 authenticated discovery is role specific', async (f) => {
  assert.deepEqual((await f.rpc('A', 'initialize')).result.capabilities.events, {});
  assert.equal((await f.rpc('B', 'events/list')).result.events[0].name, 'cai.task');
  assert.deepEqual(
    (await f.rpc('A', 'tools/list')).result.tools.map((t) => t.name),
    ['offer', 'status'],
  );
});
scenario('T02 refresh deterministic, secrets sealed', async (f) => {
  const first = await f.subscribe('A');
  assert.equal(first.result.id, (await f.subscribe('A')).result.id);
  const bytes = Buffer.from(f.db.prepare('SELECT sealed FROM cai_sub').get().sealed);
  assert.ok(!bytes.includes('whsec_') && !bytes.includes('https:'));
});
scenario('T03 unsubscribe idempotent and invalidates previous task', async (f) => {
  await f.offer();
  const p = f.params('B');
  delete p.delivery.secret;
  for (let i = 0; i < 2; i++) assert.deepEqual((await f.rpc('B', 'events/unsubscribe', p)).result, {});
  await f.subscribe('B');
  rejected(await f.call('B', 'claim', claim));
});
for (const existing of [false, true])
  scenario(`SEC05 unsubscribe cancels pending ${existing ? 'expired' : 'first'} subscription`, async (f) => {
    if (existing) {
      await f.subscribe('B');
      f.advance(3600001);
    }
    let release, started;
    const waiting = new Promise((resolve) => {
      release = resolve;
    });
    const entered = new Promise((resolve) => {
      started = resolve;
    });
    f.challenge = async () => {
      started();
      await waiting;
    };
    const pending = f.subscribe('B');
    await entered;
    if (!existing) assert.equal(f.db.prepare('SELECT expires FROM cai_sub').get().expires, 0);
    try {
      const other = await f.connect();
      const p = f.params('B');
      delete p.delivery.secret;
      assert.deepEqual((await other.rpc('B', 'events/unsubscribe', p)).result, {});
    } finally {
      release();
    }
    rejected(await pending);
    assert.equal(f.db.prepare('SELECT count(*) n FROM cai_sub').get().n, 0);
    f.challenge = undefined;
    assert.ok((await f.subscribe('B')).result);
  });
scenario('SEC05 a late first challenge cannot replace a fresh subscription', async (f) => {
  let release, started;
  const waiting = new Promise((resolve) => {
      release = resolve;
    });
  const entered = new Promise((resolve) => {
      started = resolve;
    });
  f.challenge = async () => {
      started();
      await waiting;
    };
  const pending = f.subscribe('B');
  await entered;
  let fresh;
  try {
    const p = f.params('B');
    delete p.delivery.secret;
    await f.rpc('B', 'events/unsubscribe', p);
    f.challenge = undefined;
    assert.ok((await f.subscribe('B')).result);
    fresh = f.db.prepare('SELECT * FROM cai_sub').get();
  } finally {
      release();
    }
  rejected(await pending);
  assert.deepEqual(f.db.prepare('SELECT * FROM cai_sub').get(), fresh);
});
scenario('SEC05 failed first challenge leaves no pending reservation', async (f) => {
  f.bad = true;
  rejected(await f.subscribe('B'));
  assert.equal(f.db.prepare('SELECT count(*) n FROM cai_sub').get().n, 0);
  f.bad = false;
  assert.ok((await f.subscribe('B')).result);
});
scenario('T04 unrecognized bearer and browser origin denied', async (f) => {
  assert.equal((await f.rpc('X', 'ping')).status, 401);
  assert.equal((await f.rpc('B', 'ping', {}, { origin: 'https://example.org' })).status, 403);
});
scenario('T05 tenant rotation isolates prior subscriptions', async (f) => {
  await f.offer();
  f.env.CAI_ACT_TENANT_SHA256 = random();
  rejected(await f.call('B', 'claim', claim));
});
scenario('T06 repository substitution denied', async (f) => {
  const p = f.params('A');
  p.arguments.repository = 'other/repo';
  rejected(await f.rpc('A', 'events/subscribe', p));
});
scenario('T07 payload byte change rejected', async (f) => {
  await f.both();
  rejected(await f.call('A', 'offer', { ...offer, reference: output }));
});
scenario('T08 claim digest mismatch', async (f) => {
  await f.offer();
  rejected(await f.call('B', 'claim', { ...claim, digest: random() }));
});
scenario('T09 reject bad keys, challenge and sealed record tamper', async (f) => {
  const p = f.params('B');
  p.delivery.secret = 'whsec_AA==';
  rejected(await f.rpc('B', 'events/subscribe', p));
  f.bad = true;
  assert.equal((await f.subscribe('B')).error.code, -32015);
  f.bad = false;
  await f.both();
  f.db.exec('UPDATE cai_sub SET sealed=zeroblob(90)');
  rejected(await f.call('A', 'offer', offer));
});
scenario('T10 duplicate offer has one effect', async (f) => {
  await f.offer();
  rejected(await f.call('A', 'offer', offer));
  assert.equal(f.events.length, 1);
});
scenario('T11 two connections race for one claim', async (f) => {
  await f.offer();
  const other = await f.connect();
  const rows = await Promise.all([f, other].map((c) => c.call('B', 'claim', claim)));
  assert.equal(rows.filter((r) => r.result).length, 1);
});
scenario('T12 reopen SQLite preserves claims', async (f) => {
  await f.offer();
  assert.ok((await f.call('B', 'claim', claim)).result);
  f.close();
  rejected(await (await f.connect()).call('B', 'claim', claim));
});
scenario('T13 expired task refused', async (f) => {
  await f.offer();
  f.advance(300001);
  rejected(await f.call('B', 'claim', claim));
});
scenario('T14 revocation fails closed', async (f) => {
  await f.offer();
  f.env.CAI_ACT_ENABLED = 'false';
  assert.equal((await f.call('B', 'claim', claim)).status, 404);
});
scenario('T15 requested short lifetime honored and refresh extends it', async (f) => {
  const p = { ...f.params('A'), ttlMs: 100 };
  const first = await f.rpc('A', 'events/subscribe', p);
  f.advance(50);
  const next = await f.rpc('A', 'events/subscribe', p);
  assert.equal(Date.parse(next.result.refreshBefore) - Date.parse(first.result.refreshBefore), 50);
  await f.subscribe('B');
  f.advance(101);
  rejected(await f.call('A', 'offer', offer));
});
scenario('T16 role substitution denied', async (f) => {
  await f.offer();
  rejected(await f.call('A', 'claim', claim));
  rejected(await f.call('B', 'offer', offer));
});
scenario('legacy offer rejects foreign project context before task creation or delivery', async (f) => {
  await f.both();
  rejected(await f.call('A', 'offer', { ...offer, contextId: 'OTHER-PROJECT-01' }));
  assert.equal(f.db.prepare('SELECT count(*) n FROM cai_task').get().n, 0);
  assert.equal(f.events.length, 0);
  assert.ok((await f.call('A', 'offer', offer)).result);
  assert.equal(f.db.prepare('SELECT count(*) n FROM cai_task').get().n, 1);
  assert.equal(f.events.length, 1);
});
scenario('T17 ACK bound to context, task and original digest', async (f) => {
  await f.offer();
  await f.call('B', 'claim', claim);
  for (const key of ['contextId', 'taskId', 'taskDigest'])
    rejected(await f.call('B', 'ack', { ...ack, [key]: random() }));
});
scenario('T18 ACK cannot precede claim or repeat', async (f) => {
  await f.offer();
  rejected(await f.call('B', 'ack', ack));
  await f.call('B', 'claim', claim);
  assert.ok((await f.call('B', 'ack', ack)).result);
  rejected(await f.call('B', 'ack', ack));
});
scenario('T19 status returns committed result after ambiguous webhook', async (f) => {
  await f.offer();
  await f.call('B', 'claim', claim);
  f.fail = true;
  const reply = await f.call('B', 'ack', ack);
  assert.equal(JSON.parse(reply.result.content[0].text).webhook, 'unconfirmed');
  const status = JSON.parse((await f.call('A', 'status', ids)).result.content[0].text);
  assert.equal(status.resultDigest, ack.digest);
  assert.equal(status.result, output);
});
scenario('T20 signed simulated A to B to A over local HTTP', async (f) => {
  await f.offer();
  await f.call('B', 'claim', claim);
  await f.call('B', 'ack', ack);
  assert.deepEqual(
    f.events.map((x) => [x.role, x.event.name]),
    [
      ['B', 'cai.task'],
      ['A', 'cai.result'],
    ],
  );
  assert.equal(f.events[1].event.data.taskDigest, offer.digest);
});
scenario('T21 no destination authority, no delivery', async (f) => {
  await f.subscribe('A');
  rejected(await f.call('A', 'offer', offer));
  assert.equal(f.events.length, 0);
});
test('unprovisioned store is never migrated', async (t) => {
  const f = await fixture(t, false);
  assert.equal((await f.rpc('A', 'initialize')).status, 503);
  assert.equal(f.db.prepare('SELECT count(*) n FROM sqlite_master').get().n, 0);
});
scenario('callback allowlist and address checks', async (f) => {
  for (const ip of [
    '127.0.0.1',
    '10.1.1.1',
    '169.254.169.254',
    '100.64.0.2',
    '::1',
    '192.0.2.1',
    '224.1.1.1',
  ])
    assert.equal(publicAddress(ip), false);
  assert.equal(publicAddress('8.8.8.8'), true);
  const p = f.params('A');
  for (const url of [
    'https://other.example/A',
    'http://callbacks.example.org/A',
    'https://user@callbacks.example.org/A',
  ]) {
    p.delivery.url = url;
    rejected(await f.rpc('A', 'events/subscribe', p));
  }
});
test('real BFF route disabled without opt-in', async (t) => {
  const { createApp } = await import('./index.mjs');
  const url = await listen(t, createApp(undefined, { env: {} }));
  assert.equal((await fetch(url, { method: 'POST' })).status, 404);
});
scenario('retry is bounded and keeps one event identity', async (f) => {
  await f.both();
  f.fail = true;
  const reply = await f.call('A', 'offer', offer);
  assert.equal(JSON.parse(reply.result.content[0].text).webhook, 'unconfirmed');
  assert.equal(f.events.length, 3);
  assert.equal(new Set(f.events.map((x) => x.event.eventId)).size, 1);
});
scenario('B cannot retrieve A status and changed role credentials invalidate claims', async (f) => {
  await f.offer();
  rejected(await f.call('B', 'status', ids));
  f.env.CAI_ACT_A_SCRYPT_HEX = random();
  rejected(await f.call('B', 'claim', claim));
});

const metadataPath = '/.well-known/oauth-protected-resource/api/cai-act/mcp';
const resource = 'https://capital-ai-uvsl.onrender.com/api/cai-act/mcp';
async function bootstrapFixture(t, env) {
  let effects = 0;
  const forbidden = () => { effects++; throw Error('bootstrap effect'); };
  const endpoint = createEventsEndpoint(env, { open: forbidden, send: forbidden });
  const server = createServer((req, res) => {
    if (!endpoint.metadata(req, res)) return endpoint.handle(req, res);
  });
  server.once('close', endpoint.close);
  const url = await listen(t, server);
  return { url, effects: () => effects };
}
test('OAuth bootstrap metadata stays off without an exact explicit flag', async (t) => {
  for (const flag of [undefined, 'false', 'TRUE', '1', true]) {
    const f = await bootstrapFixture(t, { CAI_ACT_OAUTH_BOOTSTRAP_ENABLED: flag });
    assert.equal((await fetch(new URL(metadataPath, f.url))).status, 404);
    assert.equal((await fetch(f.url, { method: 'POST' })).status, 404);
    assert.equal(f.effects(), 0);
  }
});
test('OAuth bootstrap metadata pins resource and issuer without trusting Host or Origin', async (t) => {
  const f = await bootstrapFixture(t, { CAI_ACT_OAUTH_BOOTSTRAP_ENABLED: 'true' });
  const reply = await fetch(new URL(metadataPath, f.url), {
    headers: { host: 'attacker.example', origin: 'https://attacker.example' },
  });
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await reply.json(), {
    resource,
    authorization_servers: ['https://ryzywoktpmyhwzxmstyu.supabase.co/auth/v1'],
  });
  assert.equal(f.effects(), 0);
});
test('OAuth bootstrap rejects method and query substitution', async (t) => {
  const f = await bootstrapFixture(t, { CAI_ACT_OAUTH_BOOTSTRAP_ENABLED: 'true' });
  for (const method of ['POST', 'HEAD', 'DELETE']) {
    const reply = await fetch(new URL(metadataPath, f.url), { method });
    assert.equal(reply.status, 405);
    assert.equal(reply.headers.get('allow'), 'GET');
  }
  assert.equal((await fetch(new URL(metadataPath + '?resource=https://attacker.example', f.url))).status, 404);
  assert.equal(f.effects(), 0);
});
test('OAuth bootstrap cannot fall through to legacy bearer pilot or touch the store', async (t) => {
  const token = random();
  const f = await bootstrapFixture(t, {
    CAI_ACT_OAUTH_BOOTSTRAP_ENABLED: 'true', CAI_ACT_ENABLED: 'true', CAI_ACT_A_SHA256: hash(token),
  });
  for (const bearer of [undefined, token, 'eyJhbGciOiJub25lIn0.e30.']) {
    const reply = await fetch(f.url, {
      method: 'POST', headers: { 'content-type': 'application/json', ...(bearer ? { authorization: 'Bearer ' + bearer } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'offer', arguments: offer } }),
    });
    assert.equal(reply.status, 401);
    assert.equal(reply.headers.get('www-authenticate'), `Bearer resource_metadata="https://capital-ai-uvsl.onrender.com${metadataPath}"`);
    assert.deepEqual(await reply.json(), { error: 'oauth_transport_not_configured' });
  }
  assert.equal(f.effects(), 0);
});
test('real BFF serves only pinned OAuth bootstrap metadata and blocks MCP actions', async (t) => {
  const { createApp } = await import('./index.mjs');
  const url = await listen(t, createApp(undefined, { env: { CAI_ACT_OAUTH_BOOTSTRAP_ENABLED: 'true' } }));
  const meta = await fetch(new URL(metadataPath, url));
  assert.equal(meta.status, 200);
  assert.equal((await meta.json()).resource, resource);
  assert.equal((await fetch(url, { method: 'POST' })).status, 401);
});

scenario('ALERT46 SEC01 valid pins retain role-specific discovery', async f => {
  assert.deepEqual((await f.rpc('A','tools/list')).result.tools.map(x=>x.name), ['offer','status']);
  assert.deepEqual((await f.rpc('B','tools/list')).result.tools.map(x=>x.name), ['claim','ack']);
});
scenario('ALERT46 SEC02 old SHA256 pins alone fail closed', async f => {
  delete f.env.CAI_ACT_A_SCRYPT_HEX;
  delete f.env.CAI_ACT_B_SCRYPT_HEX;
  f.env.CAI_ACT_A_SHA256 = hash(f.tokens.A);
  f.env.CAI_ACT_B_SHA256 = hash(f.tokens.B);
  assert.equal((await f.rpc('A','ping')).status,401);
  assert.equal((await f.rpc('B','ping')).status,401);
});
scenario('ALERT46 SEC03 unknown bearer and verifier replay denied', async f => {
  assert.equal((await f.rpc('X','ping')).status,401);
  assert.equal((await f.rpc('A','ping',{}, {authorization:'Bearer '+f.env.CAI_ACT_A_SCRYPT_HEX})).status,401);
});
scenario('ALERT46 SEC04 swapped role pins fail closed', async f => {
  [f.env.CAI_ACT_A_SCRYPT_HEX,f.env.CAI_ACT_B_SCRYPT_HEX] =
    [f.env.CAI_ACT_B_SCRYPT_HEX,f.env.CAI_ACT_A_SCRYPT_HEX];
  assert.equal((await f.rpc('A','ping')).status,401);
});
scenario('ALERT46 SEC05 duplicate and malformed pins denied', async f => {
  f.env.CAI_ACT_B_SCRYPT_HEX=f.env.CAI_ACT_A_SCRYPT_HEX;
  assert.equal((await f.rpc('A','ping')).status,401);
  f.env.CAI_ACT_B_SCRYPT_HEX='invalid';
  assert.equal((await f.rpc('A','ping')).status,401);
});
scenario('ALERT46 SEC06 key rotation invalidates old pins', async f => {
  f.env.CAI_ACT_SEAL_KEY_HEX=random();
  assert.equal((await f.rpc('A','ping')).status,401);
});
scenario('ALERT46 SEC07 expired and disabled bindings deny access', async f => {
  f.env.CAI_ACT_EXPIRES_MS='1';
  assert.equal((await f.rpc('A','ping')).status,401);
  f.env.CAI_ACT_ENABLED='false';
  assert.equal((await f.rpc('A','ping')).status,404);
});
scenario('ALERT46 SEC08 rotation invalidates previous task and evidence digests stay compatible', async f => {
  await f.offer();
  f.env.CAI_ACT_A_SCRYPT_HEX=legacyPin(random(),f.env.CAI_ACT_SEAL_KEY_HEX,'A');
  rejected(await f.call('B','claim',claim));
  assert.equal(offer.digest,hash(input));
});
