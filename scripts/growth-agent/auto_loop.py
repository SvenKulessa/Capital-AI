"""Bounded, evidence-gated LangGraph agent execution loop for trusted adapters.

No provider, GitHub, Render, database or shell tools are invoked by this module.
Only explicitly injected trusted actions can cause side effects. Not a scheduler.
"""
from __future__ import annotations

from contextlib import contextmanager, ExitStack
from dataclasses import dataclass
import os
import re
from typing import TypedDict
from hygiene_lifecycle import observe_handoff, finish_lifecycle
from healthz_receipt import project_receipt
from execution_telemetry import ExecutionTelemetry

from domain_profile_binding import BoundDomainTask, REPOSITORY, bind_domain_task, load_domain_profiles

os.environ["LANGGRAPH_STRICT_MSGPACK"] = "true"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"



class LoopState(TypedDict, total=False):
    task_id: str
    domain: str
    query: str
    bundle_sha256: str
    profile_sha256: str
    profile_skills: list[str]
    status: str
    attempts: int
    evidence: dict
    checks_passed: bool
    merge_sha: str
    observed_sha: str
    history: list[str]
    failure_class: str
    stop_reason: str
    failure_fingerprint: str
    repair_fingerprints: list[str]
    wait_phase: str
    hygiene_baseline: dict | None
    hygiene_lifecycle: dict
    improvement_handoff: dict
    healthz_receipt: dict | None
    seo_phases: dict


@dataclass(frozen=True)
class Authority:
    """Trusted caller-supplied, immutable scope. Never derive from PR text or state."""
    allow_changes: bool = False
    allow_merge: bool = False
    observe_existing_deploy: bool = False
    read_only: bool = False
    max_repairs: int = 2

    def __post_init__(self):
        if not 0 <= self.max_repairs <= 3:
            raise ValueError("max_repairs must be between 0 and 3")


HARD_STOPS = frozenset({"SECURITY_STOP", "PERMISSION_STOP", "COST_STOP",
                        "DATA_INTEGRITY_STOP", "LICENSE_STOP"})
FAILURE_CLASSES = HARD_STOPS | {"CI_FAILURE", "API_FAILURE", "NETWORK_FAILURE",
                                "ADAPTER_UNAVAILABLE", "CI_PENDING", "DEPLOY_PENDING"}
WAIT_PHASES = {"test": "CI_PENDING", "observe": "DEPLOY_PENDING"}

REQUIRED_CHECKS = ("Docker Security Gate", "Domain Governance")
EVIDENCE_KEYS = ("base_sha", "head_sha", "checks", "applicable_checks_green",
                 "mergeable", "trust_boundaries_clear", "scope_complete",
                 "current_main", "no_active_hold", "run_ids")


def _sha(value: object) -> bool:
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{40}", value) is not None


def merge_evidence_verified(evidence: object) -> bool:
    """Positive evidence only. Missing/failed/cancelled/skipped is never approval."""
    if not isinstance(evidence, dict):
        return False
    if not (_sha(evidence.get("base_sha")) and _sha(evidence.get("head_sha"))):
        return False
    checks = evidence.get("checks")
    if not isinstance(checks, dict) or any(checks.get(check) != "success" for check in REQUIRED_CHECKS):
        return False
    return all(evidence.get(key) is True for key in
               ("applicable_checks_green", "mergeable", "trust_boundaries_clear",
                "scope_complete", "current_main", "no_active_hold"))


