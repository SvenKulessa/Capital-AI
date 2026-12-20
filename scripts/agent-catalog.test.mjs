import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { COMPACT_BUNDLES, COMPACT_COLLECTION, COMPACT_BUNDLE_BASE_CENTS,
  COMPACT_BUNDLE_CURRENCY, readCompactOfferSelection } from '../shared/compact-bundle-catalog.mjs';
import { readAgentCatalog } from '../shared/agent-catalog.mjs';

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
