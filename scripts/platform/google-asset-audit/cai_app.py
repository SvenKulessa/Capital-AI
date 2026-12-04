#!/usr/bin/env python3
"""Local Acode audit application with an encrypted, session-unlocked CLI vault.

No package installation, daemon, password replay, browser-cookie export or new
OAuth client. Interactive setup/session must be run directly, never via ACOPY.
"""
import argparse
import base64
import contextlib
import fcntl
import getpass
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import resource
import secrets
import shutil
import sqlite3
import stat
import subprocess
import sys
import tempfile
import types
import zlib

VERSION = "0.2.0-rc3"
VENV = Path("/public/.local/share/capital-ai-oci-readonly/venv")
EMBEDDED_CORE = ""
EMBEDDED_CORE_SHA256 = ""
EMBEDDED_PROFILE = None
MAX_BUNDLE = 24 * 1024 * 1024
MAX_FILE = 8 * 1024 * 1024
FILES = {
    "gh/hosts.yml", "gh/config.yml", "gcloud/credentials.db", "gcloud/access_tokens.db",
    "gcloud/active_config", "gcloud/configurations/config_default",
}
OVERRIDES = {
    "GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN",
    "CLOUDSDK_AUTH_ACCESS_TOKEN", "CLOUDSDK_AUTH_ACCESS_TOKEN_FILE", "CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE",
    "CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT", "GOOGLE_APPLICATION_CREDENTIALS", "GH_DEBUG",
    "CLOUDSDK_AUTH_LOGIN_CONFIG_FILE", "CLOUDSDK_CORE_LOG_HTTP", "CLOUDSDK_CORE_VERBOSITY",
}


class Blocked(Exception):
    def __init__(self, code, exit_code=20):
        super().__init__(code)
        self.code, self.exit_code = code, exit_code


def need(condition, code):
    if not condition:
        raise Blocked(code)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()


def sha(value):
    return hashlib.sha256(value).hexdigest()


def google_personal_account(account):
    """Validate the supported CLI mailbox format, then compare domain labels.

    This is an identity-kind exclusion, not URL authorization. The native CLI
    and the bound actor fingerprint remain authoritative for authentication.
    """
    need(isinstance(account, str) and len(account) <= 318 and account.count("@") == 1,
         "GOOGLE_PERSONAL_LOGIN_REQUIRED")
    local, domain = account.split("@")
    need(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._+-]{0,63}", local)
         and not local.endswith(".") and ".." not in local and len(domain) <= 253,
         "GOOGLE_PERSONAL_LOGIN_REQUIRED")
    labels = domain.lower().split(".")
    need(len(labels) >= 2 and all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
                                for label in labels), "GOOGLE_PERSONAL_LOGIN_REQUIRED")
    need(labels[-2:] != ["gserviceaccount", "com"], "GOOGLE_PERSONAL_LOGIN_REQUIRED")
    return account


def decode(value, limit):
    need(isinstance(value, str) and len(value) <= limit * 2, "VAULT_ENCODING_INVALID")
    try:
        data = base64.b64decode(value, validate=True)
    except ValueError:
        raise Blocked("VAULT_ENCODING_INVALID") from None
    need(len(data) <= limit, "VAULT_SIZE_LIMIT")
    return data


def regular(path, private=False, limit=MAX_FILE):
    s = path.lstat()
    need(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid() and s.st_nlink == 1, "UNSAFE_REGULAR_FILE")
    need(s.st_size <= limit, "FILE_SIZE_LIMIT")
    if private:
        need(not s.st_mode & 0o077, "PRIVATE_FILE_PERMISSIONS_REQUIRED")


def private_directory(path):
    path = Path(os.path.abspath(path))
    for ancestor in [*reversed(path.parents), path]:
        if ancestor.exists() or ancestor.is_symlink():
            need(not ancestor.is_symlink() and ancestor.is_dir(), "UNSAFE_DIRECTORY_ANCESTRY")
    path.mkdir(parents=True, mode=0o700, exist_ok=True)
    s = path.stat()
    need(s.st_uid == os.geteuid() and not s.st_mode & 0o077, "PRIVATE_DIRECTORY_REQUIRED")
    return path


