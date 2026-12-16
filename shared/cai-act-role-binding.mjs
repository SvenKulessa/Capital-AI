// CAPITAL-AI host role authentication, independent of the shared OAuth account.
// Only trusted server composition may provide the fresh state reader and signer
// transport. No request parameter, MCP metadata or chat URL is a grant.
// This module is deliberately not exposed as an MCP tool or transport executor.
import {createPublicKey, randomBytes, verify} from 'node:crypto';

const repository = 'SvenKulessa/Capital-AI';
const contextId = 'CAI-ORCH-20261213-7F42A1';
// Root AGENTS.md ORCHESTER routing, not a permission grant. D is TRUST
// PR Steward; Sunny has no primary development domain.
const routes = Object.freeze({
  A:['TRUST','ORCHESTRATOR',['TRUST'],'DIRECT_MERGE_CANDIDATE'],
  B:['PLATFORM','ROUTER',['PLATFORM'],'NO_MERGE_ROLE'],
  C:['PRODUCT','PRODUCT_AGENT',['PRODUCT','GROWTH'],'NO_MERGE_ROLE'],
  D:['TRUST','PR_STEWARD',['TRUST'],'DIRECT_AND_AUTO_MERGE_CANDIDATE'],
  E:['MARKET','EDDY',['MARKET'],'NO_MERGE_ROLE'],
  F:['GROWTH','GROWTH_AGENT',['GROWTH'],'NO_MERGE_ROLE'],
  Sunny:[null,'EXECUTIVE_WATCHDOG',['TRUST','PLATFORM','PRODUCT','GROWTH','MARKET'],'NO_MERGE_ROLE']
});
const roles = Object.freeze(Object.keys(routes));

// Domain projects are advisory work contexts, never identity or authority.
// Historical signed role routes below retain their exact protocol semantics.
const projectDomains = Object.freeze(['PLATFORM','TRUST','PRODUCT','MARKET','GROWTH']);
export function domainProjectRoute(domain) {
  if (typeof domain !== 'string' || !projectDomains.includes(domain)) return null;
  return Object.freeze({primaryDomain:domain, projectFolder:'CAPITAL-AI-'+domain,
    domainProfile:'CAPITAL-AI-'+domain+'/domain.prompt.json',
    skillRegistry:'.agents/skills/registry.json',
    engineeringSkill:domain.toLowerCase()+'-engineering',
    advisorySkill:domain.toLowerCase()+'-advisory',
    analyticsTarget:'ANALYTICS_HUB', mode:'ADVISORY_ONLY',
    identityStatus:'NOT_PROVEN', authorityGranted:false, permissionExpansion:false,
    transportAllowed:false, executionStarted:false});
}


// Canonical domain profile and skill registry references; never route via
// caller-supplied domain labels. This projection does not invoke a skill,
// authorize development/merge, select a target chat or dispatch a task.
export function orchesterRoleRoute(role) {
  if (typeof role !== 'string' || !Object.hasOwn(routes,role)) return null;
  const [primaryDomain,functionalRole,domains,mergePolicyHint] = routes[role];
  return Object.freeze({role,functionalRole,primaryDomain,
    mode:primaryDomain === null ? 'ADVISORY_ONLY' : 'SCOPED_DEVELOPMENT_CANDIDATE',
    domains:Object.freeze([...domains]),
    domainProfiles:Object.freeze(domains.map(d=>'CAPITAL-AI-'+d+'/domain.prompt.json')),
    skillRegistry:'.agents/skills/registry.json',
    engineeringSkill:primaryDomain === null ? null : primaryDomain.toLowerCase()+'-engineering',
    advisorySkills:Object.freeze(domains.map(d=>d.toLowerCase()+'-advisory')),
    mergePolicyHint,permissionExpansion:false,executionStarted:false});
}
// Topology planning only. A/B are the sole P0 pilot; every other directed
// pair awaits A/B acceptance, independent receiver enrollment and actual ACK.
// Neither endpoint is authenticated by this pure routing projection.
export function orchesterHandoffRoute(sender,recipient) {
  const from = orchesterRoleRoute(sender), to = orchesterRoleRoute(recipient);
  if (!from || !to || sender === recipient) return null;
  const pilot = ['A','B'].includes(sender) && ['A','B'].includes(recipient);
  return Object.freeze({sender,recipient,recipientRouting:to,
    stage:pilot?'P0_AB_PILOT':'AFTER_AB_ACCEPTANCE',
    authorityGranted:false,transportAllowed:false,ack:'NOT_PROVEN'});
}
const hex = (s,n=64) => typeof s === 'string' && s.length === n &&
  /^[a-f0-9]+$/.test(s) && !/^0+$/.test(s);
