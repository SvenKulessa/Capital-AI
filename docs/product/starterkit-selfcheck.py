#!/usr/bin/env python3
"""Offline synthetic exercise only; never validates actual chat delivery or authority."""
import hashlib
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path


def digest(payload):
    return hashlib.sha256(payload.encode('utf-8')).hexdigest()


def run():
    with tempfile.TemporaryDirectory(prefix='cai-starterkit-') as tmp:
        root = Path(tmp)
        repo = root / 'repo'
        repo.mkdir()
        # Do not inherit Git configuration, repository paths, hooks or credentials.
        env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
        env.update(GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull,
                   GIT_CONFIG_SYSTEM=os.devnull, GIT_TERMINAL_PROMPT='0')
        def git(*args):
            return subprocess.run(['git', '-c', 'core.hooksPath=' + os.devnull, *args],
                                  cwd=repo, env=env, capture_output=True, text=True,
                                  timeout=15, check=True).stdout.strip()
        git('init', '--object-format=sha1', '--template=')
        git('-c', 'user.name=Example', '-c', 'user.email=example@example.invalid',
            'commit', '--allow-empty', '-m', 'Starterkit exercise')
        head = git('rev-parse', 'HEAD')
        payload = 'git:' + head
        original = dict(task_id='EX-001', context_id='EX-ORCHESTER', sender='A',
                        recipient='B', source_sha=head, scope='READ_ONLY', payload=payload,
                        payload_sha256=digest(payload), acceptance='Verify commit only',
                        receipt='MANUAL_HANDOFF_PREPARED')
        ledger_path = root / 'ledger.json'
        ledger = {}
        def evaluate(e):
            if set(e) != set(original) or any(not isinstance(v, str) for v in e.values()):
                return 'REJECT'
            if (e['context_id'] != 'EX-ORCHESTER' or e['sender'] != 'A' or
                e['recipient'] != 'B' or e['scope'] != 'READ_ONLY' or
                e['receipt'] != 'MANUAL_HANDOFF_PREPARED' or
                e['acceptance'] != 'Verify commit only' or
                not re.fullmatch(r'EX-[0-9]{3}', e['task_id']) or
                not re.fullmatch(r'[0-9a-f]{40}', e['source_sha']) or
                e['payload'] != 'git:' + e['source_sha'] or
                digest(e['payload']) != e['payload_sha256']):
                return 'REJECT'
            key = e['context_id'] + ':' + e['task_id']
            if key in ledger:
                return 'STATUS_ONLY' if ledger[key] == e else 'REJECT'
            try:
                if git('cat-file', '-t', e['source_sha']) != 'commit':
                    return 'REJECT'
            except subprocess.CalledProcessError:
                return 'REJECT'
            ledger[key] = dict(e)
            ledger_path.write_text(json.dumps(ledger), encoding='utf-8')
            return 'LOCAL_EXERCISE_ACCEPTED'
        results = []
        def check(name, actual, expected):
            results.append({'test': name, 'pass': actual == expected})
        def variant(**kwargs):
            return dict(original, **kwargs)
        check('fixed_digest', digest('git:d3c0e817073871afaca811d72695f47b6bf64f09'),
              'ae6d2458dbd78feaaac368e69b329da94398bc41ea4a7e498e20b05a16be44e9')
        check('positive', evaluate(original), 'LOCAL_EXERCISE_ACCEPTED')
        check('tamper', evaluate(variant(payload=payload+'x')), 'REJECT')
        unknown = '0'*40
        check('unknown_commit', evaluate(variant(task_id='EX-002', source_sha=unknown,
              payload='git:'+unknown, payload_sha256=digest('git:'+unknown))), 'REJECT')
        check('replay', evaluate(original), 'STATUS_ONLY')
        check('recipient', evaluate(variant(recipient='C')), 'REJECT')
        check('write', evaluate(variant(scope='WRITE')), 'REJECT')
        check('merge', evaluate(variant(scope='MERGE')), 'REJECT')
        check('sha_mismatch', evaluate(variant(source_sha=unknown)), 'REJECT')
        check('context', evaluate(variant(context_id='OTHER')), 'REJECT')
        check('metadata_conflict', evaluate(variant(acceptance='Execute work')), 'REJECT')
        ledger = json.loads(ledger_path.read_text(encoding='utf-8'))
        check('recovery', evaluate(original), 'STATUS_ONLY')
        check('unchanged_head', git('rev-parse', 'HEAD'), head)
        check('single_ledger_entry', len(ledger), 1)
        return results


if __name__ == '__main__':
    try:
        results = run()
        passed = sum(x['pass'] for x in results)
        print(json.dumps({'scope': 'LOCAL_SYNTHETIC_EXERCISE', 'passed': passed,
                          'total': len(results), 'tests': results,
                          'chat_delivery': 'NOT_PROVEN', 'buyer_chat_setup': 'NOT_PROVEN'}, indent=2))
        raise SystemExit(0 if passed == len(results) else 1)
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        print(json.dumps({'status': 'BLOCKED', 'error_type': type(exc).__name__}))
        raise SystemExit(2)
