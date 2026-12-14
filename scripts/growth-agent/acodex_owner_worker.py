"""Owner-run AcodeX replacement session; reuses the existing runner and graph.

No Agent007 identity, inherited provider tokens, scheduler, merge or service
activation. --prepare creates only missing private directories. --run-readonly
uses the explicitly selected existing GitHub Owner account and existing venv.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys

from worker_readiness import inspect_worker

REPO = "SvenKulessa/Capital-AI"
OWNER = "SvenKulessa"
WORKER_ID = "OWNER_ENGINEERING"
ROOT = Path(__file__).resolve().parents[2]
STATE = Path("/var/lib/capital-ai-agent")
spec = importlib.util.spec_from_file_location(
    "acodex_existing_runner", ROOT / "scripts/platform/acodex-local-trust-evidence.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def command(args, *, env=None, cwd=ROOT, timeout=30):
    result = subprocess.run(args, env=env, cwd=cwd, stdin=subprocess.DEVNULL,
                            capture_output=True, text=True, timeout=timeout, close_fds=True)
    if result.returncode or len(result.stdout) > 16384:
        raise ValueError("COMMAND_NOT_PROVEN")
    return result.stdout.strip()


def verify_checkout(expected_head):
    if not isinstance(expected_head, str) or re.fullmatch(r"[a-f0-9]{40}", expected_head) is None:
        raise ValueError("EXACT_SOURCE_SHA_REQUIRED")
    # Do not let inherited GIT_DIR/GIT_CONFIG/PATH select another repository
    # or executable. Only the checkout's own origin participates in binding.
    git_env = {"PATH": audit.SAFE_PATH, "LC_ALL": "C", "HOME": str(Path.home()),
               "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull}
    origin = command(["git", "config", "--get", "remote.origin.url"], env=git_env)
    if origin not in (f"https://github.com/{REPO}", f"https://github.com/{REPO}.git",
                       f"git@github.com:{REPO}.git"):
        raise ValueError("REPOSITORY_IDENTITY_MISMATCH")
    if command(["git", "rev-parse", "HEAD"], env=git_env) != expected_head:
        raise ValueError("SOURCE_SHA_MISMATCH")
    if command(["git", "status", "--porcelain", "--untracked-files=no"], env=git_env):
        raise ValueError("TRACKED_SOURCE_DIRTY")


def prepare_state():
    """No chmod/chown/takeover, no lock unlink, no alternate checkpoint store."""
    parent = STATE.parent
    if parent.resolve(strict=True) != parent:
        raise ValueError("STATE_PARENT_NOT_CANONICAL")
    fd = os.open(parent, audit.DIR_FLAGS)
    try:
        info = os.fstat(fd)
        if info.st_uid not in (0, os.geteuid()) or info.st_mode & 0o022:
            raise ValueError("STATE_PARENT_NOT_TRUSTED")
        rootfd = audit.private_child(fd, STATE.name)
        try:
            for name in ("checkpoints", "approvals"):
                os.close(audit.private_child(rootfd, name))
        finally:
            os.close(rootfd)
    finally:
        os.close(fd)


def owner_token_args(env):
    """Use the no-refresh flag, or stable pre-refresh GH CLI 2.40..2.102.

    GitHub introduced auto-refresh in 2.103. Unknown builds and modern builds
    without the safety flag stop before reading credentials. Never retry a
    failed token command with fewer safety options.
    """
    help_text = command(["gh", "auth", "token", "--help"], env=env)
    if not all(flag in help_text for flag in ("--hostname", "--user")):
        raise ValueError("GH_OWNER_SELECTION_UNSUPPORTED")
    args = ["gh", "auth", "token", "--hostname", "github.com", "--user", OWNER]
    if "--no-refresh" in help_text:
        return [*args, "--no-refresh"]
    version_text = command(["gh", "--version"], env=env).splitlines()[0]
    version = re.fullmatch(r"gh version (2)\.(\d+)\.(\d+)(?: \([^\r\n]*\))?", version_text)
    if version is None or not (2, 40, 0) <= tuple(map(int, version.groups())) < (2, 103, 0):
        raise ValueError("GH_NO_REFRESH_BEHAVIOR_NOT_PROVEN")
    return args


def owner_environment(home):
    """Select stored Owner credentials explicitly; never inherit game tokens.

    The token stays in this process/child environment, never command arguments,
    stdout, files, graph state or a new credential store. No login or refresh.
    """
    if audit.metadata(home, "dir") != "VERIFIED_METADATA":
        raise ValueError("OWNER_HOME_NOT_PRIVATE")
    gh_env = {"PATH": audit.SAFE_PATH, "HOME": str(home), "LC_ALL": "C",
              "GH_HOST": "github.com", "GH_PROMPT_DISABLED": "1"}
    token = command(owner_token_args(gh_env), env=gh_env)
    if not token or any(char.isspace() for char in token):
        raise ValueError("OWNER_TOKEN_NOT_PROVEN")
    api_env = {**gh_env, "GH_TOKEN": token}
    login = json.loads(command(["gh", "api", "--hostname", "github.com", "user"], env=api_env))
    repo = json.loads(command(["gh", "api", "--hostname", "github.com", f"repos/{REPO}"], env=api_env))
    if (login.get("login") != OWNER or repo.get("id") != 1293009324
            or repo.get("full_name") != REPO or repo.get("owner", {}).get("login") != OWNER
            or repo.get("permissions", {}).get("pull") is not True):
        raise ValueError("OWNER_SESSION_OR_REPOSITORY_NOT_VERIFIED")
    env = audit.runner_environment(home / ".acodex-runner")
    env.update(GITHUB_TOKEN=token, PYTHONDONTWRITEBYTECODE="1",
               LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false",
               LANGGRAPH_STRICT_MSGPACK="true")
    return env


def run_readonly(pr, home, *, seo=False):
    if type(pr) is not int or not 1 <= pr <= 999999:
        raise ValueError("INVALID_PR")
    if sys.prefix == sys.base_prefix:
        raise ValueError("EXISTING_VENV_REQUIRED_NO_INSTALL_PERFORMED")
    if inspect_worker(STATE)["status"] != "LOCAL_PERMISSIONS_VERIFIED":
        raise ValueError("WORKER_STATE_NOT_PREPARED")
    if audit.prepare_runner(home) != "VERIFIED_PRIVATE_DIRS_AND_ENV_PROBE":
        raise ValueError("PRIVATE_RUNNER_NOT_PREPARED")
    env = owner_environment(home)
    # Existing foreground entrypoint, no --merge, no new daemon or scheduler.
    args = [sys.executable, "-B", str(ROOT / "scripts/growth-agent/run_reviewed_pr.py"),
            "--pr", str(pr), "--task-id", f"owner-engineering:{pr}"]
    if seo:
        args.append("--seo-readback")
    raw = command(args, env=env, timeout=660 if seo else 120)
    result = json.loads(raw)
    if seo:
        if result.get("status") != "READ_ONLY_COMPLETE":
            raise ValueError("SEO_READBACK_NOT_PROVEN")
        return {"workerId":WORKER_ID,"mode":"READ_ONLY","pr":pr,"seoPhases":result.get("seo_phases",{}),
                "checkpoint":result.get("checkpoint"),"providerMutation":False}
    if result.get("status") != "READ_ONLY_COMPLETE" or result.get("merge_sha"):
        raise ValueError("READ_ONLY_CYCLE_NOT_PROVEN")
    return {"workerId": WORKER_ID, "mode": "READ_ONLY", "pr": pr,
            "cycleStatus": "READ_ONLY_COMPLETE", "providerMutation": False}


def verify_cap146_git_binding(main_sha, head_sha):
    """Read the exact local commit tree, independently of the API's Contents response."""
    from domain_profile_binding import SOURCES
    if not all(isinstance(x, str) and re.fullmatch(r"[a-f0-9]{40}", x)
               for x in (main_sha, head_sha)):
        raise ValueError("EXACT_SOURCE_SHA_REQUIRED")
    git_env = {"PATH": audit.SAFE_PATH, "LC_ALL": "C", "HOME": str(Path.home()),
               "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull,
               "GIT_GRAFT_FILE": os.devnull, "GIT_NO_LAZY_FETCH": "1"}
    git = ["git", "--no-replace-objects", "--literal-pathspecs"]
    try:
        command([*git, "merge-base", "--is-ancestor", main_sha, head_sha], env=git_env)
    except ValueError:
        raise ValueError("CAP146_MAIN_ANCESTRY_NOT_PROVEN") from None
    tree = {}
    entries = command([*git, "ls-tree", "-r", head_sha, "--", *SOURCES], env=git_env)
    for entry in entries.splitlines():
        match = re.fullmatch(r"100644 blob ([a-f0-9]{40})\t(.+)", entry)
        if match is None or match[2] not in SOURCES or match[2] in tree:
            raise ValueError("CAP146_PROFILE_TREE_NOT_PROVEN")
        tree[match[2]] = match[1]
    if set(tree) != set(SOURCES):
        raise ValueError("CAP146_PROFILE_TREE_NOT_PROVEN")
    return tree


