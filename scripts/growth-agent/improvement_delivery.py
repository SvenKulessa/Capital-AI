"""Trusted-host improvement delivery; no credentials, scheduling or merges at import."""
import hashlib
import hmac
import json
import re
from datetime import datetime

REPO = 'SvenKulessa/Capital-AI'
SHA = re.compile(r'[a-f0-9]{40}\Z')
HEX = re.compile(r'[a-f0-9]{64}\Z')
PATH = re.compile(r'(?:scripts/growth-agent/|docs/architecture/|docs/growth/|\.ai/prompts/|\.agents/skills/|contracts/growth/)[a-zA-Z0-9_./@-]{1,160}\Z')


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True, allow_nan=False).encode()


def verify_review(envelope, *, trust_key, quality_key, scope, cycle, cycle_day, now, batch_digest):
    """Role-separated MACs from trusted caller, not from candidate or repository."""
    if (type(envelope) is not dict or set(envelope) != {'payload', 'trust_mac', 'quality_mac'}
            or type(trust_key) is not bytes or type(quality_key) is not bytes
            or min(len(trust_key), len(quality_key)) < 32 or hmac.compare_digest(trust_key, quality_key)):
        raise ValueError('review authority unavailable')
    p = envelope['payload']
    if (type(p) is not dict or set(p) != {'schema', 'repo', 'scope', 'cycle', 'base', 'candidate', 'baseline_sha', 'issued',
            'cycle_day', 'mode', 'rollback_authorized', 'public_source_only', 'baseline', 'benchmark', 'hygiene', 'hard_gates', 'paths', 'batch_digest'}
            or p['schema'] != 'CAPITAL_AI_IMPROVEMENT_REVIEW@1' or p['repo'] != REPO
            or p['scope'] != scope or p['cycle'] != cycle or p['cycle_day'] != cycle_day
            or not isinstance(batch_digest, str) or not HEX.fullmatch(batch_digest)
            or p['batch_digest'] != batch_digest
            or type(cycle_day) is not str or not re.fullmatch(r'[0-9]{8}', cycle_day) or not isinstance(scope, str) or not HEX.fullmatch(scope)
            or not isinstance(cycle, str) or not HEX.fullmatch(cycle) or type(p['issued']) is not int
            or not 0 <= now - p['issued'] <= 300 or p['mode'] not in ('improve', 'revert')
            or p['public_source_only'] is not True or type(p['rollback_authorized']) is not bool
            or any(not isinstance(p[k], str) or not SHA.fullmatch(p[k]) for k in ('base', 'candidate', 'baseline_sha'))
            or (p['mode'] == 'improve' and (p['base'] == p['candidate'] or p['baseline_sha'] != p['base']))
            or (p['mode'] == 'revert' and (p['rollback_authorized'] is not True or p['baseline_sha'] == p['candidate']))):
        raise ValueError('review binding invalid')
    datetime.strptime(cycle_day, '%Y%m%d')
    paths = p['paths']
    if (type(paths) is not list or not 2 <= len(paths) <= 16
            or any(type(x) is not str or not PATH.fullmatch(x) or any(t in ('', '.', '..') for t in x.split('/')) for x in paths)
            or len(set(paths)) != len(paths) or not any(x.startswith('docs/') for x in paths)
            or not any(not x.startswith('docs/') for x in paths)):
        raise ValueError('review paths invalid')
    data = canonical(p)
    if len(data) > 65536:
        raise ValueError('review too large')
    for role, key, field in ((b'TRUST', trust_key, 'trust_mac'), (b'QUALITY', quality_key, 'quality_mac')):
        mac = envelope[field]
        if not isinstance(mac, str) or not hmac.compare_digest(hmac.new(key, role + b'\0' + data, hashlib.sha256).hexdigest(), mac):
            raise ValueError('review signature invalid')
    return json.loads(data)


