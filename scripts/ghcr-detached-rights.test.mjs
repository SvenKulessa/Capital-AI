import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { assertGhcrPublicationRights } from './assert-ghcr-publication-rights.mjs';
import { readDetachedGhcrRights } from './ghcr-detached-rights.mjs';
import { normalizeRestTag, verifyOwnerSignature } from './fetch-ghcr-detached-rights.mjs';

const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
const sha = 'a'.repeat(40);
const oid = 'b'.repeat(40);
const owner = 84307769;
const nameFor = source => 'capital-ai-ghcr-rights-' + source;
const fixture = (source = sha, overrides = {}) => ({
  schema: 'CAPITAL_AI_GHCR_DETACHED_RIGHTS@1',
  repository: 'SvenKulessa/Capital-AI',
  scope: 'GHCR_IMAGE_REDISTRIBUTION',
  applicationSourceSha: source,
  baseImage: /^FROM (\S+) AS crypto-base$/m.exec(dockerfile)[1],
  deployEligible: true,
  status: 'APPROVED',
  remainingGates: [],
  legalApproval: { reference: 'test-fixture-not-a-real-approval' },
  ...overrides,
});
const payloadFor = (source, receipt = fixture(source)) =>
  `object ${source}\ntype commit\ntag ${nameFor(source)}\ntagger Fixture <test@example.invalid> 1 +0000\n\n${JSON.stringify(receipt)}\n`;
const tagFor = (source, receipt) => ({
  __typename: 'Tag', oid, name: nameFor(source),
  target: { __typename: 'Commit', oid: source },
  signature: { isValid: true, state: 'VALID', wasSignedByGitHub: false,
    signer: { databaseId: owner }, payload: payloadFor(source, receipt) },
});
const reply = (tag = tagFor(sha), source = sha) => ({ data: { repository: {
  nameWithOwner: 'SvenKulessa/Capital-AI', owner: { databaseId: owner },
  ref: { name: nameFor(source), target: tag },
} } });
const read = (response, overrides) => readDetachedGhcrRights({ response, sourceSha: sha, dockerfile, ...overrides });

test('an exact signed owner tag preserves the existing release rights contract', () => {
  const { tagOid, license } = read(reply(), { expectedTagOid: oid });
  assert.equal(tagOid, oid);
  assert.deepEqual(license, fixture());
  assert.equal(assertGhcrPublicationRights({ license, sourceSha: sha, dockerfile }).sourceSha, sha);
});

test('missing, lightweight, wrong-subject, differently signed and changed tags fail closed', () => {
  for (const mutate of [
    r => { r.errors = [{ message: 'GraphQL returned partial data' }]; },
    r => { r.data.repository.owner.databaseId = 7; },
    r => { r.data.repository.nameWithOwner = 'example/Other'; },
    r => { r.data.repository.ref = null; },
    (_, t) => { t.__typename = 'Commit'; },
    (_, t) => { t.name = 'other'; },
    (_, t) => { t.oid = sha; },
    (_, t) => { t.target.oid = oid; },
    (_, t) => { t.target.__typename = 'Tag'; },
    (_, t) => { t.signature = null; },
    (_, t) => { t.signature.isValid = false; },
    (_, t) => { t.signature.state = 'UNKNOWN_KEY'; },
    (_, t) => { t.signature.wasSignedByGitHub = true; },
    (_, t) => { t.signature.signer.databaseId = 7; },
    (_, t) => { t.signature.signer = null; },
    (_, t) => { t.signature.payload = payloadFor(oid); },
    (_, t) => { t.signature.payload = 'a'.repeat(17000); },
    (_, t) => { t.signature.payload = t.signature.payload.replace(/\{.*\}/s, 'invalid JSON'); },
  ]) {
    const t = tagFor(sha), r = reply(t);
    mutate(r, t);
    assert.throws(() => read(r, { expectedTagOid: oid }));
  }
});

test('owner signature does not excuse non-final rights, mismatches or expanded scope', () => {
  for (const change of [
    { status: 'REVIEW_OPEN' }, { deployEligible: false }, { applicationSourceSha: oid },
    { baseImage: 'node:26-alpine' }, { remainingGates: ['SOURCE_DELIVERY_UNPROVEN'] },
    { legalApproval: null }, { legalApproval: { reference: ' ' } },
    { scope: 'OTHER' }, { repository: 'example/Other' }, { secret: true },
  ]) {
    assert.throws(() => read(reply(tagFor(sha, fixture(sha, change)))));
  }
});

