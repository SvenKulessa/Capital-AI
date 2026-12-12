// A2A workstream policy candidate, not an A2A implementation or authentication mechanism.
// Host must verify identity, issuer/audience, negotiated version, task and payload bytes,
// tenant membership, revocation and atomic persistent replay before any real dispatch.
// No raw prompts, credentials, network, scheduler, telemetry or merge authority.
export function evaluateWorkstreamHandoff(message, hostBinding, nowMs) {
  // Policy preview only. The caller must supply independently authenticated host data.
  // Never exposes an execution capability; no transport, store or authentication here.
  const deny = reason => Object.freeze({status:'DENIED',reason,authorityGranted:false,dispatchAllowed:false});
  const record = (v, keys) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
  const token = (v,n) => typeof v === 'string' && v.length === n && /^[0-9a-f]+$/.test(v) && !/^0+$/.test(v);
  const role = v => ['A','B','C','D'].includes(v);
  const fields = ['repository','from','to','senderSession','recipientSession','tenantDigest','taskId','traceId','payloadDigest','protocolVersion','operation'];
  if (!record(message,fields)) return deny('MESSAGE_SHAPE');
  if (!record(hostBinding,[...fields,'expiresAtMs','revoked','replayState','taskOwnerSession'])) return deny('HOST_BINDING_REQUIRED');
  if (message.repository !== 'SvenKulessa/Capital-AI' || !role(message.from) || !role(message.to) || message.from === message.to) return deny('ROUTE');
  if (!token(message.senderSession,32) || !token(message.recipientSession,32) || message.senderSession === message.recipientSession || !token(message.tenantDigest,64) || !token(message.taskId,32) || !token(message.traceId,32) || !token(message.payloadDigest,64)) return deny('IDENTITY_SHAPE');
  if (typeof message.protocolVersion !== 'string' || !/^[0-9]{1,3}\.[0-9]{1,3}(?:\.[0-9]{1,3})?$/.test(message.protocolVersion) || !['TASK_OFFER','EVIDENCE_READ','TASK_CANCEL'].includes(message.operation)) return deny('VERSION_OR_OPERATION');
  if (!fields.every(k => message[k] === hostBinding[k])) return deny('BINDING_MISMATCH');
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isSafeInteger(hostBinding.expiresAtMs) || hostBinding.expiresAtMs <= nowMs || hostBinding.expiresAtMs - nowMs > 300000 || hostBinding.revoked !== false) return deny('EXPIRED_OR_REVOKED');
  if (!token(hostBinding.taskOwnerSession,32) || (message.operation === 'TASK_CANCEL' && hostBinding.taskOwnerSession !== message.senderSession)) return deny('TASK_OWNERSHIP');
  if (hostBinding.replayState !== 'UNSEEN') return deny('REPLAY_OR_UNKNOWN');
  return Object.freeze({status:'POLICY_MATCH_ONLY',authorityGranted:false,dispatchAllowed:false,transportVerified:false,persistentReplayVerified:false});
}
