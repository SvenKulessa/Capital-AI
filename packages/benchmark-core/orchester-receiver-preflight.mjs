// Private, side-effect-free P0 receiver preflight for future trusted MCP2
// composition. The broker must pass its exact HTTP body, verified OAuth
// admission and independently authorized provider/host capabilities. Never
// expose this function as an MCP tool or derive capabilities from _meta.
import {createHash} from 'node:crypto';
import {resolveHostRoleBinding} from '../../shared/cai-act-role-binding.mjs';
import {readRegistryTargetPins} from './orchester-role-recovery.mjs';

const repository = 'SvenKulessa/Capital-AI';
const contextId = 'CAI-ORCH-20261213-7F42A1';
const hex = (v,n=64) => typeof v === 'string' && v.length === n &&
  /^[a-f0-9]+$/.test(v) && !/^0+$/.test(v);
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const exact = (v,keys) => record(v) && Object.keys(v).length === keys.length &&
  keys.every(k=>Object.hasOwn(v,k));
const check = ok => {if (!ok) throw new Error('RECEIVER_PREFLIGHT_DENIED');};
const deny = () => Object.freeze({status:'NOT_PROVEN',targetChatBinding:'NOT_PROVEN',
  receiverAdmission:'NOT_PROVEN',authorityGranted:false,transportAllowed:false});

// No provider writes, callback challenge, task tools or subscription actions.
// registryBinding must be the current owner-authorized canonical storage
// identity, version and byte digest from the existing CAS/provider path.
// readRegistry and readTrustedState must enforce actual read permissions and
// freshness. A claimed version, repeated bytes or a signature alone cannot
// establish provider atomicity, target association or TrustedHostBinding.
// readTrustedState/proveRole are trusted server-only host capabilities, not
// client callbacks. They must honor cancellation and enforce key custody.
export async function preflightMcp2HostReceiver({
  sourceSha,tenantSha256,requestBytes,admission,registryBinding,
  readRegistry,readTrustedState,proveRole
} = {}) {
  let timer;
  const controller = new AbortController();
  try {
    check(hex(sourceSha,40) && hex(tenantSha256) &&
      requestBytes instanceof Uint8Array && requestBytes.byteLength > 0 &&
      requestBytes.byteLength <= 32768 &&
      admission?.authenticated === true && admission.authorityGranted === false &&
      admission.transportAllowed === false &&
      typeof readRegistry === 'function' && typeof readTrustedState === 'function' &&
      typeof proveRole === 'function');
    const oauth = structuredClone(admission.verifiedIdentity);
    check(hex(oauth?.sha256) && Number.isSafeInteger(oauth.expiresAtMs) &&
      oauth.expiresAtMs > Date.now());
    const binding = structuredClone(registryBinding);
    check(exact(binding,['storageId','version','sha256']) &&
      typeof binding.storageId === 'string' && binding.storageId.length > 0 &&
      binding.storageId.length <= 512 && Number.isSafeInteger(binding.version) &&
      binding.version >= 1 && hex(binding.sha256));
    const bytes = Buffer.from(requestBytes);
    const request = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    // Full MCP header/schema checks remain the existing broker's job. This
    // helper is restricted to the receiver lane; never accept task operations.
    check(request?.jsonrpc === '2.0' && ['events/list','events/subscribe',
      'events/unsubscribe'].includes(request.method) && record(request.params));
    const method = request.method;
    const params = request.params;
    if (method === 'events/list') {
      check(Object.keys(params).every(k=>['_meta','cursor'].includes(k)) && params.cursor == null);
    } else {
      check(Object.keys(params).every(k=>['_meta','name','arguments','delivery','cursor',
        ...(method === 'events/subscribe' ? ['ttlMs'] : [])].includes(k)) &&
        exact(params.arguments,['repository']) && params.arguments.repository === repository &&
        params.cursor == null && ['cai.task','cai.result'].includes(params.name));
    }
    const requestSha256 = createHash('sha256').update(bytes).digest('hex');
    const deadline = Math.min(Date.now()+30000,oauth.expiresAtMs);
    const stillCurrent = () => check(!controller.signal.aborted && Date.now() < deadline);
    // One bounded request; no timer-based retry or background work.
    const expiry = new Promise((_,reject)=>{
      timer = setTimeout(()=>{controller.abort();reject(new Error('RECEIVER_PREFLIGHT_DENIED'));},
        Math.max(0,deadline-Date.now()));
    });
    let reads = 0;
    const work = resolveHostRoleBinding({
      sourceSha,tenantSha256,requestSha256,
      readTrustedState:async()=>{
        stillCurrent();
        const state = structuredClone(await readTrustedState(controller.signal));
        stillCurrent();
        check(state?.oauth?.connectionSha256 === oauth.sha256 &&
          Number.isSafeInteger(state.oauth.expiresAtMs));
        // A refresh may not extend the OAuth admission of this HTTP request.
        state.oauth.expiresAtMs = Math.min(state.oauth.expiresAtMs,oauth.expiresAtMs,deadline);
        const snapshot = await readRegistry(binding.storageId,controller.signal);
        stillCurrent();
        check(snapshot?.storageId === binding.storageId && snapshot.version === binding.version &&
          snapshot.bytes instanceof Uint8Array);
        const projection = readRegistryTargetPins(snapshot.bytes);
        check(projection.contextId === contextId && projection.registrySha256 === binding.sha256 &&
          record(state.manifest?.roles));
        // Match every supplied host pin to the canonical target generation.
        // P0 also requires both A/B receiver entries to be unsubscribed.
        for (const [role,pin] of Object.entries(state.manifest.roles)) {
          const selected = Object.hasOwn(projection.pins,role) && projection.pins[role];
          check(selected && pin?.generation === selected.generation &&
            pin.targetSha256 === selected.targetSha256);
        }
        check(projection.pins.A?.initialEnrollmentOnly && projection.pins.B?.initialEnrollmentOnly);
        reads++;
        return state;
      },
      proveRole:async challenge=>{
        stillCurrent();
        const proof = await proveRole(challenge,controller.signal);
        stillCurrent();
        return proof;
      }
    });
    const proof = await Promise.race([work,expiry]);
    stillCurrent();
    check(reads === 2 && proof.status === 'HOST_ROLE_PROOF_VERIFIED' &&
      proof.sourceSha === sourceSha && ['A','B'].includes(proof.role));
    if (method !== 'events/list')
      check(params.name === (proof.role === 'A' ? 'cai.result' : 'cai.task'));
    return Object.freeze({status:'HOST_RECEIVER_PREFLIGHT_MATCH',role:proof.role,
      generation:proof.generation,sourceSha,method,targetChatBinding:'NOT_PROVEN',
      receiverAdmission:'NOT_PROVEN',authorityGranted:false,transportAllowed:false});
  } catch { return deny(); }
  finally {clearTimeout(timer);controller.abort();}
}