test('regression: adding the receipt to the tree moves the commit; signing a tag does not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ghcr-rights-contract-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trimEnd();
  try {
    git('init', '-q');
    git('config', 'user.name', 'Test Fixture');
    git('config', 'user.email', 'test@example.invalid');
    git('commit', '-q', '--allow-empty', '-m', 'source');
    const source = git('rev-parse', 'HEAD');
    const approval = fixture(source);
    writeFileSync(join(dir, 'rights.json'), JSON.stringify(approval) + '\n');
    git('add', 'rights.json');
    git('commit', '-qm', 'embedded rights');
    const moved = git('rev-parse', 'HEAD');
    assert.notEqual(moved, source);
    assert.throws(() => assertGhcrPublicationRights({ license: approval, sourceSha: moved, dockerfile }),
      /SOURCE_EVIDENCE_SHA_MISMATCH/);

    execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', join(dir, 'test-key')]);
    git('config', 'gpg.format', 'ssh');
    git('config', 'user.signingkey', join(dir, 'test-key'));
    git('tag', '-s', '--cleanup=verbatim', '-F', 'rights.json', nameFor(source), source);
    const raw = execFileSync('git', ['cat-file', 'tag', nameFor(source)], { cwd: dir, encoding: 'utf8' });
    assert.match(raw, /-----BEGIN SSH SIGNATURE-----/);
    const tag = tagFor(source, approval);
    tag.oid = git('rev-parse', nameFor(source));
    tag.signature.payload = raw.split('-----BEGIN SSH SIGNATURE-----')[0];
    const verification = { verified: true, reason: 'valid', payload: tag.signature.payload,
      signature: raw.slice(raw.indexOf('-----BEGIN SSH SIGNATURE-----')) };
    const keys = [{ key: readFileSync(join(dir, 'test-key.pub'), 'utf8').trim() }];
    assert.equal(verifyOwnerSignature(verification, keys), true);
    assert.throws(() => verifyOwnerSignature({ ...verification, payload: verification.payload + 'tampered' }, keys));
    assert.throws(() => verifyOwnerSignature(verification, []));
    const inputs = { repo: { full_name: 'SvenKulessa/Capital-AI', owner: { id: owner } },
      ref: { ref: 'refs/tags/' + nameFor(source), object: { type: 'tag', sha: tag.oid } },
      tag: { sha: tag.oid, tag: nameFor(source), object: { type: 'commit', sha: source }, verification },
      sourceSha: source, keys };
    const rest = normalizeRestTag(inputs);
    assert.equal(read(rest, { sourceSha: source, expectedTagOid: tag.oid }).license.applicationSourceSha, source);
    assert.throws(() => normalizeRestTag({ ...inputs, repo: { ...inputs.repo, owner: { id: 7 } } }));
    assert.throws(() => normalizeRestTag({ ...inputs, tag: { ...inputs.tag, verification: { ...verification, verified: false } } }));
    assert.throws(() => normalizeRestTag({ ...inputs, tag: { ...inputs.tag, object: { type: 'commit', sha: moved } } }));
    assert.throws(() => normalizeRestTag({ ...inputs, keys: [] }));
    // Provider signature verdict is a test fixture; payload bytes come from a real local signed tag.
    const detached = read(reply(tag, source), { sourceSha: source, expectedTagOid: tag.oid });
    assert.equal(detached.license.applicationSourceSha, source);
    assert.equal(git('rev-parse', 'HEAD'), moved);
    assert.equal(git('rev-parse', nameFor(source) + '^{}'), source);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('REST owner verification checks real GPG signatures in an isolated keyring', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ghcr-gpg-fixture-'));
  const options = ['--homedir', dir, '--batch', '--no-options', '--pinentry-mode', 'loopback', '--passphrase', ''];
  const gpg = args => execFileSync('gpg', [...options, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    gpg(['--quick-generate-key', 'Offline Test <fixture@example.invalid>', 'ed25519', 'sign', '0']);
    const raw_key = gpg(['--armor', '--export']);
    const payload = 'test payload\n';
    writeFileSync(join(dir, 'payload'), payload);
    gpg(['--armor', '--detach-sign', join(dir, 'payload')]);
    const signature = readFileSync(join(dir, 'payload.asc'), 'utf8');
    assert.equal(verifyOwnerSignature({ payload, signature }, [{ raw_key }]), true);
    assert.throws(() => verifyOwnerSignature({ payload: payload + 'changed', signature }, [{ raw_key }]));
    assert.throws(() => verifyOwnerSignature({ payload, signature }, []));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('release workflow pins the same rights tag in handoff and never archives the private temp input', () => {
  const workflow = readFileSync(new URL('../.github/workflows/build-security.yml', import.meta.url), 'utf8');
  assert.match(workflow, /EXPECTED_RIGHTS_TAG_OID: \$\{\{ needs\.publish_candidate\.outputs\.rights_tag_oid \}\}/);
  assert.ok(workflow.includes('scripts/read-ghcr-detached-rights.sh "$SOURCE_SHA" "$rights" "$EXPECTED_RIGHTS_TAG_OID"'));
  assert.ok(workflow.includes('"$license" \\'));
  assert.ok(!workflow.includes('docs/security/evidence/license-rights-review.json'));
  assert.ok(!workflow.includes('path: "$rights"'));
});
