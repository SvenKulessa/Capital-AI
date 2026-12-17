/** Cheap read-only guard for the two Nodemailer install scopes. No npm, SMTP or provider calls. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const PACKAGE = 'nodemailer';
const KEY = 'node_modules/' + PACKAGE;
const REVIEW_PATH = 'docs/licenses/nodemailer-license-review.json';
const NOTICE_PATH = 'docs/licenses/nodemailer-10.1.0-MIT-0.txt';
const scopes = [['root', ''], ['runtime', 'deploy/runtime/']];
const sha256 = value => createHash('sha256').update(value).digest('hex');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = label => { throw new Error('NODEMAILER_EVIDENCE: ' + label); };

export function verifyNodemailerEvidence(read, { installed = false } = {}) {
  const json = path => JSON.parse(read(path));
  const review = json(REVIEW_PATH);
  if (!record(review) || review.package !== PACKAGE || typeof review.version !== 'string'
      || !/^\d+\.\d+\.\d+$/.test(review.version) || review.declaredLicense !== 'MIT-0'
      || review.deployEligible !== false || review.licenseFile !== NOTICE_PATH)
    fail('invalid or authority-expanding review');
  const registry = 'https://registry.npmjs.org';
  if (review.registry !== registry || review.tarball !== registry + '/nodemailer/-/nodemailer-' + review.version + '.tgz'
      || typeof review.integrity !== 'string' || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(review.integrity)
      || typeof review.tarballSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(review.tarballSha256)
      || typeof review.licenseTextSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(review.licenseTextSha256))
    fail('missing exact registry or archive evidence');
  if (sha256(read(NOTICE_PATH)) !== review.licenseTextSha256) fail('retained license bytes changed');
  const evidence = [];
  for (const [label, prefix] of scopes) {
    const manifest = json(prefix + 'package.json');
    const lock = json(prefix + 'package-lock.json');
    const node = lock.packages?.[KEY];
    if (manifest.dependencies?.[PACKAGE] !== review.version || lock.packages?.['']?.dependencies?.[PACKAGE] !== review.version)
      fail(label + ': manifest and declared lock pin must match reviewed version');
    if (!node || node.version !== review.version || node.resolved !== review.tarball || node.integrity !== review.integrity
        || node.license !== review.declaredLicense || Object.keys(node.dependencies ?? {}).length)
      fail(label + ': locked artifact does not match exact review');
    if (installed) {
      const actual = json(prefix + KEY + '/package.json');
      if (actual.name !== PACKAGE || actual.version !== review.version || actual.license !== review.declaredLicense
          || Object.keys(actual.dependencies ?? {}).length
          || sha256(read(prefix + KEY + '/LICENSE')) !== review.licenseTextSha256)
        fail(label + ': installed package or notice does not match review');
    }
    evidence.push(label);
  }
  return { version: review.version, scopes: evidence, installed, deployEligible: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length === 1 && args[0] !== '--installed')) fail('unknown argument');
    const result = verifyNodemailerEvidence(path => readFileSync(new URL('../' + path, import.meta.url)), {
      installed: args[0] === '--installed',
    });
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(typeof error?.message === 'string' && error.message.startsWith('NODEMAILER_EVIDENCE: ')
      ? error.message : 'NODEMAILER_EVIDENCE: required file missing or invalid JSON');
    process.exitCode = 1;
  }
}
