import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { serveAgentCatalog } from '../server/seo-agent-discovery.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { COMPACT_BUNDLES, COMPACT_COLLECTION, COMPACT_BUNDLE_BASE_CENTS,
  COMPACT_BUNDLE_CURRENCY, readCompactOfferSelection } from '../shared/compact-bundle-catalog.mjs';
import { readAgentCatalog } from './agent-catalog-view.mjs';

const cli = fileURLToPath(new URL('./agent-catalog.mjs', import.meta.url));

test('discovery returns only Compact A–E and their collection, once each', () => {
  const view = readAgentCatalog();
  assert.equal(view.schema, 'cai.compact.discovery.v1');
  assert.equal(view.mode, 'discovery_only');
  assert.deepEqual(view.offers.map(x => x.id), ['A', 'B', 'C', 'D', 'E', 'gesamt']);
  for (const offer of [...COMPACT_BUNDLES, COMPACT_COLLECTION]) {
    const [item] = readAgentCatalog(offer.id).offers;
    assert.deepEqual(item, {
      id: offer.id, title: offer.title,
      referencePrice: { minorUnits: offer === COMPACT_COLLECTION ? offer.baseCents : COMPACT_BUNDLE_BASE_CENTS,
        currency: COMPACT_BUNDLE_CURRENCY.toUpperCase(), binding: false },
      informationUrl: 'https://capital-ai.online/pricing?compact=' + offer.id,
    });
    assert.equal(readCompactOfferSelection(new URL(item.informationUrl).search), offer.id);
  }
});

test('rejects unknown, ambiguous and non-string selections without fallback to all', () => {
  for (const bad of [null, 0, {}, ['A'], '', 'a', 'A ', 'A\n', 'A&B', 'F', 'K01', '__proto__', 'https://example.org']) {
    assert.equal(readAgentCatalog(bad), null);
  }
});

test('consumers cannot change future discovery results or the source catalog', () => {
  const first = readAgentCatalog();
  first.offers[0].referencePrice.minorUnits = 1;
  first.offers.pop();
  assert.equal(readAgentCatalog('A').offers[0].referencePrice.minorUnits, COMPACT_BUNDLE_BASE_CENTS);
  assert.equal(readAgentCatalog().offers.length, 6);
});

test('CLI emits only the deterministic projection and no private fields', () => {
  for (const args of [[], ['A'], ['gesamt']]) {
    const result = execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(result), readAgentCatalog(...args));
    assert.deepEqual(Object.keys(JSON.parse(result)).sort(), ['mode', 'offers', 'schema']);
    assert.doesNotMatch(result, /gumroad|stripe|checkout|txcd_|price_|components|token/i);
  }
});

test('CLI fails without stdout or echoing invalid arguments', () => {
  for (const args of [['invalid-value'], ['A', 'B'], ['']]) {
    const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /invalid-value/);
  }
});

const endpoint = '/api/agent/v1/compact';

async function startCatalog(t, shell = '<link rel="stylesheet" crossorigin href="/assets/index-G0ld_1.css">') {
  const server = createServer((req, res) => {
    const json = (response, status, value) => {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(value));
    };
    if (!serveAgentCatalog(req, res, new URL(req.url, 'http://localhost'), json, shell)) {
      json(res, 404, { error: 'unhandled' });
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return (path, init) => fetch('http://127.0.0.1:' + server.address().port + path, init);
}

test('HTTP discovery is identical to CLI projection for all six offers and individual IDs', async t => {
  const get = await startCatalog(t);
  for (const id of [undefined, 'A', 'B', 'C', 'D', 'E', 'gesamt']) {
    const response = await get(endpoint + (id ? '?id=' + id : ''));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), readAgentCatalog(id));
  }
  assert.equal((await get(endpoint + '/extra')).status, 404);
});

test('HTTP rejects ambiguous selections and mutation methods without reflecting parameters', async t => {
  const get = await startCatalog(t);
  for (const query of ['id=', 'id=A&id=A', 'id=A&id=B', 'id=A&next=x', 'price=1', 'id=A%20', 'id=%00', 'id=K01', 'id=__proto__']) {
    const response = await get(endpoint + '?' + query);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'invalid_selection' });
  }
  for (const path of [endpoint, '/agent-hub']) {
    for (const method of ['POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS']) {
      const response = await get(path, { method });
      assert.equal(response.status, 405);
      assert.equal(response.headers.get('allow'), 'GET');
    }
  }
});

test('Agent HUB links to the read API and first-party selection only, without scripts or forms', async t => {
  const get = await startCatalog(t);
  const response = await get('/agent-hub');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  const html = await response.text();
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.ok(html.includes('href="/assets/index-G0ld_1.css"'));
  assert.ok(css.includes('var(--color-brand-canvas)'));
  assert.ok(css.includes('var(--color-brand-gold)'));
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i);
  const digest = createHash('sha256').update(css).digest('base64');
  assert.ok(response.headers.get('content-security-policy').includes("'sha256-" + digest + "'"));
  assert.match(html, /unverbindlich/i);
  assert.doesNotMatch(html, /<script|<form|gumroad|stripe|checkout|price_|txcd_/i);
  for (const offer of readAgentCatalog().offers) {
    assert.ok(html.includes('href="' + offer.informationUrl + '"'));
    assert.ok(html.includes('href="' + endpoint + '?id=' + offer.id + '"'));
  }
  assert.equal((await get('/agent-hub?id=A&id=B')).status, 400);
});

test('Agent HUB excludes remote styles and scripts from the application shell', async t => {
  const get = await startCatalog(t, '<link rel="stylesheet" href="https://invalid.example/theme.css"><script src="/other.js"></script>');
  const response = await get('/agent-hub');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'catalog_unavailable' });
  assert.equal((await get(endpoint)).status, 200);
});
