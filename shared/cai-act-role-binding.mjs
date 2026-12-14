// CAPITAL-AI host role authentication, independent of the shared OAuth account.
// Only trusted server composition may provide the fresh state reader and signer
// transport. No request parameter, MCP metadata or chat URL is a grant.
// This module is deliberately not exposed as an MCP tool or transport executor.
import {createPublicKey, randomBytes, verify} from 'node:crypto';

const repository = 'SvenKulessa/Capital-AI';
const contextId = 'CAI-ORCH-20261213-7F42A1';
const roles = ['A','B'];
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
    'CAI-ACT/HOST-ROLE-PROOF/v1', repository, contextId,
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
    m.schema === 'CAI_ACT_HOST_ROLE_BINDINGS@1' && m.repository === repository &&
    m.contextId === contextId && m.sourceSha === scope.sourceSha &&
    m.tenantSha256 === scope.tenantSha256 &&
    Number.isSafeInteger(m.issuedAtMs) && Number.isSafeInteger(m.expiresAtMs) &&
    m.issuedAtMs <= now && m.expiresAtMs > now &&
    m.expiresAtMs - m.issuedAtMs <= 3600000 && exact(m.roles,roles));
  const pins = {};
  for (const role of roles) {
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
    requireThat(pins.A[field] !== pins.B[field]);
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
    requireThat(roles.some(r => first.pins[r].connectionSha256 === first.connectionSha256));
    const challenge = Object.freeze({...scope,connectionSha256:first.connectionSha256,
      nonce:randomBytes(32).toString('hex'),
      expiresAtMs:Math.min(Date.now()+30000,first.oauthExpiresAtMs,first.expiresAtMs)});
    requireThat(challenge.expiresAtMs > Date.now());
    const proof = await proveRole(challenge);
    requireThat(exact(proof,['role','signature']) && roles.includes(proof.role) &&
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
      generation:pin.generation,sourceSha,
      // A host key authenticates a CAPITAL-AI role. It does NOT prove that
      // OpenAI authenticated the selected conversation or permit transport.
      targetChatBinding:'NOT_PROVEN',authorityGranted:false,transportAllowed:false});
  } catch { return denied(); }
}