def evaluate(envelope, *, compare, **binding):
    """Use the existing benchmark/hygiene comparator; return no merge authority."""
    p = verify_review(envelope, **binding)
    from improvement_quant import TASK_CLASS, comparable_quant_review
    if any(type(report) is dict and (report.get('taskClass') == TASK_CLASS or 'quantEvidence' in report)
           for report in (p['baseline'], p['benchmark'])) and not comparable_quant_review(envelope):
        return {'action': 'HOLD', 'plan': None}
    result = compare(p['baseline'], p['benchmark'], hard_gates=p['hard_gates'],
                     comparison_verified=True, hygiene=p['hygiene'], already_merged=p['mode']=='revert',
                     rollback_authorized=p['rollback_authorized'])
    expected = 'REVERT_PR_REQUIRED' if p['mode']=='revert' else 'PROPOSE_PR'
    if result.get('action') != expected:
        return {'action': result.get('action', 'HOLD'), 'plan': None}
    return {'action': expected, 'plan': p}


def rollback_entries(before, bad, current, paths):
    """Exact file-level revert only: refuse changed files, additions/deletions or modes."""
    entries = []
    for path in paths:
        a, b, c = before.get(path), bad.get(path), current.get(path)
        if (any(type(x) is not dict or x.get('mode') != '100644' or x.get('type') != 'blob'
                or not isinstance(x.get('sha'), str) or not SHA.fullmatch(x['sha']) for x in (a,b,c))
                or a['sha'] == b['sha'] or b['sha'] != c['sha']):
            raise ValueError('rollback conflict or unsupported file')
        entries.append({'path':path, 'mode':'100644', 'type':'blob', 'sha':a['sha']})
    return entries


def _exact_diff(api, base, head, paths, *, statuses):
    diff = api('GET', '/compare/' + base + '...' + head)
    files = diff.get('files', [])
    if (diff.get('status') != 'ahead' or diff.get('ahead_by') != 1 or diff.get('behind_by') != 0
            or diff.get('total_commits') != 1 or len(files) != len(paths)
            or {f.get('filename') for f in files} != set(paths)
            or any(f.get('status') not in statuses for f in files)):
        raise ValueError('candidate diff outside reviewed scope')


def _commit(api, sha, parent=None):
    c = api('GET', '/git/commits/' + sha)
    if c.get('sha') != sha or (parent is not None and [x.get('sha') for x in c.get('parents', [])] != [parent]):
        raise ValueError('commit ancestry invalid')
    return c


def _entries(api, tree, paths, cache):
    result = {}
    for path in paths:
        cursor = tree
        parts = path.split('/')
        for i, part in enumerate(parts):
            if not isinstance(cursor, str) or not SHA.fullmatch(cursor):
                raise ValueError('invalid tree identity')
            if cursor not in cache:
                value = api('GET', '/git/trees/' + cursor)
                if value.get('sha') != cursor or value.get('truncated') is not False or type(value.get('tree')) is not list:
                    raise ValueError('incomplete tree')
                cache[cursor] = value['tree']
            found = [e for e in cache[cursor] if e.get('path') == part]
            if len(found) != 1:
                raise ValueError('path missing or ambiguous')
            entry = found[0]
            if i == len(parts)-1:
                result[path] = entry
            else:
                if entry.get('type') != 'tree' or entry.get('mode') != '040000':
                    raise ValueError('non-directory tree entry')
                cursor = entry.get('sha')
    return result


