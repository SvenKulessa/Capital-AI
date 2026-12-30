import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const permissive = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', '(MIT AND Zlib)', 'MIT AND ISC']);
const alternatives = new Map([
  ['(MPL-2.0 OR Apache-2.0)', 'Apache-2.0'],
  ['MIT OR SEE LICENSE IN FEEL-FREE.md', 'MIT'],
]);
// Version-bounded identifier-data review, not a general CC license allow-list.
function reviewedSpdxData(p) {
  return (p.path === 'node_modules/spdx-license-ids' && p.version === '3.0.24' && p.selectedLicense === 'CC0-1.0') ||
    (p.path === 'node_modules/spdx-exceptions' && p.version === '2.5.0' && p.selectedLicense === 'CC-BY-3.0');
}

// Package-bounded review: do not treat arbitrary MIT-0 metadata as reviewed.
function reviewedNodemailer(root, path, p) {
  const reviewedArtifacts = {"10.1.0": "sha512-fXW8AulB25aOTuwfRYV6lqHyfz2VM4rr4SGXH03mE7x5znEUpzL5mu6anARUpZN7744Ziwkmr4AxSLPJsBQspg==", "10.1.4": "sha512-EsMnOR2oRv4LGnWvHgcVYkkQ4O2j8KO4WTw6l+PHR4sOXo8SAgIraxtEnGDmotjbhv0hDsu3IuDIFZm8iXwO4A==", "10.2.1": "sha512-ZrDNsPFoDMwefNs7sJwrYiEJ/CG4ClJWDZv05iNJsEBWa8GRDry1QJHTJxsuTAY9eDDKjX4k+q3SxslXJOao7w==", "10.3.1": "sha512-uF0AFsJC07Y1vdW7p580DKAnh7rAO+4UPSSB3mDCPNDufoiaOebV6JmrzpxB14OjEEEiBsNdYoM2Y+fN8M7BBA==", "10.4.0": "sha512-fyy6r4Q5euRJ9Qr3Cts9K7SZrfe9zmz9oLOYiAR02MEJRDRci+99y0OoYBYBgpLffOqkkjXrB/d26VfiMje/kA==", "10.5.0": "sha512-L/w/HH5MqpzMDuZD7fQdt/+KqymuvrpaApaIjAH2XA3ILePwlcvXCVVvP75xVrXCEt2ggK2marrrHHFB5Qu0kA==", "10.6.0": "sha512-jWanL7D9GD3jvUDYKmoC5rWTiG8MnBgnN2yV68bgMKip1zUJhiSTyz7Eg+18y8sk5OvdVDzws5nZK5arSI4f5Q==", "10.6.1": "sha512-d7kfFfS/tR4Aca+SBvRaQ+MXKNv7d2JiRe5TxaRcFT/kYMh4GGPnW9aKksTIEvyEbA7d/7HYWE4YPDEHxzJj/g==", "10.6.3": "sha512-Dv3Q5hYfKOhVzrs6NeJDJm29wurE9pgoVLu7u/o7yvyRQxh1TFTVMPmBtgAZA7SS3SP2nC3RcwMf7vgxlyc21g==", "10.6.4": "sha512-uyC6SAynzDI8ANWhtOHb0crABGYgcCGXDLaavYYIH/NqL8upzRfAL/SW8LXPPx93JVFAqKMV6TFTPTc1HfRvxQ==", "10.6.6": "sha512-ExGtgSByaI7csV6iLLlyFGMRo8c9xvVR+p8zvnguI4/ndjIHpAiSlA3mK7G6GGzl6IkCUvdt2ibUnf4SBDOHoA==", "10.6.7": "sha512-oM3qCUHeOdWD7Y88IymeI/zl33dbg585hKl49e1inGhb5Z9fSOGSdrXXTCkbw6389t6Dhwf369nyF1z2tGnvLQ==", "10.6.8": "sha512-Z4WeCSM29G73P3h4ootS2M78AmFIqj5Th4mPT4oiJCZQr+UARQjS41qrqVGvdnt6roD341TXliqT0tuqD1Gg1A==", "10.6.10": "sha512-/KBL4vgOhNpd+PHMs/OgZlRE/wcuMi1yQGqL4vewNNqmDxmnHF4QIx7fTdNEOsTpF/HWQPFVvuekno2YQNfA2Q==", "11.1.0": "sha512-Bg69Z1Pb+k6fYoeoyJsNLmRWflW+sINpDq8+Ad5QDyEOT32qk/NpH6elDIqkrcEe7PHLrlRN+RJZp6z0nDFN0w==", "11.3.0": "sha512-00pNn/8K3BI7rff7NzXkxNfzZ5c9mjqgsgQ0nzRzTE9IvrZgTwxWwrB8SRTdKnsH+vtmcQIRo2e9f+xlx088jA==", "11.4.0": "sha512-QBKGdTjfrPZQaqVYiq8fORsH4/kDb3gSoYtARkD0RPTP51OXm1eZdWW1lBapbTpHWq5vQrrL7vj60O3fYZzUSw==", "11.4.1": "sha512-Vfj6SpGMgdMBoWm9YD3Z90aNNc8Aln5fUYFeaBebKzcAsgTJ1oBqqW/QqtQOHVbBlyMkl+6W/1ms2B7tz7K+zg=="};
  const licensePath = join(root, 'docs/licenses/nodemailer-10.1.0-MIT-0.txt');
  return path === 'node_modules/nodemailer' && Object.hasOwn(reviewedArtifacts, p.version) && p.license === 'MIT-0'
    && p.resolved === `https://registry.npmjs.org/nodemailer/-/nodemailer-${p.version}.tgz`
    && p.integrity === reviewedArtifacts[p.version]
    && existsSync(licensePath)
    && sha256(readFileSync(licensePath)) === '4f814dcacd2da618d62829ea1f6238701cf421f18a6b36c91c5d8212245e2c78';
}