def atomic(path, data):
    need(not path.is_symlink(), "UNSAFE_OUTPUT")
    fd, name = tempfile.mkstemp(prefix=".sealed-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, path)
        fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def crypto():
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
        from cryptography.exceptions import InvalidTag
    except ImportError:
        raise Blocked("EXISTING_VENV_CRYPTOGRAPHY_REQUIRED_NO_INSTALL") from None
    return AESGCM, Scrypt, InvalidTag


def verify_venv():
    need(Path(os.path.abspath(sys.prefix)) == VENV and sys.prefix != sys.base_prefix
         and Path(os.path.abspath(sys.executable)) == VENV / "bin/python", "EXISTING_ACODE_VENV_REQUIRED")
    cfg = (VENV / "pyvenv.cfg").read_text()
    values = {k.strip().lower(): v.strip().lower() for k, v in
              (line.split("=", 1) for line in cfg.splitlines() if "=" in line)}
    need(values.get("include-system-site-packages") == "false", "VENV_SYSTEM_PACKAGES_DISABLED_REQUIRED")
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    crypto()


def load_core():
    if EMBEDDED_CORE:
        raw = zlib.decompress(decode(EMBEDDED_CORE, 2_000_000))
        need(len(raw) <= 2_000_000 and sha(raw) == EMBEDDED_CORE_SHA256, "AUDIT_CORE_INTEGRITY")
    else:
        path = Path(__file__).with_name("asset_audit.py")
        regular(path, limit=2_000_000)
        raw = path.read_bytes()
    module = types.ModuleType("cai_embedded_audit")
    module.__file__ = str(Path(__file__).with_name("asset_audit.py"))
    sys.modules[module.__name__] = module
    exec(compile(raw, module.__file__, "exec"), module.__dict__)
    return module


def tmpfs(path, mountinfo=None):
    """Require a kernel-reported tmpfs mount; never silently use disk /tmp."""
    real = Path(os.path.realpath(path))
    text = mountinfo if mountinfo is not None else Path("/proc/self/mountinfo").read_text()
    matches = []
    for line in text.splitlines():
        if " - " not in line:
            continue
        left, right = line.split(" - ", 1)
        fields = left.split()
        if len(fields) < 6:
            continue
        mount = Path(re.sub(r"\\([0-7]{3})", lambda m: chr(int(m.group(1), 8)), fields[4]))
        if real == mount or mount in real.parents:
            matches.append((len(str(mount)), right.split()[0]))
    return bool(matches) and max(matches)[1] == "tmpfs"


def ram_base():
    candidates = [os.environ.get("XDG_RUNTIME_DIR", ""), "/dev/shm", "/dev"]
    for value in candidates:
        if not value:
            continue
        path = Path(value)
        if path.is_absolute() and path.is_dir() and not path.is_symlink() and os.access(path, os.W_OK) and tmpfs(path):
            return path
    raise Blocked("VERIFIED_TMPFS_RUNTIME_UNAVAILABLE_NO_DISK_FALLBACK")


def bundle_valid(data):
    need(isinstance(data, dict) and set(data) == {"schema", "files", "actors"} and data["schema"] == 1, "BUNDLE_SCHEMA")
    need(isinstance(data["files"], dict) and set(data["files"]) <= FILES, "BUNDLE_PATH_NOT_ALLOWED")
    need(isinstance(data["actors"], dict) and set(data["actors"]) <= {"github", "google"}, "BUNDLE_ACTORS")
    for actor in data["actors"].values():
        need(isinstance(actor, str) and re.fullmatch(r"[a-f0-9]{64}", actor), "ACTOR_HASH_INVALID")
    total = 0
    for value in data["files"].values():
        total += len(decode(value, MAX_FILE))
    need(total <= MAX_BUNDLE, "BUNDLE_SIZE_LIMIT")


class Vault:
    def __init__(self, path, binding):
        self.path, self.binding = path, binding
        self.key = None
        self.salt = None
        self.data = {"schema": 1, "files": {}, "actors": {}}

    def derive(self, password, salt):
        need(isinstance(password, str) and 16 <= len(password) <= 1024, "PASSPHRASE_MINIMUM_16_CHARS")
        _, Scrypt, _ = crypto()
        return Scrypt(salt=salt, length=32, n=32768, r=8, p=1).derive(password.encode())

    def unlock(self, password):
        regular(self.path, private=True, limit=MAX_BUNDLE * 2)
        raw = json.loads(self.path.read_text())
        need(isinstance(raw, dict) and set(raw) == {"header", "ciphertext"}, "VAULT_SCHEMA")
        header = raw["header"]
        need(set(header) == {"schema", "binding", "kdf", "salt", "nonce"}
             and header["schema"] == "CAI_LOCAL_VAULT@1" and header["binding"] == self.binding
             and header["kdf"] == "scrypt-N32768-r8-p1", "VAULT_BINDING_OR_KDF")
        self.salt = decode(header["salt"], 16)
        nonce = decode(header["nonce"], 12)
        need(len(self.salt) == 16 and len(nonce) == 12, "VAULT_PARAMETERS")
        key = self.derive(password, self.salt)
        AESGCM, _, InvalidTag = crypto()
        try:
            plaintext = AESGCM(key).decrypt(nonce, decode(raw["ciphertext"], MAX_BUNDLE), canonical(header))
        except InvalidTag:
            raise Blocked("VAULT_LOCKED_WRONG_PASSPHRASE_OR_TAMPER") from None
        data = json.loads(plaintext)
        bundle_valid(data)
        self.key, self.data = key, data

    def create(self, password):
        need(not self.path.exists() and not self.path.is_symlink(), "VAULT_ALREADY_EXISTS")
        self.salt = secrets.token_bytes(16)
        self.key = self.derive(password, self.salt)
        self.save()

    def save(self):
        need(self.key is not None and self.salt is not None, "VAULT_LOCKED")
        bundle_valid(self.data)
        header = {"schema": "CAI_LOCAL_VAULT@1", "binding": self.binding,
                  "kdf": "scrypt-N32768-r8-p1", "salt": base64.b64encode(self.salt).decode(),
                  "nonce": base64.b64encode(secrets.token_bytes(12)).decode()}
        AESGCM, _, _ = crypto()
        plaintext = canonical(self.data)
        need(len(plaintext) <= MAX_BUNDLE - 16, "BUNDLE_SIZE_LIMIT")
        encrypted = AESGCM(self.key).encrypt(decode(header["nonce"], 12), plaintext, canonical(header))
        atomic(self.path, canonical({"header": header, "ciphertext": base64.b64encode(encrypted).decode()}) + b"\n")


class Session:
    def __init__(self, profile, root, core):
        self.profile, self.core = core.validate(profile), core
        self.root = private_directory(root)
        self.binding = sha(canonical({"repo": profile["repo"], "repo_id": profile["repo_id"],
                                     "project": profile["project_id"], "number": profile["project_number"]}))
        self.vault = Vault(self.root / "credentials.aesgcm", self.binding)
        self.runtime = None
        self.capture_failure = False

    def lock(self):
        fd = os.open(self.root / "session.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        handle = os.fdopen(fd, "rb+")
        st = os.fstat(handle.fileno())
        need(stat.S_ISREG(st.st_mode) and st.st_uid == os.geteuid() and not st.st_mode & 0o077, "SESSION_LOCK_UNSAFE")
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            handle.close()
            raise Blocked("SESSION_ALREADY_OPEN") from None
        return handle

    def environment(self, isolated=True, interactive=False):
        env = {k: v for k, v in os.environ.items() if k not in OVERRIDES and
               not k.startswith(("CLOUDSDK_API_ENDPOINT_OVERRIDES_", "GIT_CONFIG_KEY_", "GIT_CONFIG_VALUE_"))}
        for key in ("GIT_CONFIG_COUNT", "GIT_ASKPASS", "SSH_ASKPASS"):
            env.pop(key, None)
        env.update({"VIRTUAL_ENV": str(VENV), "PATH": str(VENV / "bin") + os.pathsep + os.environ.get("PATH", ""),
                    "CLOUDSDK_PYTHON": str(VENV / "bin/python"), "CLOUDSDK_PYTHON_SITEPACKAGES": "0",
                    "CLOUDSDK_CORE_LOG_HTTP": "false", "CLOUDSDK_CORE_VERBOSITY": "error",
                    "CLOUDSDK_CORE_DISABLE_FILE_LOGGING": "true", "CLOUDSDK_CORE_DISABLE_USAGE_REPORTING": "true",
                    "CLOUDSDK_COMPONENT_MANAGER_DISABLE_UPDATE_CHECK": "true", "GH_NO_UPDATE_NOTIFIER": "1",
                    "GH_HOST": "github.com", "GH_PAGER": "cat", "PAGER": "cat"})
        if isolated:
            need(self.runtime is not None, "SESSION_RUNTIME_REQUIRED")
            # Only the dedicated default configuration is archived. Inherited
            # account/project/config selectors must not redirect this session.
            for key in ("CLOUDSDK_CORE_ACCOUNT", "CLOUDSDK_CORE_PROJECT"):
                env.pop(key, None)
            env.update({"GH_CONFIG_DIR": str(self.runtime / "gh"), "CLOUDSDK_CONFIG": str(self.runtime / "gcloud"),
                        "CLOUDSDK_ACTIVE_CONFIG_NAME": "default",
                        "TMPDIR": str(self.runtime), "XDG_CACHE_HOME": str(self.runtime / "cache"),
                        "GIT_CONFIG_GLOBAL": str(self.runtime / "gitconfig"), "GIT_CONFIG_SYSTEM": "/dev/null"})
        if interactive:
            env.pop("GH_PROMPT_DISABLED", None)
            env["CLOUDSDK_CORE_DISABLE_PROMPTS"] = "false"
        else:
            env["GH_PROMPT_DISABLED"] = "1"
            env["CLOUDSDK_CORE_DISABLE_PROMPTS"] = "true"
        return env

    def call(self, args, isolated=True):
        need(args[0] in {"gh", "gcloud"} and shutil.which(args[0]), "EXISTING_CLI_REQUIRED")
        try:
            p = subprocess.run(args, stdin=subprocess.DEVNULL, capture_output=True, timeout=90,
                               env=self.environment(isolated), check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise Blocked("CLI_TRANSIENT_FAILURE_NO_AUTO_LOGIN") from None
        need(len(p.stdout) <= MAX_BUNDLE and len(p.stderr) <= 2_000_000, "CLI_OUTPUT_LIMIT")
        if p.returncode and args[0] == "gh" and any(code in p.stderr.lower() for code in (b"refresh_expired", b"http 401")):
            raise Blocked("REAUTH_REQUIRED_GH")
        if p.returncode and args[0] == "gcloud" and b"invalid_grant" in p.stderr.lower():
            raise Blocked("REAUTH_REQUIRED_GCLOUD")
        if p.returncode and b"to get started with github cli" in p.stderr.lower():
            raise Blocked("LOCAL_SESSION_NOT_CONFIGURED")
        need(p.returncode == 0, "CLI_READ_FAILED_RECONNECT_OR_ACCESS_CHECK_REQUIRED")
        return p.stdout

    def prepare(self):
        base = ram_base()
        marker = self.root / "runtime.json"
        if marker.exists():
            regular(marker, private=True, limit=4096)
            metadata = json.loads(marker.read_text())
            need(metadata.get("binding") == self.binding, "STALE_RUNTIME_BINDING_INVALID")
            prior = Path(metadata["path"])
            need(prior.parent == base and re.fullmatch(r"cai-auth-[a-f0-9]{24}", prior.name), "STALE_RUNTIME_PATH_INVALID")
            if prior.exists():
                need(not prior.is_symlink() and prior.is_dir() and prior.stat().st_uid == os.geteuid()
                     and not prior.stat().st_mode & 0o077, "STALE_RUNTIME_UNSAFE")
                # Preserve a rotated token left by a crash before cleaning RAM.
                self.runtime = prior
                self.checkpoint()
                shutil.rmtree(prior)
                self.runtime = None
            marker.unlink()
        self.runtime = base / ("cai-auth-" + secrets.token_hex(12))
        self.runtime.mkdir(mode=0o700)
        atomic(marker, canonical({"path": str(self.runtime), "binding": self.binding}))
        for directory in ("gh", "gcloud", "gcloud/configurations", "cache"):
            (self.runtime / directory).mkdir(mode=0o700, exist_ok=True)
        for name, value in self.vault.data["files"].items():
            need(name in FILES, "BUNDLE_PATH_NOT_ALLOWED")
            data = decode(value, MAX_FILE)
            # Repair only our known v2/v3 selector representation in RAM.
            # Keep credential bytes, actor bindings and original stores intact.
            if name == "gcloud/active_config" and data in (b"default\n", b"default\r\n"):
                data = b"default"
                print("GOOGLE_CONFIG=LEGACY_DEFAULT_SELECTOR_NORMALIZED")
            atomic(self.runtime / name, data)

    def sqlite_bytes(self, source):
        regular(source, limit=MAX_FILE)
        # WAL-aware read-only backup; no modification of the original store.
        target = self.runtime / ("snapshot-" + secrets.token_hex(8) + ".db")
        try:
            with contextlib.closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True, timeout=5)) as old:
                with contextlib.closing(sqlite3.connect(target)) as new:
                    old.backup(new)
            regular(target, limit=MAX_FILE)
            return target.read_bytes()
        finally:
            target.unlink(missing_ok=True)

    def checkpoint(self):
        files = {}
        for name in sorted(FILES):
            path = self.runtime / name
            if path.exists() or path.is_symlink():
                regular(path, limit=MAX_FILE)
                value = self.sqlite_bytes(path) if name.endswith(".db") else path.read_bytes()
                files[name] = base64.b64encode(value).decode()
        self.vault.data["files"] = files
        self.vault.save()

    def close(self):
        if self.runtime:
            try:
                self.checkpoint()
            except BaseException:
                print("VAULT=SAVE_FAILED_TMPFS_RECOVERY_REQUIRED")
                self.vault.key = None
                raise
            shutil.rmtree(self.runtime)
            (self.root / "runtime.json").unlink(missing_ok=True)
            self.runtime = None
        self.vault.key = None

    def identity(self, provider, importing=False):
        if provider == "github":
            raw = self.call(["gh", "api", "--hostname", "github.com", "user"], isolated=not importing)
            login = json.loads(raw).get("login", "")
            need(re.fullmatch(r"[A-Za-z0-9-]+", login), "GITHUB_IDENTITY_INVALID")
            expected = self.profile.get("github_login", self.profile["repo"].split("/")[0])
            need(login.lower() == expected.lower(), "GITHUB_ACTOR_MISMATCH")
            value = sha(login.lower().encode())
        else:
            raw = self.call(["gcloud", "auth", "list", "--filter=status:ACTIVE", "--format=json"], isolated=not importing)
            accounts = json.loads(raw)
            need(isinstance(accounts, list) and len(accounts) == 1, "GOOGLE_SINGLE_ACTIVE_ACCOUNT_REQUIRED")
            account = google_personal_account(accounts[0].get("account", ""))
            value = sha(account.encode())
        previous = self.vault.data["actors"].get(provider)
        need(not previous or previous == value, "VAULT_ACTOR_MISMATCH")
        return value

    def reuse(self, provider):
        need(provider not in self.vault.data["actors"], "PROVIDER_ALREADY_IMPORTED")
        actor = self.identity(provider, importing=True)
        if provider == "github":
            original = Path(os.environ.get("GH_CONFIG_DIR") or
                            str(Path(os.environ.get("XDG_CONFIG_HOME", str(Path.home() / ".config"))) / "gh"))
            path = original / "hosts.yml"
            regular(path, private=True)
            states = json.loads(self.call(["gh", "auth", "status", "--hostname", "github.com", "--json", "hosts"], isolated=False))
            entries = states.get("hosts", {}).get("github.com", [])
            need(isinstance(entries, list) and len(entries) == 1, "MULTIACCOUNT_PROFILE_REQUIRES_DEDICATED_LOGIN")
            # Status may itself rotate a refreshable credential: read afterwards.
            regular(path, private=True)
            text = path.read_text()
            need(re.findall(r"(?m)^([A-Za-z0-9_.-]+):\s*$", text) == ["github.com"], "MULTIHOST_PROFILE_REQUIRES_DEDICATED_LOGIN")
            need("oauth_token:" in text or "refresh_token:" in text, "EXTERNAL_KEYRING_REQUIRES_DEDICATED_LOGIN")
            atomic(self.runtime / "gh/hosts.yml", text.encode())
        else:
            raw = self.call(["gcloud", "info", "--format=value(config.paths.global_config_dir)"], isolated=False)
            original = Path(raw.decode().strip())
            need(original.is_absolute() and not original.is_symlink(), "GOOGLE_CONFIG_PATH_INVALID")
            database = original / "credentials.db"
            regular(database, private=True)
            with contextlib.closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True, timeout=5)) as connection:
                columns = {r[1] for r in connection.execute("PRAGMA table_info(credentials)")}
                need("account_id" in columns, "GOOGLE_STORE_SCHEMA_UNSUPPORTED_DEDICATED_LOGIN_REQUIRED")
                accounts = [r[0] for r in connection.execute("SELECT account_id FROM credentials")]
            need(len(accounts) == 1 and sha(accounts[0].encode()) == actor, "MULTIACCOUNT_STORE_REQUIRES_DEDICATED_LOGIN")
            atomic(self.runtime / "gcloud/credentials.db", self.sqlite_bytes(database))
            account = accounts[0]
            configuration = "[core]\naccount = " + account + "\nproject = " + self.profile["project_id"] + "\n"
            atomic(self.runtime / "gcloud/configurations/config_default", configuration.encode())
            atomic(self.runtime / "gcloud/active_config", b"default")
        # A readable original store is not proof that its isolated copy works.
        # Bind only after the actual dedicated CLI context agrees on identity.
        need(self.identity(provider) == actor, "IMPORTED_SESSION_IDENTITY_MISMATCH")
        self.vault.data["actors"][provider] = actor
        self.checkpoint()
        print(provider.upper() + "_SESSION=IMPORTED_ENCRYPTED_ORIGINAL_STORE_RETAINED")

    def connect(self, provider):
        need(sys.stdin.isatty() and sys.stdout.isatty(), "INTERACTIVE_LOGIN_DIRECT_TTY_REQUIRED_NO_ACOPY")
        if provider == "github":
            helptext = self.call(["gh", "auth", "login", "--help"])
            args = ["gh", "auth", "login", "--hostname", "github.com", "--web", "--git-protocol", "https", "--insecure-storage"]
            if b"--expiring" in helptext:
                args.append("--expiring")
                print("GITHUB_REFRESH=REQUESTED_PROVIDER_DEPENDENT")
            else:
                print("GITHUB_REFRESH=EXISTING_CLI_NO_EXPIRING_FLAG")
        else:
            args = ["gcloud", "auth", "login", "--force", "--no-launch-browser", "--project=" + self.profile["project_id"]]
        # Native device/redirect fallback; never replay a password or accept MFA.
        try:
            result = subprocess.run(args, env=self.environment(interactive=True), check=False)
            need(result.returncode == 0, "PROVIDER_LOGIN_NOT_COMPLETED")
            actor = self.identity(provider)
            self.vault.data["actors"][provider] = actor
        finally:
            self.checkpoint()
        print(provider.upper() + "_SESSION=BOUND_AND_ENCRYPTED")

    def run(self):
        session = self
        core = self.core
        reauthenticated = set()
        usable = set()
        for provider in self.vault.data["actors"]:
            try:
                self.identity(provider)
                usable.add("gh" if provider == "github" else "gcloud")
            except Blocked as error:
                tool = "gh" if provider == "github" else "gcloud"
                if error.code in {"REAUTH_REQUIRED_GH", "REAUTH_REQUIRED_GCLOUD"} and sys.stdin.isatty() and sys.stdout.isatty():
                    reauthenticated.add(tool)
                    try:
                        self.connect(provider)
                        self.identity(provider)
                        usable.add(tool)
                    except Blocked as failure:
                        print(provider.upper() + "_SESSION=ACTION_NEEDED:" + failure.code)
                else:
                    print(provider.upper() + "_SESSION=ACTION_NEEDED:" + error.code)
            finally:
                self.checkpoint()
        class CheckpointRunner(core.Runner):
            def call(self, argv, json_output=True):
                # Environment is supplied by the session context, not source data.
                if argv[0] in {"gh", "gcloud"} and argv[0] not in usable:
                    raise core.Stop("APP_SESSION_CONNECT_OR_READBACK_REQUIRED")
                try:
                    try:
                        return super().call(argv, json_output)
                    except core.Stop as error:
                        if error.code not in {"REAUTH_REQUIRED_GH", "REAUTH_REQUIRED_GCLOUD"}:
                            raise
                        if argv[0] in reauthenticated or not sys.stdin.isatty() or not sys.stdout.isatty():
                            raise
                        reauthenticated.add(argv[0])
                        session.connect("github" if argv[0] == "gh" else "google")
                        # This application runs only the audit's GET/read commands.
                        return super().call(argv, json_output)
                finally:
                    session.checkpoint()
        audit = core.Audit(self.profile, self.root / "audit", CheckpointRunner())
        saved = dict(os.environ)
        isolated = self.environment()
        try:
            os.environ.clear()
            os.environ.update(isolated)
            with audit.lock():
                result = audit.run()
        finally:
            os.environ.clear()
            os.environ.update(saved)
            self.checkpoint()
        print("APPLICATION_EXIT=" + str(result))
        print("CLIPBOARD_ACK=NOT_PROVEN")
        return result


