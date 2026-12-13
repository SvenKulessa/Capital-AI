import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

const input = JSON.parse(readFileSync(new URL('../../docs/growth/orchester-research-candidates-v1.json', import.meta.url), 'utf8'));
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const keys = [
  'id', 'source_url', 'publication_id', 'publication_status', 'source_version',
  'owner', 'hypothesis', 'limitation', 'disposition', 'retraction_status',
  'license_status', 'source_sha256_if_bytes_verified', 'independent_reviewer', 'content_sha256',
];
const hosts = new Set(['arxiv.org','proceedings.neurips.cc','www.anthropic.com','aclanthology.org','www.w3.org','slsa.dev']);
const owners = new Set(['A','B','C','D','E']);
function valid(record) {
  if (!record || Object.keys(record).sort().join() !== [...keys].sort().join()) return false;
  const {content_sha256, ...payload} = record;
  const url = URL.parse(record.source_url);
  return Boolean(url && url.protocol === 'https:' && hosts.has(url.hostname) &&
    !url.username && !url.password && !url.port && !url.search && !url.hash &&
    owners.has(record.owner) &&
    record.disposition === 'CANDIDATE' && record.retraction_status === 'NOT_PROVEN' &&
    record.license_status === 'NO_EXTERNAL_ARTIFACT_REUSE' &&
    record.source_sha256_if_bytes_verified === null && record.independent_reviewer === null &&
    [record.id, record.source_version, record.publication_id, record.hypothesis, record.limitation].every(s => typeof s === 'string' && s.length > 0) &&
    ['arxiv_preprint','peer_reviewed_proceedings','provider_guidance','technical_recommendation','technical_specification'].includes(record.publication_status) &&
    (record.publication_status !== 'arxiv_preprint' || url.hostname === 'arxiv.org' && url.pathname.endsWith(record.source_version)) &&
    digest(payload) === content_sha256);
}
test('candidate register cannot activate runtime or confer authority', () => {
  assert.equal(input.type, 'NON_AUTHORIZING_CONTEXT');
  assert.match(input.source_sha, /^[0-9a-f]{40}$/);
  assert.deepEqual(input.runtime, {
    activation:false, permission_expansion:false, langgraph:false,
    new_scheduler:false, telemetry:false, storage_write:false
  });
  assert.equal(input.baseline.candidate_benefit, 'NOT_PROVEN');
});
test('all candidates have unique, digest-bound public source metadata', () => {
  assert.equal(input.candidates.length, 10);
  for (const candidate of input.candidates) assert.ok(valid(candidate), candidate.id);
  for (const field of ['id','source_url','publication_id']) {
    assert.equal(new Set(input.candidates.map(c => c[field])).size, input.candidates.length, field);
  }
});
test('rejects forged promotion, private fields, or mislabeled unpinned preprints', () => {
  const sample = input.candidates[0];
  const resign = patch => {
    const {content_sha256: ignored, ...rest} = {...sample,...patch};
    return {...rest, content_sha256:digest(rest)};
  };
  assert.equal(valid(resign({disposition:'VERIFIED'})), false);
  assert.equal(valid(resign({raw_chat:'fixture'})), false);
  assert.equal(valid(resign({source_url:'https://arxiv.org/abs/2411.04468'})), false);
  assert.equal(valid(resign({source_url:'https://arxiv.org.evil.invalid/abs/2411.04468v1'})), false);
  assert.equal(valid(resign({source_sha256_if_bytes_verified:'a'.repeat(64)})), false);
  assert.equal(valid({...sample,hypothesis:'changed after hashing'}), false);
});

test('research source pins preserve the catalogued arXiv revision and ACL DOI', () => {
  const survey = input.candidates.find(candidate => candidate.id === 'AGENT_WORKFLOW_ARCHITECTURE');
  assert.equal(survey.source_url, 'https://arxiv.org/abs/2612.03811v2');
  assert.equal(survey.source_version, 'v2');
  assert.equal(survey.publication_status, 'arxiv_preprint');
  const selfRouting = input.candidates.find(candidate => candidate.id === 'SELF_ROUTING_RAG');
  assert.equal(selfRouting.source_url, 'https://aclanthology.org/2026.findings-aacl.28/');
  assert.equal(selfRouting.publication_id, 'doi:10.18653/2026.findings-aacl.28');
});
