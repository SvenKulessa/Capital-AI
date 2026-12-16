// Private registry transformation only. No chat creation, authority, transport,
// storage mutation, provider access or background execution.
import { createHash } from 'node:crypto';

const legacyRoles = ['A','B','C','D','E','Sunny'];
const roles = ['A','B','C','D','E','F','Sunny'];
const repository = 'SvenKulessa/Capital-AI';
const schema = 'ORCHESTER_TARGET_CHAT_REGISTRY@1';
const expandedSchema = 'ORCHESTER_TARGET_CHAT_REGISTRY@2';
const requestSchema = 'ORCHESTER_ROLE_RECOVERY_REQUEST@1';
const receiptSchema = 'ORCHESTER_ROLE_RECOVERY_RECEIPT@1';
const enrollmentSchema = 'ORCHESTER_ROLE_ENROLLMENT_REQUEST@1';
const enrollmentReceiptSchema = 'ORCHESTER_ROLE_ENROLLMENT_RECEIPT@1';
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const exact = (v, keys) => record(v) && Object.keys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(v,k));
const sha = (v, n) => typeof v === 'string' && v.length === n &&
  /^[a-f0-9]+$/.test(v) && !/^0+$/.test(v);
function requireThat(ok, code) { if (!ok) throw new Error(code); }
export function registryDigest(bytes) {
  requireThat(bytes instanceof Uint8Array && bytes.byteLength > 0 &&
    bytes.byteLength <= 256 * 1024, 'REGISTRY_BYTES_INVALID');
  return createHash('sha256').update(bytes).digest('hex');
}
function parse(bytes) {
  registryDigest(bytes);
  try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw new Error('REGISTRY_JSON_INVALID'); }
}
function address(value, role, projectId) {
  requireThat(typeof value === 'string' && value.length <= 512, 'TARGET_INVALID');
  if (role === 'Sunny') {
    const m = /^https:\/\/chatgpt\.com\/dots\/([a-f0-9]{64}~[a-f0-9]{32})$/.exec(value);
    requireThat(m, 'DOT_TARGET_INVALID');
    return m[1];
  }
  const m = /^https:\/\/chatgpt\.com\/g\/(g-p-[a-f0-9]{32})(?:-orchester)?\/c\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.exec(value);
  requireThat(m && m[1] === projectId, 'PROJECT_TARGET_INVALID');
  return m[2];
}
function checkpoint(v) {
  requireThat(exact(v,['task_id','source_sha','pr','head_sha']) &&
    typeof v.task_id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v.task_id) &&
    sha(v.source_sha,40) &&
    ((v.pr === null && v.head_sha === null) ||
      (Number.isSafeInteger(v.pr) && v.pr > 0 && sha(v.head_sha,40))), 'CHECKPOINT_INVALID');
}
function validateRegistry(registry) {
  const expectedRoles = registry?.schema === schema ? legacyRoles :
    registry?.schema === expandedSchema ? roles : null;
  requireThat(record(registry) && expectedRoles !== null && registry.project === 'ORCHESTER' &&
    typeof registry.context_id === 'string' && /^CAI-ORCH-[0-9]{8}-[A-Z0-9]{6,32}$/.test(registry.context_id) &&
    typeof registry.project_id === 'string' && /^g-p-[a-f0-9]{32}$/.test(registry.project_id) &&
    registry.transport === 'OFF' && registry.budget_eur === 0 &&
    exact(registry.targets,expectedRoles) && exact(registry.role_selection,expectedRoles), 'REGISTRY_SCOPE_INVALID');
  const seen = new Map();
  for (const role of expectedRoles) {
    const entry = registry.targets[role];
    requireThat(record(entry) && entry.kind === (role === 'Sunny' ? 'DOT' : 'PROJECT_CONVERSATION'), 'ROLE_ENTRY_INVALID');
    const generation = entry.generation ?? 1;
    const history = entry.retired_instances ?? [];
    requireThat(Number.isSafeInteger(generation) && generation >= 1 && generation <= 10000 &&
      Array.isArray(history) && history.length === generation - 1 &&
      entry.lifecycle_state !== 'RETIRED', 'GENERATION_INVALID');
    const activeId = address(entry.selected_private_url,role,registry.project_id);
    const add = id => {
      requireThat(!seen.has(id) || seen.get(id) === role,'CROSS_ROLE_TARGET_DUPLICATE');
      seen.set(id,role);
    };
    add(activeId);
    if (entry.selected_conversation_id !== undefined) requireThat(entry.selected_conversation_id === activeId,'SELECTED_ID_MISMATCH');
    const candidates = v => {
      if (v.candidates === undefined && role === 'Sunny') return;
      requireThat(Array.isArray(v.candidates) && v.candidates.length > 0 && v.candidates.length <= 32,'CANDIDATES_INVALID');
      for (const c of v.candidates) {
        requireThat(record(c),'CANDIDATE_INVALID');
        const id = address(c.private_url,role,registry.project_id);
        requireThat(c.conversation_id === id,'CANDIDATE_ID_MISMATCH');
        add(id);
      }
    };
    candidates(entry);
    const retiredIds = new Set();
    history.forEach((old,i) => {
      requireThat(record(old) && old.generation === i+1 && old.lifecycle_state === 'RETIRED' &&
        !Object.hasOwn(old,'retired_instances'),'HISTORY_INVALID');
      const id = address(old.selected_private_url,role,registry.project_id);
      requireThat(id !== activeId && !retiredIds.has(id),'RETIRED_TARGET_REUSE');
      retiredIds.add(id); add(id); candidates(old);
    });
  }
  return seen;
}

