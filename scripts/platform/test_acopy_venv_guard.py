"""Offline venv admission regression; no private wrapper or installation."""
import runpy
from pathlib import Path
import unittest
from unittest.mock import patch
from types import SimpleNamespace

class AcopyVenvTests(unittest.TestCase):
    def setUp(self):
        self.module = runpy.run_path(str(Path(__file__).with_name('acopy-color-v6-upgrade.py')))
        self.guard = self.module['verified_venv']
        self.scope = self.guard.__globals__
        self.venv = str(self.scope['VENV'])
        self.python = str(self.scope['VENV_PYTHON'])

    def check(self, **changes):
        context = dict(executable=self.python, prefix=self.venv, base_prefix='/usr',
                       flags=SimpleNamespace(isolated=1), dont_write_bytecode=True)
        context.update(changes)
        with patch.dict(self.scope, {'sys': SimpleNamespace(**context)}), patch.object(Path, 'is_file', return_value=True), patch.object(self.scope['os'], 'access', return_value=True), patch.dict(self.scope, {'read': lambda _: b'include-system-site-packages = false\n'}):
            return self.guard()

    def test_exact_venv(self):
        self.assertEqual(self.check(), self.python)

    def test_wrong_contexts(self):
        for changes in ({'executable': '/usr/bin/python3'}, {'prefix': '/usr'},
                        {'base_prefix': self.venv}, {'flags': SimpleNamespace(isolated=0)},
                        {'dont_write_bytecode': False}):
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, 'VENV_REQUIRED'):
                self.check(**changes)

    def test_no_mutation_when_guard_denies(self):
        with patch.dict(self.scope, {'verified_venv': self.deny}), patch.object(self.scope['os'], 'open') as opened:
            for action in ('check', 'apply', 'rollback'):
                with self.assertRaisesRegex(ValueError, 'VENV_REQUIRED'):
                    self.module['upgrade'](Path('/nonexistent/target'), Path('/nonexistent/source'), action)
            opened.assert_not_called()

    @staticmethod
    def deny():
        raise ValueError('VENV_REQUIRED')

if __name__ == '__main__':
    unittest.main()
