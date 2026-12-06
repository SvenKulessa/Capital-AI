"""Verification-only improvement receipts. Reuse trusted host TRUST/QUALITY keys.
No signing endpoint, network, secret storage, provider write or runtime authority.
"""
import hashlib
import hmac
import json
import time

from improvement import DIGEST, ID, SHA, valid
from improvement_handoff import normalize_benchmark, WEIGHTS, observe_terminal

SCHEMA = 'CAPITAL_AI_IMPROVEMENT_COMPLETION@1'
FIELDS = {'schema', 'scope', 'task_id', 'source_sha', 'terminal_status',
          'benchmark', 'cohort_digest', 'method_digest', 'issued_at', 'trust_mac', 'quality_mac'}


def canonical(value):
    data = json.dumps(value, sort_keys=True, separators=(',', ':'),
                      ensure_ascii=True, allow_nan=False).encode('ascii')
    if len(data) > 32768:
        raise ValueError('oversized receipt')
    return data


def verified_benchmark(report):
    return (normalize_benchmark(report) is not None
            and isinstance(report.get('taskClass'), str)
            and report['taskClass'] not in ('', 'UNCLASSIFIED'))


class ImprovementVerifier:
    """Independent role MACs, injected from the existing trusted host, not task input."""
    def __init__(self, *, scope, trust_key, quality_key, receipt_reader, clock=time.time):
        if (not valid(DIGEST, scope) or type(trust_key) is not bytes or type(quality_key) is not bytes
                or min(len(trust_key), len(quality_key)) < 32 or hmac.compare_digest(trust_key, quality_key)
                or not callable(receipt_reader) or not callable(clock)):
            raise ValueError('invalid trusted evaluator configuration')
        self.scope, self.keys, self.reader, self.clock = scope, (trust_key, quality_key), receipt_reader, clock

    def __call__(self, state):
        return self._verify(state)

    def verify_recorded(self, state, expected_receipt):
        """Re-authenticate an exact previously recorded receipt, not a new run."""
        if not valid(DIGEST, expected_receipt):
            return None
        return self._verify(state, recorded_receipt=expected_receipt)

    def _verify(self, state, *, recorded_receipt=None):
        try:
            if type(state) is not dict or not valid(ID, state.get('task_id')):
                return None
            status = state.get('status')
            if status not in ('VERIFIED', 'MERGED', 'TESTED'):
                return None
            source = state.get('merge_sha') if status != 'TESTED' else state['evidence']['head_sha']
            if not valid(SHA, source):
                return None
            proof = self.reader(state['task_id'])
            if (type(proof) is not dict or set(proof) != FIELDS or proof['schema'] != SCHEMA
                    or proof['scope'] != self.scope or proof['task_id'] != state['task_id']
                    or proof['source_sha'] != source or proof['terminal_status'] != status
                    or not valid(DIGEST, proof['cohort_digest']) or not valid(DIGEST, proof['method_digest'])
                    or type(proof['issued_at']) is not int or self.clock() < proof['issued_at']
                    or (recorded_receipt is None and self.clock()-proof['issued_at'] > 300)
                    or not verified_benchmark(proof['benchmark'])):
                return None
            payload = {k: v for k, v in proof.items() if k not in ('trust_mac', 'quality_mac')}
            message = canonical(payload)
            for role, key, field in zip((b'TRUST', b'QUALITY'), self.keys, ('trust_mac', 'quality_mac')):
                if not valid(DIGEST, proof[field]):
                    return None
                expected = hmac.new(key, role+b'\0'+message, hashlib.sha256).hexdigest()
                if not hmac.compare_digest(expected, proof[field]):
                    return None
            # Re-signing identical evidence does not create a conflicting replay.
            payload.pop('issued_at')
            digest = hashlib.sha256(canonical(payload)).hexdigest()
            if recorded_receipt is not None and not hmac.compare_digest(digest, recorded_receipt):
                return None
            return dict(scope=self.scope, task_id=state['task_id'], source_sha=source,
                        receipt=digest, evaluated=True)
        except Exception:
            return None


def pending_batch(db, *, scope, cycle_id):
    """Exact three stored receipt identities for a pending cycle. No raw benchmark data."""
    if not valid(DIGEST, scope) or not valid(DIGEST, cycle_id):
        raise ValueError('invalid cycle identity')
    row = db.execute("SELECT batch FROM improvement_batches_v1 WHERE scope=? AND cycle_id=? AND state='PENDING'", (scope, cycle_id)).fetchone()
    if row is None:
        return None
    batch = row[0]
    expected = hashlib.sha256(json.dumps([scope,batch], separators=(',', ':')).encode()).hexdigest()
    if type(batch) is not int or batch < 1 or expected != cycle_id:
        raise ValueError('invalid batch')
    rows = db.execute('SELECT seq,run_id,source_sha,receipt FROM improvement_runs_v1 WHERE scope=? AND seq BETWEEN ? AND ? ORDER BY seq', (scope,3*batch-2,3*batch)).fetchall()
    if ([r[0] for r in rows] != list(range(3*batch-2,3*batch+1))
            or not all(valid(ID,r[1]) and valid(SHA,r[2]) and valid(DIGEST,r[3]) for r in rows)
            or len({r[3] for r in rows}) != 3):
        raise ValueError('incomplete or duplicate batch receipt')
    # Private task IDs intentionally omitted; only scoped hash references.
    return {'schema':'CAPITAL_AI_IMPROVEMENT_BATCH@1','scope':scope,'cycle_id':cycle_id,
            'source_receipts':[{'source_sha':r[2],'receipt':r[3]} for r in rows],
            'authority_granted':False}


def pending_batch_digest(db, *, scope, cycle_id):
    """Stable digest of the exact pending three-run manifest, never raw report data."""
    manifest = pending_batch(db, scope=scope, cycle_id=cycle_id)
    if manifest is None:
        raise ValueError('pending batch not found')
    return hashlib.sha256(canonical(manifest)).hexdigest()


def authenticated_observer(*, db, verifier):
    """Inject into existing execute_durable; caller owns the private connection."""
    if not isinstance(verifier, ImprovementVerifier):
        raise ValueError('authenticated verifier required')
    def observe(state):
        return observe_terminal(state, scope=verifier.scope, db=db, verifier=verifier)
    return observe
