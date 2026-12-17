import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from './index.mjs';
import { BILLING_CATALOG } from './billing-catalog.mjs';

test('HTTP security boundaries and static-file isolation', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'capital-security-'));
  await writeFile(path.join(root, 'index.html'), '<html>test</html>');
  await writeFile(path.join(root, '.env'), 'SECRET=hidden');
  await writeFile(path.join(root, 'THIRD_PARTY_NOTICES.txt'), 'Third-party copyright notice');
  await writeFile(path.join(root, 'frontend-license-inventory.json'), '{"schemaVersion":1}');
  await symlink('/etc/passwd', path.join(root, 'escape.txt'));
  const server = createApp(root);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await fetch(base + '/healthz');
    const catalog = await fetch(base + '/api/billing/catalog');
    assert.equal(catalog.status, 200);
    assert.equal(catalog.headers.get('cache-control'), 'no-store');
    assert.equal(catalog.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(await catalog.json(), BILLING_CATALOG);
    const catalogPost = await fetch(base + '/api/billing/catalog', { method: 'POST' });
    assert.equal(catalogPost.status, 405);
    assert.equal(catalogPost.headers.get('allow'), 'GET');
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
    assert.equal(health.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(health.headers.get('strict-transport-security'), 'max-age=31536000');
    assert.doesNotMatch(health.headers.get('content-security-policy'), /script-src[^;]*unsafe-inline|img-src[^;]*https:/);
    assert.equal(health.headers.get('cache-control'), 'no-store');
    const healthBody = await health.json();
    assert.equal(typeof healthBody.buildIdentity?.bound, 'boolean');
    if (healthBody.buildIdentity.bound) {
      assert.match(healthBody.buildIdentity.sourceSha, /^[0-9a-f]{40}$/);
      assert.equal(healthBody.buildIdentity.builder, 'SvenKulessa/Capital-AI/.github/workflows/build-security.yml');
    } else {
      assert.deepEqual(healthBody.buildIdentity, { bound: false, sourceSha: null });
    }
    const notices = await fetch(base + '/THIRD_PARTY_NOTICES.txt');
    assert.equal(notices.status, 200);
    assert.equal(notices.headers.get('content-type'), 'text/plain; charset=utf-8');
    assert.equal(await notices.text(), 'Third-party copyright notice');
    const inventory = await fetch(base + '/frontend-license-inventory.json');
    assert.equal(inventory.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.deepEqual(await inventory.json(), {schemaVersion: 1});
    assert.equal((await fetch(base + '/.env')).status, 404);
    assert.equal((await fetch(base + '/escape.txt')).status, 404);
    assert.equal((await fetch(base + '/api/unknown')).status, 404);
    assert.equal((await fetch(base + '/%ZZ')).status, 400);
    assert.equal((await fetch(base + '/assets/invalid%ZZ.js')).status, 400);
    assert.equal((await fetch(base + '/assets/example.js.map')).status, 404);
    assert.equal((await fetch(base + '/bundle-evidence.json')).status, 404);
    assert.equal((await fetch(base + '/healthz', {method: 'POST'})).status, 405);
    assert.equal((await fetch(base + '/profile')).status, 200);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, {recursive: true, force: true});
  }
});

test('only the exact public email-logo PNG permits cross-origin embedding', async () => {
  const logo = '/branding/asset-pack/avatars/capital-ai-avatar-120x120.png';
  const neighbor = logo.replace('120x120', '128x128');
  // Keep the 1×1 RGB PNG fixture self-contained in the runtime test image.
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4s9cNAASIAfCEPU1LAAAAAElFTkSuQmCC', 'base64');
  const root = await mkdtemp(path.join(tmpdir(), 'capital-mail-logo-'));
  await mkdir(path.dirname(path.join(root, logo)), { recursive: true });
  await writeFile(path.join(root, logo), bytes);
  await writeFile(path.join(root, neighbor), bytes);
  const server = createApp(root);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const response = await fetch(base + logo);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    const nearby = await fetch(base + neighbor);
    assert.equal(nearby.status, 200);
    assert.equal(nearby.headers.get('cross-origin-resource-policy'), 'same-origin');
    await writeFile(path.join(root, logo), '<html>not an image</html>');
    const invalid = await fetch(base + logo);
    assert.equal(invalid.headers.get('cross-origin-resource-policy'), 'same-origin');
    await rm(path.join(root, logo));
    const missing = await fetch(base + logo);
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('cross-origin-resource-policy'), 'same-origin');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});

test('health exposes only validated deployment revision, separately from build attestation', async () => {
  for (const revision of [undefined, 'main', 'a'.repeat(40) + '\n', '<secret>', 'a'.repeat(40)]) {
    const server = createApp(undefined, { env: { RENDER_GIT_COMMIT: revision, SECRET: 'must-not-leak' } });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/healthz`);
      const text = await response.text();
      const body = JSON.parse(text);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(body.runtimeIdentity, revision === 'a'.repeat(40)
        ? { sourceSha: revision, evidence: 'RENDER_DEPLOYMENT_ENVIRONMENT' }
        : { sourceSha: null, evidence: 'NOT_PROVEN' });
      assert.doesNotMatch(text, /must-not-leak|<secret>/);
      assert.equal(typeof body.buildIdentity.bound, 'boolean');
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }
});

test('shared API dispatcher limits unauthenticated calls before module handlers', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'capital-api-rate-'));
  await writeFile(path.join(root, 'index.html'), '<html><style>body{color:red}</style><div style="display:flex">test</div></html>');
  const server = createApp(root, {
    apiRateGate(pathname) {
      return { allowed: false, group: pathname.includes('/auth/') ? 'password_login' : 'ai_compute', retryAfterSeconds: 60 };
    },
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    for (const pathname of ['/api/auth/login/email', '/api/crypto/score', '/api/market/quote']) {
      const response = await fetch(base + pathname);
      assert.equal(response.status, 429, pathname);
      assert.equal(response.headers.get('retry-after'), '60');
      assert.deepEqual(await response.json(), { error: 'rate_limited' });
    }
    const health = await fetch(base + '/healthz');
    assert.equal(health.status, 200);
    const html = await fetch(base + '/profile');
    assert.equal(html.status, 200);
    const csp = html.headers.get('content-security-policy-report-only');
    assert.match(csp, /style-src 'self' 'sha256-/);
    assert.match(csp, /style-src-attr 'unsafe-hashes' 'sha256-/);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
