import { createHash } from 'node:crypto';
import { stripVTControlCharacters } from 'node:util';
import { open, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const MAX_LOG_BYTES=1_000_000;
const RULES=Object.freeze([
{code:'SECURITY_FINDING',retryable:false,patterns:[/critical|high severity|vulnerabilit|secret detected|misconfiguration/i]},
{code:'GENERATED_DRIFT',retryable:false,patterns:[/git diff --exit-code|generated\/.+diff|working tree.*dirty/i]},
{code:'TEST_FAILURE',retryable:false,patterns:[/not ok|tests? failed|assertionerror|npm error.*test/i]},
{code:'BUILD_FAILURE',retryable:false,patterns:[/docker build.*failed|failed to solve|vite build.*failed|typescript.*error/i]},
{code:'RUNNER_TRANSIENT',retryable:true,patterns:[/runner.*lost|hosted runner.*error|internal server error|connection reset|tls handshake timeout|http 5\d\d/i]},
{code:'REGISTRY_TRANSIENT',retryable:true,patterns:[/toomanyrequests|rate limit|registry.*unavailable/i]},
{code:'TIMEOUT',retryable:true,patterns:[/timed out|timeout|job exceeded.*time/i]}]);
const REDACTIONS=[
[/(?:gh[opusr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})/g,'[REDACTED_GITHUB_TOKEN]'],
[/(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{12,}/g,'[REDACTED_PROVIDER_KEY]'],
[/whsec_[A-Za-z0-9_]{8,}/g,'[REDACTED_WEBHOOK_SECRET]'],
[/(authorization\s*:\s*bearer\s+)[^\s]+/gi,'$1[REDACTED]'],
[/([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY)[A-Z0-9_]*\s*[=:]\s*)[^\s]+/gi,'$1[REDACTED]']];
export function sanitizeGateLog(input){if(typeof input!=='string')throw Error('GATE_DIAGNOSIS_INPUT');let value=stripVTControlCharacters(input.replace(/(?:\x1b\]|\x9d)[^\x07\x1b\x9c]*(?:\x07|\x1b\\|\x9c|$)/g,'')).replace(/\r\n/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,'').replace(/\p{Default_Ignorable_Code_Point}/gu,'');for(const[p,r]of REDACTIONS)value=value.replace(p,r);return value.slice(-1000000);}
// A PR-controlled job log can suggest a diagnosis, never authorize a retry.
// Public evidence is a fixed projection; redaction is not a publication boundary.
export function diagnoseGateFailure({log,runId,attempt,headSha,jobId}) {
  if (!/^\d+$/.test(String(runId)) || !/^\d+$/.test(String(jobId)) ||
      !/^[a-f0-9]{40}$/.test(headSha) || !Number.isSafeInteger(attempt) || attempt < 1 ||
      typeof log !== 'string') throw Error('GATE_DIAGNOSIS_INPUT');
  const oversized = log.length > MAX_LOG_BYTES || Buffer.byteLength(log, 'utf8') > MAX_LOG_BYTES;
  const sanitized = oversized ? '' : sanitizeGateLog(log);
  const matched = oversized ? {code:'LOG_BUDGET_EXCEEDED',retryable:false} :
    RULES.find(rule => rule.patterns.some(pattern => pattern.test(sanitized))) ??
    {code:'UNKNOWN_REPRODUCTION_REQUIRED',retryable:false};
  const evidenceLines = [
    `Classification: ${matched.code}`,
    'Source: untrusted job log; diagnostic hint only.',
    'Retry authorization: none. Raw log omitted.',
  ];
  // Classification-level fingerprint, deliberately independent of attacker text.
  const fingerprint = createHash('sha256').update(JSON.stringify({version:2,classification:matched.code})).digest('hex');
  return {contract:'CAPITAL_AI_GATE_DIAGNOSIS@1',runId:String(runId),jobId:String(jobId),
    headSha,attempt,classification:matched.code,retryable:matched.retryable===true,
    autoRerunAllowed:false,repairAuthority:'NONE',securityGateBypassAllowed:false,fingerprint,evidenceLines};
}

// Read at most the configured budget plus one byte from the private log.
async function readBoundedLog(path) {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(MAX_LOG_BYTES + 1);
    let total = 0;
    while (total < buffer.length) {
      const {bytesRead} = await handle.read(buffer, total, buffer.length - total, total);
      if (!bytesRead) break;
      total += bytesRead;
    }
    return total > MAX_LOG_BYTES ? ' '.repeat(MAX_LOG_BYTES + 1) : buffer.subarray(0,total).toString('utf8');
  } finally { await handle.close(); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [inputPath,outputPath,runId='',attempt='1',headSha='',jobId=''] = process.argv.slice(2);
  if (!inputPath || !outputPath || !/^\d+$/.test(attempt)) throw Error('GATE_DIAGNOSIS_ARGS');
  const log = await readBoundedLog(inputPath);
  const report = diagnoseGateFailure({log,runId,attempt:Number(attempt),headSha,jobId});
  await writeFile(outputPath,JSON.stringify(report,null,2)+'\n',{mode:0o600});
  process.stdout.write(`${report.classification}\t${report.autoRerunAllowed}\t${report.fingerprint}\n`);
}
