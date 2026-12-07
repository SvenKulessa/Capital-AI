#!/bin/sh
# Use only the existing Acode venv and existing device CLI resources.
# No activation script, installation, alternate interpreter or remote execution.
set -eu
audit_venv=/public/.local/share/capital-ai-oci-readonly/venv
audit_runner=/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared/2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_AUDIT_v1.py
audit_python="$audit_venv/bin/python"
if [ ! -x "$audit_python" ]; then
    printf '%s\n' 'ACODE_VENV=BLOCKED:EXISTING_INTERPRETER_UNAVAILABLE'
    exit 20
fi
VIRTUAL_ENV="$audit_venv"
PATH="$audit_venv/bin:$PATH"
CLOUDSDK_PYTHON="$audit_python"
CLOUDSDK_PYTHON_SITEPACKAGES=0
export VIRTUAL_ENV PATH CLOUDSDK_PYTHON CLOUDSDK_PYTHON_SITEPACKAGES
if [ "$#" -eq 0 ]; then
    set -- run
fi
exec "$audit_python" -I -B - "$audit_venv" "$audit_runner" "$@" <<'VENV_PYTHON'
import hashlib
import os
from pathlib import Path
import shutil
import sys

venv, runner = Path(sys.argv[1]), Path(sys.argv[2])
expected = "dd3949e5dffa20fb686af5ea535aed2869222d8ddba2ae5802d0ac6a4e10d743"
if (Path(os.path.abspath(sys.prefix)) != venv
        or sys.prefix == sys.base_prefix
        or Path(os.path.abspath(sys.executable)) != venv / "bin/python"):
    print("ACODE_VENV=BLOCKED:INTERPRETER_MISMATCH")
    sys.exit(20)
try:
    config = (venv / "pyvenv.cfg").read_text(encoding="utf-8")
    settings = dict(line.split("=", 1) for line in config.splitlines() if "=" in line)
    isolated = {k.strip().lower(): v.strip().lower() for k, v in settings.items()}
    if isolated.get("include-system-site-packages") != "false":
        raise ValueError("isolation")
    if runner.is_symlink() or not runner.is_file():
        raise ValueError("runner")
    if hashlib.sha256(runner.read_bytes()).hexdigest() != expected:
        raise ValueError("integrity")
except (OSError, ValueError):
    print("ACODE_VENV=BLOCKED:ISOLATION_OR_RUNNER_INTEGRITY")
    sys.exit(20)
print("ACODE_VENV=VERIFIED:EXISTING_ISOLATED_INTERPRETER", flush=True)
print("RUNNER_SHA256=VERIFIED", flush=True)
for tool in ("gh", "gcloud"):
    print(tool.upper() + "_CLI=" + ("AVAILABLE" if shutil.which(tool) else "NOT_AVAILABLE"), flush=True)
print("AUTHENTICATION=NOT_PROVEN", flush=True)
# The audit reports absent CLIs or credentials and continues independent work.
# gcloud inherits CLOUDSDK_PYTHON bound to this same existing venv interpreter.
os.execv(str(venv / "bin/python"), [str(venv / "bin/python"), "-I", "-B", str(runner), *sys.argv[3:]])
VENV_PYTHON