function reviewedResvg(root, path, p) {
  const licensePath = join(root, 'docs/licenses/resvg-wasm-2.6.2-MPL-2.0.txt');
  return path === 'node_modules/@resvg/resvg-wasm' && p.dev === true && p.version === '2.6.2'
    && p.license === 'MPL-2.0'
    && p.resolved === 'https://registry.npmjs.org/@resvg/resvg-wasm/-/resvg-wasm-2.6.2.tgz'
    && p.integrity === 'sha512-FqALmHI8D4o6lk/LRWDnhw95z5eO+eAa6ORjVg09YRR7BkcM6oPHU9uyC0gtQG5vpFLvgpeU4+zEAz2H8APHNw=='
    && existsSync(licensePath)
    && sha256(readFileSync(licensePath)) === '4b89d4518bd135ab4ee154a7bce722246b57a98c3d7efc1a09409898160c2bd1';
}


/* victory-vendor 38.1.1: exact npm artifact identity plus original upstream
 * license bytes. Sources: FormidableLabs/victory v38.1.1 pnpm-lock.yaml
 * (881c90eab1a00b3b18f5bbfcb0ac1638f39aabcc), scripts/build.js
 * (8be7268008175f8403c620493c7cff95461ad8f3), LICENSE.txt
 * (57a7927ff518fd48864c7c3c229bc551aa94c8c5).
 * Each vendored license below was read at its original upstream version,
 * its Git blob checked, and SHA-256 computed over the original bytes.
 * This is not a general compound-SPDX allowlist or release admission.
 */
