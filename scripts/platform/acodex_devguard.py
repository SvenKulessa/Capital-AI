"""DevGuard v1: owner-run AcodeX audit, never an apply or deletion command."""
import argparse
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import sys
import types

SOURCE_BASE = "af935805dbedafc7bb08f606bd7add051e0118b7"
PINS = {
    "acodex_architecture_policy": ("acodex_architecture_policy.py", "9cfb912a0173bcf5707f50f2dcb7519c995caf716781d0d5a55d6fefc0bd270a"),
    "acodex_secure_cleaner": ("acodex_secure_cleaner.py", "a7f96954fc9a1c3df31f195847373534880b28880d989914fdc0ac21ff8f7b32"),
    "acodex_session_security": ("acodex-session-security.py", "4a3310dd621a5936df0e3e881f3a5274af2a52ff83d62718f0b09962bfdb085e"),
}
VENV = "/public/.local/share/capital-ai-oci-readonly/venv"
EXPORTS = "/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/exports"
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC


def read_sources(directory):
    path = Path(directory)
    if not path.is_absolute() or ".." in path.parts:
        raise ValueError("SOURCE_PATH")
    fd = os.open("/", DIR_FLAGS)
    try:
        for part in path.parts[1:]:
            child = os.open(part, DIR_FLAGS, dir_fd=fd)
            os.close(fd)
            fd = child
        result = {}
        for module, (filename, expected) in PINS.items():
            f = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC, dir_fd=fd)
            with os.fdopen(f, "rb") as stream:
                meta = os.fstat(stream.fileno())
                if not stat.S_ISREG(meta.st_mode) or meta.st_size > 65536:
                    raise ValueError("SOURCE_TYPE")
                data = stream.read(65537)
            if hashlib.sha256(data).hexdigest() != expected:
                raise ValueError("SOURCE_DIGEST")
            result[module] = data
        return result
    finally:
        os.close(fd)


def load_sources(sources):
    # All bytes were independently pinned before any module is executed.
    modules = {}
    for name in PINS:
        module = types.ModuleType(name)
        module.__file__ = PINS[name][0]
        sys.modules[name] = module
        exec(compile(sources[name], module.__file__, "exec"), module.__dict__)
        modules[name] = module
    return modules


def security_scan(security):
    # Existing audit's output is not forwarded verbatim. No install or session flags.
    previous = sys.argv
    buffer = io.StringIO()
    try:
        sys.argv = ["acodex-session-security.py"]
        with contextlib.redirect_stdout(buffer), contextlib.redirect_stderr(buffer):
            rc = security.main()
    finally:
        sys.argv = previous
    counts = {}
    for line in buffer.getvalue().splitlines():
        key, sep, value = line.partition("=")
        if sep and key in {"PACKAGES_SCANNED", "PACKAGES_WITHOUT_SECDB_MATCH", "CVE_CANDIDATES", "APK_AUDIT_EXIT"} and value.isascii() and value.isdecimal() and len(value) <= 9:
            counts[key] = int(value)
    return {"status": "LIMITED_SCAN_COMPLETE" if rc == 0 else "REVIEW_REQUIRED", "exit": rc, "counts": counts}


def run(args):
    receipt = {"schema": "CAPITAL_AI_DEVGUARD@1", "checkpoint": "DEVGUARD_E23",
               "source_base": SOURCE_BASE, "mode": "READ_ONLY", "files_deleted": 0,
               "files_moved": 0, "drive_mutations": 0, "cleanup_authority": False,
               "backup_restore": {"status": "HOLD", "encryption": "AGE_EXISTING_CONTRACT",
                                  "restore": "NOT_PROVEN", "recovery_required": True},
               "drive_review": "PR1189_NOT_PROVEN", "drive_sync": "EXISTING_PULL_ONLY",
               "langgraph": "NOT_STARTED", "deployment": "NOT_ATTEMPTED"}
    try:
        if not sys.flags.isolated or not sys.dont_write_bytecode:
            raise ValueError("INTERPRETER_FLAGS")
        if sys.prefix != VENV or sys.prefix == sys.base_prefix:
            raise ValueError("VENV_CONTEXT")
        os.umask(0o077)
        sources = read_sources(args.source_dir)
        modules = load_sources(sources)
        receipt["source_integrity"] = "VERIFIED"
        security = modules["acodex_session_security"]
        security.environment_selftest()
        security.tls_context()
        receipt["local_tls_context"] = "VERIFIED"
        receipt["security"] = security_scan(security) if args.security_scan else {"status": "NOT_REQUESTED"}
        receipt["cleaner"] = modules["acodex_secure_cleaner"].inventory(EXPORTS) if args.exports_confirmed else {"status": "SCOPE_NOT_CONFIRMED"}
        receipt["status"] = "REVIEW_REQUIRED"
        return receipt, 2
    except Exception:
        receipt["status"] = "BLOCKED"
        return receipt, 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", required=True, help="Absolute path to pinned scripts/platform checkout")
    parser.add_argument("--security-scan", action="store_true", help="Explicit Alpine SecDB audit using existing HTTPS provider")
    parser.add_argument("--exports-confirmed", action="store_true", help="Owner confirms dedicated exports-only folder, not a sync or active work root")
    args = parser.parse_args()
    receipt, rc = run(args)
    print(json.dumps(receipt, sort_keys=True, ensure_ascii=True))
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
