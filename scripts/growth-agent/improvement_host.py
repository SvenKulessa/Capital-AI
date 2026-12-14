"""Opt-in composition for the existing trusted execute_durable host.
No scheduler, signer, credential discovery or second graph. Caller serializes the
owner-private ledger using its existing lock and provides trusted callbacks.
"""
import json
from copy import deepcopy

from improvement import next_pending, DIGEST, SHA, valid
from improvement_auth import ImprovementVerifier, pending_batch_digest
from improvement_candidate import build_candidate
from improvement_transfer import transfer_candidate
from improvement_quant import quant_scope, make_quant_observer


def prepare_pending(repo, db, *, scope, cycle_id, proposal_source):
    """Materialize one candidate per pending batch and persist only its identity.

    Replays reuse the exact plan, never the latest proposal. A stale base or
    missing local object is subsequently rejected by the transfer adapter.
    Caller owns the existing ledger lock; no untrusted task supplies callbacks.
    """
    if db.in_transaction or next_pending(db, scope) != cycle_id:
        raise ValueError('pending cycle or ledger transaction invalid')
    digest = pending_batch_digest(db, scope=scope, cycle_id=cycle_id)
    with db:
        db.execute('''CREATE TABLE IF NOT EXISTS improvement_candidate_plans_v1 (
            scope TEXT NOT NULL, cycle_id TEXT NOT NULL, plan TEXT NOT NULL,
            PRIMARY KEY(scope,cycle_id))''')
    row = db.execute('SELECT plan FROM improvement_candidate_plans_v1 WHERE scope=? AND cycle_id=?', (scope,cycle_id)).fetchone()
    if row is not None:
        result = json.loads(row[0])
    else:
        proposal = proposal_source(cycle_id, digest)
        if proposal is None:
            return None
        if type(proposal) is not dict or set(proposal) != {'cycle_day','base_sha','replacements'}:
            raise ValueError('trusted proposal contract invalid')
        result = build_candidate(repo, db, scope=scope, cycle_id=cycle_id, **proposal)
        if pending_batch_digest(db, scope=scope, cycle_id=cycle_id) != digest:
            raise ValueError('batch changed during candidate creation')
        with db:
            db.execute('INSERT INTO improvement_candidate_plans_v1 VALUES(?,?,?)', (scope,cycle_id,json.dumps(result,sort_keys=True,separators=(',',':'))))
    if (type(result) is not dict or set(result) != {'status','base','candidate','cycle_id','batch_digest','cycle_day','paths','authority_granted'}
            or result['status'] != 'CANDIDATE_PREPARED' or result['cycle_id'] != cycle_id
            or result['batch_digest'] != digest or result['authority_granted'] is not False
            or not valid(SHA,result['base']) or not valid(SHA,result['candidate'])
            or result['base'] == result['candidate'] or type(result['paths']) is not list):
        raise ValueError('persisted candidate identity invalid')
    return result


def bind_review(plan, envelope):
    """Review of another candidate cannot be delivered on this pending plan."""
    if type(envelope) is not dict or type(envelope.get('payload')) is not dict:
        raise ValueError('review envelope invalid')
    p = envelope['payload']
    expected = {'mode':'improve','base':plan['base'],'baseline_sha':plan['base'],
                'candidate':plan['candidate'],'cycle':plan['cycle_id'],
                'batch_digest':plan['batch_digest'],'cycle_day':plan['cycle_day']}
    if any(p.get(k) != v for k,v in expected.items()) or type(p.get('paths')) is not list or sorted(p['paths']) != sorted(plan['paths']):
        raise ValueError('review does not match stored candidate')
    # Signature, freshness, score, document hygiene and authority remain the
    # existing delivery verifier's responsibility, before resolving App access.
    return plan['cycle_day'], envelope


def make_host_observer(db, *, repo, owner_scope, receipt_reader, proposal_source,
                       review_source, api_factory, trust_key, quality_key, clock,
                       quant=False):
    """Compose existing components; inject this callback into execute_durable.

    Review source independently evaluates the persisted candidate plan and returns
    its dual-MAC envelope (or None). It must not mint a review from a task's text.
    Regression/revert review continues through the existing separate delivery path.
    """
    from improvement_delivery import make_observer
    if (not valid(DIGEST, owner_scope) or type(quant) is not bool
            or not all(callable(x) for x in (receipt_reader,proposal_source,review_source,api_factory,clock))):
        raise ValueError('trusted host configuration invalid')
    scope = quant_scope(owner_scope) if quant else owner_scope
    def review(cycle):
        plan = prepare_pending(repo, db, scope=scope, cycle_id=cycle, proposal_source=proposal_source)
        if plan is None:
            return None
        envelope = review_source(deepcopy(plan))
        return None if envelope is None else bind_review(plan,envelope)
    def transfer(api, plan):
        return transfer_candidate(repo,api,plan)
    kwargs = dict(review_source=review,api_factory=api_factory,trust_key=trust_key,
                  quality_key=quality_key,clock=clock,candidate_transfer=transfer)
    if quant:
        return make_quant_observer(db,owner_scope=owner_scope,receipt_reader=receipt_reader,**kwargs)
    verifier = ImprovementVerifier(scope=scope,receipt_reader=receipt_reader,
                                   trust_key=trust_key,quality_key=quality_key,clock=clock)
    return make_observer(db,scope=scope,completion_verifier=verifier,**kwargs)
