"""Explicit trusted-worker CLI for an already implemented GitHub PR.

No CI workflow invokes this with write credentials. No cost, secret or provider
approval may be obtained from PR text, model output or this command itself.
"""
import argparse
import hashlib
import re
from datetime import datetime, timezone, timedelta
import json
import os
from pathlib import Path
import stat
from dataclasses import dataclass, replace

from auto_loop import Authority, execute_durable
from ba_runtime_binding import execute_with_telemetry
from provider_adapters import GitHubRenderActions, SafeHTTP, TrustedAssessment, sha, REPO
from continuous_pr_supervisor import Candidate
from worker_readiness import inspect_worker

_PRIVATE_ROOT = Path("/var/lib/capital-ai-agent")


@dataclass(frozen=True)
class TrustedHostBinding:
    """Pinned by an independently authenticated host adapter, never PR/model data.

    These selectors do not grant rights. The runtime authority reader is still
    required for every action. No binding/credential/assessment is generated here.
    """
    repository: str
    repository_id: int
    boot_id: str
    uid: int
    state_device: int
    state_inode: int


def _current_boot_id():
    return Path("/proc/sys/kernel/random/boot_id").read_text("ascii").strip()


def _verify_host_binding(binding):
    if (not isinstance(binding, TrustedHostBinding) or binding.repository != REPO
            or type(binding.repository_id) is not int or binding.repository_id != 1293009324
            or type(binding.uid) is not int or binding.uid != os.geteuid()
            or not isinstance(binding.boot_id, str)
            or re.fullmatch(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", binding.boot_id) is None
            or binding.boot_id != _current_boot_id()
            or type(binding.state_device) is not int or type(binding.state_inode) is not int):
        raise ValueError("trusted host identity not current")
    if _PRIVATE_ROOT.resolve(strict=True) != _PRIVATE_ROOT:
        raise ValueError("noncanonical worker root")
    info = _PRIVATE_ROOT.stat()
    if (info.st_dev, info.st_ino) != (binding.state_device, binding.state_inode):
        raise ValueError("worker state identity changed")
    if inspect_worker(_PRIVATE_ROOT)["status"] != "LOCAL_PERMISSIONS_VERIFIED":
        raise ValueError("private worker state not verified")


def assessment_from_private_file(path: str, *, pr_number: int):
    p = Path(path)
    if not p.is_absolute() or p.is_symlink():
        raise ValueError("trusted assessment must be an absolute regular file")
    checkout = Path(__file__).resolve().parents[2]
    if p.resolve().is_relative_to(checkout):
        raise ValueError("trusted assessment cannot live inside the repository")
    info = p.stat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError("trusted assessment must be private and owned by the worker")
    if info.st_size > 4096:
        raise ValueError("oversized assessment")
    record = json.loads(p.read_text("utf-8"))
    if not isinstance(record, dict) or record.get("schema") != "CAPITAL_AI_TRUSTED_PR_ASSESSMENT@1":
        raise ValueError("assessment contract invalid")
    if record.get("pr") != pr_number or not sha(record.get("head_sha")) or not sha(record.get("base_sha")):
        raise ValueError("assessment not bound to PR SHA")
    expiry = datetime.fromisoformat(record["expires_at"].replace("Z", "+00:00"))
    now = datetime.now(timezone.utc)
    if expiry.tzinfo is None or not now < expiry <= now + timedelta(minutes=15):
        raise ValueError("assessment must be current and expire within 15 minutes")
    flags = record.get("review") or {}
    if not isinstance(flags, dict):
        raise ValueError("assessment is not a review")
    result = TrustedAssessment(
        scope_complete=flags.get("scope_complete") is True,
        trust_boundaries_clear=flags.get("trust_boundaries_clear") is True,
        no_active_hold=flags.get("no_active_hold") is True,
        applicable_checks_green=flags.get("applicable_checks_green") is True,
    )
    return record, result


def checkpoint_task_id(user_task_id: str, pr_number: int, head_sha: str, *, merge: bool) -> str:
    """Deterministic namespace bound to one PR, immutable head and execution mode.

    A caller-provided task label is never a database basename. Identical
    labels cannot inherit another PR's VERIFIED or MERGED checkpoint.
    """
    if (not isinstance(user_task_id, str)
            or re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", user_task_id) is None
            or type(pr_number) is not int or not 1 <= pr_number <= 999999
            or not sha(head_sha) or type(merge) is not bool):
        raise ValueError("checkpoint scope invalid")
    payload = json.dumps(["CAPITAL_AI_CHECKPOINT@2", user_task_id, pr_number,
                          head_sha, merge], separators=(",", ":"))
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]
    return f"pr-{pr_number}-{digest}"


