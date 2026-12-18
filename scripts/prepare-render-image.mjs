import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function blueprint(profile, image) {
  // Configuration generation only. Security/attestation verification is a separate mandatory gate.
  const expected = `${profile.registryRepository}@sha256:`;
  if (!image?.startsWith(expected) || !/^[a-f0-9]{64}$/.test(image.slice(expected.length))) {
    throw new Error('Expected exact Capital-AI GHCR sha256 image reference; tags are rejected');
  }
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(profile.registryCredentialName ?? '')) {
    throw new Error('Named private GitHub registry credential required');
  }
  const pinnedFlags = {
    MARKET_VALKEY_HEALTH_ENABLED: 'true', MARKET_BROKER_PAUSED: 'true',
    MARKET_PUBSUB_ENABLED: 'false', MARKET_QUOTES_ENABLED: 'false',
    MARKET_ECB_REFERENCE_RATES_ENABLED: 'true', PRIVATE_PROVIDER_BRIDGE_ENABLED: 'false',
    PRIVATE_PROVIDER_BRIDGE_PROBE_ENABLED: 'false',
  };
  if (Object.keys(profile.runtimeFlags ?? {}).length !== Object.keys(pinnedFlags).length ||
      !Object.entries(pinnedFlags).every(([key, value]) => profile.runtimeFlags?.[key] === value)) {
    throw new Error('Image profile must keep retired transport and private providers disabled');
  }
  if (!Array.isArray(profile.requiredRuntimeSecrets) ||
      profile.requiredRuntimeSecrets.some(key => typeof key !== 'string' || !/^[A-Z_][A-Z0-9_]*$/.test(key) || key.startsWith('NATS_')) ||
      new Set(profile.requiredRuntimeSecrets).size !== profile.requiredRuntimeSecrets.length) {
    throw new Error('Only unique service configuration key names are accepted; retired transport is not supported');
  }
  const quote = value => JSON.stringify(value);
  return `# REVIEW ONLY: not a drop-in production Blueprint. Do not apply this output.\n` +
    `# Disk migration, custom domain, complete configuration and rollback need a separate approved plan.\n` +
    `# Target workspace ${profile.workspaceName} (${profile.workspaceId}).\n` +
    `# A digest and a credential name do not prove an authorized pull or release.\n` +
    `services:\n  - type: web\n    name: ${quote(profile.serviceName)}\n` +
    `    runtime: image\n    image:\n      url: ${quote(image)}\n      creds:\n        fromRegistryCreds:\n          name: ${quote(profile.registryCredentialName)}\n` +
    `    region: ${quote(profile.region)}\n    plan: ${quote(profile.plan)}\n` +
    `    numInstances: ${profile.instances}\n    healthCheckPath: ${quote(profile.healthCheckPath)}\n` +
    `    renderSubdomainPolicy: enabled\n    maxShutdownDelaySeconds: 15\n` +
    `    previews:\n      generation: off\n` +
    `    envVars:\n      - key: NODE_ENV\n        value: production\n` +
    `      - key: PORT\n        value: ${quote(String(profile.port))}\n` +
    `      - key: MARKET_SYMBOLS\n        value: ${quote(profile.marketSymbols)}\n` +
    Object.entries(pinnedFlags).map(([key, value]) => `      - key: ${key}\n        value: ${quote(value)}\n`).join('') +
    profile.requiredRuntimeSecrets.map(key => `      - key: ${key}\n        sync: false\n`).join('');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const profile = JSON.parse(await readFile(new URL('../deploy/render-image-profile.json', import.meta.url), 'utf8'));
    process.stdout.write(blueprint(profile, process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