def selftest():
    """Synthetic local crypto tests, executed only in the actual selected venv."""
    with tempfile.TemporaryDirectory() as name:
        root = Path(name)
        binding = sha(b"synthetic-repo-project")
        password = "synthetic vault test passphrase only"
        vault = Vault(root / "test.aesgcm", binding)
        vault.create(password)
        vault.data["files"]["gh/hosts.yml"] = base64.b64encode(b"synthetic-secret-never-live").decode()
        vault.save()
        first = vault.path.read_bytes()
        need(b"synthetic-secret-never-live" not in first, "SELFTEST_PLAINTEXT")
        vault.save()
        need(first != vault.path.read_bytes(), "SELFTEST_NONCE_REUSE")
        loaded = Vault(vault.path, binding)
        loaded.unlock(password)
        need(loaded.data == vault.data, "SELFTEST_ROUNDTRIP")
        try:
            Vault(vault.path, binding).unlock("wrong synthetic passphrase")
        except Blocked:
            pass
        else:
            raise Blocked("SELFTEST_WRONG_KEY_ACCEPTED")
        try:
            Vault(vault.path, sha(b"different-project")).unlock(password)
        except Blocked:
            pass
        else:
            raise Blocked("SELFTEST_CROSS_PROJECT_ACCEPTED")
        raw = json.loads(vault.path.read_text())
        encrypted = bytearray(decode(raw["ciphertext"], MAX_BUNDLE))
        encrypted[-1] ^= 1
        raw["ciphertext"] = base64.b64encode(encrypted).decode()
        atomic(vault.path, canonical(raw))
        try:
            Vault(vault.path, binding).unlock(password)
        except Blocked:
            pass
        else:
            raise Blocked("SELFTEST_TAMPER_ACCEPTED")
        try:
            bundle_valid({"schema": 1, "files": {"../outside": ""}, "actors": {}})
        except Blocked:
            pass
        else:
            raise Blocked("SELFTEST_TRAVERSAL_ACCEPTED")
    print("VAULT_SELFTEST=PASS:SYNTHETIC_7_CHECKS")
    identity_cases = (
        ("owner@example.test", True), ("gserviceaccount.com@example.test", True),
        ("owner@notgserviceaccount.com", True), ("owner@gserviceaccount.com.example.test", True),
        ("reader@gserviceaccount.com", False), ("reader@project.iam.gserviceaccount.com", False),
        ("reader@PROJECT.IAM.GSERVICEACCOUNT.COM", False), ("https://owner@example.test", False),
        ("owner@example.test:443", False), ("owner@example.test/extra", False),
        ("owner@example..test", False), ("owner@example.test\n", False),
    )
    for account, allowed in identity_cases:
        try:
            google_personal_account(account)
            actual = True
        except Blocked:
            actual = False
        need(actual == allowed, "SELFTEST_GOOGLE_DOMAIN_BOUNDARY")
    print("IDENTITY_SELFTEST=PASS:SYNTHETIC_" + str(len(identity_cases)) + "_CASES")