const victoryVendorLicenses = Object.freeze({
  'd3-array': 'faa682e3e430941f958d26180458f5934a62f58dac4d70ccdd15608c15d0f884', // 3.1.6; upstream LICENSE blob fbe44bdc9ad516c2d0e9a52d686cd97b592ab9b0
  'd3-color': 'faa682e3e430941f958d26180458f5934a62f58dac4d70ccdd15608c15d0f884', // 3.1.0; upstream LICENSE blob fbe44bdc9ad516c2d0e9a52d686cd97b592ab9b0
  'd3-ease': 'b989d9085148d21ff64a75e14462aefa06b2589a55553b07b1460c70081c7d08', // 3.0.1; upstream LICENSE blob 83cc9970536d2b2bd0fa53ae1b0a94f378cf8fb4
  'd3-format': 'e008c5e25a6be382593089c29bfabbc553c6378eee02895aec46ce396cc404ee', // 3.1.0; upstream LICENSE blob b0145150fd35f3e325d7ddec6ed3be68c457975e
  'd3-interpolate': 'e008c5e25a6be382593089c29bfabbc553c6378eee02895aec46ce396cc404ee', // 3.0.1; upstream LICENSE blob b0145150fd35f3e325d7ddec6ed3be68c457975e
  'd3-path': '0ab21426fad1e8b819ea8ab4c7faf5a24d4fca9c01572fe722490d600bba0d22', // 3.0.1; upstream LICENSE blob 76cb4be4f765c731cf67da89ed124f1722312fb7
  'd3-scale': 'e008c5e25a6be382593089c29bfabbc553c6378eee02895aec46ce396cc404ee', // 4.0.2; upstream LICENSE blob b0145150fd35f3e325d7ddec6ed3be68c457975e
  'd3-shape': 'e008c5e25a6be382593089c29bfabbc553c6378eee02895aec46ce396cc404ee', // 3.1.0; upstream LICENSE blob b0145150fd35f3e325d7ddec6ed3be68c457975e
  'd3-time': 'e008c5e25a6be382593089c29bfabbc553c6378eee02895aec46ce396cc404ee', // 3.0.0; upstream LICENSE blob b0145150fd35f3e325d7ddec6ed3be68c457975e
  'd3-time-format': 'e008c5e25a6be382593089c29bfabbc553c6378eee02895aec46ce396cc404ee', // 4.1.0; upstream LICENSE blob b0145150fd35f3e325d7ddec6ed3be68c457975e
  'd3-timer': 'e008c5e25a6be382593089c29bfabbc553c6378eee02895aec46ce396cc404ee', // 3.0.1; upstream LICENSE blob b0145150fd35f3e325d7ddec6ed3be68c457975e
  'd3-voronoi': 'ad6cf57648385d6c40a29f73c55e42922dd793823df5ea265ccd834873bf09b9', // 1.1.4; upstream LICENSE blob 9e0af43e2d23c193c2a3e490f8acad602f0873aa
  'internmap': '9ea8903938dab5f12c4572d60725069bec2d1b0dc3bcc210b09bae946a5ebb1f', // 2.0.3; upstream LICENSE blob 6fca7113f8ba5615c3732af9f030c2a933f61aee
});
function reviewedVictoryVendor(path, p) {
  return path === 'node_modules/victory-vendor' && p.version === '38.1.1'
    && (p.license ?? p.declaredLicense) === 'MIT AND ISC AND BSD-3-Clause'
    && p.resolved === 'https://registry.npmjs.org/victory-vendor/-/victory-vendor-38.1.1.tgz'
    && p.integrity === 'sha512-noEFohUwHCd21U8wbPsUqPk1K3w3N1XvdH9UNffEvI3gQdZb6JTKhILbCXLPRorGGubk0C6Da3yXbc2xUEWYgg==';
}

function verifyVictoryVendorNotices(directory, manifest) {
  if (manifest.name !== 'victory-vendor') throw new Error('Unexpected victory-vendor manifest name');
  const vendorDir = join(directory, 'lib-vendor');
  if (!lstatSync(vendorDir).isDirectory()) throw new Error('Invalid victory-vendor library directory');
  const expected = Object.keys(victoryVendorLicenses).sort();
  const actual = readdirSync(vendorDir, { withFileTypes: true });
  if (actual.some(e => !e.isDirectory()) || JSON.stringify(actual.map(e => e.name).sort()) !== JSON.stringify(expected)) {
    throw new Error('Unexpected victory-vendor embedded library set');
  }
  for (const name of expected) {
    const file = join(vendorDir, name, 'LICENSE');
    if (!lstatSync(file).isFile() || sha256(readFileSync(file)) !== victoryVendorLicenses[name]) {
      throw new Error('Unreviewed victory-vendor original license bytes: ' + name);
    }
  }
  const rootFile = join(directory, 'LICENSE.txt');
  if (!lstatSync(rootFile).isFile()) throw new Error('Invalid victory-vendor aggregate license file');
  const aggregate = readFileSync(rootFile, 'utf8');
  const boundary = '\n\n' + '='.repeat(80) + '\nThird-party software\n' + '='.repeat(80) + '\n\n';
  const offset = aggregate.indexOf(boundary);
  if (offset < 0 || sha256(aggregate.slice(0, offset)) !== '5da462e6df31ee859ce22a4ddee2729b7587e8e429707f83da8af2df311972aa') {
    throw new Error('Unreviewed victory-vendor root MIT license bytes');
  }
  // The notice generator also emits every individual original LICENSE file,
  // preserving its full copyright, conditions and disclaimer independently of
  // upstream's aggregated grouping (including the MIT text in d3-voronoi).
}