const exact = (v,keys) => v !== null && typeof v === 'object' &&
  !Array.isArray(v) && Object.keys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(v,k));
function requireThat(ok) { if (!ok) throw new Error('ROLE_BINDING_DENIED'); }
function publicKey(value) {
  requireThat(typeof value === 'string' && /^[A-Za-z0-9_-]{59}$/.test(value));
  const der = Buffer.from(value,'base64url');
  requireThat(der.length === 44 && der.toString('base64url') === value);
  const key = createPublicKey({key:der,format:'der',type:'spki'});
  requireThat(key.asymmetricKeyType === 'ed25519' &&
    key.export({format:'der',type:'spki'}).equals(der));
  return key;
}
const denied = () => Object.freeze({
  status:'NOT_PROVEN', targetChatBinding:'NOT_PROVEN',
  authorityGranted:false, transportAllowed:false
});

// The signer MUST select its own authorized role and current pin from
// independently authenticated host state, never from a model/tool argument.
// Exact, versioned byte encoding; no signature over caller-controlled JSON.
export function roleBindingSigningBytes(challenge, role, pin) {
  return Buffer.from(JSON.stringify([
    'CAI-ACT/HOST-ROLE-PROOF/v2', repository, contextId,
    challenge.sourceSha, challenge.tenantSha256, challenge.connectionSha256,
    challenge.requestSha256, challenge.nonce, challenge.expiresAtMs,
    role, pin.generation, pin.targetSha256, pin.conversationSha256,
    pin.publicKeySpki
  ]),'utf8');
}
function readSnapshot(state, scope) {
  const now = Date.now();
  requireThat(exact(state,['oauth','manifest']));
  const {oauth,manifest:m} = state;
  requireThat(exact(oauth,['connectionSha256','expiresAtMs']) &&
    hex(oauth.connectionSha256) && Number.isSafeInteger(oauth.expiresAtMs) &&
    oauth.expiresAtMs > now);
  requireThat(exact(m,['schema','repository','contextId','sourceSha','tenantSha256',
    'issuedAtMs','expiresAtMs','roles']) &&
    m.schema === 'CAI_ACT_HOST_ROLE_BINDINGS@2' && m.repository === repository &&
    m.contextId === contextId && m.sourceSha === scope.sourceSha &&
    m.tenantSha256 === scope.tenantSha256 &&
    Number.isSafeInteger(m.issuedAtMs) && Number.isSafeInteger(m.expiresAtMs) &&
    m.issuedAtMs <= now && m.expiresAtMs > now &&
    m.expiresAtMs - m.issuedAtMs <= 3600000 &&
    m.roles !== null && typeof m.roles === 'object' && !Array.isArray(m.roles));
  // A/B remain the required P0 baseline. Other roles can be pinned in
  // separately approved stages without a second transport or fake identity.
  const enrolled = roles.filter(role=>Object.hasOwn(m.roles,role));
  requireThat(exact(m.roles,enrolled) && enrolled.includes('A') && enrolled.includes('B'));
  const pins = {};
  for (const role of enrolled) {
    const p = m.roles[role];
    requireThat(exact(p,['connectionSha256','conversationSha256','targetSha256',
      'generation','publicKeySpki']) && hex(p.connectionSha256) &&
      hex(p.conversationSha256) && hex(p.targetSha256) &&
      Number.isSafeInteger(p.generation) && p.generation >= 1);
    publicKey(p.publicKeySpki);
    pins[role] = Object.freeze({connectionSha256:p.connectionSha256,
      conversationSha256:p.conversationSha256,targetSha256:p.targetSha256,
      generation:p.generation,publicKeySpki:p.publicKeySpki});
  }
  // Shared connection is allowed. All role-specific identity factors must differ.
  for (const field of ['conversationSha256','targetSha256','publicKeySpki'])
    requireThat(new Set(enrolled.map(role=>pins[role][field])).size === enrolled.length);
  return Object.freeze({connectionSha256:oauth.connectionSha256,
    oauthExpiresAtMs:oauth.expiresAtMs,issuedAtMs:m.issuedAtMs,
    expiresAtMs:m.expiresAtMs,pins:Object.freeze(pins)});
}

