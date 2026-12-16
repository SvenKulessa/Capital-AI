// Inactive candidate. No runtime composition, credentials, public MCP, or telemetry.
// Trusted transaction authorizer and original evidence reader are REQUIRED.
// The authorizer MUST derive identity independently and hold the authoritative
// generation/revocation lock on this transaction until commit. No local grant.
import { createHash } from 'node:crypto';

const ingest = 'cai_act_ingest_receipt';
const metrics = 'cai_act_get_efficiency_metrics';
const advisory = 'cai_act_get_prompt_optimization';
const producers = ['A', 'B', 'C', 'D'];
const tools = [ingest, metrics, advisory];
const hex = (v, n) => typeof v === 'string' && v.length === n && /^[a-f0-9]+$/.test(v) && !/^0+$/.test(v);
const positive = v => Number.isSafeInteger(v) && v > 0;
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const exact = (v, keys) => plain(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const need = v => { if (!v) throw new Error('RECEIPT_STORAGE_DENIED'); };
const canonical = v => Array.isArray(v) ? v.map(canonical) : plain(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v;
const hash = v => createHash('sha256').update(v, 'utf8').digest('hex');

// Parameterized statements, fully qualified relations. No UPDATE/DELETE/UPSERT.
export const SQL = Object.freeze({
  clock: 'SELECT floor(extract(epoch FROM pg_catalog.clock_timestamp()) * 1000)::bigint AS now_ms',
  claim: `INSERT INTO private.cai_act_receipt_claims
    (tenant_sha256,request_id,request_sha256,operator_pin_sha256,source_sha,run_id,role,generation,tool,deadline_ms)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
    WHERE $10::bigint > floor(extract(epoch FROM pg_catalog.clock_timestamp()) * 1000)::bigint
    ON CONFLICT DO NOTHING RETURNING request_id`,
  claimRead: `SELECT request_id FROM private.cai_act_receipt_claims
    WHERE tenant_sha256=$1 AND request_id=$2 AND request_sha256=$3 AND operator_pin_sha256=$4
      AND source_sha=$5 AND run_id=$6 AND role=$7 AND generation=$8 AND tool=$9
      AND deadline_ms >= $10::bigint
      AND deadline_ms > floor(extract(epoch FROM pg_catalog.clock_timestamp()) * 1000)::bigint`,
  insert: `INSERT INTO private.cai_act_receipts
    (tenant_sha256,run_id,receipt_sha256,source_sha,head_sha,provenance_sha256,workstream,receipt_json)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING receipt_sha256`,
  read: `SELECT tenant_sha256,run_id,receipt_sha256,source_sha,head_sha,provenance_sha256,workstream,receipt_json
    FROM private.cai_act_receipts WHERE tenant_sha256=$1 AND run_id=$2`
});

// Compatible with an existing pg Pool-like object; no new dependency.
// Separate pool/credentials and least-privilege role grants are deployment prerequisites.
// No blind retry after a failed or uncertain COMMIT.
export function createPgTransactionRunner(pool) {
  need(typeof pool?.connect === 'function');
  return async work => {
    const client = await pool.connect();
    let began = false, committing = false, broken = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      began = true;
      await client.query("SET LOCAL lock_timeout = '1500ms'");
      await client.query("SET LOCAL statement_timeout = '5000ms'");
      const result = await work(client);
      committing = true;
      await client.query('COMMIT');
      return result;
    } catch (error) {
      if (committing) broken = true;
      if (began && !committing) {
        try { await client.query('ROLLBACK'); } catch { broken = true; }
      }
      // Do not surface provider details or credentials.
      throw new Error(committing ? 'RECEIPT_STORAGE_COMMIT_UNCERTAIN' : 'RECEIPT_STORAGE_DENIED');
    } finally { client.release(broken); }
  };
}

export function createReceiptStorageCandidate({
  enabled = false, tenantSha256, sourceSha, storageId,
  writeTransaction, readTransaction, authorizeInTransaction,
  verifyOriginalEvidence, validateReceipt, payloadDigest
} = {}) {
  const available = enabled === true && hex(tenantSha256, 64) && hex(sourceSha, 40) &&
    typeof storageId === 'string' && storageId.length > 0 && storageId.length <= 512 &&
    [writeTransaction, readTransaction, authorizeInTransaction, verifyOriginalEvidence, validateReceipt, payloadDigest].every(f => typeof f === 'function') &&
    writeTransaction !== readTransaction;
  if (!available) return Object.freeze({ enabled: false, claimRequest: async () => 'DENIED', authorize: async () => null });

  function receiptSnapshot(receipt, scope) {
    const snapshot = structuredClone(receipt);
    need(plain(snapshot) && snapshot.schema === 'CAI_ACT_RECEIPT@1-CANDIDATE' && snapshot.runId === scope.runId &&
      hex(snapshot.sourceSha, 40) && hex(snapshot.headSha, 40) && hex(snapshot.provenanceDigest, 64) &&
      producers.includes(snapshot.workstream));
    const json = JSON.stringify(canonical(snapshot));
    need(Buffer.byteLength(json, 'utf8') <= 8192);
    const digest = payloadDigest(snapshot);
    need(hex(digest, 64) && hash(json) === digest && validateReceipt(snapshot, scope)?.receiptDigest === digest);
    return { receipt: snapshot, json, digest };
  }
  function normalize(s) {
    need(s && s.repository === 'SvenKulessa/Capital-AI' && s.contextId === 'CAI-ORCH-20261213-7F42A1' &&
      s.tenantSha256 === tenantSha256 && s.sourceSha === sourceSha && s.storageId === storageId &&
      tools.includes(s.tool) && hex(s.runId, 32) && hex(s.requestId, 64) && hex(s.requestSha256, 64) &&
      hex(s.operatorPinSha256, 64) && positive(s.generation) && positive(s.deadlineMs) &&
      s.deadlineMs > Date.now() && s.deadlineMs <= Date.now() + 30000 &&
      (s.tool === ingest ? producers.includes(s.role) : [...producers, 'E'].includes(s.role)));
    const operation = s.operation;
    need(operation === 'CLAIM' || operation === 'RECEIPT_VERIFY' || operation === s.tool ||
      (s.tool === ingest && operation === 'RECEIPT_READBACK'));
    const normalized = {
      repository: s.repository, contextId: s.contextId, tenantSha256, sourceSha, storageId,
      tool: s.tool, operation, runId: s.runId, requestId: s.requestId, requestSha256: s.requestSha256,
      operatorPinSha256: s.operatorPinSha256, role: s.role, generation: s.generation, deadlineMs: s.deadlineMs
    };
    if (s.tool === ingest) {
      const snapshot = receiptSnapshot(s.receipt, normalized);
      need(snapshot.receipt.workstream === normalized.role);
      normalized.requestReceiptDigest = snapshot.digest;
    }
    return Object.freeze(normalized);
  }
  const claimParams = s => [s.tenantSha256, s.requestId, s.requestSha256, s.operatorPinSha256,
    s.sourceSha, s.runId, s.role, s.generation, s.tool, s.deadlineMs];
  async function fresh(tx, s) {
    need(Date.now() < s.deadlineMs);
    const rows = (await tx.query(SQL.clock)).rows;
    const now = Number(rows?.[0]?.now_ms);
    need(rows?.length === 1 && Number.isSafeInteger(now) && now >= 0 && now < s.deadlineMs && s.deadlineMs - now <= 30000);
  }
  async function checkAuthority(tx, s) {
    await fresh(tx, s);
    // True is meaningful ONLY with a trusted, lock-holding implementation.
    need(await authorizeInTransaction(tx, s) === true);
    await fresh(tx, s);
  }
  async function requireClaim(tx, s) {
    const result = await tx.query(SQL.claimRead, claimParams(s));
    need(result.rows?.length === 1 && result.rows[0].request_id === s.requestId);
  }
  async function transaction(runner, s, work, existingClaim = true) {
    return runner(async tx => {
      await checkAuthority(tx, s);
      if (existingClaim) await requireClaim(tx, s);
      const result = await work(tx);
      // Recheck immediately before the runner's COMMIT; the authoritative lock
      // must remain held through COMMIT. This alone cannot establish that lock.
      await checkAuthority(tx, s);
      return result;
    });
  }
  function checkedInput(receipt, s) {
    const out = receiptSnapshot(receipt, s);
    need(s.role === 'E' || out.receipt.workstream === s.role);
    if (s.tool === ingest) need(out.digest === s.requestReceiptDigest);
    return out;
  }
  async function verifyFromOriginal(snapshot, s) {
    const expected = { tenantSha256: s.tenantSha256, runId: s.runId,
      receiptDigest: snapshot.digest, sourceSha: snapshot.receipt.sourceSha,
      headSha: snapshot.receipt.headSha, provenanceDigest: snapshot.receipt.provenanceDigest };
    // The independently authorized callback MUST retrieve original evidence,
    // including economic basis. Shape/digest equality is NOT proof of provenance.
    const observed = await verifyOriginalEvidence(s, structuredClone(snapshot.receipt));
    need(exact(observed, Object.keys(expected)) && Object.keys(expected).every(k => observed[k] === expected[k]));
    return Object.freeze(expected);
  }
  async function readStored(tx, s) {
    const { rows } = await tx.query(SQL.read, [s.tenantSha256, s.runId]);
    need(rows?.length === 1);
    const row = rows[0];
    need(row.tenant_sha256 === s.tenantSha256 && row.run_id === s.runId && typeof row.receipt_json === 'string' && Buffer.byteLength(row.receipt_json, 'utf8') <= 8192);
    const parsed = checkedInput(JSON.parse(row.receipt_json), s);
    need(parsed.json === row.receipt_json && parsed.digest === row.receipt_sha256 &&
      parsed.receipt.sourceSha === row.source_sha && parsed.receipt.headSha === row.head_sha &&
      parsed.receipt.provenanceDigest === row.provenance_sha256 && parsed.receipt.workstream === row.workstream);
    return parsed;
  }
  async function claimRequest(scope) {
    const s = normalize(scope);
    need(s.operation === 'CLAIM');
    return transaction(writeTransaction, s, async tx => {
      const result = await tx.query(SQL.claim, claimParams(s));
      return result.rows?.length === 1 && result.rows[0].request_id === s.requestId ? 'CLAIMED' : 'DENIED';
    }, false);
  }
  async function authorize(scope) {
    let s;
    try { s = normalize(scope); need(s.operation !== 'CLAIM'); } catch { return null; }
    return async (actualScope, input) => {
      need(actualScope === scope && Date.now() < s.deadlineMs);
      if (s.operation === 'RECEIPT_VERIFY') {
        const snapshot = checkedInput(input, s);
        // Preflight on independent read path: do not ask external provider for
        // evidence on an unclaimed or currently unauthorized request.
        await transaction(readTransaction, s, async () => null);
        const binding = await verifyFromOriginal(snapshot, s);
        return transaction(readTransaction, s, async () => binding);
      }
      if (s.operation === ingest) {
        need(exact(input, ['receipt', 'receiptDigest']));
        const snapshot = checkedInput(input.receipt, s);
        need(snapshot.digest === input.receiptDigest);
        // Verify even if the internal caller skipped the earlier VERIFY step.
        await transaction(readTransaction, s, async () => null);
        await verifyFromOriginal(snapshot, s);
        return transaction(writeTransaction, s, async tx => {
          const r = snapshot.receipt;
          const result = await tx.query(SQL.insert, [s.tenantSha256, s.runId, snapshot.digest, r.sourceSha,
            r.headSha, r.provenanceDigest, r.workstream, snapshot.json]);
          // Both unique constraints participate; digest reuse on another run
          // or conflicting bytes on this run must fail, never overwrite.
          const stored = await readStored(tx, s);
          need(stored.digest === snapshot.digest && stored.json === snapshot.json &&
            (result.rows?.length === 0 || result.rows?.length === 1 && result.rows[0].receipt_sha256 === snapshot.digest));
          return Object.freeze({ status: result.rows.length === 1 ? 'INSERTED' : 'DUPLICATE',
            tenantSha256: s.tenantSha256, runId: s.runId, receiptDigest: snapshot.digest });
        });
      }
      need(input === undefined);
      // Independent transaction, authoritative database bytes, no cache or echo.
      return transaction(readTransaction, s, async tx => {
        const stored = await readStored(tx, s);
        return Object.freeze({ tenantSha256: s.tenantSha256, receipt: structuredClone(stored.receipt) });
      });
    };
  }
  return Object.freeze({ enabled: true, claimRequest, authorize });
}
