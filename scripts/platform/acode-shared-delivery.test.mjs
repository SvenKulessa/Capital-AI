import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { checkAcopyInvocation, checkAcodeArtifactName, contract, evaluateInteractiveSingleCreateCandidate } from './acode-shared-delivery.mjs';

test('canonical shared target matches owner-approved Drive and Android paths', () => {
  assert.equal(contract.schema, 'CAPITAL_AI_ACODE_SHARED_DELIVERY@1');
  assert.equal(contract.policySchema, 'CAPITAL_AI_ACODE_SHARED_DELIVERY@2');
  assert.equal(contract.driveFolderId, '1j3VADFmrFfBuPVv9lFGpRsWM5ygAfusv');
  assert.equal(contract.androidFolder, '/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared');
  assert.equal(contract.delivery.forbidOverwrite, true);
  assert.equal(contract.delivery.forbidSecrets, true);
  assert.equal(contract.delivery.forbidAutoExecution, true);
  assert.equal(contract.delivery.forbidSecondSync, true);
  assert.equal(contract.delivery.initialStatus, 'NOT_PROVEN');
});

test('valid dates, versions, areas and supported script formats are accepted', () => {
  for (const name of [
    '2026-11-20_PLATFORM_CHATGPT_ACODE_BACKUP_PREFLIGHT_v1.sh',
    '2026-11-19_PLATFORM_CHATGPT_P1_V2_OPERATIONS_HEALTH_v1.py',
    '2024-02-29_TRUST_CHATGPT_TLS_CA_READBACK_v23.mjs',
    '2026-11-20_SECURITY_CHATGPT_LOCAL_SCAN_v1.js',
    '2026-11-20_PRODUCT_CHATGPT_UI_QA_v1.sh',
    '2026-11-20_GROWTH_CHATGPT_MARKETING_QA_v2.sh',
    '2026-11-20_MARKET_CHATGPT_MARKETDATA_v1.py',
  ]) {
    const outcome = checkAcodeArtifactName(name);
    assert.equal(outcome.status, 'VERIFIED', name);
    assert.equal(outcome.driveUpload, 'NOT_PROVEN');
    assert.equal(outcome.deviceSync, 'NOT_PROVEN');
    assert.equal(outcome.androidPath, contract.androidFolder + '/' + name);
  }
});

test('fail closed on traversal, malformed names, dates, origins and formats', () => {
  for (const name of [
    undefined, '', '../evil.sh', 'x/evil.sh', 'x\\evil.sh',
    '2026-11-20_PLATFORM_CHATGPT_X_v0.sh',
    '2026-11-20_PLATFORM_CHATGPT_X_v1.exe',
    '2026-11-20_PLATFORM_CHATGPT_X_v1.sql',
    '2026-11-20_PLATFORM_ACODE_X_v1.sh',
    '2026-11-20_SALES_CHATGPT_X_v1.sh',
    '2026-02-30_PLATFORM_CHATGPT_X_v1.sh',
    '2025-02-29_PLATFORM_CHATGPT_X_v1.sh',
    '2026-11-20_PLATFORM_CHATGPT_X v1.sh',
    '.sh',
  ]) assert.equal(checkAcodeArtifactName(name).status, 'BLOCKED', String(name));
});

test('CLI never claims a Drive upload or Acode execution', () => {
  const file = fileURLToPath(new URL('./acode-shared-delivery.mjs', import.meta.url));
  const valid = spawnSync(process.execPath, [file, '2026-11-20_PLATFORM_CHATGPT_ACODE_PREFLIGHT_v1.sh'], { encoding: 'utf8' });
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /ACODE_NAME=VERIFIED/);
  assert.match(valid.stdout, /DRIVE_UPLOAD=NOT_PROVEN/);
  assert.match(valid.stdout, /ACODE_SYNC=NOT_PROVEN/);
  const invalid = spawnSync(process.execPath, [file, '../private-key.txt'], { encoding: 'utf8' });
  assert.equal(invalid.status, 2);
  assert.match(invalid.stdout, /ACODE_NAME=BLOCKED/);
});

test('sole-authority root policy references exact shared contract without a new gate', () => {
  const root = readFileSync(new URL('../../AGENTS.md', import.meta.url), 'utf8');
  assert.match(root, /CAPITAL_AI_ACODE_SHARED_DELIVERY@2/);
  assert.match(root, /1j3VADFmrFfBuPVv9lFGpRsWM5ygAfusv/);
  assert.match(root, /YYYY-MM-DD_BEREICH_URSPRUNG_THEMA_vN\.erweiterung/);
  assert.match(root, /keine neue globale Review-/);
});

