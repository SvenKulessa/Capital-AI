import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAdmission, streamProjection } from './agentrunner-white-gate.mjs';

const session = {id:'a'.repeat(64), role:'guest', expiresAt:2000, revoked:false};
const submission = {sessionId:session.id, prompt:'Original GIF prompt', gifSha256:'b'.repeat(64), promptSha256:'c'.repeat(64), rightsConfirmed:true};
const evidence = {sessionId:session.id, gifSha256:submission.gifSha256, promptSha256:submission.promptSha256, scan:'CLEAN', decode:'BOUNDED_REENCODED_GIF', promptDigestVerified:true, moderation:'APPROVED', moderatorRole:'moderator', reviewedAt:1000};
const input = {session, submission, evidence, nowMs:1001};
test('admission is bound to guest session and both moderated digests', () => {
  assert.deepEqual(evaluateAdmission(input), {allowed:true,role:'rider',streamEligible:false});
  for (const change of [
    {nowMs:2000}, {session:{...session,revoked:true}}, {session:{...session,role:'moderator'}},
    {submission:{...submission,prompt:' '}}, {submission:{...submission,rightsConfirmed:false}},
    {evidence:null}, {evidence:{...evidence,sessionId:'d'.repeat(64)}},
    {evidence:{...evidence,promptSha256:'d'.repeat(64)}}, {evidence:{...evidence,gifSha256:'d'.repeat(64)}},
    {evidence:{...evidence,scan:'UNKNOWN'}}, {evidence:{...evidence,decode:'UNKNOWN'}},
    {evidence:{...evidence,moderatorRole:'guest'}}, {evidence:{...evidence,reviewedAt:1002}},
    {evidence:{...evidence,promptDigestVerified:false}}, {evidence:{...evidence,moderation:'PENDING'}}
  ]) assert.equal(evaluateAdmission({...input,...change}).allowed,false);
});
test('stream projection is allowlisted and never includes chat or prompts', () => {
  const candidate={approved:true,publicConsent:true,mediaRights:true,pseudonym:'Rider-abcdef123456',kind:'score'};
  assert.deepEqual(streamProjection({...candidate,prompt:'private'}),{kind:'score',pseudonym:candidate.pseudonym});
  for (const change of [{approved:false},{publicConsent:false},{mediaRights:false},{kind:'chat'},{pseudonym:'real name'}])
    assert.equal(streamProjection({...candidate,...change}),null);
});
