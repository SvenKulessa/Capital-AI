import base64
import hashlib
import fcntl
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import acode_script_runner as r
import acode_sealed_integrity as s


class SealedIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(dir=Path.home())
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        r.secure_root(self.root)
        self.keyfile = self.root / 'test.pem'
        subprocess.run(['/usr/bin/openssl', 'genpkey', '-algorithm', 'ED25519', '-out', str(self.keyfile)], check=True, capture_output=True)
        self.key = subprocess.check_output(['/usr/bin/openssl', 'pkey', '-in', str(self.keyfile), '-pubout', '-outform', 'DER'])
        self.path = self.root / 'artifact'
        self.data = b'bounded synthetic artifact'
        self.path.write_bytes(self.data)
        self.m = dict(schema=s.SCHEMA, repository=s.REPO, device_id='device_1234567890', source_sha='a'*40, nonce='b'*32, issued_at=100, expires_at=200, artifact='fixture', sha256=hashlib.sha256(self.data).hexdigest(), size=len(self.data))

    def envelope(self, **changes):
        m = {**self.m, **changes}
        p = self.root / 'message'
        p.write_bytes(r.canonical(m))
        sig = subprocess.check_output(['/usr/bin/openssl', 'pkeyutl', '-sign', '-inkey', str(self.keyfile), '-rawin', '-in', str(p)])
        return {'manifest': m, 'signature': base64.b64encode(sig).decode('ascii')}

    def admit(self, envelope=None, **changes):
        args = dict(root=self.root, key=self.key, key_pin=r.digest(self.key), device_id=self.m['device_id'], source_sha=self.m['source_sha'], artifact='fixture', path=self.path, now=150)
        return s.admit_artifact(self.envelope() if envelope is None else envelope, **{**args, **changes})

    def deny(self, reason, *args, **kwargs):
        with self.assertRaisesRegex(ValueError, "^" + reason + "$"):
            with self.admit(*args, **kwargs):
                self.fail('unexpected admission')

    def test_t06_signature_and_seals(self):
        with self.admit() as fd:
            self.assertEqual(os.read(fd, 100), self.data)
            seals = fcntl.F_SEAL_WRITE | fcntl.F_SEAL_GROW | fcntl.F_SEAL_SHRINK | fcntl.F_SEAL_SEAL
            self.assertEqual(fcntl.fcntl(fd, fcntl.F_GET_SEALS) & seals, seals)
            for action in (lambda: os.pwrite(fd, b'X', 0),
                           lambda: os.ftruncate(fd, 4096),
                           lambda: os.ftruncate(fd, 1)):
                with self.assertRaises(PermissionError):
                    action()
        with self.assertRaises(OSError):
            os.fstat(fd)

    def test_t07_bad_signature(self):
        e = self.envelope(); e['signature'] = base64.b64encode(b'x'*64).decode('ascii')
        self.deny("SIGNATURE", e)

    def test_t08_wrong_pin(self):
        self.deny("KEY_PIN", key_pin='0'*64)

    def test_t09_replay(self):
        e = self.envelope()
        with self.admit(e): pass
        self.deny("REPLAY", e)

    def test_t10_wrong_source_and_expiry(self):
        self.deny("SCOPE", self.envelope(source_sha='c'*40))
        self.deny("TIME", now=200)

    def test_t11_path_swap_and_tamper(self):
        with self.admit() as fd:
            replacement = self.root / 'replacement'
            replacement.write_bytes(b'X'*len(self.data))
            replacement.replace(self.path)
            self.assertEqual(os.read(fd, 100), self.data)
        self.deny("ARTIFACT_HASH", self.envelope(nonce='c'*32))

    def test_t12_sealing_failure(self):
        with patch.object(s.fcntl, 'fcntl', side_effect=OSError('synthetic denial')):
            with self.assertRaisesRegex(OSError, "synthetic denial"):
                with self.admit():
                    self.fail("unexpected admission")
        self.assertFalse(any(self.root.glob('sealed-*.claim')))

    def test_symlink_and_hardlink(self):
        alias = self.root / 'alias'
        alias.symlink_to(self.path)
        with self.assertRaises(OSError):
            with self.admit(path=alias):
                self.fail("symlink accepted")
        alias.unlink()
        os.link(self.path, alias)
        self.deny("SOURCE")

    def test_venv_context_denied(self):
        with patch.object(s.sys, 'prefix', '/synthetic/venv'):
            self.deny("SYSTEM_CONTEXT")

    def test_memfd_unavailable(self):
        with patch.object(s.os, 'memfd_create', side_effect=OSError('synthetic unavailable')):
            with self.assertRaisesRegex(OSError, 'synthetic unavailable'):
                with self.admit():
                    self.fail('unexpected admission')
        self.assertFalse(any(self.root.glob('sealed-*.claim')))

    def test_scope_and_shape(self):
        self.deny("SCOPE", self.envelope(artifact='other'))
        self.deny("MANIFEST", self.envelope(extra=True))


if __name__ == '__main__':
    unittest.main()