export function lockInventory(root) {
  const raw = readFileSync(join(root, 'package-lock.json'));
  const lock = JSON.parse(raw);
  if (lock.lockfileVersion !== 3 || !lock.packages) throw new Error('Expected npm lockfile v3');
  const packages = Object.entries(lock.packages).filter(([path]) => path).sort(([a], [b]) => a.localeCompare(b)).map(([path, p]) => {
    const selectedLicense = alternatives.get(p.license) || p.license || null;
    const buildReview = (selectedLicense === 'MPL-2.0' && /(^|\/)node_modules\/lightningcss(?:-[^/]+)?$/.test(path))
      || reviewedResvg(root, path, p);
    const dependencyDistributionReview = (path === 'node_modules/tweetnacl' && p.version === '1.0.3' && selectedLicense === 'Unlicense')
      || reviewedNodemailer(root, path, p);
    const attributionReview = path === 'node_modules/caniuse-lite' && selectedLicense === 'CC-BY-4.0';
    return {
      path, version: p.version, declaredLicense: p.license || null, selectedLicense,
      dev: p.dev === true, optional: p.optional === true, integrity: p.integrity || null, resolved: p.resolved || null,
      metadataStatus: permissive.has(selectedLicense) ? 'NOTICE_REQUIRED' : reviewedSpdxData({ path, version: p.version, selectedLicense }) ? 'VERSION_BOUNDED_DATA_NOTICE_REQUIRED' : reviewedVictoryVendor(path, p) ? 'VERSION_BOUNDED_VENDOR_NOTICE_REQUIRED' : buildReview ? 'BUILD_TOOL_REVIEW' : attributionReview ? 'DATA_ATTRIBUTION_REVIEW' : dependencyDistributionReview ? 'DEPENDENCY_DISTRIBUTION_REVIEW' : 'UNREVIEWED',
    };
  });
  return { schemaVersion: 1, scope: 'ALL_LOCKFILE_ENTRIES_NOT_RUNTIME_SBOM', lockfileSha256: sha256(raw), packages, deployEligible: false };
}

function noticeFiles(directory, subpath = '') {
  const result = [];
  for (const entry of readdirSync(join(directory, subpath), { withFileTypes: true })) {
    if (['node_modules', '.git'].includes(entry.name) || entry.isSymbolicLink()) continue;
    const p = join(subpath, entry.name);
    if (entry.isDirectory()) result.push(...noticeFiles(directory, p));
    else if (entry.isFile() && /^(licen[sc]e|copying|copyright|notice)([._-].*)?$/i.test(entry.name)) result.push(p);
  }
  return result.sort();
}

