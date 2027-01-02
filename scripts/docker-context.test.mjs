import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { matchesGlob, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

test('security workflow verifies the scanner against the digest-pinned Dockerfile version', () => {
  const workflow = readFileSync(resolve(root, '.github/workflows/build-security.yml'), 'utf8');
  const verification = workflow.match(/^          expected_trivy_version=.*\n          test -n .*\n          test .*$/m)?.[0];
  assert.ok(verification, 'Execute the actual workflow version check');
  const directory = mkdtempSync(resolve(tmpdir(), 'trivy-version-'));
  try {
    mkdirSync(resolve(directory, 'security-reports'));
    const pinned = version => `FROM aquasec/trivy:${version}@sha256:${'a'.repeat(64)}\n`;
    const currentDockerfile = readFileSync(resolve(root, 'Dockerfile.security'), 'utf8');
    const currentVersion = currentDockerfile.match(/^FROM aquasec\/trivy:(\d+\.\d+\.\d+)@sha256:[a-f0-9]{64}$/m)?.[1];
    assert.ok(currentVersion);
    const cases = [
      [currentDockerfile, `Version: ${currentVersion}\n`, true],
      [pinned('0.78.1'), 'Version: 0.78.1\n', true],
      [pinned('0.77.0'), 'Version: 0.76.2\n', false],
      [pinned('0.77.0'), '', false],
      ['', '', false],
      ['FROM aquasec/trivy:0.77.0\n', 'Version: 0.77.0\n', false],
      [pinned('0.77.0').replace('a'.repeat(64), 'abcd'), 'Version: 0.77.0\n', false],
      [pinned('0.77.0') + pinned('0.78.1'), 'Version: 0.77.0\n', false],
      [pinned('0.77.0'), 'Version: 0.77.0\nVersion: 0.76.2\n', false],
    ];
    for (const [dockerfile, output, accepted] of cases) {
      writeFileSync(resolve(directory, 'Dockerfile.security'), dockerfile);
      writeFileSync(resolve(directory, 'security-reports/trivy-version.txt'), output);
      const result = spawnSync('bash', ['-euo', 'pipefail', '-c', verification], { cwd: directory });
      assert.equal(result.error, undefined);
      assert.equal(result.status === 0, accepted, `Dockerfile=${dockerfile}, output=${output}`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

const rules = readFileSync(resolve(root, '.dockerignore'), 'utf8')
  .split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));

// This repository deliberately uses a small, ordered Docker allowlist.
// Reject unsupported syntax rather than treating a permissive approximation as proof.
assert.ok(rules.every(r => /^!?[a-zA-Z0-9_./*\-]+$/.test(r) ||
  ['!Chat Buddy/', '!Chat Buddy/README.md', '!Chat Buddy/src/', '!Chat Buddy/src/**'].includes(r)));
assert.equal(rules[0], '**');

// Preserve the ordered last-match semantics; cache only within this immutable
// test-process rule snapshot. Never cache across checkouts or rule sets.
function createAllowlistEvaluator(ruleSet) {
  const snapshot = [...ruleSet];
  const compiled = snapshot.map(rule => ({
    negated: rule.startsWith('!'),
    pattern: (rule.startsWith('!') ? rule.slice(1) : rule).replace(/\/$/, ''),
  }));
  const inclusionCache = new Map();
  const reachabilityCache = new Map();
  function included(path) {
    if (inclusionCache.has(path)) return inclusionCache.get(path);
    let result = true;
    for (const { negated, pattern } of compiled) {
      if (pattern === '**' || matchesGlob(path, pattern)) result = negated;
    }
    inclusionCache.set(path, result);
    return result;
  }
  function reachable(path) {
    if (reachabilityCache.has(path)) return reachabilityCache.get(path);
    const parts = path.split('/');
    const result = parts.every((_, i) => included(parts.slice(0, i + 1).join('/')));
    reachabilityCache.set(path, result);
    return result;
  }
  return { reachable };
}

// Independent reference: the original uncached algorithm, used for parity
// checks, including negative decisions and ancestor exclusions.
function referenceReachable(path, ruleSet) {
  const parts = path.split('/');
  return parts.every((_, i) => {
    const prefix = parts.slice(0, i + 1).join('/');
    let result = true;
    for (const rule of ruleSet) {
      const negated = rule.startsWith('!');
      const pattern = (negated ? rule.slice(1) : rule).replace(/\/$/, '');
      if (pattern === '**' || matchesGlob(prefix, pattern)) result = negated;
    }
    return result;
  });
}
const { reachable } = createAllowlistEvaluator(rules);

test('cached allowlist preserves ordered rules, ancestor exclusions and snapshot isolation', () => {
  const fixture = ['**', '!safe/', '!safe/**', 'safe/private/**', '!safe/private/allowed.txt',
    'safe/blocked', '!safe/blocked/file.txt', '!Chat Buddy/', '!Chat Buddy/src/', '!Chat Buddy/src/**'];
  const paths = ['safe', 'safe/a.txt', 'safe/private', 'safe/private/no.txt',
    'safe/private/allowed.txt', 'safe/blocked/file.txt', 'Chat Buddy/src/a.js',
    'Chat Buddy/secret.txt', '.env', '.git/config', 'unrelated/a'];
  const evaluator = createAllowlistEvaluator(fixture);
  for (let iteration = 0; iteration < 3; iteration++) {
    for (const path of paths) {
      assert.equal(evaluator.reachable(path), referenceReachable(path, fixture), path);
    }
  }
  assert.equal(evaluator.reachable('safe/blocked/file.txt'), false);
  assert.equal(evaluator.reachable('safe/a.txt'), true);
  assert.equal(evaluator.reachable('.env'), false);
  fixture.push('safe/**');
  assert.equal(evaluator.reachable('safe/a.txt'), true, 'Existing snapshot remains immutable');
  assert.equal(createAllowlistEvaluator(fixture).reachable('safe/a.txt'), false);
});

test('allowlist baseline and cached candidate agree on real-rule benchmark paths', t => {
  const paths = [
    'Dockerfile', 'package.json', 'package-lock.json', 'src', 'src/features',
    'src/features/learning/LearningPortalPage.tsx', 'server/index.mjs',
    'server/auth.mjs', 'server/market.mjs', 'scripts/docker-context.test.mjs',
    'shared/hub-routes.mjs', 'Chat Buddy/src/index.ts', '.env', '.env.production',
    '.git/config', 'security-reports/image.json', 'server/credentials.json',
    'server/unrelated-private-test.mjs', 'docs/security/private-evidence.json',
  ];
  const workload = Array.from({ length: 5 }, () => paths).flat();
  const baselineStart = performance.now();
  const baseline = workload.map(path => referenceReachable(path, rules));
  const baselineMs = performance.now() - baselineStart;
  const candidateStart = performance.now();
  const candidate = createAllowlistEvaluator(rules);
  const actual = workload.map(path => candidate.reachable(path));
  const candidateMs = performance.now() - candidateStart;
  assert.deepEqual(actual, baseline);
  // Diagnostic only: wall-clock performance varies by CI host. Never weaken
  // correctness or introduce a flaky timing threshold.
  t.diagnostic(JSON.stringify({ schema: 'CAPITAL_AI_DOCKER_CONTEXT_BENCHMARK@1',
    evaluations: workload.length, uniquePaths: paths.length,
    baselineMs, candidateMs }));
});

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    assert.ok(!entry.isSymbolicLink(), 'Review symlink build input: ' + entry.name);
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

test('all local Docker COPY sources and their files survive the allowlist', () => {
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  const lines = dockerfile.split(/\r?\n/).filter(line => /^COPY\s/i.test(line));
  assert.ok(lines.length > 0);
  const verifiedSources = new Set();
  for (const line of lines) {
    if (/^COPY\s+--from=/.test(line)) continue;
    // JSON-array COPY is required for paths containing spaces (Dockerfile syntax).
    const sourcePart = line.trim().slice(5).trim();
    const args = sourcePart.startsWith('[')
      ? JSON.parse(sourcePart).slice(0, -1)
      : sourcePart.split(/\s+/).slice(0, -1);
    assert.ok(args.length > 0 && args.every(p => (p === 'Chat Buddy/src' || p === 'Chat Buddy/README.md' || !/\s/.test(p)) &&
      !p.startsWith('--') && !/[\[\]*?]/.test(p)),
      'Review unsupported COPY syntax: ' + line);
    for (const source of args) {
      const path = resolve(root, source);
      assert.ok(existsSync(path), 'Missing repository COPY source: ' + source);
      if (verifiedSources.has(path)) continue;
      const descendants = readdirOrFile(path);
      for (const file of descendants) {
        const name = relative(root, file).replaceAll('\\', '/');
        assert.ok(reachable(name), 'Docker context excludes COPY input: ' + name);
      }
      verifiedSources.add(path);
    }
  }
});
function readdirOrFile(path) {
  try { return files(path); }
  catch (error) { if (error.code === 'ENOTDIR') return [path]; throw error; }
}

test('secrets, git metadata, reports and unrelated server files remain excluded', () => {
  for (const name of ['.env', '.env.production', '.git/config',
    'security-reports/image.json', 'docs/security/private-evidence.json',
    'server/credentials.json', 'server/unrelated-private-test.mjs', 'README.md']) {
    assert.equal(reachable(name), false, 'Unexpected build-context access: ' + name);
  }
});


test('runtime market module dependencies are present in the final image and build context', () => {
  const market = readFileSync(resolve(root, 'server/market.mjs'), 'utf8');
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  assert.match(market, /from ['"]\.\/open-source-market-policy\.mjs['"]/);
  assert.match(market, /from ['"]\.\/ecb-reference-rates\.mjs['"]/);
  assert.match(
    dockerfile,
    /COPY\s+[^\n]*server\/market\.mjs[^\n]*server\/open-source-market-policy\.mjs[^\n]*\.\/server\//,
    'Runtime Docker stage must copy the local policy module imported by server/market.mjs',
  );
  assert.equal(reachable('server/open-source-market-policy.mjs'), true);
  assert.equal(reachable('server/ecb-reference-rates.mjs'), true);
  assert.ok(
    dockerfile.split(/\r?\n/).some(line => line.startsWith('COPY ') && line.includes('server/ecb-reference-rates.mjs') && line.trim().endsWith('./server/')),
    'Runtime Docker stage must copy the ECB adapter imported by server/market.mjs',
  );
});

test('Spot feed lifecycle and its regression test are shipped in the stages that execute them', () => {
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  const runtime = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
  const build = dockerfile.split(/^FROM .* AS build-source\s*$/m)[1].split(/^FROM /m)[0];
  for (const stage of [build, runtime]) {
    assert.ok(stage.split(/\r?\n/).some(line => line.startsWith('COPY ') &&
      line.includes('server/spot-feed-lifecycle.mjs') && line.trim().endsWith('./server/')),
    'Every application stage must ship the lifecycle dependency of spot-provider-wire');
  }
  assert.ok(build.split(/\r?\n/).some(line => line.startsWith('COPY ') &&
    line.includes('server/spot-feed-lifecycle.test.mjs') && line.trim().endsWith('./server/')),
  'npm test in the isolated build must have the lifecycle regression test');
  assert.equal(reachable('server/spot-feed-lifecycle.mjs'), true);
  assert.equal(reachable('server/spot-feed-lifecycle.test.mjs'), true);
});


test('runtime entrypoint local server imports are copied and reachable', () => {
  const entrypoint = readFileSync(resolve(root, 'server/index.mjs'), 'utf8');
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  const runtimeStage = dockerfile.split(/^FROM .* AS runtime\s*$/mi)[1];
  assert.ok(runtimeStage, 'Expected a final runtime stage');
  const localImports = [...entrypoint.matchAll(/from\s+['"]\.\/([^'"]+)['"]/g)].map(match => match[1]);
  assert.ok(localImports.length > 0, 'Expected local server imports in runtime entrypoint');
  for (const imported of localImports) {
    const source = 'server/' + imported;
    assert.equal(reachable(source), true, 'Docker context excludes runtime entrypoint dependency: ' + source);
    const subfolder = imported.includes('/') ? imported.slice(0, imported.lastIndexOf('/') + 1) : '';
    const destination = './server/' + subfolder;
    assert.ok(
      runtimeStage.split(/\r?\n/).some(line => line.startsWith('COPY ') && line.includes(source) && line.trim().endsWith(destination)),
      'Runtime Docker stage must copy local entrypoint dependency: ' + source,
    );
  }
});


test('application zlib security floor survives retirement of the NATS image', () => {
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  assert.match(dockerfile,
    /apk add --no-cache[^\n]*['"]zlib>=1\.4-r0['"]/,
    'Application image must install zlib >= 1.4-r0 for CVE-2026-4738 and preserve CVE-2026-85091 mitigation');
  assert.doesNotMatch(dockerfile, /zlib=1\.3\.2-r0/);
  for (const path of ['deploy/Dockerfile.nats', 'deploy/nats-server.conf', 'deploy/nats-entrypoint.sh',
    'deploy/fetch-nats-release.sh', 'scripts/verify-nats-runtime.sh', '.github/workflows/nats-rootless-fixture.yml']) {
    assert.equal(existsSync(resolve(root, path)), false, 'Retired build input must not return: ' + path);
    assert.equal(reachable(path), false, 'Retired build input must not enter application context: ' + path);
  }
  const workflow = readFileSync(resolve(root, '.github/workflows/build-security.yml'), 'utf8');
  assert.doesNotMatch(workflow, /Dockerfile\.nats|nats_scope|CAPITAL_NATS_SCOPE|verify-nats-runtime/);
});


test('private YouTube page scripts are copied into the frontend build and shipped in runtime dist', () => {
  const page = readFileSync(resolve(root, 'server/social-media/youtube-private-upload.mjs'), 'utf8');
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  const runtime = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
  const build = dockerfile.split(/^FROM .* AS build-source\s*$/m)[1].split(/^FROM /m)[0];
  const scripts = [...page.matchAll(/<script src="(\/[^"?#]+\.js)"/g)].map(x => x[1]);
  assert.ok(scripts.length > 0, 'Inspect the actual server-rendered page asset references');
  for (const path of scripts) {
    const source = 'public' + path;
    assert.ok(existsSync(resolve(root, source)));
    assert.equal(reachable(source), true);
    assert.ok(build.split(/\r?\n/).some(line => line.startsWith('COPY ') && line.split(/\s+/).slice(1,-1).includes(source) && line.trim().endsWith('./' + source)),
      'The page script must be copied into Vite publicDir, not merely allowed in Docker context: ' + source);
  }
  assert.match(runtime, /COPY --from=build \/app\/dist \.\/dist/);
});

test('shared stable Alpine crypto-base enforces the fixed CVE-2026-4738 zlib floor', () => {
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /^FROM node:26\.15\.1-alpine@sha256:[a-f0-9]{64} AS crypto-base$/m);
  assert.match(dockerfile, /'zlib>=1\.4-r0'/);
  assert.doesNotMatch(dockerfile, /'zlib>=1\.3\.2-r1'/);
  // Main run 46689189720: Alpine 3.24 openssl 3.5.9-r2 fixes CVE-2026-124709 and CVE-2026-107493.
  // Upstream APKBUILD: alpinelinux/aports@451182c954b0df3bb2cfa3072612dddd3563dbe1.
  assert.match(dockerfile, /'libcrypto3>=3\.5\.9-r2'/);
  assert.match(dockerfile, /'libssl3>=3\.5\.9-r2'/);
  assert.match(dockerfile, /apk info -v zlib/);
  assert.doesNotMatch(dockerfile, /dl-cdn\.alpinelinux\.org\/alpine\/edge|--repository(?:\s|=)/);
  assert.match(dockerfile, /^FROM build-source AS build$/m);
  assert.match(dockerfile, /^FROM build-source AS ci-validation$/m);
  for (const stage of ['build-source', 'production-deps', 'runtime']) {
    assert.match(dockerfile, new RegExp('^FROM crypto-base AS ' + stage + '$', 'm'));
  }
});

test('runtime Node license is exact to the digest-pinned base version and upstream Git blob', () => {
  const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');
  const match = dockerfile.match(/^FROM node:(\d+\.\d+\.\d+)-alpine@sha256:[a-f0-9]{64} AS crypto-base$/m);
  assert.ok(match, 'Runtime base image must have a digest-pinned Node version');
  const licensePath = 'docs/licenses/node-v' + match[1] + '-LICENSE.txt';
  assert.ok(dockerfile.split(/\r?\n/).includes('COPY ' + licensePath + ' ./licenses/Node-LICENSE.txt'),
    'Node LICENSE copied into runtime must match the base-image Node version');
  assert.equal(reachable(licensePath), true, 'Exact Node LICENSE must be inside the Docker allowlist');
  const bytes = readFileSync(resolve(root, licensePath));
  assert.match(bytes.toString('utf8'), /^Node\.js is licensed for use as follows:/);
  // Upstream: https://github.com/nodejs/node/blob/v26.15.1/LICENSE (immutable Git blob).
  assert.equal(createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'),
    '5987b4664195746b91e21677f5b68defebab86fc');
});

{
  test('build and runtime retain exact News Hub import closure, tests run offline in CI only',()=>{
    const root=new URL('../',import.meta.url);
    const docker=readFileSync(new URL('Dockerfile',root),'utf8');
    const ignore=readFileSync(new URL('.dockerignore',root),'utf8');
    const build=docker.split(/^FROM .* AS build-source$/m)[1].split(/^FROM /m)[0];
    const runtime=docker.split(/^FROM .* AS runtime$/m)[1];
    const ci=docker.split(/^FROM .* AS ci-validation$/m)[1].split(/^FROM /m)[0];
    for(const file of ['server/news-hub-api.mjs','server/news-hub-sync.mjs']){
      assert.ok(ignore.split(/\r?\n/).includes('!'+file));
      for(const stage of [build,runtime]) assert.ok(stage.split(/\r?\n/).some(line=>line.startsWith('COPY ')&&line.split(/\s+/).includes(file)&&line.endsWith('./server/')));
    }
    assert.ok(ci.includes('RUN --network=none node --test server/news-hub-api.test.mjs server/news-hub-sync.test.mjs server/news-ingest/tier1.test.mjs'));
    assert.ok(!runtime.includes('server/news-hub-api.test.mjs'));
  });
}
