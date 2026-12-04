// Source/ZIP packaging only. Does not execute Python, audit, login or vault code.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, '..', 'delivery-auth');
fs.mkdirSync(output, { recursive: true });
const read = name => fs.readFileSync(path.join(root, name));
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const core = read('asset_audit.py');
const profile = JSON.parse(read('profiles/capital-ai.json'));
const source = read('cai_app.py').toString();
const name = '2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_APP_v4.py';
const own = source
  .replace('EMBEDDED_CORE = ""', 'EMBEDDED_CORE = ' + JSON.stringify(zlib.deflateSync(core).toString('base64')))
  .replace('EMBEDDED_CORE_SHA256 = ""', 'EMBEDDED_CORE_SHA256 = ' + JSON.stringify(hash(core)))
  .replace('EMBEDDED_PROFILE = None', 'EMBEDDED_PROFILE = json.loads(' + JSON.stringify(JSON.stringify(profile)) + ')');
if (own === source || own.includes('EMBEDDED_CORE = ""') || !own.includes(hash(core))) throw Error('BUNDLE_FAILED');
fs.writeFileSync(path.join(output, name), own);
fs.writeFileSync(path.join(output, name + '.sha256'), hash(own) + '  ' + name + '\n');

const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = data => {
  let value = 0xffffffff;
  for (const byte of data) value = table[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
};
function zip(destination, entries) {
  const manifest = Object.entries(entries).sort().map(([n, b]) => hash(b) + '  ' + n + '\n').join('');
  entries = { ...entries, 'MANIFEST.sha256': Buffer.from(manifest) };
  const local = [], central = [];
  let offset = 0;
  for (const [n, input] of Object.entries(entries).sort()) {
    if (n.startsWith('/') || n.split('/').includes('..')) throw Error('ZIP_PATH');
    const data = Buffer.from(input), filename = Buffer.from(n), packed = zlib.deflateRawSync(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(8, 8);
    header.writeUInt16LE(23940, 12); header.writeUInt32LE(crc(data), 14);
    header.writeUInt32LE(packed.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(filename.length, 26);
    local.push(header, filename, packed);
    const item = Buffer.alloc(46);
    item.writeUInt32LE(0x02014b50, 0); item.writeUInt16LE(20, 4); item.writeUInt16LE(20, 6);
    item.writeUInt16LE(8, 10); item.writeUInt16LE(23940, 14); item.writeUInt32LE(crc(data), 16);
    item.writeUInt32LE(packed.length, 20); item.writeUInt32LE(data.length, 24);
    item.writeUInt16LE(filename.length, 28); item.writeUInt32LE(offset, 42);
    central.push(item, filename); offset += header.length + filename.length + packed.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(entries).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  const bytes = Buffer.concat([...local, directory, end]);
  fs.writeFileSync(destination, bytes);
  fs.writeFileSync(destination + '.sha256', hash(bytes) + '  ' + path.basename(destination) + '\n');
}
const neutral = source
  .replace('VENV = Path("/public/.local/share/capital-ai-oci-readonly/venv")', 'VENV = Path(sys.prefix)')
  .replace('Path("/public/.local/share/capital-ai-asset-audit")', 'Path.home() / ".local/share/google-asset-audit-auth"');
const example = { ...profile, repo: 'YOUR_ORG/YOUR_REPO', repo_id: '123456789',
  project_id: 'your-project-id', project_number: '123456789', github_login: 'YOUR_GITHUB_LOGIN',
  operator: 'asset-audit-reader@your-project-id.iam.gserviceaccount.com', channel_id: '',
  clients: profile.clients.map(client => ({ ...client, source_paths: [] })),
  authorization: { owner_authorized: false, operations: [], evidence: '' } };
const release = { version: '0.2.0-rc3', application_sha256: hash(own), audit_core_sha256: hash(core),
  runtime: 'EXISTING_VENV_ONLY', dependencies: 'EXISTING_CRYPTOGRAPHY_GH_GCLOUD',
  new_vault_device_execution: 'NOT_PROVEN', tests: 'PREPARED_DEVICE_SELFTEST_REQUIRED',
  security_review: 'ISOLATED_PROFILE_FIX_PENDING_CURRENT_HEAD_CHECKS',
  provider_approval: 'NOT_PROVEN', clipboard_ack: 'NOT_PROVEN', publication: 'DRAFT' };
const universal = {
  'cai_app.py': Buffer.from(neutral), 'asset_audit.py': core,
  'profiles/example.json': Buffer.from(JSON.stringify(example, null, 2)),
  'tests/test_cai_app.py': read('tests/test_cai_app.py'), 'tests/test_asset_audit.py': read('tests/test_asset_audit.py'),
  'docs/LICENSE-DRAFT.md': read('docs/LICENSE-DRAFT.md'), 'docs/RECEIPTS.md': read('docs/RECEIPTS.md'),
  'SECURITY_FIX.md': read('SECURITY_FIX.md'), 'SESSION_FIX.md': read('SESSION_FIX.md'),
  'VAULT_CONTRACT.md': Buffer.from(read('AUTH_VAULT.md').toString()
    .replaceAll('/public/.local/share/capital-ai-oci-readonly/venv', '<your-existing-venv>')
    .replaceAll('/public/.local/share/capital-ai-asset-audit', '<private-application-directory>')),
  'README.md': Buffer.from('# Google Asset Audit Application 0.2 — Release Candidate\n\n'
    + 'Use your existing trusted Python venv with cryptography, gh and gcloud. No automated installation.\n'
    + 'Replace example profile targets and github_login with your actual values; keep secrets out of the profile.\n'
    + 'Run `YOUR_VENV/bin/python -I -B cai_app.py --profile /private/profile.json doctor` for local checks.\n'
    + 'Run the same command with `start` directly in a TTY, without any output capture.\n'
    + 'A passphrase unlocks the AES-GCM vault per foreground session. Native valid credentials refresh automatically.\n'
    + 'Missing/revoked consent or MFA requires real provider interaction. No reboot-unlock or hardware-key guarantee.\n'
    + 'After quitting, `report` emits only sanitized audit results. See VAULT_CONTRACT.md for threat boundaries.\n'
    + 'The example contains no operator approval. Commercial licensing/support and provider approval remain open.\n'),
  'RELEASE.json': Buffer.from(JSON.stringify({ ...release, application_sha256: hash(neutral) }, null, 2)),
};
const forbidden = [profile.repo, profile.project_id, profile.project_number, profile.repo_id, profile.operator, profile.channel_id];
for (const [p, bytes] of Object.entries(universal)) {
  if (forbidden.some(s => s && bytes.includes(s))) throw Error('PILOT_DATA_IN_UNIVERSAL:' + p);
}
zip(path.join(output, 'Google_Asset_Audit_Application_Universal_v0.2_RC3.zip'), universal);
zip(path.join(output, 'Capital_AI_Google_Asset_Application_v0.2_RC3.zip'), {
  [name]: Buffer.from(own), [name + '.sha256']: Buffer.from(hash(own) + '  ' + name + '\n'),
  'AUTH_VAULT.md': read('AUTH_VAULT.md'), 'README.md': read('README.md'),
  'SECURITY_FIX.md': read('SECURITY_FIX.md'), 'SESSION_FIX.md': read('SESSION_FIX.md'),
  'docs/DEMO_STORYBOARD.md': read('docs/DEMO_STORYBOARD.md'), 'docs/RECEIPTS.md': read('docs/RECEIPTS.md'),
  'docs/GUMROAD_DRAFT.md': read('docs/GUMROAD_DRAFT.md'), 'docs/LICENSE-DRAFT.md': read('docs/LICENSE-DRAFT.md'),
  'docs/SOURCES.md': read('docs/SOURCES.md'), 'source/cai_app.py': read('cai_app.py'),
  'source/asset_audit.py': core, 'source/tests/test_cai_app.py': read('tests/test_cai_app.py'),
  'source/tests/test_asset_audit.py': read('tests/test_asset_audit.py'),
  'profiles/capital-ai.json': read('profiles/capital-ai.json'), 'RELEASE.json': Buffer.from(JSON.stringify(release, null, 2)),
  'Google_Asset_Audit_Application_Universal_v0.2_RC3.zip': fs.readFileSync(path.join(output, 'Google_Asset_Audit_Application_Universal_v0.2_RC3.zip')),
});
console.log(JSON.stringify({ application: name, sha256: hash(own), bytes: Buffer.byteLength(own),
  preparedTests: (read('tests/test_asset_audit.py').toString().match(/    def test_/g)||[]).length
    + (read('tests/test_cai_app.py').toString().match(/    def test_/g)||[]).length }));