def _revert_candidate(api, p, existing_sha=None):
    # The reviewed bad commit must be a single-parent ancestor of the exact Main.
    bad = _commit(api, p['candidate'], p['baseline_sha'])
    _exact_diff(api, p['baseline_sha'], p['candidate'], p['paths'], statuses=('modified',))
    if p['base'] != p['candidate']:
        ancestor = api('GET', '/compare/' + p['candidate'] + '...' + p['base'])
        if ancestor.get('status') != 'ahead' or ancestor.get('behind_by') != 0:
            raise ValueError('bad commit is not a main ancestor')
    old, main = _commit(api, p['baseline_sha']), _commit(api, p['base'])
    cache = {}
    tree = main['tree']['sha']
    entries = rollback_entries(_entries(api, old['tree']['sha'], p['paths'], cache),
                               _entries(api, bad['tree']['sha'], p['paths'], cache),
                               _entries(api, tree, p['paths'], cache), p['paths'])
    if existing_sha is None:
        result = api('POST', '/git/trees', {'base_tree':tree, 'tree':entries})
        if not isinstance(result.get('sha'), str) or not SHA.fullmatch(result['sha']):
            raise ValueError('revert tree missing')
        c = api('POST', '/git/commits', {'message':'[CAPITAL-AI-PLATFORM] Revert improvement ' + p['cycle'],
                                        'tree':result['sha'], 'parents':[p['base']]})
        existing_sha = c.get('sha')
    if not isinstance(existing_sha, str) or not SHA.fullmatch(existing_sha):
        raise ValueError('revert commit missing')
    c = _commit(api, existing_sha, p['base'])
    _exact_diff(api, p['base'], existing_sha, p['paths'], statuses=('modified',))
    restored = _entries(api, c['tree']['sha'], p['paths'], cache)
    if any(restored[e['path']].get('sha') != e['sha'] or restored[e['path']].get('mode') != e['mode'] for e in entries):
        raise ValueError('revert tree readback mismatch')
    return existing_sha


def handoff(envelope, *, api, compare, candidate_transfer=None, **binding):
    """GET-first draft handoff; existing checkpoint lock serializes trusted callers."""
    result = evaluate(envelope, compare=compare, **binding)
    p = result['plan']
    if p is None:
        return {'status': result['action'], 'pr': None}
    def current_main():
        return api('GET', '/git/ref/heads/main')['object']['sha']
    branch = 'capital-ai-platform/improvement-' + p['mode'] + '-' + p['cycle'] + '-' + p['cycle_day']
    title = '[CAPITAL-AI-PLATFORM] Improvement ' + p['mode'] + ' ' + p['cycle'][:24]
    query = '/pulls?state=all&head=SvenKulessa:' + branch + '&per_page=100'
    existing = api('GET', query)
    if type(existing) is not list or len(existing) > 1:
        raise ValueError('ambiguous PR identity')
    ref = None if existing else api('GET', '/git/ref/heads/' + branch, missing_ok=True)
    observed = existing[0].get('head', {}).get('sha') if existing else ((ref or {}).get('object') or {}).get('sha')
    if (existing or ref is not None) and (not isinstance(observed, str) or not SHA.fullmatch(observed)):
        raise ValueError('existing branch identity missing')
    if not existing and current_main() != p['base']:
        raise ValueError('stale main')
    if p['mode'] == 'improve':
        target = p['candidate']
        if not existing and ref is None and candidate_transfer is not None:
            if api('GET', '/git/commits/' + target, missing_ok=True) is None:
                if candidate_transfer(api, p) != target:
                    raise ValueError('candidate transfer did not preserve reviewed SHA')
        _commit(api, target, p['base'])
        _exact_diff(api, p['base'], target, p['paths'], statuses=('modified', 'added'))
    else:
        target = _revert_candidate(api, p, observed)
    if observed is not None and observed != target:
        raise ValueError('existing PR or branch identity conflict')
    if existing:
        pr = existing[0]
        if pr.get('base', {}).get('ref') != 'main':
            raise ValueError('existing PR base conflict')
        return {'status':'PR_EXISTS', 'pr':pr['number']}
    if current_main() != p['base']:
        raise ValueError('main drift')
    if ref is None:
        api('POST', '/git/refs', {'ref':'refs/heads/' + branch, 'sha':target})
    ref = api('GET', '/git/ref/heads/' + branch)
    if ref.get('object', {}).get('sha') != target or current_main() != p['base']:
        raise ValueError('branch or main drift')
    pr = api('POST', '/pulls', {'title':title, 'head':branch, 'base':'main', 'draft':True,
                              'body':'Reviewed improvement candidate; no automatic merge. Cycle: ' + p['cycle']})
    number = pr.get('number')
    if type(number) is not int or number <= 0:
        raise ValueError('PR readback missing')
    readback = api('GET', '/pulls/' + str(number))
    if (readback.get('head', {}).get('sha') != target or readback.get('base', {}).get('ref') != 'main'
            or readback.get('draft') is not True):
        raise ValueError('PR readback mismatch')
    return {'status':'DRAFT_PR_CREATED', 'pr':number}