// Read-only projection for a trusted receiver preflight. Reuse the canonical
// registry validator; no target URL, role grant or provider CAS claim escapes.
export function readRegistryTargetPins(bytes) {
  const snapshot = Buffer.from(bytes);
  const registry = parse(snapshot);
  validateRegistry(registry);
  const pins = Object.fromEntries(Object.entries(registry.targets).map(([role, entry]) => [
    role, Object.freeze({
      generation: entry.generation ?? 1,
      targetSha256: createHash('sha256').update(entry.selected_private_url, 'utf8').digest('hex'),
      initialEnrollmentOnly: entry.subscription_id === null &&
        entry.authenticated_transport_permission === 'NOT_PROVEN' && entry.ack === 'NOT_PROVEN'
    })
  ]));
  return Object.freeze({contextId: registry.context_id, projectId: registry.project_id,
    registrySha256: registryDigest(snapshot), pins: Object.freeze(pins)});
}

// Caller supplies an owner-selected address and a trusted private registry
// snapshot. These are configuration inputs, not evidence of runtime authority.
// The returned candidate must be committed with the original storage version
// and digest as preconditions by the authorized storage adapter.
export function prepareRoleRecovery(bytes, request, nowMs) {
  const baseSha = registryDigest(bytes);
  const enrolling = request?.schema === enrollmentSchema;
  requireThat(exact(request,['schema','repository','context_id','project_id','role',
    'expected_registry_sha256','expected_generation','new_private_url','checkpoint']) &&
    request.repository === repository && sha(request.expected_registry_sha256,64) &&
    (enrolling ? request.role === 'F' && request.expected_generation === 0 :
      request.schema === requestSchema && roles.includes(request.role) &&
      Number.isSafeInteger(request.expected_generation) && request.expected_generation >= 1),
    'REQUEST_INVALID');
  requireThat(baseSha === request.expected_registry_sha256,'STALE_REGISTRY');
  requireThat(Number.isSafeInteger(nowMs) && nowMs > 0 && nowMs <= 8640000000000000,'HOST_TIME_REQUIRED');
  checkpoint(request.checkpoint);
  const registry = parse(bytes);
  const seen = validateRegistry(registry);
  requireThat(registry.context_id === request.context_id && registry.project_id === request.project_id,'CONTEXT_MISMATCH');
  const role = request.role;
  // Enrollment is explicit and additive; never fabricate a placeholder or replace an existing role.
  if (enrolling) {
    requireThat(registry.schema === schema && !Object.hasOwn(registry.targets,'F'), 'ENROLLMENT_ALREADY_PRESENT');
    // Registry expansion is a transport-OFF maintenance operation, not revocation.
    for (const existing of legacyRoles) {
      const p = registry.targets[existing];
      requireThat(p.subscription_id === null && p.authenticated_transport_permission === 'NOT_PROVEN' &&
        p.ack === 'NOT_PROVEN','SUBSCRIPTION_REVOCATION_REQUIRED');
    }
  } else requireThat(Object.hasOwn(registry.targets,role),'ROLE_NOT_ENROLLED');
  const previous = enrolling ? null : registry.targets[role];
  const generation = enrolling ? 0 : previous.generation ?? 1;
  requireThat(generation === request.expected_generation && generation < 10000,'STALE_GENERATION');
  // No automatic revocation, including where registry state is incomplete.
  // A future provider adapter must prove revocation before preparing recovery.
  if (!enrolling) requireThat(previous.subscription_id === null &&
    previous.authenticated_transport_permission === 'NOT_PROVEN' &&
    previous.ack === 'NOT_PROVEN','SUBSCRIPTION_REVOCATION_REQUIRED');
  const nextId = address(request.new_private_url,role,registry.project_id);
  requireThat(!seen.has(nextId),'TARGET_ALREADY_REGISTERED_OR_RETIRED');
  const stamp = new Date(nowMs).toISOString();
  const { retired_instances:history = [], ...old } = previous ?? {};
  const retired = enrolling ? [] : [...history,{...old,generation,lifecycle_state:'RETIRED',
    retired_reason:'OWNER_REQUESTED_REPLACEMENT',retired_at_utc:stamp,
    superseded_by_generation:generation+1}];
  const candidate = {
    kind:enrolling ? 'PROJECT_CONVERSATION' : previous.kind,generation:generation+1,lifecycle_state:'PENDING_BINDING',
    addressing_state:'OWNER_SELECTED_UNVERIFIED',
    selected_private_url:request.new_private_url,
    selected_conversation_id:nextId,
    candidates:[{conversation_id:nextId,private_url:request.new_private_url,
      observed_chat_name:null,opened_and_name_verified:false,
      project_membership:'NOT_PROVEN',evidence:'OWNER_SUPPLIED_PRIVATE_URL'}],
    selection_reason:'OWNER_EXPLICIT_TARGET_SELECTION',
    selection_recorded_at_utc:stamp,
    authenticated_transport_permission:'NOT_PROVEN',runtime_authority:'NOT_PROVEN',
    subscription_id:null,ack:'NOT_PROVEN',
    retired_instances:retired,
    resume_checkpoint:structuredClone(request.checkpoint)
  };
  if (role === 'Sunny') {
    candidate.project_membership = 'NOT_PROVEN';
    candidate.orchester_context_visible = false;
  }
  if (enrolling) registry.schema = expandedSchema;
  registry.targets[role] = candidate;
  registry.role_selection[role] = 'OWNER_SELECTED';
  registry.updated_at_utc = stamp;
  const candidateBytes = Buffer.from(JSON.stringify(registry,null,2)+'\n','utf8');
  validateRegistry(registry);
  const receipt = Object.freeze({
    schema:enrolling ? enrollmentReceiptSchema : receiptSchema,repository,context_id:registry.context_id,role,
    previous_generation:generation,generation:generation+1,
    base_registry_sha256:baseSha,candidate_registry_sha256:registryDigest(candidateBytes),
    checkpoint:Object.freeze(structuredClone(request.checkpoint)),recorded_at_utc:stamp,
    status:'CANDIDATE_PREPARED',storage_commit:'NOT_PROVEN',
    address_verification:'OWNER_SELECTED_UNVERIFIED',
    runtime_authority:'NOT_PROVEN',authenticated_ack:'NOT_PROVEN',
    authority_granted:false,transport:'OFF'
  });
  return {candidateBytes,receipt};
}