def report(root):
    path = root / "audit/report.json"
    regular(path, private=True, limit=2_000_000)
    data = json.loads(path.read_text())
    for name, task in data.get("tasks", {}).items():
        need(re.fullmatch(r"[a-z0-9_-]+", name), "REPORT_NAME_INVALID")
        need(task.get("status") in {"VERIFIED", "NOT_PROVEN", "BLOCKED", "ACTION_NEEDED", "UNCERTAIN"}
             and re.fullmatch(r"[A-Z0-9_]+", task.get("reason", "")), "REPORT_STATUS_INVALID")
        print(name.upper() + "=" + task["status"] + ":" + task["reason"])
    print("GOOGLE_APPROVAL=NOT_PROVEN")
    print("CLIPBOARD_ACK=NOT_PROVEN")


def main(argv=None):
    os.umask(0o077)
    core = None
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", type=Path)
    parser.add_argument("--private-dir", type=Path, default=Path("/public/.local/share/capital-ai-asset-audit"))
    parser.add_argument("--require-existing-vault", action="store_true",
                        help="Recovery start: never create or replace a missing vault")
    parser.add_argument("command", choices=("doctor", "selftest", "start", "report"))
    args = parser.parse_args(argv)
    try:
        verify_venv()
        if args.command == "doctor":
            print("ACODE_VENV=VERIFIED")
            print("CRYPTOGRAPHY=AVAILABLE")
            for cli in ("gh", "gcloud"):
                print(cli.upper() + "=" + ("AVAILABLE" if shutil.which(cli) else "NOT_AVAILABLE"))
            ram_base()
            print("CREDENTIAL_RUNTIME=KERNEL_TMPFS_AVAILABLE")
            print("KEY_STORAGE=PASSPHRASE_UNLOCKED_SESSION_NO_DISK_MASTER_KEY")
            selftest()
            return 0
        if args.command == "selftest":
            selftest()
            return 0
        if args.command == "report":
            report(args.private_dir)
            return 0
        need(sys.stdin.isatty() and sys.stdout.isatty(), "START_DIRECT_TTY_REQUIRED_NO_ACOPY")
        profile = json.loads(args.profile.read_text()) if args.profile else EMBEDDED_PROFILE
        need(profile is not None, "PROFILE_REQUIRED")
        core = load_core()
        session = Session(profile, args.private_dir, core)
        with session.lock():
            selftest()
            if session.vault.path.exists():
                print("VAULT_STATE=EXISTING")
                session.vault.unlock(getpass.getpass("Vault-Passphrase (lokal): "))
            else:
                need(not args.require_existing_vault, "EXISTING_VAULT_REQUIRED_NO_REINITIALIZATION")
                first = getpass.getpass("Neue Vault-Passphrase (mindestens 16 Zeichen): ")
                need(first == getpass.getpass("Vault-Passphrase wiederholen: "), "PASSPHRASE_CONFIRMATION_MISMATCH")
                session.vault.create(first)
                del first
            try:
                session.prepare()
                for provider in ("github", "google"):
                    if provider not in session.vault.data["actors"]:
                        try:
                            session.reuse(provider)
                        except (Blocked, OSError, ValueError, sqlite3.Error) as error:
                            code = error.code if isinstance(error, Blocked) else "EXISTING_STORE_UNAVAILABLE"
                            print(provider.upper() + "_SESSION=ACTION_NEEDED:" + code)
                            eligible = {"EXISTING_STORE_UNAVAILABLE", "MULTIHOST_PROFILE_REQUIRES_DEDICATED_LOGIN",
                                        "MULTIACCOUNT_PROFILE_REQUIRES_DEDICATED_LOGIN", "EXTERNAL_KEYRING_REQUIRES_DEDICATED_LOGIN",
                                        "MULTIACCOUNT_STORE_REQUIRES_DEDICATED_LOGIN", "PRIVATE_FILE_PERMISSIONS_REQUIRED",
                                        "GOOGLE_STORE_SCHEMA_UNSUPPORTED_DEDICATED_LOGIN_REQUIRED",
                                        "LOCAL_SESSION_NOT_CONFIGURED", "GOOGLE_SINGLE_ACTIVE_ACCOUNT_REQUIRED"}
                            if code in eligible:
                                try:
                                    session.connect(provider)
                                except Blocked as failure:
                                    print(provider.upper() + "_SESSION=ACTION_NEEDED:" + failure.code)
                session.run()
                print("Befehle: run | connect github | connect google | quit")
                while True:
                    command = input("CAI> ").strip()
                    if command == "quit":
                        break
                    try:
                        if command == "run":
                            session.run()
                        elif command in {"connect github", "connect google"}:
                            session.connect(command.split()[1])
                        else:
                            print("COMMAND=UNKNOWN")
                    except (Blocked, core.Stop) as error:
                        print("APPLICATION=ACTION_NEEDED:" + error.code)
            finally:
                session.close()
        print("VAULT=SEALED_SESSION_CLOSED")
        return 0
    except (Blocked,) as error:
        print("APPLICATION=BLOCKED:" + error.code)
        return error.exit_code
    except (OSError, ValueError, TypeError, KeyError, sqlite3.Error, EOFError):
        print("APPLICATION=BLOCKED:LOCAL_INPUT_OR_STORAGE_ERROR")
        return 20
    except KeyboardInterrupt:
        print("APPLICATION=INTERRUPTED_NO_AUTOMATIC_LOGIN_RETRY")
        return 130
    except Exception as error:
        if core and isinstance(error, core.Stop) and re.fullmatch(r"[A-Z0-9_]+", error.code):
            print("APPLICATION=BLOCKED:" + error.code)
            return error.exit_code
        # Never include provider responses, credential values or raw exceptions.
        print("APPLICATION=BLOCKED:UNEXPECTED_LOCAL_FAILURE")
        return 20


if __name__ == "__main__":
    sys.exit(main())

