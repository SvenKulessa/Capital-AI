"""Read-only bounded inventory of explicitly designated AcodeX export folders."""
import argparse
from acodex_architecture_policy import architecture_keep
import hashlib
import json
import os
import stat
import time
from collections import defaultdict
from pathlib import Path

ROOTS = ('/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/exports',)
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
FILE_FLAGS = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC
PROTECTED = ('secret', 'credential', 'token', 'password', 'key', 'lock', 'checkpoint', 'worker', 'venv', 'langgraph', 'drive', 'sync', 'backup', 'quarantine', 'android', 'git', 'config', 'claim', 'receipt')
EXTENSIONS = {'.pdf', '.txt', '.md', '.csv', '.json', '.zip', '.png', '.webp', '.svg'}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def protected(name):
    lower = name.casefold()
    return (architecture_keep(name) or lower.startswith('.') or any(x in lower for x in PROTECTED) or
            any(ord(c) < 32 or ord(c) == 127 for c in name))


def signature(s):
    return (s.st_dev, s.st_ino, s.st_mode, s.st_uid, s.st_nlink, s.st_size,
            s.st_mtime_ns, s.st_ctime_ns)


def open_root(path, allowed):
    require(isinstance(path, str) and path in allowed and path.startswith('/') and
            str(Path(path)) == path and '..' not in Path(path).parts and path != '/', 'SCOPE_DENIED')
    fd = os.open('/', DIR_FLAGS)
    try:
        for part in Path(path).parts[1:]:
            child = os.open(part, DIR_FLAGS, dir_fd=fd)
            os.close(fd)
            fd = child
        return fd
    except BaseException:
        os.close(fd)
        raise


def inventory(path, *, allowed=ROOTS, max_entries=1000, max_bytes=64*1024*1024,
              max_file=8*1024*1024, seconds=15, now=None):
    require(all(type(x) is int and x > 0 for x in (max_entries,max_bytes,max_file,seconds)), 'LIMIT')
    now = time.time() if now is None else now
    deadline = time.monotonic() + seconds
    counts = dict(entries=0, protected=0, unsafe=0, unknown=0, oversized=0,
                  hashed=0, bytes_read=0, changed=0, errors=0)
    groups = defaultdict(list)
    ages = dict(recent=0, older=0)
    complete = True
    fd = open_root(path, allowed)
    try:
        root_stat = os.fstat(fd)
        require(root_stat.st_uid == os.geteuid() and not root_stat.st_mode & 0o022,
                'UNSAFE_ROOT')
        root_before = signature(root_stat)
        # Flat inventory only: no descent into repositories, mounts or subdirectories.
        with os.scandir(fd) as entries:
            for entry in entries:
                if counts['entries'] >= max_entries or time.monotonic() >= deadline:
                    complete = False
                    break
                counts['entries'] += 1
                name = entry.name
                if protected(name):
                    counts['protected'] += 1
                    continue
                try:
                    before = os.stat(name, dir_fd=fd, follow_symlinks=False)
                    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_dev != root_before[0]:
                        counts['unsafe'] += 1
                        continue
                    if before.st_uid != os.geteuid() or before.st_mode & 0o7133:
                        counts['unsafe'] += 1
                        continue
                    if Path(name).suffix.casefold() not in EXTENSIONS:
                        counts['unknown'] += 1
                        continue
                    if before.st_size > max_file:
                        counts['oversized'] += 1
                        continue
                    if before.st_size > max_bytes - counts['bytes_read']:
                        complete = False
                        break
                    with os.fdopen(os.open(name, FILE_FLAGS, dir_fd=fd), 'rb') as stream:
                        opened = os.fstat(stream.fileno())
                        if signature(opened) != signature(before):
                            counts['changed'] += 1
                            continue
                        h = hashlib.sha256()
                        remaining = before.st_size
                        while remaining:
                            if time.monotonic() >= deadline:
                                complete = False
                                break
                            data = stream.read(min(65536, remaining))
                            if not data:
                                break
                            remaining -= len(data)
                            counts['bytes_read'] += len(data)
                            h.update(data)
                        if not complete:
                            break
                        after = os.fstat(stream.fileno())
                    current = os.stat(name, dir_fd=fd, follow_symlinks=False)
                    if remaining or signature(before) != signature(after) or signature(before) != signature(current):
                        counts['changed'] += 1
                        continue
                    counts['hashed'] += 1
                    ages['older' if now - before.st_mtime >= 30*86400 else 'recent'] += 1
                    groups[(before.st_size,h.hexdigest())].append(name)
                except OSError:
                    counts['errors'] += 1
        if signature(os.fstat(fd)) != root_before:
            complete = False
        # Reopen the allowlisted path without following symlinks to detect root replacement.
        try:
            check = open_root(path, allowed)
            try:
                if signature(os.fstat(check)) != root_before:
                    complete = False
            finally:
                os.close(check)
        except (OSError,ValueError):
            complete = False
    finally:
        os.close(fd)
    complete = complete and not counts['changed'] and not counts['errors']
    # No filenames, hashes or paths leave this process. No actionable delete plan.
    duplicates = [len(v) for v in groups.values() if len(v)>1] if complete else []
    return {'schema':'CAPITAL_AI_ACODEX_CLEANER@1','mode':'DRY_RUN',
            'status':'REVIEW_REQUIRED' if complete else 'INCOMPLETE',
            'counts':counts,'ages':ages,'duplicate_groups':len(duplicates),
            'duplicate_candidates':sum(n-1 for n in duplicates),
            'quarantine_plan':{'status':'REVIEW_ONLY' if complete else 'HOLD',
                               'candidate_count':sum(n-1 for n in duplicates),
                               'restore_required':True,'retention_days_proposed':30,
                               'authority_granted':False},
            'open_handles':'NOT_PROVEN','files_moved':0,'files_deleted':0}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',choices=ROOTS,required=True)
    a=p.parse_args()
    try:
        result=inventory(a.root)
    except (OSError,ValueError):
        print(json.dumps({'status':'BLOCKED','files_moved':0,'files_deleted':0}))
        return 2
    print(json.dumps(result,sort_keys=True))
    return 0 if result['status']=='REVIEW_REQUIRED' else 2


if __name__=='__main__':
    raise SystemExit(main())
