"""Transfer only an already independently reviewed local candidate via the existing App.
No ref writes, token acquisition or execution of candidate content here.
"""
import base64
import hashlib
import os
import re
import shutil
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path

from improvement import SHA, DIGEST, valid
from improvement_candidate import PATH

NAME = 'Capital-AI Improvement'
EMAIL = 'improvement@capital-ai.invalid'


def transfer_candidate(repo, api, plan):
    """Called by signed delivery admission, before creating any branch or PR.

    GitHub must reproduce the exact local SHA. A mismatch leaves no visible ref.
    Caller owns the existing private lock and scoped installation transport.
    """
    if (type(plan) is not dict or plan.get('mode') != 'improve'
            or plan.get('public_source_only') is not True
            or not all(valid(SHA, plan.get(k)) for k in ('base', 'candidate'))
            or not all(valid(DIGEST, plan.get(k)) for k in ('cycle', 'batch_digest'))):
        raise ValueError('reviewed candidate required')
    base, head, paths = plan['base'], plan['candidate'], plan.get('paths')
    if (type(paths) is not list or not 2 <= len(paths) <= 16
            or not all(isinstance(p, str) and PATH.fullmatch(p)
                       and not any(x in ('', '.', '..', '.git') for x in p.split('/')) for p in paths)
            or len(set(paths)) != len(paths) or not any(p.startswith('docs/') for p in paths)
            or not any(not p.startswith('docs/') for p in paths)):
        raise ValueError('invalid candidate paths')
    day = plan.get('cycle_day')
    if not isinstance(day, str) or not re.fullmatch(r'[0-9]{8}', day):
        raise ValueError('invalid cycle day')
    stamp = datetime.strptime(day, '%Y%m%d').replace(tzinfo=timezone.utc)
    date = stamp.strftime('%Y-%m-%dT00:00:00Z')
    message = '[CAPITAL-AI-PLATFORM] Improvement candidate '+plan['cycle']+' batch '+plan['batch_digest']
    root = Path(repo)
    git = shutil.which('git')
    if git is None or not root.is_absolute() or root.resolve(strict=True) != root or not root.is_dir():
        raise ValueError('trusted repository unavailable')
    deadline = time.monotonic() + 30
    env = {'PATH':os.defpath, 'LC_ALL':'C', 'GIT_CONFIG_NOSYSTEM':'1',
           'GIT_CONFIG_GLOBAL':os.devnull, 'GIT_TERMINAL_PROMPT':'0', 'GIT_OPTIONAL_LOCKS':'0',
           'GIT_NO_REPLACE_OBJECTS':'1'}

    def run(*args):
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ValueError('local transfer preparation timed out')
        try:
            out = subprocess.run([git, '--literal-pathspecs', '-c', 'core.hooksPath='+os.devnull,
                                  '-c', 'core.fsmonitor=false', *args], cwd=root, env=env,
                                 capture_output=True, timeout=min(5, remaining), check=True)
        except (OSError, subprocess.SubprocessError):
            raise ValueError('local object read failed') from None
        if len(out.stdout) > 262144:
            raise ValueError('local object read exceeds limit')
        return out.stdout

    def object_sha(kind, data):
        return hashlib.sha1(kind.encode()+b' '+str(len(data)).encode()+b'\0'+data).hexdigest()

    if Path(os.fsdecode(run('rev-parse', '--show-toplevel').strip())) != root or run('rev-parse','--verify','refs/heads/main').decode().strip() != base:
        raise ValueError('local main drift')
    tree = run('rev-parse', head+'^{tree}').decode().strip()
    if not valid(SHA, tree) or int(run('cat-file','-s',head)) > 4096:
        raise ValueError('invalid candidate commit')
    identity = f'{NAME} <{EMAIL}> {int(stamp.timestamp())} +0000'
    expected = f'tree {tree}\nparent {base}\nauthor {identity}\ncommitter {identity}\n\n{message}\n'.encode()
    raw = run('cat-file','commit',head)
    if raw != expected or object_sha('commit', raw) != head:
        raise ValueError('candidate object differs from reviewed deterministic commit')
    fields = run('diff-tree','--no-commit-id','--no-renames','--name-status','-r','-z',base,head).rstrip(b'\0').split(b'\0')
    if len(fields) != 2*len(paths) or any(x != b'M' for x in fields[::2]) or set(fields[1::2]) != {p.encode() for p in paths}:
        raise ValueError('unexpected candidate diff')
    blobs, entries, total = {}, [], 0
    for path in sorted(paths):
        def blob_at(commit):
            row = run('ls-tree','-z',commit,'--',path)
            match = re.fullmatch(rb'100644 blob ([a-f0-9]{40})\t'+re.escape(path.encode())+b'\0',row)
            if match is None:
                raise ValueError('candidate contains unsupported file mode')
            return match[1].decode()
        old, new = blob_at(base), blob_at(head)
        size = int(run('cat-file','-s',new))
        total += size
        if old == new or not 1 <= size <= 131072 or total > 524288:
            raise ValueError('candidate content exceeds reviewed bounds')
        data = run('cat-file','blob',new)
        data.decode('utf-8','strict')
        if len(data) != size or b'\0' in data or object_sha('blob', data) != new:
            raise ValueError('candidate blob identity mismatch')
        blobs[new] = data
        entries.append({'path':path,'mode':'100644','type':'blob','sha':new})

    # No provider access until local identity, full diff and resource bounds pass.
    def current_main():
        return api('GET','/git/ref/heads/main')['object']['sha']
    if current_main() != base:
        raise ValueError('remote main drift')
    base_commit = api('GET','/git/commits/'+base)
    base_tree = run('rev-parse',base+'^{tree}').decode().strip()
    if base_commit.get('sha') != base or base_commit.get('tree',{}).get('sha') != base_tree:
        raise ValueError('remote base object mismatch')
    def verified_commit(c):
        return (type(c) is dict and c.get('sha') == head and c.get('tree',{}).get('sha') == tree
                and [p.get('sha') for p in c.get('parents',[])] == [base])
    existing = api('GET','/git/commits/'+head,missing_ok=True)
    if existing is not None:
        if not verified_commit(existing):
            raise ValueError('remote candidate mismatch')
        return head
    for sha, data in blobs.items():
        existing_blob = api('GET','/git/blobs/'+sha,missing_ok=True)
        if existing_blob is None:
            existing_blob = api('POST','/git/blobs',{'content':base64.b64encode(data).decode('ascii'),'encoding':'base64'})
        if existing_blob.get('sha') != sha:
            raise ValueError('remote blob SHA mismatch')
    remote_tree = api('GET','/git/trees/'+tree,missing_ok=True)
    if remote_tree is None:
        remote_tree = api('POST','/git/trees',{'base_tree':base_tree,'tree':entries})
    if remote_tree.get('sha') != tree or current_main() != base:
        raise ValueError('remote tree mismatch or main drift')
    author = {'name':NAME,'email':EMAIL,'date':date}
    created = api('POST','/git/commits',{'message':message,'tree':tree,'parents':[base], 'author':author,'committer':author})
    if not verified_commit(created) or not verified_commit(api('GET','/git/commits/'+head)) or current_main() != base:
        raise ValueError('remote commit identity not proven')
    return head
