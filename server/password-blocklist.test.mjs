import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm, symlink, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createPasswordBlocklistCheck } from './password-blocklist.mjs';
import { createAuth } from './auth.mjs';
import { createAuthSecurity } from './auth-security.mjs';

const listed = 'synthetic-only-listed-560';
const other = 'synthetic-only-nonmatch-560';
const digest = data => createHash('sha256').update(data).digest('hex');
async function fixture(t, data = listed + '\r\n') {
  const dir = await mkdtemp(join(tmpdir(), 'cai-blocklist-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'list.txt');
  await writeFile(file, data);
  return { dir, file, env: { AUTH_PASSWORD_BLOCKLIST_CHECK: 'true', AUTH_PASSWORD_BLOCKLIST_PATH: file, AUTH_PASSWORD_BLOCKLIST_SHA256: digest(data) } };
}
const status = async (env, value = listed) => (await createPasswordBlocklistCheck(env)(value)).status;

test('disabled by default and explicitly disabled without filesystem access', async () => {
  assert.equal(await status({}), 'DISABLED');
  assert.equal(await status({ AUTH_PASSWORD_BLOCKLIST_CHECK: 'false' }), 'DISABLED');
  assert.equal(await status({ AUTH_PASSWORD_BLOCKLIST_CHECK: '1' }), 'NOT_VERIFIED');
  assert.equal(await status({ AUTH_PASSWORD_BREACH_CHECK: 'true' }), 'DISABLED');
});
test('exact local match and corpus-relative nonmatch; whole password only', async t => {
  const { env } = await fixture(t);
  const check = createPasswordBlocklistCheck(env);
  assert.deepEqual(await Promise.all([check(listed), check(other), check(listed + 'x')]),
    [{ status: 'BLOCKLISTED' }, { status: 'NO_MATCH' }, { status: 'NO_MATCH' }]);
  assert.equal((await check('short')).status, 'NOT_VERIFIED');
});
test('absent/invalid config, missing file and changed digest fail closed', async t => {
  const { env, file } = await fixture(t);
  assert.equal(await status({ AUTH_PASSWORD_BLOCKLIST_CHECK: 'true' }), 'NOT_VERIFIED');
  assert.equal(await status({ ...env, AUTH_PASSWORD_BLOCKLIST_PATH: 'relative.txt' }), 'NOT_VERIFIED');
  assert.equal(await status({ ...env, AUTH_PASSWORD_BLOCKLIST_SHA256: 'invalid' }), 'NOT_VERIFIED');
  await writeFile(file, other);
  assert.equal(await status(env), 'NOT_VERIFIED');
  await rm(file);
  assert.equal(await status(env), 'NOT_VERIFIED');
});
test('unreadable structure, symlink, directory and oversized dataset rejected', async t => {
  const { env, file, dir } = await fixture(t);
  const link = join(dir, 'link.txt');
  await symlink(file, link);
  for (const p of [dir, link]) assert.equal(await status({ ...env, AUTH_PASSWORD_BLOCKLIST_PATH: p }), 'NOT_VERIFIED');
  for (const data of ['', listed + '\n' + listed, listed + '\n\n', Buffer.from([255]), listed + '\u0000', 'x'.repeat(257)]) {
    await writeFile(file, data);
    assert.equal(await status({ ...env, AUTH_PASSWORD_BLOCKLIST_SHA256: digest(data) }), 'NOT_VERIFIED');
  }
  await truncate(file, 4 * 1024 * 1024 + 1);
  assert.equal(await status(env), 'NOT_VERIFIED');
});
test('bound snapshot is reused; missing dataset remains unavailable until restart', async t => {
  const { env, file } = await fixture(t);
  const check = createPasswordBlocklistCheck(env);
  assert.equal((await check(listed)).status, 'BLOCKLISTED');
  await writeFile(file, other);
  assert.equal((await check(listed)).status, 'BLOCKLISTED');
  const failed = createPasswordBlocklistCheck(env);
  assert.equal((await failed(listed)).status, 'NOT_VERIFIED');
  await writeFile(file, listed + '\r\n');
  assert.equal((await failed(listed)).status, 'NOT_VERIFIED');
  assert.equal(await status(env), 'BLOCKLISTED');
});
function resHarness() {
  const headers = new Map();
  return { status: 0, headers, setHeader(name, value) { headers.set(name.toLowerCase(), value); },
    getHeader(name) { return headers.get(name.toLowerCase()); }, end() {} };
}
const json = (res, code, payload) => { res.status = code; res.payload = payload; };
const origin = 'https://capital-ai.example.test';
const fakeEnv = { SUPABASE_URL: 'https://project.supabase.co', PUBLIC_APP_ORIGIN: origin,
  SUPABASE_PUBLISHABLE_KEY: 'synthetic-public-key', AUTH_COOKIE_SIGNING_SECRET: 'x'.repeat(32) };
async function register(env, value, overrides = {}) {
  const calls = [];
  const auth = createAuth({ env: { ...fakeEnv, ...env }, audit: () => {}, fetchImpl: async (url, opts) => {
    calls.push({ path: new URL(url).pathname, host: new URL(url).hostname, method: opts.method });
    assert.equal(new URL(url).hostname, 'project.supabase.co');
    assert.equal(new URL(url).pathname, '/auth/v1/signup');
    return Response.json({ id: 'synthetic-id' }, { status: 200 });
  } });
  const body = { email: 'synthetic@example.test', password: value, passwordConfirm: value,
    name: 'Synthetic', termsAccepted: true, privacyAcknowledged: true, ...overrides };
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST'; req.headers = { origin };
  const res = resHarness();
  await auth.handle(req, res, new URL(origin + '/api/auth/register'), json);
  return { status: res.status, payload: res.payload, calls };
}
test('registration rejects matches and unavailable list before upstream signup', async t => {
  const { env } = await fixture(t);
  for (const [cfg, value, expected] of [[env, listed, 422], [{ ...env, AUTH_PASSWORD_BLOCKLIST_SHA256: '0'.repeat(64) }, other, 503]]) {
    const result = await register(cfg, value);
    assert.equal(result.status, expected);
    assert.deepEqual(result.calls, []);
    assert.equal(result.payload.error, expected === 422 ? 'weak_password' : 'password_check_unavailable');
  }
});
test('registration preserves existing validation and disabled/nonmatch signup behavior', async t => {
  const { env } = await fixture(t);
  for (const cfg of [env, {}]) {
    const result = await register(cfg, other);
    assert.equal(result.status, 202);
    assert.equal(result.calls.length, 1);
  }
  const rejected = await register(env, listed, { termsAccepted: false });
  assert.equal(rejected.status, 400);
  assert.deepEqual(rejected.calls, []);
});
async function reset(env, value) {
  const calls = [];
  const security = createAuthSecurity({
    getConfig: () => ({ origin }), blocklistCheck: createPasswordBlocklistCheck(env),
    authRequest: async (_cfg, path, opts) => {
      calls.push({ path, method: opts.method });
      return { response: new Response(null, { status: 204 }), data: null };
    },
    resolveSession: async () => ({ accessToken: 'synthetic-session', user: { id: 'synthetic-id' } }),
    writeSessionCookies: () => {}, clearSessionCookies: () => {},
    readRequestJson: async req => req.body, sameOrigin: req => req.headers.origin === origin, audit: () => {}
  });
  const res = resHarness();
  await security.handle({ method: 'POST', headers: { origin }, body: { password: value } },
    res, new URL(origin + '/api/auth/password/reset'), json);
  return { status: res.status, payload: res.payload, calls };
}
test('reset prevents upstream mutation on match and unavailable blocklist', async t => {
  const { env } = await fixture(t);
  for (const [cfg, value, expected] of [[env, listed, 422], [{ ...env, AUTH_PASSWORD_BLOCKLIST_SHA256: '0'.repeat(64) }, other, 503]]) {
    const result = await reset(cfg, value);
    assert.equal(result.status, expected);
    assert.deepEqual(result.calls, []);
  }
});
test('reset preserves nonmatch/default-disabled update and logout flow', async t => {
  const { env } = await fixture(t);
  for (const cfg of [env, {}]) {
    const result = await reset(cfg, other);
    assert.equal(result.status, 200);
    assert.deepEqual(result.calls, [{ path: '/user', method: 'PUT' }, { path: '/logout?scope=global', method: 'POST' }]);
  }
});
