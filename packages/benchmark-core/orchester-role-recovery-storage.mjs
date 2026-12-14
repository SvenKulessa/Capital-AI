// Operator-side commit orchestration. The injected storage adapter must be
// independently authorized and implement atomic version CAS over immutable
// versions. This module does not confer provider access or implement a CAS API.
import { prepareRoleRecovery, registryDigest, verifyRoleRecoveryReadback } from './orchester-role-recovery.mjs';

const requireThat = (ok, code) => { if (!ok) throw new Error(code); };
const version = v => Number.isSafeInteger(v) && v >= 1;
const identity = v => typeof v === 'string' && v.length > 0 && v.length <= 512;

// For the Library host, only an explicitly shared editable target with a
// provider-reported current_version_number is eligible for canonical upload.
// A private path, version_id or a path-only overwrite is never a substitute.
export function libraryVersionedTarget(entry) {
  requireThat(entry?.is_shared === true && entry.role === 'editor' &&
    identity(entry.library_file_id) && identity(entry.file_id) &&
    version(entry.current_version_number), 'LIBRARY_VERSIONED_TARGET_UNAVAILABLE');
  return Object.freeze({ storageId: entry.library_file_id, version: entry.current_version_number,
    fileId: entry.file_id });
}

function checkSnapshot(snapshot, storageId, expectedVersion, expectedSha) {
  requireThat(snapshot?.storageId === storageId && snapshot.version === expectedVersion &&
    registryDigest(snapshot.bytes) === expectedSha, 'STORAGE_PRECONDITION_FAILED');
}

// commit is called only in the authorized operator context. No retries after
// an uncertain write; reconcile the authoritative storage before another call.
export async function commitRoleRecovery({ adapter, storageId, expectedVersion, candidateBytes, receipt }) {
  requireThat(identity(storageId) && version(expectedVersion) && expectedVersion < Number.MAX_SAFE_INTEGER &&
    typeof adapter?.readCurrent === 'function' && typeof adapter?.compareAndSwap === 'function',
    'VERSIONED_ADAPTER_REQUIRED');
  requireThat(receipt?.status === 'CANDIDATE_PREPARED' && receipt.storage_commit === 'NOT_PROVEN',
    'RECOVERY_RECEIPT_REQUIRED');
  const staged = Buffer.from(candidateBytes);
  verifyRoleRecoveryReadback(staged, receipt);
  const base = await adapter.readCurrent(storageId);
  checkSnapshot(base, storageId, expectedVersion, receipt.base_registry_sha256);
  const original = Buffer.from(base.bytes);
  const registry = JSON.parse(original);
  const candidate = JSON.parse(staged);
  const rebuilt = prepareRoleRecovery(original, {
    schema: receipt.schema === 'ORCHESTER_ROLE_ENROLLMENT_RECEIPT@1'
      ? 'ORCHESTER_ROLE_ENROLLMENT_REQUEST@1' : 'ORCHESTER_ROLE_RECOVERY_REQUEST@1',
    repository: receipt.repository,
    context_id: receipt.context_id, project_id: registry.project_id, role: receipt.role,
    expected_registry_sha256: receipt.base_registry_sha256,
    expected_generation: receipt.previous_generation,
    new_private_url: candidate.targets[receipt.role].selected_private_url,
    checkpoint: receipt.checkpoint
  }, Date.parse(receipt.recorded_at_utc));
  requireThat(Buffer.from(rebuilt.candidateBytes).equals(staged), 'CANDIDATE_TRANSFORMATION_MISMATCH');
  const result = await adapter.compareAndSwap({
    storageId, expectedVersion, expectedSha256: receipt.base_registry_sha256,
    bytes: Buffer.from(staged)
  });
  requireThat(result?.storageId === storageId && result.version === expectedVersion + 1,
    'STORAGE_COMMIT_UNCERTAIN_RECONCILE');
  const persisted = await adapter.readCurrent(storageId);
  checkSnapshot(persisted, storageId, result.version, receipt.candidate_registry_sha256);
  const verified = verifyRoleRecoveryReadback(persisted.bytes, receipt);
  return Object.freeze({ ...verified, status: 'PROVIDER_READBACK_MATCH',
    previous_storage_version: expectedVersion, storage_version: result.version,
    provider_atomicity: 'EXTERNAL_EVIDENCE_REQUIRED', metadata_authenticity: 'NOT_PROVEN',
    target_chat_binding: 'NOT_PROVEN' });
}
