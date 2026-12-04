"""Owner-local durable SQLite queue; no network, scheduler or production activation.

Uses the existing offline worker's task binding as input. The DB holds hashes and
leases only; validated payloads remain in the existing owner-private inbox.
"""
from __future__ import annotations
from contextlib import contextmanager
from dataclasses import dataclass
import hashlib
import os
from pathlib import Path
import re
import secrets
import sqlite3
import stat
import time

SCHEMA = Path(__file__).with_name('rusti_jobs_v1.sql')
MAX_BYTES = 16 * 1024 * 1024
MAX_ROWS = 8192
HASH = re.compile(r'[0-9a-f]{64}', re.ASCII)
SHA = re.compile(r'[0-9a-f]{40}', re.ASCII)

class QueueError(RuntimeError): pass

def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()

def check_hash(value, pattern=HASH):
    if type(value) is not str or pattern.fullmatch(value) is None:
        raise ValueError('INVALID_IDENTITY')
    return value

def job_identity(*, request_sha256, source_sha, policy_sha256, thread_id):
    check_hash(request_sha256);check_hash(source_sha,SHA);check_hash(policy_sha256)
    if type(thread_id) is not str or not re.fullmatch(r'[A-Za-z0-9._:-]{1,128}',thread_id,re.ASCII): raise ValueError('INVALID_THREAD_ID')
    return digest(('owner-local\0SvenKulessa/Capital-AI\0OFFLINE_RESEARCH\0'+source_sha+'\0'+policy_sha256+'\0'+thread_id+'\0'+request_sha256).encode())

@dataclass(frozen=True)
class Lease:
    job_id: str
    request_sha256: str
    source_sha: str
    token: str
    expires: int
    attempts: int

