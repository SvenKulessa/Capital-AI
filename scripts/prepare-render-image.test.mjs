import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { blueprint } from './prepare-render-image.mjs';
const profile = JSON.parse(await readFile(new URL('../deploy/render-image-profile.json', import.meta.url)));
const digest = 'a'.repeat(64); // Syntax fixture; never a release artifact.
test('mutable tags, foreign registries and malformed digests are rejected', () => {
  for (const image of ['ghcr.io/svenkulessa/capital-ai:latest', `ghcr.io/foreign/app@sha256:${digest}`, 'ghcr.io/svenkulessa/capital-ai@sha256:bad', `ghcr.io/svenkulessa/capital-ai@sha256:${digest}\ninjected: true`]) {
    assert.throws(() => blueprint(profile, image));
  }
});
test('prebuilt config preserves exact digest and isolates new service', () => {
  const image = `ghcr.io/svenkulessa/capital-ai@sha256:${digest}`;
  const result = blueprint(profile, image);
  assert.ok(result.includes(JSON.stringify(image)));
  assert.ok(result.includes('runtime: image'));
  assert.ok(result.includes('name: "Capital-AI"'));
  assert.ok(!result.includes('name: "Finance"'));
  assert.ok(!result.includes('dockerfilePath:'));
  assert.ok(!result.includes('buildCommand:'));
});
test('image promotion retains server-only Supabase Auth configuration', () => {
  const result = blueprint(profile, `ghcr.io/svenkulessa/capital-ai@sha256:${digest}`);
  for (const key of ['PUBLIC_APP_ORIGIN', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'AUTH_COOKIE_SIGNING_SECRET']) {
    assert.ok(result.includes(`      - key: ${key}\n        sync: false`));
  }
  assert.ok(!result.includes('VITE_SUPABASE_SECRET_KEY'));
  assert.ok(!result.includes('OIDC_ISSUER'));
});

const gitBlueprint = await readFile(new URL('../render.yaml', import.meta.url), 'utf8');
function readRenderFlags() {
  return new Map([...gitBlueprint.matchAll(/^\s*- key: ([A-Z_]+)\s*\n\s*value: "(true|false)"\s*$/gm)]
    .map(([,key,value]) => [key,value]));
}

test('private image preview binds the credential name without creating a disk or including secrets', () => {
  const result = blueprint(profile, `ghcr.io/svenkulessa/capital-ai@sha256:${digest}`);
  assert.match(result, /^# REVIEW ONLY/);
  assert.match(result, /fromRegistryCreds:\n\s+name: "ghcr-capital-ai"/);
  assert.doesNotMatch(result, /\n\s+(?:disk|domains):|NATS_/);
  assert.match(result, /key: BLUEPRINT_DISK_ENCRYPTION_KEY\n\s+sync: false/);
  const deployed = readRenderFlags();
  for (const [key, value] of Object.entries(profile.runtimeFlags)) {
    assert.equal(deployed.get(key), value, `${key} must match the Git-backed service blueprint`);
    assert.ok(result.includes(`- key: ${key}\n        value: "${value}"`));
  }
});

test('drifted flags, credentials, and retired or unsafe key names are refused', () => {
  const image = `ghcr.io/svenkulessa/capital-ai@sha256:${digest}`;
  for (const change of [
    { registryCredentialName: '' }, { registryCredentialName: 'cred\nother: true' },
    { requiredRuntimeSecrets: ['NATS_URL'] }, { requiredRuntimeSecrets: ['key\nvalue: x'] },
    { runtimeFlags: { ...profile.runtimeFlags, MARKET_QUOTES_ENABLED: 'true' } },
    { runtimeFlags: { ...profile.runtimeFlags, UNREVIEWED_FLAG: 'true' } },
  ]) assert.throws(() => blueprint({ ...profile, ...change }, image));
});