export function bundleLicenseEvidence(root, moduleIds) {
  const inventory = lockInventory(root);
  const installed = inventory.packages.filter(p => existsSync(join(root, p.path, 'package.json'))).map(p => ({
    ...p, directory: realpathSync(join(root, p.path)),
  })).sort((a, b) => b.directory.length - a.directory.length);
  const selected = new Map();
  for (const id of moduleIds) {
    const cleanId = id.split('?')[0];
    if (!cleanId.includes('/node_modules/')) continue;
    const p = installed.find(p => cleanId.startsWith(p.directory + sep));
    if (!p) throw new Error('Bundled dependency is absent from lockfile: ' + cleanId);
    selected.set(p.path, p);
  }
  if (!selected.size) throw new Error('No npm modules found in emitted bundle; license evidence cannot be empty');
  const notices = ['CAPITAL-AI — Third-party notices', 'Scope: npm packages referenced by emitted frontend chunks.', 'Generated from installed packages and package-lock.json; container OS/Node, assets, fonts and data rights require separate review.', ''];
  const packages = [];
  for (const p of [...selected.values()].sort((a, b) => a.path.localeCompare(b.path))) {
    const vendorReview = reviewedVictoryVendor(p.path, p);
    if (!permissive.has(p.selectedLicense) && !reviewedSpdxData(p) && !vendorReview) throw new Error('Bundled license requires an explicit distribution review: ' + p.path + ' ' + p.selectedLicense);
    const manifest = JSON.parse(readFileSync(join(p.directory, 'package.json'), 'utf8'));
    if (manifest.version !== p.version || manifest.license !== p.declaredLicense) throw new Error('Installed license/version differs from lockfile: ' + p.path);
    if (vendorReview) verifyVictoryVendorNotices(p.directory, manifest);
    const texts = noticeFiles(p.directory).map(path => ({ path, text: readFileSync(join(p.directory, path), 'utf8') }));
    if (reviewedSpdxData(p)) {
      texts.push({ path: 'upstream/README.md (copyright and attribution)', text: readFileSync(join(p.directory, 'README.md'), 'utf8') });
      const file = p.selectedLicense === 'CC0-1.0' ? 'CC0-1.0.txt' : 'CC-BY-3.0.txt';
      texts.push({ path: 'supplemental/' + file, text: readFileSync(join(root, 'docs/licenses/license-engine', file), 'utf8') });
    }
    if (manifest.name === 'spdx-expression-parse' && p.version === '5.0.0') {
      texts.push({ path: 'AUTHORS', text: readFileSync(join(p.directory, 'AUTHORS'), 'utf8') });
    }
    // These two published versions put the complete MIT text in README.
    if (!texts.length && ((manifest.name === 'cookie-signature' && p.version === '1.0.7') || (manifest.name === 'data-uri-to-buffer' && p.version === '4.0.1'))) {
      const readme = readdirSync(p.directory).find(name => /^readme\.md$/i.test(name));
      if (readme) {
        const text = readFileSync(join(p.directory, readme), 'utf8');
        if (/Permission is hereby granted/.test(text) && /THE SOFTWARE IS PROVIDED/.test(text)) texts.push({ path: readme, text });
      }
    }
    if (manifest.name === 'pako' && p.version === '2.2.0') {
      const source = readFileSync(join(p.directory, 'lib/zlib/deflate.js'), 'utf8');
      const header = source.slice(0, source.indexOf('const {'));
      if (!header.includes('Jean-loup Gailly and Mark Adler') || !header.includes('This notice may not be removed')) throw new Error('Missing pako Zlib notice');
      texts.push({ path: 'lib/zlib/deflate.js (license header)', text: header });
    }
    if (manifest.name === 'victory-vendor' && p.version === '37.3.6') {
      texts.push({ path: 'supplemental/upstream-LICENSE.txt', text: readFileSync(join(root, 'docs/licenses/victory-vendor-37.3.6-MIT.txt'), 'utf8') });
    }
    if (!texts.length || texts.some(t => !t.text.trim())) throw new Error('Missing license text: ' + p.path);
    notices.push('='.repeat(72), manifest.name + '@' + p.version, 'Declared: ' + p.declaredLicense, 'Selected: ' + p.selectedLicense);
    for (const t of texts) notices.push('--- ' + t.path + ' ---', t.text);
    packages.push({
      name: manifest.name, version: p.version, path: p.path, declaredLicense: p.declaredLicense, selectedLicense: p.selectedLicense,
      licenseFiles: texts.map(t => ({ path: t.path, sha256: sha256(t.text) })),
    });
  }
  const text = notices.join('\n') + '\n';
  return { text, inventory: { schemaVersion: 1, scope: 'EMITTED_FRONTEND_NPM_MODULES', lockfileSha256: inventory.lockfileSha256, noticesSha256: sha256(text), packages, deployEligible: false } };
}

export function thirdPartyNoticesPlugin() {
  let root;
  return {
    name: 'capital-ai-third-party-notices',
    configResolved(config) { root = config.root; },
    generateBundle(_options, bundle) {
      const moduleIds = Object.values(bundle).filter(item => item.type === 'chunk').flatMap(chunk => Object.keys(chunk.modules));
      const evidence = bundleLicenseEvidence(root, moduleIds);
      this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_NOTICES.txt', source: evidence.text });
      this.emitFile({ type: 'asset', fileName: 'frontend-license-inventory.json', source: JSON.stringify(evidence.inventory, null, 2) + '\n' });
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  const report = lockInventory(root);
  const output = process.argv[2] || 'security-reports/npm-license-inventory.json';
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  const unknown = report.packages.filter(p => p.metadataStatus === 'UNREVIEWED');
  if (unknown.length) {
    console.error('Unreviewed license metadata:', unknown.map(p => p.path + ': ' + p.declaredLicense).join(', '));
    process.exitCode = 1;
  } else console.log(report.packages.length + ' npm lockfile entries inventoried; distribution review remains open.');
}
