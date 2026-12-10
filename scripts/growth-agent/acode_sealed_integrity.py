"""Inactive, single-artifact admission; never launches a process or grants rights."""
import base64
from contextlib import contextmanager
import fcntl
import hashlib
import json
import os
import re
import stat
import sys
import time

import acode_script_runner as helpers

SCHEMA = 'CAPITAL_AI_SEALED_ARTIFACT@1'
REPO = 'SvenKulessa/Capital-AI'
LIMIT = 16 * 1024 * 1024
FIELDS = {'schema', 'repository', 'device_id', 'source_sha', 'nonce',
          'issued_at', 'expires_at', 'artifact', 'sha256', 'size'}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


@contextmanager
def admit_artifact(envelope, *, root, key, key_pin, device_id, source_sha,
                   artifact, path, now=None):
    """Trusted caller supplies purpose-enrolled key, scope and path.

    Caller and system Python/OpenSSL must be independently trusted. No CLI,
    venv launch, runtime attestation or protection against a compromised verifier.
    Consume only the returned fd, never reopen the original path.
    """
    require(sys.prefix == sys.base_prefix, 'SYSTEM_CONTEXT')
    helpers.secure_root(root)
    require(type(key) is bytes and hashlib.sha256(key).hexdigest() == key_pin,
            'KEY_PIN')
    require(type(envelope) is dict and set(envelope) == {'manifest', 'signature'}, 'ENVELOPE')
    m = envelope['manifest']
    require(type(m) is dict and set(m) == FIELDS, 'MANIFEST')
    # Freeze the manifest bytes used for signature, claim and admission.
    message = helpers.canonical(m)
    m = json.loads(message)
    require(m['schema'] == SCHEMA and m['repository'] == REPO and
            m['device_id'] == device_id and m['source_sha'] == source_sha and
            m['artifact'] == artifact, 'SCOPE')
    for value, pattern in ((device_id, r'[A-Za-z0-9_-]{16,64}'),
                           (source_sha, r'[0-9a-f]{40}'),
                           (m['nonce'], r'[0-9a-f]{32}'),
                           (m['sha256'], r'[0-9a-f]{64}'),
                           (artifact, r'[A-Za-z0-9_.-]{1,96}')):
        require(type(value) is str and re.fullmatch(pattern, value), 'FORMAT')
    a, b = m['issued_at'], m['expires_at']
    clock = (lambda: int(time.time())) if now is None else (lambda: now)
    require(type(a) is int and type(b) is int and 0 < b-a <= 300 and a <= clock() < b, 'TIME')
    size = m['size']
    require(type(size) is int and 0 < size <= LIMIT, 'SIZE')
    s = envelope['signature']
    require(type(s) is str and len(s) == 88, 'SIGNATURE_FORMAT')
    sig = base64.b64decode(s, validate=True)
    require(len(sig) == 64 and base64.b64encode(sig).decode('ascii') == s and
            helpers.verify_ed25519(key, message, sig, root), 'SIGNATURE')
    seals = fcntl.F_SEAL_WRITE | fcntl.F_SEAL_GROW | fcntl.F_SEAL_SHRINK | fcntl.F_SEAL_SEAL
    fd = os.memfd_create('cai-sealed-artifact', os.MFD_CLOEXEC | os.MFD_ALLOW_SEALING)
    try:
        with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), 'rb') as src:
            info = os.fstat(src.fileno())
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size == size, 'SOURCE')
            remaining = size
            while remaining:
                chunk = src.read(min(remaining, 65536))
                require(bool(chunk), 'SOURCE_SHORT')
                require(os.write(fd, chunk) == len(chunk), 'MEMFD_SHORT')
                remaining -= len(chunk)
            require(not src.read(1), 'SOURCE_LONG')
        fcntl.fcntl(fd, fcntl.F_ADD_SEALS, seals)
        require(fcntl.fcntl(fd, fcntl.F_GET_SEALS) & seals == seals, 'SEALS')
        h = hashlib.sha256()
        os.lseek(fd, 0, os.SEEK_SET)
        while chunk := os.read(fd, 65536):
            h.update(chunk)
        require(h.hexdigest() == m['sha256'], 'ARTIFACT_HASH')
        require(a <= clock() < b, 'TIME')
        # Existing create-only claim semantics; no retry after a claim.
        try:
            helpers.write_new(root / ('sealed-' + m['nonce'] + '.claim'),
                              {'manifest_sha256': hashlib.sha256(message).hexdigest()})
        except FileExistsError as exc:
            raise ValueError('REPLAY') from exc
        require(a <= clock() < b, 'TIME')
        os.lseek(fd, 0, os.SEEK_SET)
        yield fd
    finally:
        os.close(fd)