// Option B: exactly twelve synthetic acceptance cases; never invoke a provider.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function fixture() {
  const bytes = Buffer.from('# synthetic fixture only\n');
  const binding = {requestId:'synthetic_request_001', project:'CAPITAL-AI', scope:'ACODE',
    operation:'CREATE_ONLY', mode:'INTERACTIVE_SINGLE_CREATE', connectorIdentity:'synthetic_connector_001',
    folderId:contract.driveFolderId, filename:'2026-12-27_TRUST_CHATGPT_OPTION_B_v1.sh', sha256:sha(bytes)};
  return {syntheticFixture:true, bytes, priorEffect:'NOT_ATTEMPTED',
    request:{...binding, folderPath:contract.driveFolder, execution:'INTERACTIVE_UI', artifactCount:1,
      privacyReview:'VERIFIED', rightsReview:'VERIFIED', sensitivity:'REDACTED'},
    ownerAuthorization:{...binding, explicitOwnerRequest:true, ownerIdentityVerified:true, scopeVerified:true,
      revoked:false, current:true},
    connector:{...binding, existingAuthenticatedConnector:true, createPermission:true,
      parentChainVerified:true, exactTargetVerified:true},
    exclusion:{...binding, existingMechanism:true, effectiveExclusionVerified:true, allWritersCovered:true,
      throughReadback:true, competingWriters:0},
    listing:{...binding, complete:true, nextPageToken:null, files:[]}};
}
function addExisting(input, remoteBytes=input.bytes) {
  const {request:r}=input, id='synthetic_file_001';
  input.listing.files=[{id,name:r.filename,parentId:r.folderId,trashed:false}];
  input.readback={...r, independent:true, fileId:id, parentId:r.folderId, name:r.filename,
    trashed:false, bytes:Buffer.from(remoteBytes)};
  return input;
}
function expectDecision(input, disposition, reason) {
  const actual=evaluateInteractiveSingleCreateCandidate(input);
  assert.deepEqual(actual,{disposition,reason,syntheticOnly:true,activation:false,
    authorized:false,effect:'NONE',driveUpload:'NOT_PROVEN',deviceSync:'NOT_PROVEN'});
}
test('Option B 01: valid authorized synthetic single request only', () => {
  expectDecision(fixture(),'ALLOW','SYNTHETIC_PRECONDITIONS_MET');
  expectDecision({...fixture(),syntheticFixture:false},'HOLD','SYNTHETIC_FIXTURE_ONLY');
  const m=contract.delivery;
  assert.equal(m.activation,false); assert.equal(m.policyStatus,'CANDIDATE_NOT_ACTIVE');
  assert.equal(m.defaultMode,'AUTONOMOUS_LEASED_CREATE');
  assert.equal(m.modes.INTERACTIVE_SINGLE_CREATE.status,'HOLD_PENDING_SEPARATE_ACTIVATION');
  assert.equal(m.modes.INTERACTIVE_SINGLE_CREATE.syntheticOnly,true);
  assert.equal(m.modes.INTERACTIVE_SINGLE_CREATE.maxArtifacts,1);
  assert.deepEqual(m.modes.INTERACTIVE_SINGLE_CREATE.binding,['requestId','project','scope','operation','mode','connectorIdentity','folderId','filename','sha256']);
});
test('Option B 02: missing, misbound or revoked owner authorization denies', () => {
  for (const patch of [{explicitOwnerRequest:false},{ownerIdentityVerified:false},{scopeVerified:false},
    {revoked:true},{current:false},{requestId:'other_request_001'},{connectorIdentity:'other_connector_001'},
    {sha256:'0'.repeat(64)}]) {
    const f=fixture(); Object.assign(f.ownerAuthorization,patch);
    expectDecision(f,'DENY','OWNER_AUTHORIZATION_NOT_PROVEN');
  }
  const f=fixture(); delete f.ownerAuthorization;
  expectDecision(f,'DENY','OWNER_AUTHORIZATION_NOT_PROVEN');
  for(const key of ['privacyReview','rightsReview','sensitivity']) {
    const f=fixture(); f.request[key]='UNKNOWN'; expectDecision(f,'DENY','PRIVACY_OR_RIGHTS_NOT_PROVEN');
  }
});
test('Option B 03: wrong target, project, scope or missing existing connector permission', () => {
  for (const patch of [{folderId:'other_folder_001'},{folderPath:'wrong/shared'},{project:'OTHER'},{scope:'PROJECT'}]) {
    const f=fixture(); Object.assign(f.request,patch); expectDecision(f,'DENY','TARGET_SCOPE_MISMATCH');
  }
  for(const key of ['createPermission','existingAuthenticatedConnector','parentChainVerified','exactTargetVerified']) {
    const f=fixture(); f.connector[key]=false; expectDecision(f,'HOLD','CONNECTOR_OR_PARENT_NOT_PROVEN');
  }
});
test('Option B 04: malformed and traversal filenames deny', () => {
  for(const filename of ['../foo.sh','2026-02-30_TRUST_CHATGPT_OPTION_B_v1.sh','2026-12-27_TRUST_CHATGPT_OPTION_B_v0.sh']) {
    const f=fixture(); f.request.filename=filename; expectDecision(f,'DENY','INVALID_FILENAME');
  }
});
test('Option B 05: altered bytes or invalid hash deny', () => {
  const f=fixture(); f.bytes=Buffer.from('different payload'); expectDecision(f,'DENY','PAYLOAD_HASH_MISMATCH');
  const g=fixture(); g.request.sha256='not-a-hash'; expectDecision(g,'DENY','PAYLOAD_HASH_MISMATCH');
});
test('Option B 06: incomplete pagination or inconsistent listing holds', () => {
  for(const patch of [{complete:false},{nextPageToken:'next_page_001'},{folderId:'other_folder_001'}]) {
    const f=fixture(); Object.assign(f.listing,patch); expectDecision(f,'HOLD','LISTING_INCOMPLETE');
  }
  const f=addExisting(fixture()); f.listing.files.push({...f.listing.files[0],id:'synthetic_file_002'});
  expectDecision(f,'HOLD','LISTING_INCONSISTENT');
});
test('Option B 07: competing writer or ineffective exclusion holds even with complete listing', () => {
  for(const patch of [{competingWriters:1},{effectiveExclusionVerified:false},{allWritersCovered:false},
    {throughReadback:false},{existingMechanism:false},{requestId:'other_request_001'}]) {
    const f=fixture(); Object.assign(f.exclusion,patch); expectDecision(f,'HOLD','WRITER_EXCLUSION_NOT_PROVEN');
  }
  const f=fixture(); delete f.exclusion; expectDecision(f,'HOLD','WRITER_EXCLUSION_NOT_PROVEN');
});
test('Option B 08: same-name changed bytes or case collision denies', () => {
  expectDecision(addExisting(fixture(),Buffer.from('conflict')),'DENY','SAME_NAME_DIFFERENT_BYTES');
  const f=addExisting(fixture()); f.listing.files[0].name=f.request.filename.toLowerCase();
  expectDecision(f,'DENY','CASE_COLLISION');
});
test('Option B 09: exact independently read-back existing bytes skip', () => {
  expectDecision(addExisting(fixture()),'SKIP','IDENTICAL_BYTES_INDEPENDENTLY_READ_BACK');
  const f=addExisting(fixture()); f.priorEffect='CREATE_REPORTED'; f.reportedFileId=f.readback.fileId;
  expectDecision(f,'SKIP','IDENTICAL_BYTES_INDEPENDENTLY_READ_BACK');
});
test('Option B 10: unknown write result stays hold and never authorizes a retry', () => {
  for(const priorEffect of ['UNKNOWN',undefined,'TIMEOUT']) {
    const f=fixture(); f.priorEffect=priorEffect; expectDecision(f,'HOLD','UPLOAD_EFFECT_UNRESOLVED');
    expectDecision(addExisting(f),'HOLD','UPLOAD_EFFECT_UNRESOLVED');
  }
});
test('Option B 11: missing, misbound or non-independent readback holds', () => {
  for(const patch of [{independent:false},{fileId:'other_file_001'},{parentId:'other_folder_001'}, {bytes:undefined}]) {
    const f=addExisting(fixture()); Object.assign(f.readback,patch); expectDecision(f,'HOLD','INDEPENDENT_READBACK_REQUIRED');
  }
  const f=fixture(); f.priorEffect='CREATE_REPORTED'; expectDecision(f,'HOLD','INDEPENDENT_READBACK_REQUIRED');
  const g=addExisting(fixture()); g.priorEffect='CREATE_REPORTED'; g.reportedFileId='other_file_001';
  expectDecision(g,'HOLD','REPORTED_FILE_ID_MISMATCH');
  const h=addExisting(fixture(),Buffer.from('conflict')); h.priorEffect='CREATE_REPORTED'; h.reportedFileId=h.readback.fileId;
  expectDecision(h,'HOLD','POST_CREATE_CONTENT_MISMATCH');
});
test('Option B 12: background, batch, or autonomous fallback denies; original intent remains mandatory', () => {
  for(const patch of [{execution:'BACKGROUND'},{artifactCount:2},{operation:'OVERWRITE'},
    {mode:'AUTONOMOUS_LEASED_CREATE'},{mode:'UNRECOGNIZED'}]) {
    const f=fixture(); Object.assign(f.request,patch); expectDecision(f,'DENY','INTERACTIVE_SINGLE_CREATE_ONLY');
  }
  const d=contract.delivery;
  assert.deepEqual(d.createIntent,{requiredBeforeNewUpload:true,leaseScope:'GLOBAL_EXCLUSIVE_CREATE',
    binding:['folderId','filename','sha256'],missingMethod:'HOLD',failedPersistence:'HOLD',
    ambiguousUpload:'HOLD_RETAIN_LEASE_NO_BLIND_RETRY',verifiedExistingBytes:'SKIP_WITHOUT_NEW_INTENT'});
  assert.deepEqual(d.modes.AUTONOMOUS_LEASED_CREATE,{requireExistingGlobalLease:true,
    requirePersistentCreateIntent:true,fallbackToInteractive:false});
  const root=readFileSync(new URL('../../AGENTS.md',import.meta.url),'utf8');
  assert.match(root,/DRIVE_UPLOAD` HOLD und alle übrigen HOLDs bleiben erhalten/);
  assert.match(root,/Bis dahin gilt Punkt 7 uneingeschränkt/);
});

// User-facing wrapper syntax only; body semantics/authorization remain separate.
test('ACOPY direct, diagnostics and canonical heredoc', () => {
  for (const input of ["acopy git --version","acopy python3 -B /verified/script.py","acopy --probe","acopy --config","acopy sh -c 'printf ok'","acopy sh -s <<'ACODE'\nset -u\nprintf ok\nACODE","acopy sh -s <<'ACODE'\nprintf a | grep a\nACODE\n"]) {
    assert.equal(checkAcopyInvocation(input).status,'SYNTAX_PASS',input);
    assert.equal(checkAcopyInvocation(input).execution,'NOT_PROVEN');
  }
});
test('ACOPY malformed, argumentless, piped and ambiguous wrapper forms denied', () => {
  for (const input of ["acopy","acopy ","git --version | acopy","acopy git --version | acopy","acopy --unknown","acopy --probe extra","acopy git --version; echo fail","acopy git $(echo fail)","acopy sh -s <<'ACODE'\nprint","acopy sh -s <<'ACODE'\nACODE","acopy sh -s <<'ACODE'\nfoo\nACODE\nother","acopy sh -s <<'ACODE'\nACODE\nfoo\nACODE","acopy echo \"unterminated","acopy echo x\x1b","acopy echo a\nacopy echo b","acopy sh -s <<'ACODE'\necho a | acopy\nACODE"]) assert.equal(checkAcopyInvocation(input).status,'BLOCKED',input);
});

test('ACOPY CLI checks stdin but never executes or echoes supplied text', () => {
  const file = fileURLToPath(new URL('./acode-shared-delivery.mjs', import.meta.url));
  const result = spawnSync(process.execPath,[file,'--check-invocation'],{input:'acopy echo synthetic_marker',encoding:'utf8'});
  assert.equal(result.status,0);
  assert.match(result.stdout,/ACOPY_SYNTAX=SYNTAX_PASS/);
  assert.match(result.stdout,/EXECUTION=NOT_PROVEN/);
  assert.doesNotMatch(result.stdout,/synthetic_marker/);
  for (const input of ['echo a | acopy','x'.repeat(65537)]) {
    const blocked=spawnSync(process.execPath,[file,'--check-invocation'],{input,encoding:'utf8'});
    assert.equal(blocked.status,2);
    assert.match(blocked.stdout,/ACOPY_SYNTAX=BLOCKED/);
  }
});