class _BoundProviderHTTP:
    """Revalidate again at the actual remote mutation, after all provider reads."""
    def __init__(self, http, admit, candidate):
        self.http, self.admit, self.candidate = http, admit, candidate

    def github(self, path, *, method="GET", body=None):
        if method != "GET":
            if (method != "PUT" or path != f"/pulls/{self.candidate.pr_number}/merge"
                    or body != {"sha": self.candidate.head_sha, "merge_method": "squash"}):
                raise ValueError("mutation outside bound PR")
            self.admit()
        return self.http.github(path, method=method, body=body)


class _BoundReviewedActions:
    """Fresh host/right/assessment checks inside the existing durable write lock."""
    def __init__(self, actions, admit):
        self.actions, self.admit = actions, admit

    def _call(self, name, state):
        try:
            authority = self.admit()
            if (name == "repair" and state.get("attempts", 0) > authority.max_repairs):
                raise ValueError("repair authority revoked")
        except Exception:
            # Do not retain private paths, provider exceptions or grant contents.
            return {"ok": False, "failure_class": "PERMISSION_STOP"}
        return getattr(self.actions, name)(state)

    def analyze(self, state):
        return self._call("analyze", state)

    def implement(self, state):
        return self._call("implement", state)

    def test(self, state):
        return self._call("test", state)

    def repair(self, state):
        return self._call("repair", state)

    def evidence(self, state):
        return self._call("evidence", state)

    def merge(self, state):
        return self._call("merge", state)


def execute_reviewed_candidate(candidate, *, http, host_binding, authority_reader):
    """One host-admitted merge cycle through the EXISTING reviewed-PR graph.

    The host injects its authenticated binding, scoped transport and current
    authority reader. No authorization is inferred from READY or a JSON field.
    No CLI, state or model argument is converted into one of these capabilities.
    This function does not install/start a worker or generate private approvals.
    Main deployment observation remains on its existing separate readback path.
    """
    denied = {"status": "BLOCKED", "stop_reason": "PERMISSION_STOP"}
    if not isinstance(candidate, Candidate) or not callable(authority_reader):
        return denied
    expected = None

    def admit():
        nonlocal expected
        _verify_host_binding(host_binding)
        record, assessment = assessment_from_private_file(
            str(_PRIVATE_ROOT / "approvals" / (str(candidate.pr_number) + ".json")),
            pr_number=candidate.pr_number)
        identity = (record["head_sha"], record["base_sha"])
        if (record["head_sha"] != candidate.head_sha or not assessment.approved()
                or (expected is not None and identity != expected)):
            raise ValueError("assessment scope changed")
        # This callback must consult real current host/provider authorization;
        # it is trusted code, never a permission flag supplied by graph state.
        authority = authority_reader(candidate, record["base_sha"])
        if (not isinstance(authority, Authority) or authority.read_only
                or not authority.allow_changes or not authority.allow_merge
                or authority.max_repairs > 2):
            raise ValueError("runtime authority not current")
        expected = identity
        return authority, assessment

    try:
        authority, assessment = admit()
        pr = http.github(f"/pulls/{candidate.pr_number}")
        if (pr.get("number") != candidate.pr_number or pr.get("draft") is not False
                or pr.get("head", {}).get("sha") != candidate.head_sha
                or pr.get("head", {}).get("repo", {}).get("full_name") != REPO
                or pr.get("base", {}).get("ref") != "main"
                or pr.get("base", {}).get("sha") != expected[1]
                or (pr.get("state") != "open" and pr.get("merged") is not True)):
            return denied
        transport = _BoundProviderHTTP(http, lambda: admit()[0], candidate)
        actions = GitHubRenderActions(transport, pr_number=candidate.pr_number,
                                      assessment=assessment, enable_merge=True,
                                      approved_head_sha=expected[0], approved_base_sha=expected[1])
        guarded = _BoundReviewedActions(actions, lambda: admit()[0])
        task = checkpoint_task_id("supervisor-reviewed", candidate.pr_number,
                                  candidate.head_sha, merge=True)
        # Narrow this cycle to merge; no deployment action or second scheduler.
        authority = replace(authority, observe_existing_deploy=False)
        return execute_with_telemetry(execute_durable, guarded, authority, task,
                                      str(_PRIVATE_ROOT / "checkpoints" / (task + ".sqlite3")))
    except Exception:
        return denied


