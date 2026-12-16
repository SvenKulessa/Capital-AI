// Trusted operator composition only. Never expose this function directly as an
// MCP tool. Its host callbacks are capabilities of an independently authorized
// operator, not arguments from OAuth metadata, a model, or a target chat.
import { createHash } from 'node:crypto';
import { resolveHostRoleBinding } from '../../shared/cai-act-role-binding.mjs';
import { prepareRoleRecovery, registryDigest } from './orchester-role-recovery.mjs';
import { commitRoleRecovery } from './orchester-role-recovery-storage.mjs';

const repository = 'SvenKulessa/Capital-AI';
const contextId = 'CAI-ORCH-20261213-7F42A1';
const hex = (v, n) => typeof v === 'string' && v.length === n &&
  /^[a-f0-9]+$/.test(v) && !/^0+$/.test(v);
const exact = (v, keys) => v !== null && typeof v === 'object' &&
  !Array.isArray(v) && Object.keys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(v,k));
const digest = value => createHash('sha256').update(value).digest('hex');
const denied = () => new Error('HOST_RECOVERY_DENIED');
function requireThat(ok) { if (!ok) throw denied(); }

// The private host constructs compact JSON for the exact bytes it authorizes.
// Reject alternate encodings/duplicate keys rather than signing ambiguous JSON.
// This envelope is a request, never a grant. No raw target or storage ID is
// returned. Recovery of an existing role is separate from F enrollment.
function decodeRequest(input, sourceSha, tenantSha256) {
  requireThat(hex(sourceSha,40) && hex(tenantSha256,64) &&
    input instanceof Uint8Array && input.byteLength > 0 && input.byteLength <= 16384);
  const bytes = Buffer.from(input);
  let p;
  try { p = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw denied(); }
  requireThat(Buffer.from(JSON.stringify(p),'utf8').equals(bytes) &&
    exact(p,['schema','storageId','expectedVersion','recovery']) &&
    p.schema === 'ORCHESTER_HOST_RECOVERY@1' &&
    typeof p.storageId === 'string' && p.storageId.length > 0 && p.storageId.length <= 512 &&
    Number.isSafeInteger(p.expectedVersion) && p.expectedVersion >= 1 &&
    p.expectedVersion < Number.MAX_SAFE_INTEGER);
  const r = p.recovery;
  requireThat(exact(r,['schema','repository','context_id','project_id','role',
    'expected_registry_sha256','expected_generation','new_private_url','checkpoint']) &&
    r.schema === 'ORCHESTER_ROLE_RECOVERY_REQUEST@1' && r.repository === repository &&
    r.context_id === contextId && typeof r.project_id === 'string' &&
    /^g-p-[a-f0-9]{32}$/.test(r.project_id) &&
    ['A','B','C','D','E','F','Sunny'].includes(r.role) &&
    hex(r.expected_registry_sha256,64) && Number.isSafeInteger(r.expected_generation) &&
    r.expected_generation >= 1 && r.expected_generation < 10000 &&
    typeof r.new_private_url === 'string' && r.new_private_url.length <= 512);
  return {p, requestSha256:digest(bytes)};
}

// authorizeRecovery(scope) must be implemented by the independently trusted
// operator host. It must enforce the existing provider authority for the
// exact repository, tenant, source, role pin, storage/version and request.
// READ returns a narrowly scoped readCurrent capability; CAS returns a
// compareAndSwap capability authorized for the exact candidate digest.
// The actual provider MUST enforce its authorization at the operation boundary
// and atomic version+digest CAS. A boolean, role proof, caller-supplied grant,
// process-local lock, or read followed by unconditional write is insufficient.
// No provider implementation or authority is minted here. The Python reviewed
// merge TrustedHostBinding/Authority Reader remain separate and untouched.
export async function executeHostRoleRecovery({
  sourceSha, tenantSha256, requestBytes, readTrustedState, proveRole, authorizeRecovery
} = {}) {
  requireThat(typeof readTrustedState === 'function' && typeof proveRole === 'function' &&
    typeof authorizeRecovery === 'function');
  const {p,requestSha256} = decodeRequest(requestBytes,sourceSha,tenantSha256);
  const r = p.recovery;
  let attempted = false;
  try {
    async function authenticate() {
      let state;
      const proof = await resolveHostRoleBinding({
        sourceSha,tenantSha256,requestSha256,proveRole,
        readTrustedState:async () => {
          state = structuredClone(await readTrustedState());
          return state;
        }
      });
      requireThat(proof.status === 'HOST_ROLE_PROOF_VERIFIED' && proof.sourceSha === sourceSha &&
        proof.authorityGranted === false && proof.transportAllowed === false);
      const pin = state.manifest.roles[proof.role];
      requireThat(pin && pin.generation === proof.generation);
      // A fresh valid key is not enough if the operator pin changes mid-operation.
      return Object.freeze({operatorRole:proof.role,operatorGeneration:proof.generation,
        operatorPinSha256:digest(JSON.stringify([pin.connectionSha256,
          pin.conversationSha256,pin.targetSha256,pin.generation,pin.publicKeySpki]))});
    }
    const operator = await authenticate();
    const scope = Object.freeze({repository,contextId,projectId:r.project_id,
      sourceSha,tenantSha256,requestSha256,storageId:p.storageId,
      expectedVersion:p.expectedVersion,baseRegistrySha256:r.expected_registry_sha256,
      targetRole:r.role,previousGeneration:r.expected_generation,
      targetSha256:digest(r.new_private_url),...operator});
    const reader = await authorizeRecovery(Object.freeze({...scope,operation:'READ'}));
    requireThat(typeof reader?.readCurrent === 'function');
    const base = await reader.readCurrent(p.storageId);
    requireThat(base?.storageId === p.storageId && base.version === p.expectedVersion &&
      registryDigest(base.bytes) === r.expected_registry_sha256);
    // Host time, not an MCP input. Existing transformation handles target
    // reuse, subscriptions, generation/tenant drift and immutable candidates.
    const prepared = prepareRoleRecovery(Buffer.from(base.bytes),r,Date.now());
    const adapter = {
      async readCurrent(id) {
        requireThat(id === p.storageId);
        return reader.readCurrent(id);
      },
      async compareAndSwap(input) {
        requireThat(!attempted && input.storageId === p.storageId &&
          input.expectedVersion === p.expectedVersion &&
          input.expectedSha256 === r.expected_registry_sha256 &&
          registryDigest(input.bytes) === prepared.receipt.candidate_registry_sha256);
        const fresh = await authenticate();
        requireThat(fresh.operatorRole === operator.operatorRole &&
          fresh.operatorGeneration === operator.operatorGeneration &&
          fresh.operatorPinSha256 === operator.operatorPinSha256);
        const writer = await authorizeRecovery(Object.freeze({...scope,operation:'CAS',
          candidateRegistrySha256:prepared.receipt.candidate_registry_sha256}));
        requireThat(typeof writer?.compareAndSwap === 'function');
        attempted = true;
        return writer.compareAndSwap(input);
      }
    };
    return await commitRoleRecovery({adapter,storageId:p.storageId,
      expectedVersion:p.expectedVersion,...prepared});
  } catch {
    // A provider exception after dispatch may represent a committed write.
    // Never retry automatically, never leak private/provider error strings.
    if (attempted) throw new Error('HOST_RECOVERY_RECONCILE_REQUIRED');
    throw denied();
  }
}
