import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const packageJson = JSON.parse(readFileSync('deploy/npm-security-patches/package.json', 'utf8'));
const lock = JSON.parse(readFileSync('deploy/npm-security-patches/package-lock.json', 'utf8'));
const hardener = readFileSync('scripts/harden-npm-toolchain.mjs', 'utf8');

const fixed = '5.1.2';
const integrity = 'sha512-ELhY3JEerIBbhgW+rh0/8glkZAaMqn1x3BAvp3yTULSEGozMK/5PT6WTdBgsdvJqwwmv7MAQNOydfYbvK1Vgfw==';

test('brace-expansion donor is pinned above CVE-2026-102277 affected range', () => {
  assert.equal(packageJson.dependencies['brace-expansion'], fixed);
  assert.equal(lock.packages[''].dependencies['brace-expansion'], fixed);

  const entry = lock.packages['node_modules/brace-expansion'];
  assert.equal(entry.version, fixed);
  assert.equal(entry.resolved, 'https://registry.npmjs.org/brace-expansion/-/brace-expansion-5.1.2.tgz');
  assert.equal(entry.integrity, integrity);
  assert.equal(entry.license, 'MIT');
  assert.equal(entry.dependencies['balanced-match'], '^4.0.2');
});

test('npm hardener cannot silently regress brace-expansion to 5.0.11', () => {
  assert.match(hardener, /\['brace-expansion', '5\.0\.9', '5\.1\.2'\]/);
  assert.doesNotMatch(hardener, /\['brace-expansion', '5\.0\.9', '5\.0\.11'\]/);
});

test('major upgrade preserves the vendor patch and removes npm from runtime', () => {
  const dockerfile = readFileSync('Dockerfile', 'utf8');
  assert.match(dockerfile, /npm install --global npm@12\.2\.0 --ignore-scripts/);
  assert.match(hardener, /version !== '12\.2\.0'/);
  assert.match(dockerfile, /node \/opt\/harden-npm-toolchain\.mjs/);
  assert.match(dockerfile.split('FROM crypto-base AS runtime')[1], /\/usr\/local\/lib\/node_modules\/npm/);
});

test('IP parser remediation is an integrity-locked compatible bundle replacement', () => {
  const entry = lock.packages['node_modules/ip-address'];
  assert.equal(packageJson.dependencies['ip-address'], '10.7.7');
  assert.equal(lock.packages[''].dependencies['ip-address'], '10.7.7');
  assert.equal(entry.version, '10.7.7');
  assert.equal(entry.resolved, 'https://registry.npmjs.org/ip-address/-/ip-address-10.7.7.tgz');
  assert.equal(entry.integrity, 'sha512-He15rAs4jip5AEAz7XM9L+S6Y8LBMIDj6YewbYuJfmDnOCKWb+3TLOGnHFBTAIW7wpm5ohtZ+Xyo5PEaG+O2vQ==');
  assert.equal(entry.license, 'MIT');
  assert.match(hardener, /\['ip-address', '10\.5\.0', '10\.7\.7'\]/);
  assert.match(hardener, /Address4\.fromArpa\('42\.2\.0\.192\.IN-ADDR\.ARPA'\)/);
  assert.match(hardener, /Address6\.fromArpa\('8\.B\.D\.0\.1\.0\.0\.2\.IP6\.ARPA'\)/);
});

test('undici remediation stays on the npm-compatible 6.x donor line with locked integrity', () => {
  const entry = lock.packages['node_modules/undici'];
  assert.equal(packageJson.dependencies.undici, '6.29.1');
  assert.equal(entry.version, '6.29.1');
  assert.equal(entry.resolved, 'https://registry.npmjs.org/undici/-/undici-6.29.1.tgz');
  assert.equal(entry.integrity, 'sha512-EvRlUt/QqAEvXdQeRMYUfwOQsfzpDztykrG2owGEE/rBOBoYv9uF39ZzsNDh4lTFHhTr2XOZjKkYgueD12ZmGA==');
  assert.equal(entry.license, 'MIT');
  assert.match(hardener, /\['undici', '6\.28\.0', '6\.29\.1'\]/);
});

test('offline build validation cannot retain or invoke the vulnerable npm cache transport', () => {
  const dockerfile = readFileSync('Dockerfile', 'utf8');
  const build = dockerfile.split('FROM crypto-base AS build')[1].split('FROM crypto-base AS production-deps')[0];
  const installation = build.indexOf('RUN npm ci --ignore-scripts --no-audit --no-fund');
  const removal = build.indexOf('/usr/local/lib/node_modules/npm', installation);
  const validation = build.indexOf('RUN --network=none');
  assert.ok(installation >= 0 && removal > installation && validation > removal);
  const installLayer = build.slice(installation, build.indexOf('\nCOPY', installation));
  for (const entry of ['/usr/local/lib/node_modules/npm', '/usr/local/bin/npm', '/usr/local/bin/npx', '/root/.npm']) {
    assert.ok(installLayer.includes(entry), 'Installer or cache retained: ' + entry);
  }
  assert.doesNotMatch(build.slice(validation), /\bnpm\b|\bnpx\b/);
  for (const script of ['lint', 'test', 'build']) assert.ok(build.slice(validation).includes('node --run ' + script));
  for (const filename of ['package-lock.json', 'deploy/runtime/package-lock.json']) {
    const manifest = JSON.parse(readFileSync(filename, 'utf8'));
    assert.ok(!Object.keys(manifest.packages).some(name => /(?:^|\/)node_modules\/http-cache-semantics$/.test(name)), filename);
  }
});
