"""Owner-local candidate materialization; no network, checkout, refs or merge.

Only trusted host-proposed source replacements are accepted. Generated Git
objects are not reviewed or authorized to publish. Existing delivery checks
must independently authenticate the candidate and its exact pending batch.
"""
import os
import re
import shutil
import subprocess
import tempfile
import time
from datetime import datetime
from pathlib import Path

from improvement import next_pending
from improvement_auth import pending_batch_digest

SHA = re.compile(r'[a-f0-9]{40}\Z')
PATH = re.compile(r'(?:scripts/growth-agent/|docs/architecture/|docs/growth/|\.ai/prompts/|\.agents/skills/|contracts/growth/)[a-zA-Z0-9_./@-]{1,160}\Z')


def build_candidate(repo, db, *, scope, cycle_id, cycle_day, base_sha, replacements):
    """Produce one deterministic local commit from exact existing regular-file blobs.

    No code execution or benchmark is performed here. The private host must
    evaluate the resulting commit and obtain independent TRUST/QUALITY review.
    """
    if next_pending(db, scope) != cycle_id:
        raise ValueError('cycle is not next pending')
    batch = pending_batch_digest(db, scope=scope, cycle_id=cycle_id)
    if (not isinstance(base_sha, str) or not SHA.fullmatch(base_sha)
            or not isinstance(cycle_day, str) or not re.fullmatch(r'[0-9]{8}', cycle_day)
            or type(replacements) is not dict or not 2 <= len(replacements) <= 16):
        raise ValueError('candidate input invalid')
    stamp = datetime.strptime(cycle_day, '%Y%m%d').strftime('%Y-%m-%dT00:00:00+00:00')
    if not any(p.startswith('docs/') for p in replacements if isinstance(p, str)) or not any(not p.startswith('docs/') for p in replacements if isinstance(p, str)):
        raise ValueError('code and document changes required')
    total = 0
    for path, entry in replacements.items():
        if (not isinstance(path, str) or not PATH.fullmatch(path)
                or any(part in ('', '.', '..', '.git') for part in path.split('/'))
                or type(entry) is not dict or set(entry) != {'expected_blob', 'content'}
                or not isinstance(entry['expected_blob'], str) or not SHA.fullmatch(entry['expected_blob'])
                or type(entry['content']) is not bytes or not 1 <= len(entry['content']) <= 131072
                or b'\0' in entry['content']):
            raise ValueError('candidate path or content invalid')
        entry['content'].decode('utf-8', errors='strict')
        total += len(entry['content'])
    if total > 524288:
        raise ValueError('candidate size limit')
    root = Path(repo)
    if not root.is_absolute() or root.resolve(strict=True) != root or not root.is_dir():
        raise ValueError('trusted absolute repository required')
    git = shutil.which('git')
    if git is None:
        raise ValueError('git executable unavailable')
    deadline = time.monotonic() + 30
    with tempfile.TemporaryDirectory(prefix='cai-improvement-') as tmp:
        env = {'PATH':os.defpath, 'LC_ALL':'C', 'GIT_CONFIG_NOSYSTEM':'1',
               'GIT_CONFIG_GLOBAL':os.devnull, 'GIT_TERMINAL_PROMPT':'0', 'GIT_OPTIONAL_LOCKS':'0',
               'GIT_INDEX_FILE':str(Path(tmp)/'index'), 'GIT_AUTHOR_NAME':'Capital-AI Improvement',
               'GIT_AUTHOR_EMAIL':'improvement@capital-ai.invalid', 'GIT_AUTHOR_DATE':stamp,
               'GIT_COMMITTER_NAME':'Capital-AI Improvement', 'GIT_COMMITTER_EMAIL':'improvement@capital-ai.invalid',
               'GIT_COMMITTER_DATE':stamp}

        def run(*args, data=None):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise ValueError('candidate time budget exceeded')
            try:
                out = subprocess.run([git, '--literal-pathspecs', '-c', 'core.hooksPath='+os.devnull,
                                      '-c', 'core.fsmonitor=false', '-c', 'commit.gpgsign=false', *args],
                                     cwd=root, env=env, input=data, capture_output=True,
                                     timeout=min(5, remaining), check=True)
            except (subprocess.SubprocessError, OSError):
                raise ValueError('local git operation failed') from None
            if len(out.stdout) > 262144:
                raise ValueError('git readback exceeds bound')
            return out.stdout

        def main_current():
            return run('rev-parse', '--verify', 'refs/heads/main').decode().strip()

        if Path(os.fsdecode(run('rev-parse', '--show-toplevel').strip())) != root or main_current() != base_sha:
            raise ValueError('repository root or main drift')
        run('read-tree', base_sha)
        for path, entry in sorted(replacements.items()):
            row = run('ls-tree', '-z', base_sha, '--', path)
            expected = ('100644 blob '+entry['expected_blob']+'\t'+path).encode()+b'\0'
            if row != expected:
                raise ValueError('source blob mismatch or unsupported mode')
            blob = run('hash-object', '-w', '--no-filters', '--stdin', data=entry['content']).decode().strip()
            if not SHA.fullmatch(blob) or blob == entry['expected_blob']:
                raise ValueError('unchanged or invalid replacement')
            run('update-index', '--cacheinfo', '100644,'+blob+','+path)
        tree = run('write-tree').decode().strip()
        if not SHA.fullmatch(tree) or main_current() != base_sha:
            raise ValueError('tree invalid or main drift')
        commit = run('commit-tree', tree, '-p', base_sha, '--no-gpg-sign', '-m',
                     '[CAPITAL-AI-PLATFORM] Improvement candidate '+cycle_id+' batch '+batch).decode().strip()
        if not SHA.fullmatch(commit) or main_current() != base_sha:
            raise ValueError('candidate invalid or main drift')
        diff = run('diff-tree', '--no-commit-id', '--no-renames', '--name-status', '-r', '-z', base_sha, commit)
        fields = diff.rstrip(b'\0').split(b'\0')
        if len(fields) != 2*len(replacements) or any(x != b'M' for x in fields[::2]) or set(fields[1::2]) != {p.encode() for p in replacements}:
            raise ValueError('candidate diff outside scope')
    return {'status':'CANDIDATE_PREPARED', 'base':base_sha, 'candidate':commit,
            'cycle_id':cycle_id, 'batch_digest':batch, 'cycle_day':cycle_day,
            'paths':sorted(replacements), 'authority_granted':False}