def build_graph(actions, authority: Authority, *, checkpointer=None, interrupt_after=None,
                bound_task: BoundDomainTask | None = None, repo_root=None, hygiene_observer=None,
                telemetry: ExecutionTelemetry | None = None):
    """Compile LangGraph without granting authority to runtime inputs.

    Trusted actions: analyze, implement, test, repair, evidence, merge,
    observe_deployment, verify_runtime. Methods receive a snapshot of state
    and return dicts; missing/raising methods fail closed.
    """
    from langgraph.graph import START, END, StateGraph
    from langgraph.checkpoint.memory import InMemorySaver

    if bound_task is not None and (
            not isinstance(bound_task, BoundDomainTask) or repo_root is None
    ):
        raise ValueError("bound graph requires validated task and repository source")

    def binding_valid(state) -> bool:
        if bound_task is None:
            return True
        if not bound_task.matches_state(state):
            return False
        try:
            current = load_domain_profiles(repo_root)
            route = current["domains"][bound_task.domain]
            return (
                current["bundle_sha256"] == bound_task.bundle_sha256
                and route["profile_sha256"] == bound_task.profile_sha256
                and tuple(route["skills"]) == bound_task.skills
                and not current["permission_expansion"]
                and not current["provider_access"]
            )
        except (OSError, ValueError, KeyError, TypeError):
            return False

    def call(method, state):
        # Check the exact source-bound task before EVERY trusted adapter call,
        # including after an interrupted or resumed checkpoint.
        if not binding_valid(state):
            return {}
        fn = getattr(actions, method, None)
        if not callable(fn):
            return {}
        try:
            outcome = fn(dict(state))
            return outcome if isinstance(outcome, dict) else {}
        except Exception:
            # Deliberately never serialize error messages, provider payloads or secrets.
            return {}

    def event(state, step, **updates):
        if type(telemetry) is ExecutionTelemetry:
            try:
                telemetry.observe(state, step, updates)
            except Exception:
                # Optional analytics never changes the graph result or authority.
                telemetry.failed = True
        return {"history": [*state.get("history", []), step], **updates}

    def analyze(state):
        if not binding_valid(state):
            return event(state, "task_binding_denied", status="BLOCKED")
        ok = call("analyze", state).get("ok") is True
        return event(state, "analyze", status="ANALYZED" if ok else "BLOCKED")

    def implement(state):
        if authority.read_only or not authority.allow_changes:
            return event(state, "write_denied", status="BLOCKED")
        ok = call("implement", state).get("ok") is True
        return event(state, "implement", status="IMPLEMENTED" if ok else "BLOCKED")

    def test(state):
        if authority.read_only or not authority.allow_changes:
            return event(state, "test_denied", status="BLOCKED", stop_reason="PERMISSION_STOP", checks_passed=False)
        result = call("test", state)
        kind = result.get("failure_class")
        if not isinstance(kind, str) or kind not in FAILURE_CLASSES:
            kind = "CI_FAILURE"
        status = result.get("status")
        clean = dict(checks_passed=False, evidence={}, wait_phase="", failure_fingerprint="")
        if kind in HARD_STOPS:
            return event(state, "test_blocked", status="BLOCKED", failure_class=kind, stop_reason=kind, **clean)
        if status == "WAIT" and kind == "CI_PENDING" and result.get("passed") is not True:
            return event(state, "wait_ci", status="WAIT", failure_class=kind, stop_reason="", **{**clean, "wait_phase": "test"})
        if result.get("passed") is True and status in (None, "TESTED"):
            return event(state, "test", status="TESTED", checks_passed=True, stop_reason="", failure_class="", wait_phase="", failure_fingerprint="")
        if result.get("passed") is not False or status not in (None, "TEST_FAILED"):
            return event(state, "test_not_proven", status="NOT_PROVEN", failure_class="ADAPTER_UNAVAILABLE", stop_reason="NOT_PROVEN", **clean)
        fingerprint = result.get("failure_fingerprint")
        if not isinstance(fingerprint, str) or re.fullmatch(r"[0-9a-f]{64}", fingerprint) is None:
            fingerprint = "unclassified"
        repeated = fingerprint in state.get("repair_fingerprints", [])
        reason = ("NO_PROGRESS" if repeated else "RETRY_EXHAUSTED"
                  if state.get("attempts", 0) >= authority.max_repairs else "")
        return event(state, "test", status="TEST_FAILED", failure_class=kind, stop_reason=reason,
                     **{**clean, "failure_fingerprint": fingerprint})

    def repair(state):
        # Recheck authority and the current retry budget at the side-effect boundary:
        # a resumed checkpoint may have been routed under older permissions.
        if authority.read_only or not authority.allow_changes:
            return event(state, "repair_denied", status="BLOCKED", stop_reason="PERMISSION_STOP")
        if state.get("attempts", 0) >= authority.max_repairs:
            return event(state, "repair_budget_exhausted", status="BLOCKED", stop_reason="RETRY_EXHAUSTED")
        fingerprint = state.get("failure_fingerprint") or "unclassified"
        prior = state.get("repair_fingerprints", [])
        if state.get("status") != "TEST_FAILED" or fingerprint in prior or state.get("stop_reason"):
            return event(state, "repair_no_progress", status="BLOCKED", stop_reason="NO_PROGRESS")
        attempts = state.get("attempts", 0) + 1
        result = call("repair", {**state, "attempts": attempts})
        kind = result.get("failure_class")
        hard_stop = isinstance(kind, str) and kind in HARD_STOPS
        ok = result.get("ok") is True and not hard_stop
        return event(state, "repair", attempts=attempts, repair_fingerprints=[*prior, fingerprint],
                     status="REPAIRED" if ok else "BLOCKED",
                     stop_reason="" if ok else kind if hard_stop else "REPAIR_FAILED")

    def evidence(state):
        if not binding_valid(state):
            return event(state, "task_binding_denied", status="BLOCKED")
        raw = call("evidence", state)
        kind = raw.get("failure_class")
        if isinstance(kind, str) and kind in HARD_STOPS:
            return event(state, "evidence_denied", evidence={}, status="BLOCKED", stop_reason=kind)
        filtered = {key: raw[key] for key in EVIDENCE_KEYS if key in raw}
        if authority.read_only:
            status = "READ_ONLY_COMPLETE" if state.get("status") == "ANALYZED" else "BLOCKED"
        else:
            status = state.get("status", "NOT_PROVEN")
        extra = {}
        if authority.read_only and "seo_readback" in raw:
            value = raw["seo_readback"]
            allowed = {"E02": ("PASS","FAIL","NOT_PROVEN"), "E03": ("PASS","FAIL","NOT_PROVEN"),
                       "E06": ("SOURCE_SHA_MATCH","NOT_PROVEN")}
            if isinstance(value, dict):
                extra["seo_phases"] = {key: value.get(key) if value.get(key) in statuses else "NOT_PROVEN"
                                       for key, statuses in allowed.items()}
        return event(state, "evidence", evidence=filtered, status=status, **extra)

    def authorize(state):
        if (authority.read_only or not authority.allow_merge
                or state.get("status") != "TESTED"
                or not state.get("checks_passed")
                or not merge_evidence_verified(state.get("evidence"))):
            return event(state, "merge_not_authorized", status=(
                state.get("status") if state.get("status") in {"BLOCKED", "READ_ONLY_COMPLETE", "TEST_FAILED", "NOT_PROVEN"}
                else "MERGE_NOT_PROVEN"))
        return event(state, "merge_authorized", status="MERGE_READY")

    def merge(state):
        # A resumed checkpoint must not inherit a revoked merge authorization.
        if (authority.read_only or not authority.allow_merge
                or not merge_evidence_verified(state.get("evidence"))):
            return event(state, "merge_denied", status="BLOCKED")
        result = call("merge", state)
        # Adapter must use evidence.head_sha as GitHub's expected_head_sha.
        ok = (result.get("merged") is True and _sha(result.get("sha"))
              and result.get("expected_head_sha") == state["evidence"]["head_sha"])
        return event(state, "merge", status="MERGED" if ok else "BLOCKED",
                     merge_sha=result.get("sha") if ok else "")

    def observe(state):
        # Observe normal main-triggered deployment only; never trigger a manual deploy.
        if authority.read_only or not authority.observe_existing_deploy:
            return event(state, "observe_denied", status="BLOCKED", stop_reason="PERMISSION_STOP")
        result = call("observe_deployment", state)
        if (result.get("status") == "WAIT" and result.get("failure_class") == "DEPLOY_PENDING"
                and result.get("deployed") is not True):
            return event(state, "wait_deploy", status="WAIT", wait_phase="observe", failure_class="DEPLOY_PENDING", stop_reason="")
        sha = result.get("deployed_sha")
        ok = result.get("deployed") is True and sha == state.get("merge_sha")
        return event(state, "observe_deployment", status="DEPLOYED" if ok else "DEPLOYMENT_NOT_PROVEN",
                     observed_sha=sha if ok else "", wait_phase="", failure_class="")

    def verify(state):
        if authority.read_only or not authority.observe_existing_deploy:
            return event(state, "verify_denied", status="BLOCKED", stop_reason="PERMISSION_STOP")
        result = call("verify_runtime", state)
        ok = result.get("verified") is True and result.get("deployed_sha") == state.get("merge_sha")
        # Only allowlisted evidence crosses the private graph checkpoint boundary.
        receipt = result.get("healthz_receipt")
        projected = project_receipt(receipt, receipt.get("requestId"), state.get("merge_sha")) if isinstance(receipt, dict) else None
        # Optional SEO projection from the existing trusted runtime adapter; never grants authority.
        seo_report = result.get("seo_report")
        extra = {}
        if isinstance(seo_report, dict):
            from seo_autopilot import project_seo_phases
            extra["seo_phases"] = project_seo_phases(seo_report, state.get("merge_sha"), trusted_deployment=ok)
            extra["seo_phases"]["E05"] = "CI_VERIFIED" if state.get("checks_passed") is True and merge_evidence_verified(state.get("evidence")) else "NOT_PROVEN"
            if extra["seo_phases"]["E06"] != "VERIFIED":
                ok = False
        return event(state, "verify_runtime", status="VERIFIED" if ok else "NOT_PROVEN",
                     healthz_receipt=projected, **extra)

    def after_analyze(s):
        if s["status"] == "BLOCKED":
            return "end"
        return "evidence" if authority.read_only else ("implement" if authority.allow_changes else "end")

    def after_test(s):
        if s["status"] == "WAIT":
            return "wait"
        if s["status"] != "TEST_FAILED" or s.get("stop_reason"):
            return "evidence"
        return "repair" if s.get("attempts", 0) < authority.max_repairs else "evidence"

    def wait(state):
        phase = state.get("wait_phase")
        allowed = (phase == "test" and authority.allow_changes and not authority.read_only
                   or phase == "observe" and authority.observe_existing_deploy and not authority.read_only)
        if (not allowed or not binding_valid(state) or state.get("status") != "WAIT"
                or WAIT_PHASES.get(phase) != state.get("failure_class")):
            return event(state, "resume_denied", status="BLOCKED", stop_reason="PERMISSION_STOP", wait_phase="")
        return event(state, "resume_wait")

    def hygiene_baseline(state):
        value = (observe_handoff(hygiene_observer, "baseline", state.get("task_id"))
                 if binding_valid(state) else None)
        return {"hygiene_baseline": value}

    def hygiene_finalize(state):
        task_id = state.get("task_id")
        allowed = (hygiene_observer is not None and binding_valid(state)
                   and state.get("status") != "WAIT"
                   and state.get("stop_reason") not in HARD_STOPS
                   and state.get("failure_class") not in HARD_STOPS)
        final = observe_handoff(hygiene_observer, "final", task_id) if allowed else None
        readback = (observe_handoff(hygiene_observer, "readback", task_id)
                    if final and binding_valid(state) else None)
        if not binding_valid(state):
            final = readback = None
        return {"hygiene_lifecycle": finish_lifecycle(
            task_id, state.get("hygiene_baseline"), final, readback)}

    builder = StateGraph(LoopState)
    # Explicit trusted observer only; no new execution authority.
    builder.add_node("hygiene_baseline", hygiene_baseline)
    builder.add_node("hygiene_finalize", hygiene_finalize)
    terminal = "hygiene_finalize" if hygiene_observer is not None else END
    builder.add_edge("hygiene_baseline", "analyze")
    builder.add_edge("hygiene_finalize", END)
    for name, node in (("analyze", analyze), ("implement", implement), ("test", test),
                       ("repair", repair), ("evidence", evidence), ("authorize", authorize),
                       ("merge", merge), ("observe", observe), ("verify", verify), ("wait", wait)):
        builder.add_node(name, node)
    builder.add_edge(START, "hygiene_baseline" if hygiene_observer is not None else "analyze")
    builder.add_conditional_edges("analyze", after_analyze,
                                  {"end": terminal, "evidence": "evidence", "implement": "implement"})
    builder.add_conditional_edges("implement",
                                  lambda s: "test" if s["status"] == "IMPLEMENTED" else "evidence",
                                  {"test": "test", "evidence": "evidence"})
    builder.add_conditional_edges("test", after_test, {"repair": "repair", "evidence": "evidence", "wait": "wait"})
    builder.add_conditional_edges("wait", lambda s: s["wait_phase"] if s["status"] == "WAIT" else "end",
                                  {"test": "test", "observe": "observe", "end": terminal})
    builder.add_conditional_edges("repair",
                                  lambda s: "test" if s["status"] == "REPAIRED" else "evidence",
                                  {"test": "test", "evidence": "evidence"})
    builder.add_edge("evidence", "authorize")
    builder.add_conditional_edges("authorize",
                                  lambda s: "merge" if s["status"] == "MERGE_READY" else "end",
                                  {"merge": "merge", "end": terminal})
    builder.add_conditional_edges("merge",
                                  lambda s: "observe" if s["status"] == "MERGED" and authority.observe_existing_deploy else "end",
                                  {"observe": "observe", "end": terminal})
    builder.add_conditional_edges("observe",
                                  lambda s: "verify" if s["status"] == "DEPLOYED" else "wait" if s["status"] == "WAIT" else "end",
                                  {"verify": "verify", "wait": "wait", "end": terminal})
    builder.add_edge("verify", terminal)
    return builder.compile(checkpointer=checkpointer if checkpointer is not None else InMemorySaver(),
                           interrupt_after=interrupt_after, interrupt_before=["wait"])