def milestone_for_pr(api, *, cycle, number):
    """Existing scoped App permissions suffice. Never reopen/overwrite another milestone."""
    if not isinstance(cycle, str) or not HEX.fullmatch(cycle) or type(number) is not int or number < 1:
        raise ValueError('invalid milestone identity')
    title = 'CAPITAL-AI Improvement ' + cycle
    matches = []
    for page in range(1, 21):
        rows = api('GET', f'/milestones?state=all&per_page=100&page={page}')
        if type(rows) is not list or len(rows) > 100:
            raise ValueError('invalid milestone page')
        matches.extend(row for row in rows if row.get('title') == title)
        if len(rows) < 100:
            break
    else:
        raise ValueError('incomplete milestone listing')
    if len(matches) > 1:
        raise ValueError('duplicate milestone')
    issue = api('GET', '/issues/' + str(number))
    if issue.get('number') != number or 'pull_request' not in issue:
        raise ValueError('not the expected pull request')
    current = issue.get('milestone')
    if current is not None and current.get('title') != title:
        raise ValueError('different milestone assigned')
    if current is None and issue.get('state') != 'open':
        raise ValueError('closed PR not modified')
    if not matches:
        if current is not None:
            raise ValueError('milestone listing inconsistent')
        item = api('POST', '/milestones', {'title':title, 'description':'Reviewed improvement cycle; no release authorization.'})
    else:
        item = matches[0]
    mid = item.get('number')
    if type(mid) is not int or mid < 1:
        raise ValueError('milestone identity missing')
    readback = api('GET', '/milestones/' + str(mid))
    if readback.get('title') != title or readback.get('number') != mid:
        raise ValueError('milestone readback mismatch')
    if current is None:
        if issue.get('state') != 'open' or readback.get('state') != 'open':
            raise ValueError('closed PR or milestone not modified')
        latest = api('GET', '/issues/' + str(number))
        if latest.get('state') != 'open' or latest.get('milestone') is not None:
            raise ValueError('PR changed before milestone attachment')
        api('PATCH', '/issues/' + str(number), {'milestone':mid})
    elif current.get('number') != mid:
        raise ValueError('milestone identity conflict')
    final = api('GET', '/issues/' + str(number))
    if (final.get('milestone') or {}).get('number') != mid:
        raise ValueError('milestone attachment not proven')
    return mid


