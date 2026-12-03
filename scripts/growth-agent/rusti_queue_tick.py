"""One bounded, owner-local queue tick, supervised by the existing Rusti HTTP runtime.
No network, raw payload persistence, public enqueue route, or second LangGraph graph.
"""
from __future__ import annotations
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import stat
from rusti_job_queue import JobQueue, QueueError, digest, check_hash, SHA, job_identity

MAX_INBOX_ENTRIES = 64
LEASE_SECONDS = 300
ROOT = Path('/var/lib/capital-ai-agent')
ALLOWED_TASK = re.compile(r'[A-Za-z0-9._-]{1,80}\.json', re.ASCII)


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=True,
                      separators=(',', ':'), allow_nan=False).encode('ascii')


def identity(task, binding, source_sha):
    request = digest(canonical(task))
    check_hash(source_sha, SHA)
    policy = check_hash(binding.bundle_sha256)
    thread = binding.thread_id
    if not isinstance(thread, str) or not re.fullmatch(r'offline-[0-9a-f]{40}', thread):
        raise ValueError('INVALID_BOUND_THREAD')
    job = job_identity(request_sha256=request, source_sha=source_sha, policy_sha256=policy, thread_id=thread)
    return job, request, policy, thread


@contextmanager
def exclusive_tick(root):
    # root must already have passed the existing worker's mount/owner checks.
    fd = os.open(root / 'rusti-queue-tick.lock', os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    try:
        m = os.fstat(fd)
        if not stat.S_ISREG(m.st_mode) or m.st_uid != os.geteuid() or stat.S_IMODE(m.st_mode) != 0o600 or m.st_nlink != 1:
            raise ValueError('UNSAFE_TICK_LOCK')
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        yield True
    finally:
        os.close(fd)


def inbox_paths(inbox):
    names = []
    with os.scandir(inbox) as entries:
        for entry in entries:
            names.append(entry.name)
            if len(names) > MAX_INBOX_ENTRIES:
                raise QueueError('INBOX_LIMIT')
    return [inbox / n for n in sorted(names) if ALLOWED_TASK.fullmatch(n)]


def tick(*, root, repo_root, source_sha, load_task, bind_task, process, check_root, require_mount=True):
    """Use exactly the existing worker's loader, domain binding and graph process.

    Callbacks are dependency seams for local tests, not externally selectable in CLI.
    Only hashes and lease state enter SQLite; task payload remains in private inbox.
    """
    check_hash(source_sha, SHA)
    check_root(root, require_mount=require_mount)
    with exclusive_tick(root) as admitted:
        if not admitted:
            return 'BUSY'
        disk = os.statvfs(root)
        if not disk.f_blocks or (disk.f_blocks-disk.f_bavail)*100 >= 85*disk.f_blocks:
            return 'DISK_PRESSURE'
        paths = inbox_paths(root/'inbox')
        queue = JobQueue(root/'rusti-jobs.sqlite3')
        try:
            candidates = {}
            for path in paths:
                try:
                    task = load_task(path, root/'inbox')
                    binding = bind_task(repo_root, tenant='owner-local', repository='SvenKulessa/Capital-AI', task=task)
                    job, request, policy, thread = identity(task, binding, source_sha)
                except (OSError, ValueError, TypeError):
                    continue
                candidates[job] = path
                try:
                    actual, _, _ = queue.enqueue(request_sha256=request, source_sha=source_sha,
                                                   policy_sha256=policy, thread_id=thread)
                    if actual != job:
                        raise QueueError('IDENTITY_MISMATCH')
                except QueueError as exc:
                    if str(exc) not in ('QUEUE_FULL', 'RETENTION_LIMIT', 'DISK_PRESSURE'):
                        raise
                    # Still map existing queued identities, even when admission is full.
            check_root(root, require_mount=require_mount)
            lease = queue.claim(source_sha=source_sha, lease_seconds=LEASE_SECONDS)
            if lease is None:
                return 'IDLE'
            path = candidates.get(lease.job_id)
            if path is None:
                return 'BLOCKED' if queue.finish(lease, state='BLOCKED') else 'FENCED'
            try:
                # Re-read before processing, never execute a changed inbox identity.
                task = load_task(path, root/'inbox')
                binding = bind_task(repo_root, tenant='owner-local', repository='SvenKulessa/Capital-AI', task=task)
                job, request, _, _ = identity(task, binding, source_sha)
                if job != lease.job_id or request != lease.request_sha256:
                    raise ValueError('INBOX_IDENTITY_CHANGED')
                result = process(task, state_root=root, repo_root=repo_root)
                # The existing process performs source handoff readback before
                # returning RESEARCH_DRAFT. Anything else is not a success.
                if not isinstance(result, dict) or result.get('status') != 'RESEARCH_DRAFT':
                    return 'BLOCKED' if queue.finish(lease, state='BLOCKED') else 'FENCED'
                result_hash = digest(canonical(result))
            except (ValueError, TypeError):
                return 'BLOCKED' if queue.finish(lease, state='BLOCKED') else 'FENCED'
            except OSError:
                return 'RETRY_PENDING'
            # OS/SQLite/process failures leave the lease for bounded recovery;
            # supervisor kills a timed-out child before its 300 s lease expires.
            return 'DONE' if queue.finish(lease, result_sha256=result_hash) else 'FENCED'
        finally:
            queue.close()


def main():
    import sys
    if len(sys.argv) != 1 or os.environ.get('CAPITAL_AI_OFFLINE_WORKER_ENABLED') != 'true' or os.environ.get('CAPITAL_AI_RUSTI_QUEUE_ENABLED') != 'true':
        raise SystemExit(2)
    # Tokio supplies a narrow, cleared environment. Reject accidental direct starts
    # with provider credentials or tracing enabled, rather than inheriting them.
    allowed = {'PATH','HOME','PYTHONPATH','PYTHONDONTWRITEBYTECODE','PYTHONUNBUFFERED','LANGSMITH_TRACING','LANGCHAIN_TRACING_V2','LANGGRAPH_STRICT_MSGPACK','OTEL_SDK_DISABLED','CAPITAL_AI_OFFLINE_WORKER_ENABLED','CAPITAL_AI_RUSTI_QUEUE_ENABLED','RUSTI_QUEUE_SOURCE_SHA','LC_CTYPE'}
    if set(os.environ) - allowed or any(os.environ.get(k) != v for k,v in {'LANGSMITH_TRACING':'false','LANGCHAIN_TRACING_V2':'false','LANGGRAPH_STRICT_MSGPACK':'true','OTEL_SDK_DISABLED':'true'}.items()):
        raise SystemExit(2)
    os.umask(0o077)
    source_sha = os.environ.get('RUSTI_QUEUE_SOURCE_SHA')
    check_hash(source_sha, SHA)
    from worker_service import check_root, load_task, process
    from domain_profile_binding import bind_domain_task
    try:
        outcome = tick(root=ROOT, repo_root=Path(__file__).resolve().parents[2], source_sha=source_sha,
                       load_task=load_task, bind_task=bind_domain_task, process=process, check_root=check_root)
    except (OSError, QueueError, ValueError, TypeError):
        # Static diagnostic only. Parent discards stdout/stderr by design.
        raise SystemExit(3) from None
    if outcome in ('FENCED','DISK_PRESSURE'):
        raise SystemExit(4)


if __name__ == '__main__':
    main()
