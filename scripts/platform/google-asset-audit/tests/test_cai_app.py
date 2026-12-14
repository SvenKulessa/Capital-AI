"""Synthetic tests only. No live credentials, providers or installation.

Run with the existing Acode venv. CI reports skipped crypto tests explicitly if
the runner does not have cryptography; this never establishes device acceptance.
"""
import base64
import contextlib
import importlib.util
import json
import os
import sqlite3
from pathlib import Path
import tempfile
import types
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location("cai_app", Path(__file__).resolve().parents[1] / "cai_app.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
HAS_CRYPTO = importlib.util.find_spec("cryptography") is not None


@unittest.skipUnless(HAS_CRYPTO, "Existing cryptography unavailable; crypto/device acceptance NOT_PROVEN")
class VaultTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.password = "synthetic vault passphrase for tests"
        self.binding = m.sha(b"repo-project-one")
        self.vault = m.Vault(self.root / "vault", self.binding)
        self.vault.create(self.password)

    def tearDown(self):
        self.tmp.cleanup()

    def test_roundtrip(self):
        self.vault.data["files"]["gh/hosts.yml"] = base64.b64encode(b"synthetic-private-value").decode()
        self.vault.save()
        restored = m.Vault(self.vault.path, self.binding)
        restored.unlock(self.password)
        self.assertEqual(restored.data, self.vault.data)
        self.assertNotIn(b"synthetic-private-value", self.vault.path.read_bytes())

    def test_unique_nonce(self):
        old = json.loads(self.vault.path.read_text())["header"]["nonce"]
        self.vault.save()
        self.assertNotEqual(old, json.loads(self.vault.path.read_text())["header"]["nonce"])

    def test_wrong_password(self):
        with self.assertRaises(m.Blocked):
            m.Vault(self.vault.path, self.binding).unlock("wrong synthetic passphrase")

    def test_cross_project(self):
        with self.assertRaises(m.Blocked):
            m.Vault(self.vault.path, m.sha(b"other-repo")).unlock(self.password)

    def test_ciphertext_tamper(self):
        raw = json.loads(self.vault.path.read_text())
        ct = bytearray(base64.b64decode(raw["ciphertext"]))
        ct[-1] ^= 1
        raw["ciphertext"] = base64.b64encode(ct).decode()
        self.vault.path.write_text(json.dumps(raw))
        with self.assertRaises(m.Blocked):
            m.Vault(self.vault.path, self.binding).unlock(self.password)

    def test_header_tamper(self):
        raw = json.loads(self.vault.path.read_text())
        raw["header"]["kdf"] = "cheap"
        self.vault.path.write_text(json.dumps(raw))
        with self.assertRaises(m.Blocked):
            m.Vault(self.vault.path, self.binding).unlock(self.password)

    def test_master_key_not_persisted(self):
        self.assertNotIn(self.vault.key, self.vault.path.read_bytes())
        self.assertNotIn(self.password.encode(), self.vault.path.read_bytes())
        self.assertEqual(set(self.root.iterdir()), {self.vault.path})

    def test_permissions_required(self):
        self.vault.path.chmod(0o644)
        with self.assertRaises(m.Blocked):
            m.Vault(self.vault.path, self.binding).unlock(self.password)

    def test_symlink_rejected(self):
        alias = self.root / "alias"
        alias.symlink_to(self.vault.path)
        with self.assertRaises(m.Blocked):
            m.Vault(alias, self.binding).unlock(self.password)

    def test_no_overwrite_on_create(self):
        with self.assertRaises(m.Blocked):
            self.vault.create(self.password)

    def test_online_selftest(self):
        m.selftest()


class BoundariesTest(unittest.TestCase):
    def test_google_domain_is_compared_at_label_boundaries(self):
        for account in ("owner@example.test", "owner@notgserviceaccount.com",
                        "owner@gserviceaccount.com.example.test", "gserviceaccount.com@example.test"):
            with self.subTest(account=account):
                self.assertEqual(m.google_personal_account(account), account)

    def test_google_service_domains_blocked_in_any_case(self):
        for domain in ("gserviceaccount.com", "project.iam.gserviceaccount.com",
                       "GSERVICEACCOUNT.COM", "PROJECT.IAM.GSERVICEACCOUNT.COM"):
            with self.subTest(domain=domain), self.assertRaises(m.Blocked):
                m.google_personal_account("reader@" + domain)

    def test_google_identity_rejects_urls_ports_and_injection(self):
        for account in ("https://owner@example.test", "owner@example.test:443", "owner@example.test/path",
                        "owner@example.test?query", "owner@example.test#fragment", "owner@example.test@attacker.test",
                        "owner@example.test\n", "owner@example.test\nproject=other", " owner@example.test",
                        "owner\\name@example.test"):
            with self.subTest(account=account), self.assertRaises(m.Blocked):
                m.google_personal_account(account)

    def test_google_identity_rejects_malformed_domains_and_local_parts(self):
        for account in ("owner@example..test", "owner@example.test.", "owner@-example.test", "owner@example-.test",
                        "owner@exa_mple.test", "owner@singlelabel", "owner@" + "x" * 64 + ".test",
                        ".owner@example.test", "owner.@example.test", "own..er@example.test", "owner@exаmple.test"):
            with self.subTest(account=account), self.assertRaises(m.Blocked):
                m.google_personal_account(account)

    def test_google_identity_rejects_wrong_types_and_oversized_input(self):
        for account in (None, 42, [], {}, "a" * 65 + "@example.test", "a@" + "b" * 320):
            with self.subTest(account=account), self.assertRaises(m.Blocked):
                m.google_personal_account(account)

    def test_google_domain_normalization_does_not_change_actor_fingerprint(self):
        account = "Owner@Example.TEST"
        self.assertEqual(m.sha(m.google_personal_account(account).encode()), m.sha(account.encode()))

    def test_bundle_path_traversal(self):
        with self.assertRaises(m.Blocked):
            m.bundle_valid({"schema": 1, "actors": {}, "files": {"../../token": ""}})

    def test_unknown_provider_actor(self):
        with self.assertRaises(m.Blocked):
            m.bundle_valid({"schema": 1, "actors": {"other": "a" * 64}, "files": {}})

    def test_invalid_actor_hash(self):
        with self.assertRaises(m.Blocked):
            m.bundle_valid({"schema": 1, "actors": {"github": "username"}, "files": {}})

    def test_non_tmpfs_rejected(self):
        table = "1 0 0:1 / / rw - ext4 /dev/test rw\n"
        self.assertFalse(m.tmpfs(Path("/tmp"), table))

    def test_longest_mount_wins(self):
        table = "1 0 0:1 / / rw - tmpfs tmpfs rw\n2 1 0:2 / /tmp rw - ext4 /dev/test rw\n"
        self.assertFalse(m.tmpfs(Path("/tmp"), table))
        self.assertTrue(m.tmpfs(Path("/dev"), table))

    def test_substitute_runtime_rejected(self):
        with mock.patch.object(m.sys, "prefix", "/another-venv"):
            with self.assertRaises(m.Blocked):
                m.verify_venv()

    def test_report_does_not_export_other_fields(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            (root / "audit").mkdir()
            report = root / "audit/report.json"
            report.write_text(json.dumps({"tasks": {"cloud": {"status": "VERIFIED", "reason": "PROJECT_OK"}},
                                          "secret": "synthetic-private-secret"}))
            report.chmod(0o600)
            with mock.patch("builtins.print") as output:
                m.report(root)
            self.assertNotIn("synthetic-private-secret", str(output.call_args_list))

    def test_report_injected_control_characters_rejected(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            (root / "audit").mkdir()
            report = root / "audit/report.json"
            report.write_text(json.dumps({"tasks": {"cloud": {"status": "VERIFIED", "reason": "OK\nSECRET"}}}))
            report.chmod(0o600)
            with self.assertRaises(m.Blocked):
                m.report(root)


@unittest.skipUnless(HAS_CRYPTO, "Existing cryptography unavailable; crypto/device acceptance NOT_PROVEN")
class SessionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.ram = self.base / "synthetic-runtime"
        self.ram.mkdir(mode=0o700)
        self.profile = {"repo": "sample/demo", "repo_id": "123", "project_id": "sample-project", "project_number": "456"}
        self.core = types.SimpleNamespace(validate=lambda config: config)
        self.session = m.Session(self.profile, self.base / "state", self.core)
        self.password = "synthetic session passphrase for tests"
        self.session.vault.create(self.password)

    def tearDown(self):
        self.tmp.cleanup()

    def prepare(self):
        with mock.patch.object(m, "ram_base", return_value=self.ram):
            self.session.prepare()

    def test_environment_removes_token_and_endpoint_overrides(self):
        self.prepare()
        with mock.patch.dict(os.environ, {"GH_TOKEN": "synthetic-secret", "CLOUDSDK_AUTH_ACCESS_TOKEN": "synthetic-token",
                                         "CLOUDSDK_API_ENDPOINT_OVERRIDES_COMPUTE": "https://bad.invalid",
                                         "GIT_ASKPASS": "/bad-command", "GIT_CONFIG_COUNT": "1"}):
            env = self.session.environment()
        self.assertNotIn("GH_TOKEN", env)
        self.assertNotIn("CLOUDSDK_AUTH_ACCESS_TOKEN", env)
        self.assertNotIn("CLOUDSDK_API_ENDPOINT_OVERRIDES_COMPUTE", env)
        self.assertNotIn("GIT_ASKPASS", env)
        self.assertNotIn("GIT_CONFIG_COUNT", env)
        self.assertEqual(env["CLOUDSDK_PYTHON"], str(m.VENV / "bin/python"))
        self.assertTrue(env["GH_CONFIG_DIR"].startswith(str(self.session.runtime)))
        self.session.close()

    def test_isolated_config_selectors_cannot_be_overridden_by_parent(self):
        self.prepare()
        selectors = {"CLOUDSDK_ACTIVE_CONFIG_NAME": "unarchived-profile",
                     "CLOUDSDK_CORE_ACCOUNT": "other@example.test", "CLOUDSDK_CORE_PROJECT": "other-project"}
        with mock.patch.dict(os.environ, selectors):
            isolated = self.session.environment()
            original = self.session.environment(isolated=False)
        self.assertEqual(isolated["CLOUDSDK_ACTIVE_CONFIG_NAME"], "default")
        self.assertNotIn("CLOUDSDK_CORE_ACCOUNT", isolated)
        self.assertNotIn("CLOUDSDK_CORE_PROJECT", isolated)
        for key, value in selectors.items():
            self.assertEqual(original[key], value)
        self.session.close()

    def test_existing_vault_selector_migrates_without_changing_credentials_or_actor(self):
        credential = b"synthetic-private-credential-bytes"
        actor = m.sha(b"owner@example.test")
        self.session.vault.data["actors"]["google"] = actor
        for ending in (b"\n", b"\r\n"):
            with self.subTest(ending=ending):
                self.session.vault.data["files"] = {
                    "gcloud/active_config": base64.b64encode(b"default" + ending).decode(),
                    "gh/hosts.yml": base64.b64encode(credential).decode(),
                }
                self.session.vault.save()
                self.session.vault.unlock(self.password)
                self.prepare()
                self.assertEqual((self.session.runtime / "gcloud/active_config").read_bytes(), b"default")
                self.assertEqual((self.session.runtime / "gh/hosts.yml").read_bytes(), credential)
                self.assertEqual(self.session.vault.data["actors"]["google"], actor)
                self.session.close()
                self.session.vault.unlock(self.password)

    def google_import_fixture(self, isolated_account):
        original = self.base / "original-gcloud"
        original.mkdir(mode=0o700)
        database = original / "credentials.db"
        with sqlite3.connect(database) as connection:
            connection.execute("CREATE TABLE credentials (account_id TEXT PRIMARY KEY, value TEXT)")
            connection.execute("INSERT INTO credentials VALUES (?, ?)", ("owner@example.test", "synthetic-only"))
        database.chmod(0o600)
        original_bytes = database.read_bytes()
        calls = []

        def cli(argv, isolated=True):
            calls.append((argv, isolated))
            if argv[1] == "info":
                self.assertFalse(isolated)
                return str(original).encode() + b"\n"
            self.assertEqual(argv[1:3], ["auth", "list"])
            if isolated:
                self.assertEqual((self.session.runtime / "gcloud/active_config").read_bytes(), b"default")
                self.assertIn(b"account = owner@example.test\n", (self.session.runtime / "gcloud/configurations/config_default").read_bytes())
                # Import may not claim success or bind before checking this copy.
                self.assertNotIn("google", self.session.vault.data["actors"])
            return json.dumps([{"account": isolated_account if isolated else "owner@example.test"}]).encode()
        return database, original_bytes, calls, cli

    def test_google_import_verifies_isolated_copy_before_binding(self):
        self.prepare()
        database, before, calls, cli = self.google_import_fixture("owner@example.test")
        with mock.patch.object(self.session, "call", side_effect=cli):
            self.session.reuse("google")
        self.assertTrue(calls[-1][1])
        self.assertEqual(self.session.vault.data["actors"]["google"], m.sha(b"owner@example.test"))
        self.assertEqual(database.read_bytes(), before)
        self.session.close()

    def test_google_import_identity_mismatch_never_reports_success_or_binds_actor(self):
        self.prepare()
        database, before, calls, cli = self.google_import_fixture("other@example.test")
        with mock.patch.object(self.session, "call", side_effect=cli), mock.patch("builtins.print") as output:
            with self.assertRaisesRegex(m.Blocked, "IMPORTED_SESSION_IDENTITY_MISMATCH"):
                self.session.reuse("google")
        self.assertNotIn("google", self.session.vault.data["actors"])
        self.assertNotIn("IMPORTED_ENCRYPTED", str(output.call_args_list))
        self.assertEqual(database.read_bytes(), before)
        self.session.close()

    def test_recovery_start_requires_existing_vault_before_passphrase_or_import(self):
        self.session.vault.path.unlink()
        with mock.patch.object(m, "verify_venv"), mock.patch.object(m, "selftest"), \
             mock.patch.object(m, "load_core", return_value=self.core), \
             mock.patch.object(m, "EMBEDDED_PROFILE", self.profile), \
             mock.patch.object(m, "Session", return_value=self.session), \
             mock.patch.object(m.sys.stdin, "isatty", return_value=True), \
             mock.patch.object(m.sys.stdout, "isatty", return_value=True), \
             mock.patch.object(m.getpass, "getpass") as prompt, mock.patch.object(self.session, "prepare") as prepare:
            self.assertEqual(m.main(["--require-existing-vault", "start"]), 20)
        prompt.assert_not_called()
        prepare.assert_not_called()
        self.assertFalse(self.session.vault.path.exists())

    def test_preflight_exposes_only_typed_failure_and_keeps_login_bounded(self):
        self.prepare()
        self.session.vault.data["actors"]["google"] = m.sha(b"owner@example.test")
        self.core.Runner = object
        self.core.Audit = lambda *args: types.SimpleNamespace(lock=contextlib.nullcontext, run=lambda: 20)
        with mock.patch.object(self.session, "identity", side_effect=m.Blocked("GOOGLE_SINGLE_ACTIVE_ACCOUNT_REQUIRED")), \
             mock.patch.object(self.session, "connect") as login, mock.patch("builtins.print") as output:
            self.assertEqual(self.session.run(), 20)
        login.assert_not_called()
        self.assertIn(mock.call("GOOGLE_SESSION=ACTION_NEEDED:GOOGLE_SINGLE_ACTIVE_ACCOUNT_REQUIRED"), output.call_args_list)
        self.assertNotIn("owner@example.test", str(output.call_args_list))
        self.session.close()

    def test_session_snapshot_encrypts_and_normal_close_cleans_runtime(self):
        self.prepare()
        runtime = self.session.runtime
        (runtime / "gh/hosts.yml").write_bytes(b"synthetic-private-token")
        self.session.checkpoint()
        self.assertNotIn(b"synthetic-private-token", self.session.vault.path.read_bytes())
        self.session.close()
        self.assertFalse(runtime.exists())
        self.assertFalse((self.session.root / "runtime.json").exists())

    def test_crash_recovery_preserves_rotated_credential(self):
        self.prepare()
        previous = self.session.runtime
        (previous / "gh/hosts.yml").write_bytes(b"synthetic-new-rotated-token")
        resumed = m.Session(self.profile, self.session.root, self.core)
        resumed.vault.unlock(self.password)
        with mock.patch.object(m, "ram_base", return_value=self.ram):
            resumed.prepare()
        self.assertFalse(previous.exists())
        self.assertEqual((resumed.runtime / "gh/hosts.yml").read_bytes(), b"synthetic-new-rotated-token")
        resumed.close()

    def test_failed_encryption_save_does_not_destroy_recovery_data(self):
        self.prepare()
        runtime = self.session.runtime
        (runtime / "gh/hosts.yml").write_bytes(b"synthetic-refreshed-token")
        with mock.patch.object(self.session.vault, "save", side_effect=OSError("synthetic disk full")):
            with self.assertRaises(OSError):
                self.session.close()
        self.assertTrue(runtime.exists())
        self.assertTrue((self.session.root / "runtime.json").exists())

    def test_runtime_symlink_is_not_captured(self):
        self.prepare()
        outside = self.base / "outside"
        outside.write_bytes(b"synthetic-outside-secret")
        (self.session.runtime / "gh/hosts.yml").symlink_to(outside)
        with self.assertRaises(m.Blocked):
            self.session.checkpoint()
        self.assertNotIn(b"synthetic-outside-secret", self.session.vault.path.read_bytes())

    def test_second_session_cannot_take_lock(self):
        with self.session.lock():
            with self.assertRaises(m.Blocked):
                self.session.lock()

    def test_interactive_login_cannot_run_in_capture(self):
        with mock.patch.object(m.sys.stdin, "isatty", return_value=False), mock.patch.object(m.subprocess, "run") as call:
            with self.assertRaises(m.Blocked):
                self.session.connect("google")
        call.assert_not_called()

    def test_github_wrong_identity_is_rejected(self):
        with mock.patch.object(self.session, "call", return_value=b'{"login":"another-user"}'):
            with self.assertRaises(m.Blocked):
                self.session.identity("github")

    def test_changed_google_identity_is_rejected(self):
        self.session.vault.data["actors"]["google"] = m.sha(b"first@example.test")
        with mock.patch.object(self.session, "call", return_value=b'[{"account":"second@example.test"}]'):
            with self.assertRaises(m.Blocked):
                self.session.identity("google")

    def test_service_account_key_not_imported_as_personal_login(self):
        with mock.patch.object(self.session, "call", return_value=b'[{"account":"reader@sample-project.iam.gserviceaccount.com"}]'):
            with self.assertRaises(m.Blocked):
                self.session.identity("google")

    def test_mixed_case_service_account_not_imported_as_personal_login(self):
        with mock.patch.object(self.session, "call", return_value=b'[{"account":"reader@PROJECT.IAM.GSERVICEACCOUNT.COM"}]'):
            with self.assertRaises(m.Blocked):
                self.session.identity("google")


if __name__ == "__main__":
    unittest.main()