class JobQueue:
    def __init__(self, path: Path):
        path = Path(path)
        if not path.is_absolute() or path.name != 'rusti-jobs.sqlite3':
            raise ValueError('INVALID_DB_PATH')
        for p in (path.parent, *path.parent.parents):
            if p.is_symlink(): raise ValueError('SYMLINK_ANCESTOR')
        s=path.parent.stat()
        if not stat.S_ISDIR(s.st_mode) or stat.S_IMODE(s.st_mode)!=0o700 or s.st_uid!=os.geteuid():
            raise ValueError('PRIVATE_DIRECTORY_REQUIRED')
        # Single-owner directory; no shared writers. SQLite uses its own locking.
        fd=os.open(path, os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW|os.O_NONBLOCK, 0o600)
        try:
            s=os.fstat(fd)
            if not stat.S_ISREG(s.st_mode) or stat.S_IMODE(s.st_mode)!=0o600 or s.st_uid!=os.geteuid() or s.st_nlink!=1 or s.st_size>MAX_BYTES:
                raise ValueError('UNSAFE_DB_FILE')
        finally: os.close(fd)
        for suffix in ('-journal','-wal','-shm'):
            sidecar=Path(str(path)+suffix)
            if sidecar.exists() or sidecar.is_symlink():
                meta=sidecar.lstat()
                if not stat.S_ISREG(meta.st_mode) or meta.st_uid!=os.geteuid() or stat.S_IMODE(meta.st_mode)!=0o600 or meta.st_nlink!=1:
                    raise ValueError('UNSAFE_DB_SIDECAR')
        self.path=path
        self.db=sqlite3.connect(path,timeout=2,isolation_level=None)
        self.db.row_factory=sqlite3.Row
        try:
            self.db.execute('PRAGMA foreign_keys=ON')
            self.db.execute('PRAGMA trusted_schema=OFF')
            # Keep rollback journal until WAL restart/backup acceptance.
            if self.db.execute('PRAGMA journal_mode').fetchone()[0]!='delete': raise QueueError('JOURNAL_MODE')
            self.db.execute('PRAGMA synchronous=FULL')
            page=self.db.execute('PRAGMA page_size').fetchone()[0]
            self.db.execute(f'PRAGMA max_page_count={MAX_BYTES//page}')
            self.db.executescript('BEGIN IMMEDIATE;\n'+SCHEMA.read_text()+'\nCOMMIT;')
        except BaseException:
            self.db.close(); raise
    def close(self): self.db.close()
    @contextmanager
    def txn(self):
        self.db.execute('BEGIN IMMEDIATE')
        try:
            yield
            self.db.execute('COMMIT')
        except BaseException:
            if self.db.in_transaction: self.db.execute('ROLLBACK')
            raise
    def enqueue(self, *, request_sha256, source_sha, policy_sha256, thread_id):
        jid=job_identity(request_sha256=request_sha256,source_sha=source_sha,policy_sha256=policy_sha256,thread_id=thread_id)
        now=int(time.time())
        with self.txn():
            prior=self.db.execute('SELECT state,request_sha256,source_sha FROM rusti_job_v1 WHERE job_id=?',(jid,)).fetchone()
            if prior:
                if prior['request_sha256']!=request_sha256 or prior['source_sha']!=source_sha: raise QueueError('IDENTITY_CONFLICT')
                return jid,prior['state'],False
            if self.db.execute('SELECT count(*) FROM rusti_job_v1').fetchone()[0]>=MAX_ROWS: raise QueueError('RETENTION_LIMIT')
            # Reserve capacity for journal and recovery; stop ingestion, never delete.
            disk=os.statvfs(self.path.parent)
            if (disk.f_blocks-disk.f_bavail)*100>=85*disk.f_blocks: raise QueueError('DISK_PRESSURE')
            try:
                self.db.execute('INSERT INTO rusti_job_v1(job_id,request_sha256,source_sha,operation,created_epoch,updated_epoch) VALUES(?,?,?,?,?,?)',(jid,request_sha256,source_sha,'OFFLINE_RESEARCH',now,now))
            except sqlite3.IntegrityError as e:
                if str(e)=='QUEUE_FULL': raise QueueError('QUEUE_FULL') from None
                raise
        return jid,'QUEUED',True
    def _recover_locked(self, now):
        for target,operator in [('QUEUED','<'),('FAILED','>=')]:
            self.db.execute(f"UPDATE rusti_job_v1 SET state=?,lease_token_sha256=NULL,lease_until_epoch=NULL,updated_epoch=? WHERE state='RUNNING' AND lease_until_epoch<=? AND attempts{operator}3",(target,now,now))
    def claim(self, *, source_sha, lease_seconds=300):
        check_hash(source_sha,SHA)
        if type(lease_seconds) is not int or not 1<=lease_seconds<=900: raise ValueError('LEASE_RANGE')
        now=int(time.time())
        with self.txn():
            self._recover_locked(now)
            if self.db.execute("SELECT 1 FROM rusti_job_v1 WHERE state='RUNNING'").fetchone(): return None
            # Old-release jobs cannot execute against a changed image.
            self.db.execute("UPDATE rusti_job_v1 SET state='BLOCKED',updated_epoch=max(updated_epoch,?) WHERE state='QUEUED' AND source_sha<>?",(now,source_sha))
            row=self.db.execute("SELECT * FROM rusti_job_v1 WHERE state='QUEUED' AND source_sha=? ORDER BY created_epoch,job_id LIMIT 1",(source_sha,)).fetchone()
            if row is None:return None
            if now<row['updated_epoch']:raise QueueError('CLOCK_REGRESSION')
            token=secrets.token_hex(32); expiry=now+lease_seconds
            count=self.db.execute("UPDATE rusti_job_v1 SET state='RUNNING',attempts=attempts+1,lease_token_sha256=?,lease_until_epoch=?,updated_epoch=? WHERE job_id=? AND state='QUEUED'",(digest(token.encode()),expiry,now,row['job_id'])).rowcount
            if count!=1: raise QueueError('CLAIM_CONFLICT')
            return Lease(row['job_id'],row['request_sha256'],row['source_sha'],token,expiry,row['attempts']+1)
    def finish(self, lease: Lease, *, result_sha256=None, state='DONE'):
        if state not in ('DONE','FAILED','BLOCKED'): raise ValueError('INVALID_TERMINAL_STATE')
        if state=='DONE':check_hash(result_sha256)
        elif result_sha256 is not None:raise ValueError('UNEXPECTED_RESULT')
        check_hash(lease.job_id);check_hash(lease.source_sha,SHA);check_hash(lease.token)
        now=int(time.time())
        with self.txn():
            n=self.db.execute("UPDATE rusti_job_v1 SET state=?,result_sha256=?,lease_token_sha256=NULL,lease_until_epoch=NULL,updated_epoch=? WHERE job_id=? AND source_sha=? AND state='RUNNING' AND lease_token_sha256=? AND lease_until_epoch>? AND updated_epoch<=?",(state,result_sha256,now,lease.job_id,lease.source_sha,digest(lease.token.encode()),now,now)).rowcount
            return n==1
    def counts(self):
        return {r['state']:r['n'] for r in self.db.execute('SELECT state,count(*) AS n FROM rusti_job_v1 GROUP BY state')}
