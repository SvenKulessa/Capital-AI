import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = 'SvenKulessa/Capital-AI';
const ownerId = 84307769;
const sha = /^[a-f0-9]{40}$/;
function api(path) {
  return JSON.parse(execFileSync('gh', ['api', path], {
    encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }));
}

// GitHub's REST verdict binds the signature to this payload. Verification in a
// temporary keyring additionally binds the actual signing key to the owner.
export function verifyOwnerSignature(verification, keys) {
  const dir = mkdtempSync(join(tmpdir(), 'ghcr-owner-key-'));
  const run = (command, args) => execFileSync(command, args, {
    cwd: dir, timeout: 15000, maxBuffer: 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    writeFileSync(join(dir, 'payload'), verification.payload, { mode: 0o600 });
    writeFileSync(join(dir, 'signature'), verification.signature, { mode: 0o600 });
    if (verification.signature.startsWith('-----BEGIN SSH SIGNATURE-----')) {
      const allowed = keys.map(key => key.key).filter(key =>
        typeof key === 'string' && /^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(?:256|384|521)) [A-Za-z0-9+/=]+(?: [^\r\n]*)?$/.test(key));
      if (!allowed.length) throw new Error('Owner signing keys unavailable');
      writeFileSync(join(dir, 'allowed'), allowed.map(key => 'owner ' + key).join('\n') + '\n', { mode: 0o600 });
      execFileSync('ssh-keygen', ['-Y', 'verify', '-f', join(dir, 'allowed'), '-I', 'owner', '-n', 'git', '-s', join(dir, 'signature')], {
        input: verification.payload, timeout: 15000, maxBuffer: 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } else if (verification.signature.startsWith('-----BEGIN PGP SIGNATURE-----')) {
      const armored = keys.map(key => key.raw_key).filter(key => typeof key === 'string' && key.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----'));
      if (!armored.length) throw new Error('Owner signing keys unavailable');
      writeFileSync(join(dir, 'keys'), armored.join('\n'), { mode: 0o600 });
      const options = ['--homedir', dir, '--batch', '--no-options', '--no-auto-key-retrieve'];
      run('gpg', [...options, '--import', join(dir, 'keys')]);
      run('gpg', [...options, '--verify', join(dir, 'signature'), join(dir, 'payload')]);
    } else {
      throw new Error('Unsupported owner signature');
    }
    return true;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function normalizeRestTag({ repo, ref, tag, sourceSha, keys, verify = verifyOwnerSignature }) {
  const name = 'capital-ai-ghcr-rights-' + sourceSha;
  if (!sha.test(sourceSha || '') || repo?.full_name !== repository || repo?.owner?.id !== ownerId ||
      ref?.ref !== 'refs/tags/' + name || ref?.object?.type !== 'tag' ||
      !sha.test(ref.object.sha || '') || tag?.sha !== ref.object.sha || tag?.tag !== name ||
      tag?.object?.type !== 'commit' || tag.object.sha !== sourceSha) {
    throw new Error('Detached rights tag is missing or mismatched');
  }
  const verification = tag.verification;
  if (verification?.verified !== true || verification.reason !== 'valid' ||
      typeof verification.payload !== 'string' || Buffer.byteLength(verification.payload) > 16384 ||
      typeof verification.signature !== 'string' || Buffer.byteLength(verification.signature) > 16384 ||
      !Array.isArray(keys) || verify(verification, keys) !== true) {
    throw new Error('Detached rights tag must have a verified repository owner signature');
  }
  return { data: { repository: {
    nameWithOwner: repository, owner: { databaseId: ownerId },
    ref: { name, target: { __typename: 'Tag', oid: tag.sha, name,
      target: { __typename: 'Commit', oid: sourceSha },
      signature: { isValid: true, state: 'VALID', wasSignedByGitHub: false,
        signer: { databaseId: ownerId }, payload: verification.payload } } },
  } } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const sourceSha = process.argv[2];
    if (!sha.test(sourceSha || '')) throw new Error('Invalid source SHA');
    const repo = api('repos/' + repository);
    const ref = api('repos/' + repository + '/git/ref/tags/capital-ai-ghcr-rights-' + sourceSha);
    if (ref?.object?.type !== 'tag' || !sha.test(ref.object.sha || '')) throw new Error('Annotated tag required');
    const tag = api('repos/' + repository + '/git/tags/' + ref.object.sha);
    const ssh = tag.verification?.signature?.startsWith('-----BEGIN SSH SIGNATURE-----');
    const keys = api('users/SvenKulessa/' + (ssh ? 'ssh_signing_keys' : 'gpg_keys') + '?per_page=100');
    process.stdout.write(JSON.stringify(normalizeRestTag({ repo, ref, tag, sourceSha, keys })) + '\n');
  } catch {
    console.error('GHCR_OWNER_TAG_READ_OR_VERIFICATION_DENIED');
    process.exitCode = 2;
  }
}