def inspect_cap146(expected_head, expected_main, home):
    """Explicit foreground inspection; no scheduler, state writes or merge."""
    from cap146_host import ProfileSourceReader, inspect_host
    from provider_adapters import SafeHTTP
    if sys.prefix == sys.base_prefix:
        raise ValueError("EXISTING_VENV_REQUIRED_NO_INSTALL_PERFORMED")
    if inspect_worker(STATE)["status"] != "LOCAL_PERMISSIONS_VERIFIED":
        raise ValueError("WORKER_STATE_NOT_PREPARED")
    verify_checkout(expected_head)
    env = owner_environment(home)
    reader = ProfileSourceReader(SafeHTTP(github_token=env["GITHUB_TOKEN"]))
    return inspect_host(ROOT, reader=reader, expected_main=expected_main,
                        expected_head=expected_head, verify_checkout=verify_checkout,
                        verify_git_binding=verify_cap146_git_binding)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--expected-head", required=True)
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--prepare", action="store_true")
    actions.add_argument("--inspect-cap146", metavar="EXPECTED_MAIN_SHA")
    actions.add_argument("--run-readonly", type=int, metavar="PR")
    actions.add_argument("--run-seo-readback", type=int, metavar="MERGED_PR")
    args = parser.parse_args()
    try:
        verify_checkout(args.expected_head)
        if args.prepare:
            prepare_state()
        if args.inspect_cap146 is not None:
            result = inspect_cap146(args.expected_head, args.inspect_cap146, Path.home())
        elif args.run_readonly is not None:
            result = run_readonly(args.run_readonly, Path.home())
        elif args.run_seo_readback is not None:
            result = run_readonly(args.run_seo_readback, Path.home(), seo=True)
        else:
            result = {"workerId": WORKER_ID, "sourceSha": args.expected_head,
                      "readiness": inspect_worker(STATE),
                      "runningWorker": "NOT_PROVEN", "providerPermissions": "NOT_PROVEN"}
        print(json.dumps(result, sort_keys=True))
    except Exception:
        # No tokens, gh stderr, provider dumps or untrusted exception text.
        print(json.dumps({"workerId": WORKER_ID, "status": "BLOCKED",
                          "reason": "OWNER_WORKER_PRECONDITION_NOT_PROVEN"}))
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
