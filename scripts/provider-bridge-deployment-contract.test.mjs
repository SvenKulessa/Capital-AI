import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, lstatSync } from 'node:fs';

const dockerfile = readFileSync(new URL('../deploy/Dockerfile.provider-bridge', import.meta.url), 'utf8');
const app = readFileSync(new URL('../render.yaml', import.meta.url), 'utf8');
const lock = readFileSync(new URL('../services/provider-bridge-rs/Cargo.lock', import.meta.url), 'utf8');

test('provider bridge build is lockfile-bound and base image digest-pinned', () => {
  assert.match(lock, /^version = 4$/m);
  assert.match(dockerfile, /^FROM rust:1\.100\.1-alpine3\.23@sha256:[a-f0-9]{64} AS build$/m);
  assert.match(dockerfile, /cargo test --locked/);
  assert.match(dockerfile, /cargo build --release --locked/);
  assert.match(dockerfile, /^FROM scratch$/m);
});

test('provider bridge runtime is non-root and healthchecks NATS with the bridge identity', () => {
  assert.match(dockerfile, /^USER 65532:65532$/m);
  assert.match(dockerfile, /HEALTHCHECK .*capital-ai-provider-bridge", "--healthcheck"/);
  assert.match(dockerfile, /^ENTRYPOINT \["\/usr\/local\/bin\/capital-ai-provider-bridge"\]$/m);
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