// Byte match verifies a readback supplied by an operator; it does not prove
// source provenance, authenticated chat binding, storage atomicity or revocation.
export function verifyRoleRecoveryReadback(bytes, receipt) {
  const enrolling = receipt?.schema === enrollmentReceiptSchema;
  requireThat(record(receipt) && (enrolling ? receipt.role === 'F' && receipt.previous_generation === 0 &&
    receipt.generation === 1 : receipt.schema === receiptSchema &&
    Number.isSafeInteger(receipt.previous_generation) && receipt.previous_generation >= 1 &&
    receipt.generation === receipt.previous_generation + 1) &&
    receipt.repository === repository && roles.includes(receipt.role) &&
    sha(receipt.candidate_registry_sha256,64) &&
    registryDigest(bytes) === receipt.candidate_registry_sha256,'READBACK_MISMATCH');
  const registry = parse(bytes);
  validateRegistry(registry);
  const entry = registry.targets[receipt.role];
  requireThat(record(entry) && (!enrolling || registry.schema === expandedSchema) &&
    registry.context_id === receipt.context_id &&
    entry.generation === receipt.generation &&
    entry.lifecycle_state === 'PENDING_BINDING' &&
    entry.addressing_state === 'OWNER_SELECTED_UNVERIFIED' &&
    entry.runtime_authority === 'NOT_PROVEN' && entry.subscription_id === null &&
    entry.authenticated_transport_permission === 'NOT_PROVEN' && entry.ack === 'NOT_PROVEN',
    'READBACK_STATE_MISMATCH');
  return Object.freeze({status:'READBACK_BYTE_MATCH_ONLY',role:receipt.role,
    generation:entry.generation,registry_sha256:receipt.candidate_registry_sha256,
    authority_granted:false,authenticated_ack:'NOT_PROVEN',transport:'OFF'});
}
