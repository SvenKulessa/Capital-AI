// Historical validation only. The public handoff and ACK paths are retired.
// Host must verify identity, issuer/audience, negotiated version, task and payload bytes,
// tenant membership, revocation and atomic persistent replay before any real dispatch.
// No raw prompts, credentials, network, scheduler, telemetry or merge authority.
const record = (v, keys) => v !== null && typeof v === 'object' &&
  Object.getPrototypeOf(v) === Object.prototype && Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => { const d = Object.getOwnPropertyDescriptor(v,k); return d && d.enumerable && Object.hasOwn(d,'value'); });
const token = (v,n) => typeof v === 'string' && v.length === n && /^[0-9a-f]+$/.test(v) && !/^0+$/.test(v);
const role = v => ['A','B','C','D'].includes(v);
const fields = ['repository','from','to','senderSession','recipientSession','tenantDigest','taskId','traceId','payloadDigest','protocolVersion','operation'];
const hostFields = [...fields,'expiresAtMs','revoked','replayState','taskOwnerSession'];

export function evaluateWorkstreamHandoff(message, hostBinding, nowMs) {
  const audit = evaluateHandoff(message,hostBinding,nowMs,'UNSEEN');
  if (audit.status === 'DENIED') return audit;
  return Object.freeze({...audit, status:'DENIED', reason:'A2A_RETIRED'});
}
function evaluateHandoff(message, hostBinding, nowMs, expectedReplayState) {
  // Policy preview only. The caller must supply independently authenticated host data.
  // Never exposes an execution capability; no transport, store or authentication here.
  const deny = reason => Object.freeze({status:'DENIED',reason,authorityGranted:false,dispatchAllowed:false});
  if (!record(message,fields)) return deny('MESSAGE_SHAPE');
  if (!record(hostBinding,hostFields)) return deny('HOST_BINDING_REQUIRED');
  // E is an evidence-only destination, never a task executor or general sender.
  const eddyEvidence = message.to === 'E' && message.operation === 'EVIDENCE_READ';
  if (message.repository !== 'SvenKulessa/Capital-AI' || !role(message.from) ||
      (!role(message.to) && !eddyEvidence) || message.from === message.to) return deny('ROUTE');
  if (!token(message.senderSession,32) || !token(message.recipientSession,32) || message.senderSession === message.recipientSession || !token(message.tenantDigest,64) || !token(message.taskId,32) || !token(message.traceId,32) || !token(message.payloadDigest,64)) return deny('IDENTITY_SHAPE');
  if (typeof message.protocolVersion !== 'string' || !/^[0-9]{1,3}\.[0-9]{1,3}(?:\.[0-9]{1,3})?$/.test(message.protocolVersion) || !['TASK_OFFER','EVIDENCE_READ','TASK_CANCEL'].includes(message.operation)) return deny('VERSION_OR_OPERATION');
  if (!fields.every(k => message[k] === hostBinding[k])) return deny('BINDING_MISMATCH');
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isSafeInteger(hostBinding.expiresAtMs) || hostBinding.expiresAtMs <= nowMs || hostBinding.expiresAtMs - nowMs > 300000 || hostBinding.revoked !== false) return deny('EXPIRED_OR_REVOKED');
  if (!token(hostBinding.taskOwnerSession,32) || (message.operation === 'TASK_CANCEL' && hostBinding.taskOwnerSession !== message.senderSession)) return deny('TASK_OWNERSHIP');
  if (hostBinding.replayState !== expectedReplayState) return deny('REPLAY_OR_UNKNOWN');
  return Object.freeze({status:'POLICY_MATCH_ONLY',authorityGranted:false,dispatchAllowed:false,transportVerified:false,persistentReplayVerified:false});
}

// Offline ACK correlation only. The existing authenticated host must independently
// verify both envelopes, issuer/audience, negotiated version, payload bytes and
// delivery/replay state. Caller-supplied records, including matching digests, do not
// prove authentication. No transport, durable state, ACK emission or authority.
export function evaluateEddyAcknowledgement(message, deliveryBinding, ack, ackBinding, nowMs) {
  const result = (status,reason) => Object.freeze({status,reason,authorityGranted:false,
    dispatchAllowed:false,transportVerified:false,persistentReplayVerified:false,ackVerified:false});
  const deny = reason => result('DENIED',reason);
  if (!record(message,fields) || message.to !== 'E' || message.operation !== 'EVIDENCE_READ')
    return deny('EDDY_EVIDENCE_ONLY');
  if (!record(deliveryBinding,[...hostFields,'contextId','messageId','deliveredAtMs']))
    return deny('DELIVERY_BINDING_REQUIRED');
  const {contextId,messageId,deliveredAtMs,...originalBinding} = deliveryBinding;
  const delivery = evaluateHandoff(message,originalBinding,nowMs,'DELIVERED');
  if (delivery.status !== 'POLICY_MATCH_ONLY') return deny(delivery.reason);
  const ackFields = [...fields,'contextId','messageId','ackId','issuedAtMs','channel'];
  if (!record(ack,ackFields) || !record(ackBinding,[...ackFields,'expiresAtMs','revoked','replayState']))
    return deny('ACK_BINDING_REQUIRED');
  if (ack.channel !== 'A2A' || ack.operation !== 'EVIDENCE_ACK') return deny('ACK_CHANNEL_OR_OPERATION');
  if (!token(contextId,32) || !token(messageId,32) || !token(ack.ackId,32) || ack.ackId === messageId)
    return deny('ACK_IDENTITY_SHAPE');
  const reverse = {...message,from:'E',to:message.from,senderSession:message.recipientSession,
    recipientSession:message.senderSession,operation:'EVIDENCE_ACK',contextId,messageId};
  if (!Object.keys(reverse).every(k => reverse[k] === ack[k]) ||
      !ackFields.every(k => ack[k] === ackBinding[k])) return deny('ACK_BINDING_MISMATCH');
  if (!Number.isSafeInteger(deliveredAtMs) || deliveredAtMs < 0 ||
      !Number.isSafeInteger(ack.issuedAtMs) || ack.issuedAtMs < deliveredAtMs || ack.issuedAtMs > nowMs ||
      !Number.isSafeInteger(ackBinding.expiresAtMs) || ackBinding.expiresAtMs <= nowMs ||
      ackBinding.expiresAtMs > originalBinding.expiresAtMs || ackBinding.revoked !== false)
    return deny('ACK_EXPIRED_OR_REVOKED');
  if (ackBinding.replayState !== 'UNSEEN') return deny('ACK_REPLAY_OR_UNKNOWN');
  return deny('A2A_RETIRED');
}
