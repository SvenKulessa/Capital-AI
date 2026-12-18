// Compatibility command for retired private-market CI. Never initiate provider requests.
import assert from 'node:assert/strict';
import { createPrivateProviderQuery } from '../server/private-provider-query.mjs';
const retired = createPrivateProviderQuery();
assert.equal(await retired.start(), false);
assert.equal(retired.status().enabled, false);
assert.equal((await retired.probe()).status, 'DISABLED');
console.log('TRANSPORT_RETIRED: no provider, Vault or market data I/O performed.');