class GitHubApp:
    """Fixed-origin App-token transport. No token minting, merge, delete or ref update."""
    def __init__(self, token):
        from urllib.request import build_opener, HTTPRedirectHandler
        class NoRedirect(HTTPRedirectHandler):
            def redirect_request(self, *args, **kwargs):
                return None
        if type(token) is not str or not token or len(token) > 2048:
            raise ValueError('installation token unavailable')
        self._token = token
        self._opener = build_opener(NoRedirect)
        installation = self._request('GET', '/installation/repositories?per_page=100', None, False)
        if installation.get('total_count') != 1 or [x.get('full_name') for x in installation.get('repositories', [])] != [REPO]:
            raise ValueError('installation token not scoped to repository')

    def _request(self, method, path, body, missing_ok):
        from urllib.request import Request
        from urllib.error import HTTPError, URLError
        request = Request('https://api.github.com' + path, method=method,
                          data=canonical(body) if body is not None else None,
                          headers={'Authorization':'Bearer ' + self._token, 'Accept':'application/vnd.github+json',
                                   'Content-Type':'application/json', 'X-GitHub-Api-Version':'2022-11-28'})
        try:
            with self._opener.open(request, timeout=10) as response:
                raw = response.read(2_000_001)
        except HTTPError as exc:
            if exc.code == 404 and missing_ok and method == 'GET':
                return None
            raise ValueError('GitHub API status ' + str(exc.code)) from None
        except (URLError, TimeoutError, OSError):
            raise ValueError('GitHub transport unavailable') from None
        if len(raw) > 2_000_000:
            raise ValueError('GitHub response exceeds bound')
        return json.loads(raw)

    def __call__(self, method, path, body=None, missing_ok=False):
        read = r'/(?:git/ref/heads/(?:main|capital-ai-platform/improvement-(?:improve|revert)-[a-f0-9]{64}-[0-9]{8})|git/(?:commits|trees|blobs)/[a-f0-9]{40}|compare/[a-f0-9]{40}\.\.\.[a-f0-9]{40}|pulls\?state=all&head=SvenKulessa:capital-ai-platform/improvement-(?:improve|revert)-[a-f0-9]{64}-[0-9]{8}&per_page=100|(?:pulls|issues|milestones)/[1-9][0-9]*|milestones\?state=all&per_page=100&page=(?:[1-9]|1[0-9]|20))'
        allowed = (method == 'GET' and body is None and re.fullmatch(read, path)
                   or method == 'POST' and path in ('/git/refs','/git/trees','/git/commits','/git/blobs','/pulls','/milestones')
                   or method == 'PATCH' and re.fullmatch(r'/issues/[1-9][0-9]*', path))
        if not allowed:
            raise ValueError('endpoint not allowed')
        if method == 'POST' and path == '/git/trees':
            if (type(body) is not dict or set(body) != {'base_tree','tree'} or not SHA.fullmatch(body['base_tree'])
                    or type(body['tree']) is not list or not 2 <= len(body['tree']) <= 16
                    or any(type(e) is not dict or set(e) != {'path','mode','type','sha'} or not PATH.fullmatch(e['path'])
                           or any(x in ('', '.', '..') for x in e['path'].split('/')) or e['mode'] != '100644'
                           or e['type'] != 'blob' or not SHA.fullmatch(e['sha']) for e in body['tree'])):
                raise ValueError('tree mutation scope invalid')
        if method == 'POST' and path == '/git/blobs':
            import base64
            if (type(body) is not dict or set(body) != {'content','encoding'} or body['encoding'] != 'base64'
                    or type(body['content']) is not str or len(body['content']) > 174764):
                raise ValueError('blob mutation scope invalid')
            data = base64.b64decode(body['content'], validate=True)
            if not 1 <= len(data) <= 131072 or b'\0' in data:
                raise ValueError('blob mutation size or encoding invalid')
            data.decode('utf-8','strict')
        if method == 'POST' and path == '/git/commits':
            if (type(body) is not dict or not isinstance(body.get('tree'), str) or not SHA.fullmatch(body['tree'])
                    or type(body.get('parents')) is not list or len(body['parents']) != 1
                    or not isinstance(body['parents'][0], str) or not SHA.fullmatch(body['parents'][0])
                    or not isinstance(body.get('message'), str)):
                raise ValueError('commit mutation scope invalid')
            revert = (set(body) == {'message','tree','parents'}
                      and re.fullmatch(r'\[CAPITAL-AI-PLATFORM\] Revert improvement [a-f0-9]{64}', body['message']))
            improve = (set(body) == {'message','tree','parents','author','committer'}
                       and re.fullmatch(r'\[CAPITAL-AI-PLATFORM\] Improvement candidate [a-f0-9]{64} batch [a-f0-9]{64}', body['message'])
                       and type(body['author']) is dict and body['author'] == body['committer']
                       and set(body['author']) == {'name','email','date'}
                       and body['author']['name'] == 'Capital-AI Improvement'
                       and body['author']['email'] == 'improvement@capital-ai.invalid'
                       and isinstance(body['author']['date'], str)
                       and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T00:00:00Z', body['author']['date']))
            if not (revert or improve):
                raise ValueError('commit mutation scope invalid')
        if method == 'POST' and path == '/git/refs' and (type(body) is not dict or set(body) != {'ref','sha'}
                or not re.fullmatch(r'refs/heads/capital-ai-platform/improvement-(?:improve|revert)-[a-f0-9]{64}-[0-9]{8}', body['ref'])
                or not SHA.fullmatch(body['sha'])):
            raise ValueError('ref scope invalid')
        if method == 'POST' and path == '/pulls' and (type(body) is not dict or body.get('base') != 'main'
                or body.get('draft') is not True or not re.fullmatch(r'capital-ai-platform/improvement-(?:improve|revert)-[a-f0-9]{64}-[0-9]{8}', body.get('head',''))):
            raise ValueError('draft PR scope invalid')
        if method == 'POST' and path == '/milestones' and (type(body) is not dict or set(body) != {'title','description'}
                or not re.fullmatch(r'CAPITAL-AI Improvement [a-f0-9]{64}', body.get('title',''))):
            raise ValueError('milestone scope invalid')
        if method == 'PATCH' and (type(body) is not dict or set(body) != {'milestone'} or type(body['milestone']) is not int or body['milestone'] < 1):
            raise ValueError('issue mutation scope invalid')
        return self._request(method, '/repos/' + REPO + path, body, missing_ok)


def deliver_pending(db, envelope, *, api, trust_key, quality_key, scope, cycle_day, now, candidate_transfer=None):
    """Existing private ledger + comparator + App handoff; acknowledge only after readback."""
    from improvement import next_pending, acknowledge
    from improvement_handoff import compare_reports
    from improvement_auth import pending_batch_digest
    cycle = next_pending(db, scope)
    if cycle is None:
        return {'status':'NO_PENDING_CYCLE', 'pr':None}
    digest = pending_batch_digest(db, scope=scope, cycle_id=cycle)
    result = handoff(envelope, api=api, compare=compare_reports, trust_key=trust_key,
                     quality_key=quality_key, scope=scope, cycle=cycle, cycle_day=cycle_day, now=now,
                     batch_digest=digest, candidate_transfer=candidate_transfer)
    if result['status'] in ('DRAFT_PR_CREATED', 'PR_EXISTS'):
        mid = milestone_for_pr(api, cycle=cycle, number=result['pr'])
        if not acknowledge(db, scope, cycle, readback_verified=True):
            raise ValueError('cycle acknowledgement conflict')
        result['milestone'] = mid
    return result


def make_observer(db, *, scope, completion_verifier, review_source, api_factory, trust_key, quality_key, clock, candidate_transfer=None):
    """Existing execute_durable callback; trusted host supplies private serialized ledger.

    review_source returns (cycle_day, signed review) for an already generated and
    independently evaluated candidate, or None. No candidate is fabricated.
    App credentials are resolved only when a reviewed cycle is actually due.
    """
    from improvement_handoff import observe_terminal, compare_reports
    from improvement_auth import pending_batch_digest
    def observer(state):
        event = observe_terminal(state, scope=scope, db=db, verifier=completion_verifier)
        if event['status'] != 'IMPROVEMENT_DUE':
            return event
        reviewed = review_source(event['cycle_id'])
        if reviewed is None:
            return event
        day, envelope = reviewed
        # Verify before resolving credentials; invalid reviews cannot trigger egress.
        digest = pending_batch_digest(db, scope=scope, cycle_id=event['cycle_id'])
        decision = evaluate(envelope, compare=compare_reports, trust_key=trust_key,
                            quality_key=quality_key, scope=scope, cycle=event['cycle_id'],
                            cycle_day=day, now=int(clock()), batch_digest=digest)
        if decision['plan'] is None:
            return event
        result = deliver_pending(db, envelope, api=api_factory(), trust_key=trust_key,
                                 quality_key=quality_key, scope=scope, cycle_day=day, now=int(clock()),
                                 candidate_transfer=candidate_transfer)
        if result['status'] in ('DRAFT_PR_CREATED', 'PR_EXISTS'):
            return {'status':'RECORDED', 'cycle_id':None}
        return event
    return observer