def execute(actions, authority: Authority, task_id: str, *, hygiene_observer=None,
            telemetry: ExecutionTelemetry | None = None) -> LoopState:
    if not isinstance(task_id, str) or not re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", task_id):
        raise ValueError("task_id must be a short non-secret identifier")
    return build_graph(actions, authority, hygiene_observer=hygiene_observer, telemetry=telemetry).invoke(
        {"task_id": task_id, "attempts": 0, "history": []},
        {"configurable": {"thread_id": task_id}, "recursion_limit": 24},
    )



# Stable repository identity, not a task/PR/branch-derived lock name.
_REPOSITORY_WRITE_LOCK = "repo-1293009324.write.lock"


class RepositoryWriteBusy(RuntimeError):
    """Another task on the same trusted state directory owns the write scope."""


@contextmanager
def _repository_write_scope(db_path: str):
    """Host-local exclusive scope, shared by every durable writer in this directory.

    All production writers must use the existing canonical host state directory.
    This is not a distributed lease or authority to write to a provider.
    Never unlink the lock: a second inode would defeat flock exclusion.
    """
    import fcntl
    import stat
    from pathlib import Path

    path = Path(db_path)
    if not path.is_absolute() or path.suffix != ".sqlite3":
        raise ValueError("checkpoint path must be an absolute .sqlite3 file")
    directory = path.parent
    if directory.resolve(strict=True) != directory:
        raise ValueError("repository write directory must be canonical")
    # Linux trusted host only. Missing filesystem capabilities fail closed.
    dirfd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        parent = os.fstat(dirfd)
        if (not stat.S_ISDIR(parent.st_mode) or parent.st_uid != os.geteuid()
                or stat.S_IMODE(parent.st_mode) != 0o700):
            raise ValueError("repository write directory must be owner-private")
        flags = os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_CLOEXEC | os.O_NONBLOCK
        fd = os.open(_REPOSITORY_WRITE_LOCK, flags, 0o600, dir_fd=dirfd)
        try:
            info = os.fstat(fd)
            if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid()
                    or stat.S_IMODE(info.st_mode) != 0o600 or info.st_nlink != 1):
                raise ValueError("repository write lock must be a private regular file")
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise RepositoryWriteBusy("repository write scope busy") from None
            current = os.stat(_REPOSITORY_WRITE_LOCK, dir_fd=dirfd, follow_symlinks=False)
            live_parent = directory.stat()
            if ((current.st_dev, current.st_ino, current.st_nlink) != (info.st_dev, info.st_ino, 1)
                    or (live_parent.st_dev, live_parent.st_ino) != (parent.st_dev, parent.st_ino)):
                raise ValueError("repository write lock identity changed")
            yield
        finally:
            # Close releases only our open-file-description lock, including on exceptions.
            os.close(fd)
    finally:
        os.close(dirfd)


