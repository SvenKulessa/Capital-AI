import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertGhcrPublicationRights } from './assert-ghcr-publication-rights.mjs';

const REPO = 'SvenKulessa/Capital-AI';
const OWNER_ID = 84307769;
const SHA = /^[a-f0-9]{40}$/;
const PREFIX = 'capital-ai-ghcr-rights-';
const SCHEMA = 'CAPITAL_AI_GHCR_DETACHED_RIGHTS@1';
const SCOPE = 'GHCR_IMAGE_REDISTRIBUTION';
const MAX_PAYLOAD_BYTES = 16_384;
const MAX_API_BYTES = 65_536;
const RECEIPT_KEYS = [
  'applicationSourceSha', 'baseImage', 'deployEligible', 'legalApproval',
  'remainingGates', 'repository', 'schema', 'scope', 'status',
].sort().join(',');

export function readDetachedGhcrRights({ response, sourceSha, dockerfile, expectedTagOid }) {
  if (!SHA.test(sourceSha || '')) throw new Error('Invalid requested source SHA');
  const name = PREFIX + sourceSha;
  const repo = response?.data?.repository;
  const tag = repo?.ref?.target;
  const signature = tag?.signature;

  if (response?.errors || repo?.nameWithOwner !== REPO || repo?.owner?.databaseId !== OWNER_ID ||
      repo?.ref?.name !== name || tag?.__typename !== 'Tag' || !SHA.test(tag?.oid || '') ||
      tag?.name !== name || tag?.target?.__typename !== 'Commit' || tag.target.oid !== sourceSha ||
      (expectedTagOid !== undefined && tag.oid !== expectedTagOid)) {
    throw new Error('Detached rights tag is missing, mismatched, or changed');
  }
  if (signature?.isValid !== true || signature.state !== 'VALID' ||
      signature.wasSignedByGitHub !== false || signature.signer?.databaseId !== OWNER_ID) {
    throw new Error('Detached rights tag must have a verified repository owner signature');
  }
  const payload = signature.payload;
  if (typeof payload !== 'string' || Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES) {
    throw new Error('Missing or oversized signed rights payload');
  }

  // Read only the verified payload, not tag display text or externally supplied JSON.
  // The signed Git object header must identify this exact commit and tag.
  const header = `object ${sourceSha}\ntype commit\ntag ${name}\ntagger `;
  const boundary = payload.indexOf('\n\n');
  if (!payload.startsWith(header) || boundary <= header.length ||
      payload.slice(header.length, boundary).includes('\n')) {
    throw new Error('Signed rights payload does not bind the exact tag and commit');
  }
  let receipt;
  try {
    receipt = JSON.parse(payload.slice(boundary + 2));
  } catch {
    throw new Error('Signed rights receipt is not JSON');
  }
  if (!receipt || Array.isArray(receipt) || typeof receipt !== 'object' ||
      Object.keys(receipt).sort().join(',') !== RECEIPT_KEYS || receipt.schema !== SCHEMA ||
      receipt.scope !== SCOPE || receipt.repository !== REPO ||
      !receipt.legalApproval || Object.keys(receipt.legalApproval).join(',') !== 'reference') {
    throw new Error('Signed rights receipt has an invalid schema, repository, or scope');
  }

  // Keep the existing status, source SHA, pinned base image, open gates and legal
  // reference checks. Signature verification cannot grant rights by itself.
  assertGhcrPublicationRights({ license: receipt, sourceSha, dockerfile });
  return { tagOid: tag.oid, license: receipt };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [responsePath, dockerfilePath, sourceSha, expectedTagOid] = process.argv.slice(2);
  if (!responsePath || !dockerfilePath || !sourceSha) {
    throw new Error('Usage: ghcr-detached-rights.mjs <github-response.json> <Dockerfile> <source-sha> [expected-tag-oid]');
  }
  const bytes = readFileSync(responsePath);
  if (bytes.length > MAX_API_BYTES) throw new Error('Oversized rights API response');
  const result = readDetachedGhcrRights({
    response: JSON.parse(bytes.toString('utf8')),
    dockerfile: readFileSync(dockerfilePath, 'utf8'),
    sourceSha,
    expectedTagOid,
  });
  // Caller writes this to a private temporary file, not to logs or artifacts.
  process.stdout.write(JSON.stringify(result) + '\n');
}