class SeoReadbackActions:
    """Read-only action for an exact, already merged PR; no merge capability."""
    def __init__(self, http, pr_number, head_sha, merge_sha, reader):
        self.http, self.pr_number, self.head_sha, self.merge_sha = http, pr_number, head_sha, merge_sha
        self.reader = reader

    def analyze(self, state):
        pr = self.http.github(f"/pulls/{self.pr_number}")
        ok = (pr.get("number") == self.pr_number and pr.get("merged") is True
              and pr.get("base", {}).get("ref") == "main"
              and pr.get("head", {}).get("repo", {}).get("full_name") == REPO
              and pr.get("head", {}).get("sha") == self.head_sha
              and pr.get("merge_commit_sha") == self.merge_sha)
        return {"ok": ok}

    def evidence(self, state):
        if not self.analyze(state)["ok"]:
            return {"failure_class":"PERMISSION_STOP"}
        from seo_autopilot import project_seo_phases
        # Readback only: never infer a verified deployment from a CLI SHA.
        report = self.reader()
        if not self.analyze(state)["ok"]:
            return {"failure_class":"PERMISSION_STOP"}
        return {"seo_readback": project_seo_phases(report, self.merge_sha)}


def run_seo_readback(http, pr_number, task_id, *, reader):
    """Reuse the existing durable store; distinct mode prevents merge replay."""
    if inspect_worker(_PRIVATE_ROOT)["status"] != "LOCAL_PERMISSIONS_VERIFIED":
        raise ValueError("private worker state not verified")
    pr = http.github(f"/pulls/{pr_number}")
    head, merged = pr.get("head", {}).get("sha"), pr.get("merge_commit_sha")
    if pr.get("merged") is not True or not sha(merged) or not sha(head):
        raise ValueError("merged PR identity required")
    if not callable(reader):
        raise ValueError("trusted reader required")
    # Hash the task label with the merge SHA as well as immutable PR head.
    label = "seo-readback:" + hashlib.sha256((task_id + ":" + merged).encode()).hexdigest()
    task = checkpoint_task_id(label, pr_number, head, merge=False)
    actions = SeoReadbackActions(http, pr_number, head, merged, reader)
    if not actions.analyze({})["ok"]:
        raise ValueError("PR identity mismatch")
    result = execute_durable(actions, Authority(read_only=True), task,
                             str(_PRIVATE_ROOT / "checkpoints" / (task + ".sqlite3")))
    return {"status":result.get("status"),"seo_phases":result.get("seo_phases",{}),
            "checkpoint":task,"merge_sha":merged}


