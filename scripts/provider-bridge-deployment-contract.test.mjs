import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, lstatSync } from 'node:fs';

const app = readFileSync(new URL('../render.yaml', import.meta.url), 'utf8');

test('legacy Rust bridge and combined worker executable are absent', () => {
  for (const path of ['deploy/Dockerfile.provider-bridge', 'services/provider-bridge-rs/Cargo.toml',
    'services/provider-bridge-rs/Cargo.lock', 'services/provider-bridge-rs/src/main.rs',
    'scripts/growth-agent/intelligence_worker.py']) {
    assert.throws(() => lstatSync(new URL('../' + path, import.meta.url)), {code: 'ENOENT'});
  }
});

test('both independently locked HTTP crates remain free of legacy NATS dependencies', () => {
  for (const dir of ['http-candidate', 'http-v2']) {
    for (const file of ['Cargo.toml', 'Cargo.lock']) {
      const contents = readFileSync(new URL('../services/provider-bridge-rs/' + dir + '/' + file, import.meta.url), 'utf8');
      assert.doesNotMatch(contents, /async-nats|nkeys|curve25519-dalek/);
      if (file === 'Cargo.lock') assert.match(contents, /^version = 4$/m);
    }
  }
  const workflow = readFileSync(new URL('../.github/workflows/rusti-http-candidate.yml', import.meta.url), 'utf8');
  for (const requirement of ['cargo test --locked', 'cargo clippy --locked', 'cargo audit', 'cargo deny', 'async-nats']) {
    assert.ok(workflow.includes(requirement), requirement);
  }
});

// A paused deployment template still permits manual provisioning.
// lstat also catches a dangling symlink. Only ENOENT is acceptable.
for (const name of ['render-provider-bridge.yaml', 'render-nats.yaml']) {
  test('retired deployment descriptor must remain absent: ' + name, () => {
    assert.throws(() => lstatSync(new URL('../deploy/' + name, import.meta.url)), {code: 'ENOENT'});
  });
}

test('application blueprint isolates Valkey and has no broker credentials', () => {
  assert.doesNotMatch(app, /key: NATS_/);
  assert.match(app, /key: MARKET_VALKEY_HEALTH_ENABLED\s+value: "true"/);
  assert.match(app, /key: MARKET_BROKER_PAUSED\s+value: "true"/);
  assert.match(app, /key: PRIVATE_PROVIDER_QUERY_SIGNING_SECRET[\s\S]*sync: false/);
  assert.match(app, /key: PRIVATE_PROVIDER_BRIDGE_ENABLED[\s\S]*value: "false"/);
  assert.match(app, /key: MARKET_PUBSUB_ENABLED\s+value: "false"/);
  assert.match(app, /key: PRIVATE_PROVIDER_BRIDGE_PROBE_ENABLED\s+value: "false"/);
  assert.doesNotMatch(app, /capital-ai-market-events|capital-ai-provider-bridge|Dockerfile\.(?:nats|provider-bridge)/);
});
