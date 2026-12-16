import assert from 'node:assert/strict';
import test from 'node:test';
import { PRIVATE_BYOK_PROVIDERS, isPrivateByokEnabled } from '../../config/providers/privateByokCatalog';

test('Private BYOK provider catalog contains the 19 remaining unique stable IDs', () => {
  assert.equal(PRIVATE_BYOK_PROVIDERS.length, 19);
  assert.equal(new Set(PRIVATE_BYOK_PROVIDERS.map(item => item.id)).size, 19);
  assert.deepEqual(PRIVATE_BYOK_PROVIDERS.map(item => item.id), ["binance","coinbase","bitstamp","bybit","okx","alpha_vantage","twelve_data","finnhub","financial_modeling_prep","massive","tiingo","eodhd","marketstack","fred","nasdaq_data_link","coingecko","coinmarketcap","cryptocompare","alchemy"]);
  for (const item of PRIVATE_BYOK_PROVIDERS) {
    assert.match(item.id, /^[a-z][a-z0-9_]*$/);
    assert.ok(item.label && item.category && item.description);
  }
});

test('only implemented & database-allowlisted server adapters can take credentials', () => {
  assert.deepEqual(PRIVATE_BYOK_PROVIDERS.filter(item => item.availability === 'active').map(item => item.id), ['binance', 'massive']);
  for (const candidate of PRIVATE_BYOK_PROVIDERS) {
    assert.equal(isPrivateByokEnabled(candidate.id), candidate.availability === 'active');
  }
  assert.equal(isPrivateByokEnabled('kraken'), false);
  assert.equal(isPrivateByokEnabled('__proto__'), false);
  assert.equal(isPrivateByokEnabled('fred'), false);
});