def public_seo_reader():
    """Fixed anonymous reader; do not inherit owner/provider credentials."""
    import subprocess
    root = Path(__file__).resolve().parents[2]
    env = {"PATH":"/usr/local/bin:/usr/bin:/bin","LC_ALL":"C",
           "LANGSMITH_TRACING":"false","LANGCHAIN_TRACING_V2":"false"}
    try:
        result = subprocess.run(["node","--experimental-strip-types","scripts/seo-production-readback.mjs","--markdown"],
                                cwd=root,env=env,stdin=subprocess.DEVNULL,capture_output=True,text=True,timeout=600,check=False)
        if result.returncode not in (0,1) or len(result.stdout)>1048576:
            return {}
        value = json.loads(result.stdout)
        return value if isinstance(value,dict) else {}
    except (OSError,ValueError,subprocess.TimeoutExpired):
        return {}


def main(*, improvement_observer=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--pr", type=int, required=True)
    parser.add_argument("--task-id", required=True)
    # Fixed, administrator-owned worker state directory; no CLI path injection.
    private_root = _PRIVATE_ROOT
    parser.add_argument("--merge", action="store_true")
    parser.add_argument("--seo-readback", action="store_true")
    parser.add_argument("--observe-existing-deploy", action="store_true")
    args = parser.parse_args()
    if args.merge:
        parser.error("Authenticated host execution required; use execute_reviewed_candidate")
    if args.observe_existing_deploy and not args.merge:
        parser.error("deployment observation requires a merged PR")
    token = os.environ.get("GITHUB_TOKEN", "")
    if not token:
        parser.error("GITHUB_TOKEN not configured in trusted worker")
    assessment = TrustedAssessment()
    http = SafeHTTP(github_token=token, render_token=os.environ.get("RENDER_API_KEY", ""))
    if args.seo_readback:
        result = run_seo_readback(http, args.pr, args.task_id, reader=public_seo_reader)
        print(json.dumps(result, sort_keys=True))
        if result["status"] != "READ_ONLY_COMPLETE":
            raise SystemExit(2)
        return
    pr = http.github(f"/pulls/{args.pr}")
    record = None
    if args.merge:
        approval_path = private_root / "approvals" / (str(args.pr) + ".json")
        record, assessment = assessment_from_private_file(str(approval_path), pr_number=args.pr)
        if not assessment.approved():
            parser.error("trusted assessment is not complete")
        if pr.get("head", {}).get("sha") != record["head_sha"] or pr.get("base", {}).get("sha") != record["base_sha"]:
            parser.error("approval stale: PR head or base changed")
    adapter = GitHubRenderActions(
        http, pr_number=args.pr, assessment=assessment, enable_merge=args.merge,
        approved_head_sha=record["head_sha"] if record else None,
        approved_base_sha=record["base_sha"] if record else None,
    )
    authority = Authority(
        read_only=not args.merge,
        allow_changes=args.merge,
        allow_merge=args.merge,
        observe_existing_deploy=args.observe_existing_deploy,
    )
    checkpoint_id = checkpoint_task_id(args.task_id, args.pr,
                                       pr.get("head", {}).get("sha"), merge=args.merge)
    checkpoint_path = private_root / "checkpoints" / (checkpoint_id + ".sqlite3")
    if improvement_observer is not None and not callable(improvement_observer):
        parser.error("trusted improvement callback required")
    result = execute_durable(adapter, authority, checkpoint_id, str(checkpoint_path),
                             improvement_observer=improvement_observer if args.merge else None)
    # Never log raw responses or credentials.
    print(json.dumps({"task_id": args.task_id, "status": result["status"],
                      "merge_sha": result.get("merge_sha"), "history": result.get("history")}))
    if result["status"] not in ("VERIFIED", "MERGED", "READ_ONLY_COMPLETE"):
        raise SystemExit(2)


if __name__ == "__main__":
    main()