// One fresh server-generated challenge per invocation; never accept a nonce
// supplied by a request. The state reader must freshly verify OAuth consent,
// session and the owner-authorized canonical registry on BOTH reads. The
// independently trusted signer channel must be request-bound and time-bounded.
// No key generation, signing, persistence, subscription or side effect here.
export async function resolveHostRoleBinding({
  sourceSha,tenantSha256,requestSha256,readTrustedState,proveRole
} = {}) {
  try {
    requireThat(hex(sourceSha,40) && hex(tenantSha256) && hex(requestSha256) &&
      typeof readTrustedState === 'function' && typeof proveRole === 'function');
    const scope = Object.freeze({sourceSha,tenantSha256,requestSha256});
    const first = readSnapshot(await readTrustedState(),scope);
    requireThat(roles.some(r => first.pins[r]?.connectionSha256 === first.connectionSha256));
    const challenge = Object.freeze({...scope,connectionSha256:first.connectionSha256,
      nonce:randomBytes(32).toString('hex'),
      expiresAtMs:Math.min(Date.now()+30000,first.oauthExpiresAtMs,first.expiresAtMs)});
    requireThat(challenge.expiresAtMs > Date.now());
    const proof = await proveRole(challenge);
    requireThat(exact(proof,['role','signature']) && roles.includes(proof.role) && Object.hasOwn(first.pins,proof.role) &&
      typeof proof.signature === 'string' && /^[A-Za-z0-9_-]{86}$/.test(proof.signature));
    const role = proof.role, signature = Buffer.from(proof.signature,'base64url');
    requireThat(signature.length === 64 && signature.toString('base64url') === proof.signature);
    const pin = first.pins[role];
    requireThat(pin.connectionSha256 === first.connectionSha256 &&
      verify(null,roleBindingSigningBytes(challenge,role,pin),publicKey(pin.publicKeySpki),signature));
    // Re-read after proof: revocation, key rotation, generation and pin drift
    // invalidate this request. A fresh OAuth expiry may differ; it cannot extend
    // the original challenge. Never cache an accepted role across requests.
    const current = readSnapshot(await readTrustedState(),scope);
    requireThat(current.connectionSha256 === first.connectionSha256 &&
      current.issuedAtMs === first.issuedAtMs && current.expiresAtMs === first.expiresAtMs &&
      JSON.stringify(current.pins) === JSON.stringify(first.pins) &&
      Date.now() < Math.min(challenge.expiresAtMs,current.oauthExpiresAtMs,current.expiresAtMs));
    return Object.freeze({status:'HOST_ROLE_PROOF_VERIFIED',role,
      generation:pin.generation,sourceSha,routing:orchesterRoleRoute(role),
      // A host key authenticates a CAPITAL-AI role. It does NOT prove that
      // OpenAI authenticated the selected conversation or permit transport.
      targetChatBinding:'NOT_PROVEN',authorityGranted:false,transportAllowed:false});
  } catch { return denied(); }
}
