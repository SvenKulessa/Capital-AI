import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 100_000;
const UNVERIFIED = Object.freeze({ status: 'NOT_VERIFIED' });
const DISABLED = Object.freeze({ status: 'DISABLED' });
const BLOCKLISTED = Object.freeze({ status: 'BLOCKLISTED' });
const NO_MATCH = Object.freeze({ status: 'NO_MATCH' });

// Operator-provisioned list of known common/expected/compromised passwords,
// not account credentials. SHA-256 binds only the static dataset, never a
// submitted password. No outbound request and no password hash/storage/log.
async function loadApprovedCorpus(filePath, expectedDigest) {
  if (typeof filePath !== 'string' || !isAbsolute(filePath) ||
      !/^[a-f0-9]{64}$/.test(expectedDigest || '')) return null;
  let handle;
  try {
    handle = await open(filePath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > MAX_BYTES) return null;
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) return null;
    const dataset = bytes.subarray(0, offset);
    if (createHash('sha256').update(dataset).digest('hex') !== expectedDigest) return null;
    const body = new TextDecoder('utf-8', { fatal: true }).decode(dataset);
    const entries = body.replace(/\r?\n$/, '').split(/\r?\n/);
    if (!entries.length || entries.length > MAX_ENTRIES) return null;
    const result = new Set();
    for (const entry of entries) {
      if (!entry || entry.length > 256 || /[\u0000-\u001f\u007f]/u.test(entry) || result.has(entry)) return null;
      result.add(entry);
    }
    return result;
  } catch {
    return null;
  } finally {
    if (handle) await handle.close().catch(() => {});
  }
}

export function createPasswordBlocklistCheck(env = process.env) {
  const enabled = env.AUTH_PASSWORD_BLOCKLIST_CHECK;
  const filePath = env.AUTH_PASSWORD_BLOCKLIST_PATH;
  const expectedDigest = env.AUTH_PASSWORD_BLOCKLIST_SHA256;
  let corpus;
  return async function check(candidate) {
    if (enabled === undefined || enabled === '' || enabled === 'false') return DISABLED;
    if (enabled !== 'true' || typeof candidate !== 'string' || candidate.length < 14 || candidate.length > 256) return UNVERIFIED;
    // Single immutable, SHA-bound snapshot per process. Failed provisioning
    // remains fail-closed until corrected configuration and restart.
    corpus ??= loadApprovedCorpus(filePath, expectedDigest);
    const entries = await corpus;
    if (!entries) return UNVERIFIED;
    // A nonmatch is relative to this list, not proof the secret is unbreached.
    return entries.has(candidate) ? BLOCKLISTED : NO_MATCH;
  };
}
