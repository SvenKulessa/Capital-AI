"""Quant research evidence adapter for the existing improvement host, not a scorer.
No market calls, trading, keys, second graph, or automatic production eligibility.
"""
import hashlib

from improvement import DIGEST, SHA, valid
from improvement_auth import ImprovementVerifier, canonical, verified_benchmark

TASK_CLASS = 'quant-research'
SCHEMA = 'CAPITAL_AI_QUANT_IMPROVEMENT_EVIDENCE@1'
SUITES = (
    'src/platform/FinanceScoringResearch/__tests__/financeValidatedHandoff.test.ts',
    'src/platform/FinanceScoringResearch/__tests__/financeResearchModelEvaluation.test.ts',
    'src/contracts/__tests__/solanaRiskResearch.test.ts',
    'src/contracts/__tests__/solanaOfflineReplay.test.ts',
)
METHOD = hashlib.sha256(canonical([SCHEMA, 'node --import tsx --test', list(SUITES)])).hexdigest()


def quant_scope(owner_scope):
    if not valid(DIGEST, owner_scope):
        raise ValueError('invalid owner scope')
    return hashlib.sha256(canonical([owner_scope, TASK_CLASS])).hexdigest()


def valid_quant_report(report, source_sha):
    """Signed caller evidence only; never equate a fixture with provider or trade rights."""
    if not valid(SHA, source_sha) or not verified_benchmark(report) or report['taskClass'] != TASK_CLASS:
        return False
    q = report.get('quantEvidence')
    if (type(q) is not dict or set(q) != {'schema', 'source_sha', 'method_digest', 'fixture_digest',
            'mode', 'suites', 'productionEligible', 'decisionEligible', 'scoreEligible', 'externalProviderRequests'}
            or q['schema'] != SCHEMA or q['source_sha'] != source_sha or q['method_digest'] != METHOD
            or not valid(DIGEST, q['fixture_digest']) or q['mode'] != 'OFFLINE_SYNTHETIC'
            or any(q[k] is not False for k in ('productionEligible', 'decisionEligible', 'scoreEligible', 'externalProviderRequests'))
            or type(q['suites']) is not dict or set(q['suites']) != set(SUITES)):
        return False
    for s in q['suites'].values():
        if (type(s) is not dict or set(s) != {'passed', 'failed', 'skipped', 'output_digest'}
                or any(type(s[k]) is not int for k in ('passed', 'failed', 'skipped'))
                or not 1 <= s['passed'] <= 10000 or s['failed'] != 0 or s['skipped'] != 0
                or not valid(DIGEST, s['output_digest'])):
            return False
    return True


def quant_verifier(*, owner_scope, receipt_reader, trust_key, quality_key, clock):
    """Reuse the existing independent HMAC verification, with a separate quant cohort."""
    def read(task_id):
        proof = receipt_reader(task_id)
        if (type(proof) is not dict or proof.get('method_digest') != METHOD
                or not valid_quant_report(proof.get('benchmark'), proof.get('source_sha'))):
            return None
        if proof['cohort_digest'] != proof['benchmark']['quantEvidence']['fixture_digest']:
            return None
        return proof
    return ImprovementVerifier(scope=quant_scope(owner_scope), receipt_reader=read,
                               trust_key=trust_key, quality_key=quality_key, clock=clock)


def comparable_quant_review(envelope):
    """Both signed benchmark reports must be source-bound and use the same fixtures."""
    if type(envelope) is not dict or type(envelope.get('payload')) is not dict:
        return False
    p = envelope['payload']
    before, after = p.get('baseline'), p.get('benchmark')
    if not valid_quant_report(before, p.get('baseline_sha')) or not valid_quant_report(after, p.get('candidate')):
        return False
    a, b = before['quantEvidence'], after['quantEvidence']
    return (a['fixture_digest'] == b['fixture_digest']
            and all(a['suites'][s]['passed'] == b['suites'][s]['passed'] for s in SUITES))


def make_quant_observer(db, *, owner_scope, receipt_reader, review_source, api_factory,
                        trust_key, quality_key, clock, candidate_transfer=None):
    """Use the same existing observer, delivery and checkpoint flow; no host activation."""
    from improvement_delivery import make_observer
    verifier = quant_verifier(owner_scope=owner_scope, receipt_reader=receipt_reader,
                              trust_key=trust_key, quality_key=quality_key, clock=clock)
    def review(cycle):
        result = review_source(cycle)
        if result is None:
            return None
        day, envelope = result
        if not comparable_quant_review(envelope):
            raise ValueError('quant evidence not comparable')
        return day, envelope
    return make_observer(db, scope=verifier.scope, completion_verifier=verifier,
                         review_source=review, api_factory=api_factory, trust_key=trust_key,
                         quality_key=quality_key, clock=clock, candidate_transfer=candidate_transfer)
