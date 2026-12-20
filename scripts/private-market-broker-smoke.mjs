// Compatibility command for retired private-market CI. Never initiate provider requests.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createPrivateProviderQuery } from '../server/private-provider-query.mjs';
const compose = readFileSync(new URL('../deploy/compose.market.yml', import.meta.url), 'utf8');
assert.match(compose, /^  redis:$/m);
assert.doesNotMatch(compose, /(?:\bnats\b|jetstream|4222)/i);
assert.equal(existsSync(new URL('../.github/workflows/nats-rootless-fixture.yml', import.meta.url)), false);
const retired = createPrivateProviderQuery();
assert.equal(await retired.start(), false);
assert.equal(retired.status().enabled, false);
assert.equal((await retired.probe()).status, 'DISABLED');
console.log('TRANSPORT_RETIRED: no provider, Vault or market data I/O performed.');
