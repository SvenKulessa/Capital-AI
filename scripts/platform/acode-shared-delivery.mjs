// CAPITAL_AI_ACODE_SHARED_DELIVERY@2: static name/path and inactive synthetic policy evaluation.
// No network, filesystem writes, Drive synchronization or script execution.
import { readFileSync, readSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const contract = Object.freeze(JSON.parse(
  readFileSync(new URL('../../.agents/contracts/acode-shared-delivery.json', import.meta.url), 'utf8'),
));

// Syntax-only delivery preflight. Does not execute text, grant authority,
// inspect credentials, or certify heredoc script safety.
export function checkAcopyInvocation(input) {
  const deny = reason => ({status:'BLOCKED',reason,execution:'NOT_PROVEN'});
  const pass = form => ({status:'SYNTAX_PASS',form,execution:'NOT_PROVEN'});
  if (typeof input !== 'string' || !input || input.length > 65536) return deny('INVALID_INPUT');
  if (/[\x00-\x08\x0b-\x1f\x7f]/u.test(input)) return deny('CONTROL_CHARACTER');
  const text = input.endsWith('\n') ? input.slice(0,-1) : input;
  const lines = text.split('\n');
  if (/\|\s*acopy(?:\s|$)/u.test(text)) return deny('PIPE_TO_ACOPY');
  if (lines[0] === "acopy sh -s <<'ACODE'") {
    if (lines.length < 3 || lines.at(-1) !== 'ACODE' ||
        lines.slice(1,-1).includes('ACODE') ||
        !lines.slice(1,-1).some(line=>line.trim())) return deny('INVALID_HEREDOC');
    return pass('HEREDOC');
  }
  if (lines.length !== 1) return deny('MULTILINE_DIRECT');
  if (text === 'acopy --probe' || text === 'acopy --config') return pass('DIAGNOSTIC');
  if (!/^acopy +[A-Za-z0-9_./+][A-Za-z0-9_./+-]*(?: +(?:[A-Za-z0-9_./+=:@%,~-]+|'[^'\x00-\x1f]*'|"[^"$`\\\x00-\x1f]*"))* *$/u.test(text))
    return deny('INVALID_OR_AMBIGUOUS_DIRECT');
  return pass('DIRECT');
}

export function checkAcodeArtifactName(filename) {
  if (typeof filename !== 'string' || filename.length > 180 || filename.includes('/') || filename.includes('\\')) {
    return { status: 'BLOCKED', reason: 'INVALID_BASENAME' };
  }
  const matched = /^(\d{4}-\d{2}-\d{2})_([A-Z]+)_([A-Z]+)_([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)_v([1-9][0-9]*)\.([a-z0-9]+)$/.exec(filename);
  if (!matched) return { status: 'BLOCKED', reason: 'INVALID_NAMING_CONVENTION' };
  const [, day, domain, origin, , , ext] = matched;
  const parsed = new Date(day + 'T00:00:00Z');
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) {
    return { status: 'BLOCKED', reason: 'INVALID_UTC_DATE' };
  }
  if (!contract.allowedDomains.includes(domain) || origin !== contract.generatedBy ||
      !contract.allowedExtensions.includes(ext)) {
    return { status: 'BLOCKED', reason: 'INVALID_DOMAIN_OR_ORIGIN_OR_EXTENSION' };
  }
  return {
    status: 'VERIFIED',
    filename,
    driveFolderId: contract.driveFolderId,
    androidPath: contract.androidFolder + '/' + filename,
    driveUpload: 'NOT_PROVEN',
    deviceSync: 'NOT_PROVEN',
  };
}


// Offline policy fixture only. No provider port, lock acquisition, persistence,
// runtime admission, upload or activation. A caller-supplied fixture is NOT evidence
// of identity, authorization, effective exclusion, listing or readback in reality.
// A future host must authenticate and independently establish these facts; it must
// not use this function to bypass the existing leased writer or DRIVE_UPLOAD HOLD.
const BINDING = ['requestId', 'project', 'scope', 'operation', 'mode',
  'connectorIdentity', 'folderId', 'filename', 'sha256'];
const sameBinding = (evidence, request) => evidence &&
  BINDING.every(key => Object.hasOwn(evidence, key) && evidence[key] === request[key]);
const idValid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{10,120}$/.test(value);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const bytesValid = bytes => bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= 32 * 1024 * 1024;
const decision = (disposition, reason) => Object.freeze({ disposition, reason,
  syntheticOnly: true, activation: false, authorized: false, effect: 'NONE',
  driveUpload: 'NOT_PROVEN', deviceSync: 'NOT_PROVEN' });

export function evaluateInteractiveSingleCreateCandidate(input) {
  const deny = reason => decision('DENY', reason);
  const hold = reason => decision('HOLD', reason);
  if (input?.syntheticFixture !== true) return hold('SYNTHETIC_FIXTURE_ONLY');
  const {request: r, bytes, ownerAuthorization: a, connector: c, exclusion: x,
    listing: l, readback: b, priorEffect, reportedFileId} = input;
  if (!r || r.mode !== 'INTERACTIVE_SINGLE_CREATE' || r.execution !== 'INTERACTIVE_UI' ||
      r.artifactCount !== 1 || r.operation !== 'CREATE_ONLY') return deny('INTERACTIVE_SINGLE_CREATE_ONLY');
  if (r.project !== 'CAPITAL-AI' || r.scope !== 'ACODE' || r.folderId !== contract.driveFolderId ||
      r.folderPath !== contract.driveFolder) return deny('TARGET_SCOPE_MISMATCH');
  if (checkAcodeArtifactName(r.filename).status !== 'VERIFIED') return deny('INVALID_FILENAME');
  if (!bytesValid(bytes) || digest(bytes) !== r.sha256) return deny('PAYLOAD_HASH_MISMATCH');
  if (!idValid(r.requestId) || !idValid(r.connectorIdentity) || !sameBinding(a, r) ||
      a.explicitOwnerRequest !== true || a.ownerIdentityVerified !== true || a.scopeVerified !== true ||
      a.revoked !== false || a.current !== true) return deny('OWNER_AUTHORIZATION_NOT_PROVEN');
  if (r.privacyReview !== 'VERIFIED' || r.rightsReview !== 'VERIFIED' ||
      !['PUBLIC', 'REDACTED'].includes(r.sensitivity)) return deny('PRIVACY_OR_RIGHTS_NOT_PROVEN');
  if (!sameBinding(c, r) || c.existingAuthenticatedConnector !== true || c.createPermission !== true ||
      c.parentChainVerified !== true || c.exactTargetVerified !== true) return hold('CONNECTOR_OR_PARENT_NOT_PROVEN');
  // An unknown write is sticky. A caller must first reconcile it independently;
  // it is never treated as a fresh operation or retried by this candidate.
  if (priorEffect !== 'NOT_ATTEMPTED' && priorEffect !== 'CREATE_REPORTED') return hold('UPLOAD_EFFECT_UNRESOLVED');
  if (!sameBinding(x, r) || x.existingMechanism !== true || x.effectiveExclusionVerified !== true ||
      x.allWritersCovered !== true || x.throughReadback !== true || x.competingWriters !== 0)
    return hold('WRITER_EXCLUSION_NOT_PROVEN');
  if (!sameBinding(l, r) || l.complete !== true || l.nextPageToken !== null || !Array.isArray(l.files))
    return hold('LISTING_INCOMPLETE');
  const ids = new Set(), names = new Set();
  for (const f of l.files) {
    if (!f || !idValid(f.id) || typeof f.name !== 'string' || f.name.length < 1 || f.name.length > 240 ||
        /[\\/\0]/.test(f.name) || f.parentId !== r.folderId || f.trashed !== false ||
        ids.has(f.id) || names.has(f.name.toLowerCase())) return hold('LISTING_INCONSISTENT');
    ids.add(f.id); names.add(f.name.toLowerCase());
  }
  const existing = l.files.find(f => f.name.toLowerCase() === r.filename.toLowerCase());
  if (!existing) return priorEffect === 'CREATE_REPORTED' ? hold('INDEPENDENT_READBACK_REQUIRED') :
    decision('ALLOW', 'SYNTHETIC_PRECONDITIONS_MET');
  if (existing.name !== r.filename) return deny('CASE_COLLISION');
  if (priorEffect === 'CREATE_REPORTED' && reportedFileId !== existing.id)
    return hold('REPORTED_FILE_ID_MISMATCH');
  if (!sameBinding(b, r) || b.independent !== true || b.fileId !== existing.id ||
      b.parentId !== r.folderId || b.name !== r.filename || b.trashed !== false || !bytesValid(b.bytes))
    return hold('INDEPENDENT_READBACK_REQUIRED');
  if (digest(b.bytes) !== r.sha256) return priorEffect === 'CREATE_REPORTED' ?
    hold('POST_CREATE_CONTENT_MISMATCH') : deny('SAME_NAME_DIFFERENT_BYTES');
  // Never authorize another write after a verified existing artifact, including
  // the successful independent readback of a previously reported creation.
  return decision('SKIP', 'IDENTICAL_BYTES_INDEPENDENTLY_READ_BACK');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--check-invocation') {
    // Read a bounded size from stdin; report only result and reason.
    const buffer = Buffer.alloc(65537);
    let used = 0, count;
    while (used < buffer.length && (count = readSync(0, buffer, used, buffer.length-used, null)) > 0) used += count;
    const input = buffer.subarray(0, used);
    const checked = process.argv.length === 3 && input.length <= 65536
      ? checkAcopyInvocation(input.toString('utf8')) : {status:'BLOCKED',reason:'INVALID_INPUT',execution:'NOT_PROVEN'};
    console.log('ACOPY_SYNTAX=' + checked.status);
    if (checked.reason) console.log('REASON=' + checked.reason);
    console.log('EXECUTION=NOT_PROVEN');
    process.exitCode = checked.status === 'SYNTAX_PASS' ? 0 : 2;
  } else {
  const checked = checkAcodeArtifactName(process.argv[2]);
  console.log('ACODE_NAME=' + checked.status);
  if (checked.reason) console.log('REASON=' + checked.reason);
  if (checked.androidPath) console.log('ACODE_TARGET=' + checked.androidPath);
  console.log('DRIVE_UPLOAD=NOT_PROVEN');
  console.log('ACODE_SYNC=NOT_PROVEN');
  process.exitCode = checked.status === 'VERIFIED' ? 0 : 2;
  }
}