def execute_durable(actions, authority: Authority, task_id: str, db_path: str, *,
                    hygiene_observer=None, improvement_observer=None,
                    telemetry: ExecutionTelemetry | None = None) -> LoopState:
    """Serialize mutating invocations before the existing per-thread checkpoint lock.

    WAIT here is an admission result, not a persisted graph checkpoint. Existing
    authority, exact-SHA checks, repair limits and recovery remain unchanged.
    """
    if not isinstance(task_id, str) or not re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", task_id):
        raise ValueError("invalid task id")
    kwargs = dict(hygiene_observer=hygiene_observer, improvement_observer=improvement_observer,
                  telemetry=telemetry)
    if authority.read_only or not (authority.allow_changes or authority.allow_merge):
        return _execute_durable_thread(actions, authority, task_id, db_path, **kwargs)
    # Capture only contention during acquisition, not an exception from graph code.
    with ExitStack() as stack:
        try:
            stack.enter_context(_repository_write_scope(db_path))
        except RepositoryWriteBusy:
            return {"task_id": task_id, "status": "WAIT", "stop_reason": "REPOSITORY_WRITE_BUSY",
                    "attempts": 0, "history": []}
        return _execute_durable_thread(actions, authority, task_id, db_path, **kwargs)


def _execute_durable_thread(actions, authority: Authority, task_id: str, db_path: str, *,
                    hygiene_observer=None, improvement_observer=None,
                    telemetry: ExecutionTelemetry | None = None) -> LoopState:
    """Single-writer SQLite-backed LangGraph checkpoint and crash-safe continuation.

    A completed thread is returned without repeating actions; a pending checkpoint
    resumes with None. External merge adapter must reconcile a remote merge made
    immediately before an interrupted checkpoint write (idempotent GET-first).
    """
    import fcntl
    import sqlite3
    import stat
    from pathlib import Path
    from langgraph.checkpoint.sqlite import SqliteSaver

    if not isinstance(task_id, str) or not re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", task_id):
        raise ValueError("invalid task id")
    path = Path(db_path)
    if not path.is_absolute() or path.suffix != ".sqlite3":
        raise ValueError("checkpoint path must be an absolute .sqlite3 file")
    parent = path.parent.resolve(strict=True)
    mode = parent.stat().st_mode
    if not stat.S_ISDIR(mode) or mode & 0o077:
        raise ValueError("checkpoint directory must be private")
    if path.is_symlink() or path.with_name(path.name + ".lock").is_symlink():
        raise ValueError("checkpoint symlinks forbidden")
    os_flags = os.O_RDWR | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0)
    lockfd = os.open(str(path) + ".lock", os_flags, 0o600)
    try:
        # Nonblocking lock: never concurrently execute a thread from two workers.
        fcntl.flock(lockfd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if os.stat(lockfd).st_mode & 0o077:
            raise ValueError("checkpoint lock permissions are not private")
        fd = os.open(path, os_flags, 0o600)
        try:
            if os.fstat(fd).st_mode & 0o077:
                raise ValueError("checkpoint file permissions are not private")
        finally:
            os.close(fd)
        conn = sqlite3.connect(path, check_same_thread=False, timeout=5.0)
        try:
            saver = SqliteSaver(conn)
            graph = build_graph(actions, authority, checkpointer=saver, hygiene_observer=hygiene_observer,
                                telemetry=telemetry)
            config = {"configurable": {"thread_id": task_id}, "recursion_limit": 24}
            snapshot = graph.get_state(config)
            if snapshot and snapshot.values:
                # No automatic restart after a completed/blocked task.
                result = (snapshot.values if not snapshot.next else
                          graph.invoke(None, config, durability="sync"))
            else:
                # Persist the completed superstep before another node can act.
                # Async writes can leave a stale/terminal-looking snapshot on crash.
                result = graph.invoke({"task_id": task_id, "attempts": 0, "history": []},
                                      config, durability="sync")
            if improvement_observer is None or authority.read_only or not authority.allow_changes:
                return result
            # Re-read the durable terminal checkpoint; no WAIT/repair counts.
            # A trusted local observer may record a receipt, never grant graph authority.
            from improvement_handoff import TERMINAL
            if result.get("status") not in TERMINAL:
                return result
            try:
                import copy
                terminal = graph.get_state(config)
                if terminal.next or terminal.values != result:
                    return result
                receipt = improvement_observer(copy.deepcopy(terminal.values))
                status = receipt.get("status") if isinstance(receipt, dict) else None
                cycle = receipt.get("cycle_id") if isinstance(receipt, dict) else None
                if (status == "IMPROVEMENT_DUE" and isinstance(cycle, str)
                        and re.fullmatch(r"[a-f0-9]{64}", cycle)):
                    return {**result, "improvement_handoff": {"status": status, "cycle_id": cycle}}
                if status == "RECORDED" and cycle is None:
                    return {**result, "improvement_handoff": {"status": status, "cycle_id": None}}
            except Exception:
                # A completed merge cannot become a failed merge due to local learning I/O.
                pass
            return {**result, "improvement_handoff": {"status": "NOT_PROVEN", "cycle_id": None}}
        finally:
            conn.close()
    finally:
        fcntl.flock(lockfd, fcntl.LOCK_UN)
        os.close(lockfd)



def execute_bound_readonly(actions, repo_root, task: dict, *,
                           tenant: str = "owner-local",
                           repository: str = REPOSITORY, hygiene_observer=None) -> LoopState:
    """Read-only use of the SAME existing execution graph and offline identity.

    Does not construct an additional orchestrator or admit ONLINE/customer
    permissions. No profile attribute can override Authority(read_only=True).
    """
    binding = bind_domain_task(
        repo_root, tenant=tenant, repository=repository, task=task
    )
    state = build_graph(
        actions, Authority(read_only=True), bound_task=binding, repo_root=repo_root,
        hygiene_observer=hygiene_observer
    ).invoke(
        binding.initial_state(),
        {"configurable": {"thread_id": binding.thread_id}, "recursion_limit": 24},
    )
    if not binding.matches_state(state) or not _bound_sources_current(repo_root, binding):
        raise ValueError("stale bound execution result")
    return state


def _bound_sources_current(repo_root, binding: BoundDomainTask) -> bool:
    try:
        current = load_domain_profiles(repo_root)
        route = current["domains"][binding.domain]
        return (
            current["bundle_sha256"] == binding.bundle_sha256
            and route["profile_sha256"] == binding.profile_sha256
            and tuple(route["skills"]) == binding.skills
        )
    except (OSError, ValueError, KeyError, TypeError):
        return False


def execute_bound_durable_readonly(actions, repo_root, task: dict, db_path: str, *,
                                   tenant: str = "owner-local",
                                   repository: str = REPOSITORY, hygiene_observer=None) -> LoopState:
    """Reuse the existing SQLite lock and file binding; fail closed on replay."""
    from checkpoint_store import execute_durable_graph

    binding = bind_domain_task(
        repo_root, tenant=tenant, repository=repository, task=task
    )
    state = execute_durable_graph(
        lambda saver: build_graph(
            actions, Authority(read_only=True), checkpointer=saver,
            bound_task=binding, repo_root=repo_root, hygiene_observer=hygiene_observer,
        ),
        binding.thread_id, db_path, binding.initial_state(),
        enforce_offline_binding=True,
    )
    if not binding.matches_state(state) or not _bound_sources_current(repo_root, binding):
        raise ValueError("stale bound checkpoint result")
    return state
