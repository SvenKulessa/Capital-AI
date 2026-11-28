// #Agentrunner | GRONKO | offline policy reference, NOT a public endpoint.
// All session/submission/evidence arguments MUST be loaded from trusted server state;
// never deserialize client claims into evidence. Adapter must bind real SHA-256 of
// stored prompt/GIF, scanner and decoder results, moderator identity, and consume
// admissions atomically. No auth, scanning, persistence or consent verification here.
export function evaluateAdmission({session, submission, evidence, nowMs}={}) {
  const deny = reason => ({allowed:false,reason});
  if (!Number.isSafeInteger(nowMs) || !session || session.role !== 'guest' ||
      typeof session.id !== 'string' || !/^[a-f0-9]{64}$/.test(session.id) ||
      !Number.isSafeInteger(session.expiresAt) || session.expiresAt <= nowMs ||
      session.revoked !== false) return deny('SESSION_INVALID');
  if (!submission || submission.sessionId !== session.id ||
      typeof submission.prompt !== 'string' || !submission.prompt.trim() ||
      submission.prompt.length > 2000 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(submission.prompt) ||
      !/^[a-f0-9]{64}$/.test(submission.gifSha256 || '') ||
      !/^[a-f0-9]{64}$/.test(submission.promptSha256 || '') ||
      submission.rightsConfirmed !== true) return deny('SUBMISSION_INVALID');
  if (!evidence || evidence.sessionId !== session.id ||
      evidence.gifSha256 !== submission.gifSha256 ||
      evidence.promptSha256 !== submission.promptSha256 ||
      evidence.scan !== 'CLEAN' || evidence.decode !== 'BOUNDED_REENCODED_GIF' ||
      evidence.promptDigestVerified !== true || evidence.moderation !== 'APPROVED' ||
      evidence.moderatorRole !== 'moderator' ||
      !Number.isSafeInteger(evidence.reviewedAt) || evidence.reviewedAt > nowMs ||
      nowMs-evidence.reviewedAt > 3600000) return deny('EVIDENCE_REQUIRED');
  return {allowed:true,role:'rider',streamEligible:false};
}

// Only trusted server-side moderation, rights and consent state is accepted.
export function streamProjection({approved, publicConsent, mediaRights, pseudonym, kind}={}) {
  if (approved !== true || publicConsent !== true || mediaRights !== true ||
      kind !== 'score' || typeof pseudonym !== 'string' ||
      !/^Rider-[a-f0-9]{12}$/.test(pseudonym)) return null;
  return {kind:'score',pseudonym};
}
