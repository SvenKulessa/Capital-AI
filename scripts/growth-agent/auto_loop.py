"""Bounded, evidence-gated LangGraph agent execution loop for trusted adapters.

No provider, GitHub, Render, database or shell tools are invoked by this module.
Only explicitly injected trusted actions can cause side effects. Not a scheduler.
"""
from __future__ import annotations

from copy import deepcopy
from dataclasses import dataclass
import os
import re
from typing import TypedDict
from hygiene_lifecycle import observe_handoff, finish_lifecycle
from healthz_receipt import project_receipt

from domain_profile_binding import BoundDomainTask, REPOSITORY, bind_domain_task, load_domain_profiles

os.environ["LANGGRAPH_STRICT_MSGPACK"] = "true"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

from langgraph.graph import START, END, StateGraph
from langgraph.checkpoint.memory import InMemorySaver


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


@dataclass(frozen=True)
class Authority:
    """Trusted caller-supplied, immutable scope. Never derive from PR text or state."""
    allow_changes: bool = False
    allow_merge: bool = False
    observe_existing_deploy: bool = False
    read_only: bool = False
    max_repairs: int = 2

    def __post_init__(self):
        if type(self.max_repairs) is not int or not 0 <= self.max_repairs <= 2:
            raise ValueError("max_repairs must be between 0 and 2")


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
                bound_task: BoundDomainTask | None = None, repo_root=None, hygiene_observer=None):
    """Compile LangGraph without granting authority to runtime inputs.

    Trusted actions: analyze, implement, test, repair, evidence, merge,
    observe_deployment, verify_runtime. Methods receive a snapshot of state
    and return dicts; missing/raising methods fail closed.
    """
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
            outcome = fn(deepcopy(state))
            return deepcopy(outcome) if isinstance(outcome, dict) else {}
        except Exception:
            # Deliberately never serialize error messages, provider payloads or secrets.
            return {}

    def event(state, step, **updates):
        return {"history": [*state.get("history", []), step], **updates}

    def analyze(state):
        if not binding_valid(state):
            return event(state, "task_binding_denied", status="BLOCKED")
        ok = call("analyze", state).get("ok") is True
        return event(state, "analyze", status="ANALYZED" if ok else "BLOCKED")

    def implement(state):
        if (authority.read_only or not authority.allow_changes
                or state.get("status") != "ANALYZED" or state.get("stop_reason")):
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
        filtered = {key: raw[key] for key in EVIDENCE_KEYS if key in raw}
        if authority.read_only:
            status = "READ_ONLY_COMPLETE" if state.get("status") == "ANALYZED" else "BLOCKED"
        else:
            status = state.get("status", "NOT_PROVEN")
        return event(state, "evidence", evidence=filtered, status=status)

    def authorize(state):
        if (authority.read_only or not authority.allow_merge
                or state.get("status") != "TESTED"
                or state.get("checks_passed") is not True
                or state.get("stop_reason")
                or not merge_evidence_verified(state.get("evidence"))):
            return event(state, "merge_not_authorized", status=(
                state.get("status") if state.get("status") in {"BLOCKED", "READ_ONLY_COMPLETE", "TEST_FAILED", "NOT_PROVEN"}
                else "MERGE_NOT_PROVEN"))
        return event(state, "merge_authorized", status="MERGE_READY")

    def merge(state):
        # A resumed checkpoint must not inherit a revoked merge authorization.
        if (authority.read_only or not authority.allow_merge
                or state.get("status") != "MERGE_READY"
                or state.get("checks_passed") is not True or state.get("stop_reason")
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
        return event(state, "verify_runtime", status="VERIFIED" if ok else "NOT_PROVEN",
                     healthz_receipt=projected)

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


def execute(actions, authority: Authority, task_id: str, *, hygiene_observer=None) -> LoopState:
    if not isinstance(task_id, str) or not re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", task_id):
        raise ValueError("task_id must be a short non-secret identifier")
    return build_graph(actions, authority, hygiene_observer=hygiene_observer).invoke(
        {"task_id": task_id, "attempts": 0, "history": []},
        {"configurable": {"thread_id": task_id}, "recursion_limit": 24},
    )



def record_policy_decision(conn, receipt, *, context, task_id, now):
    """Trusted host only: document a decision in the private checkpoint DB.
    No authorization, graph instruction, or automatic resume is derived from it.
    The caller must independently authenticate the owner and current source binding.
    """
    import hashlib
    import json
    import uuid

    keys = {"schema", "requestId", "repository", "taskId", "pr", "head", "main",
            "sourceDigest", "issuedAt", "expiresAt", "decisions", "authority", "executionAllowed"}
    if not isinstance(context, dict) or context.get("owner_authenticated") is not True:
        raise ValueError("trusted owner context required")
    if not isinstance(receipt, dict) or set(receipt) != keys:
        raise ValueError("invalid decision receipt")
    if (receipt["schema"] != "CAPITAL_AI_OWNER_DECISION_RECEIPT@1"
            or receipt["repository"] != "SvenKulessa/Capital-AI"
            or receipt["taskId"] != task_id or receipt["authority"] != "DOCUMENTATION_ONLY"
            or receipt["executionAllowed"] is not False
            or not _sha(receipt["head"]) or not _sha(receipt["main"])
            or not isinstance(receipt["sourceDigest"], str)
            or not re.fullmatch(r"[0-9a-f]{64}", receipt["sourceDigest"])
            or type(receipt["pr"]) is not int or receipt["pr"] < 1
            or any(receipt[k] != context.get(k) for k in ("repository", "taskId", "pr", "head", "main", "sourceDigest"))):
        raise ValueError("decision binding mismatch")
    if not isinstance(receipt["requestId"], str) or str(uuid.UUID(receipt["requestId"])) != receipt["requestId"]:
        raise ValueError("invalid request id")
    issued, expiry = receipt["issuedAt"], receipt["expiresAt"]
    if any(type(v) is not int for v in (issued, expiry, now)) or not issued <= now <= expiry or not 0 < expiry-issued <= 300:
        raise ValueError("stale decision")
    allowed = context.get("allowed_options")
    decisions = receipt["decisions"]
    if not isinstance(allowed, dict) or not isinstance(decisions, list) or not 1 <= len(decisions) <= 16:
        raise ValueError("invalid decision scope")
    seen = set()
    for row in decisions:
        if not isinstance(row, dict) or set(row) != {"id", "option"}:
            raise ValueError("invalid decision")
        key, option = row["id"], row["option"]
        if (not isinstance(key, str) or not re.fullmatch(r"[A-Z0-9_]{1,64}", key)
                or not isinstance(option, str) or not re.fullmatch(r"[A-Z0-9_]{1,64}", option)
                or key in seen or not isinstance(allowed.get(key), (list, tuple)) or option not in allowed[key]):
            raise ValueError("unauthorized decision option")
        seen.add(key)
    raw = json.dumps(receipt, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    digest = hashlib.sha256(raw.encode("ascii")).hexdigest()
    # Existing durable graph path owns the process lock. SQLite uniqueness also
    # serializes direct trusted callers; mismatched replays fail closed.
    with conn:
        conn.execute("CREATE TABLE IF NOT EXISTS policy_decision_receipts (request_id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, payload TEXT NOT NULL)")
        row = conn.execute("SELECT digest, payload FROM policy_decision_receipts WHERE request_id=?", (receipt["requestId"],)).fetchone()
        if row is not None:
            original = json.loads(row[1])
            intent = lambda v: {k: value for k, value in v.items() if k not in ("issuedAt", "expiresAt")}
            if (not isinstance(original, dict) or set(original) != keys
                    or hashlib.sha256(row[1].encode("ascii")).hexdigest() != row[0]
                    or intent(original) != intent(receipt)
                    or type(original["issuedAt"]) is not int or type(original["expiresAt"]) is not int
                    or original["issuedAt"] > now or not 0 < original["expiresAt"]-original["issuedAt"] <= 300):
                raise ValueError("conflicting decision replay")
            return {"status": "DUPLICATE_DOCUMENTATION", "digest": row[0], "receipt": original, "executionAllowed": False}
        conn.execute("INSERT INTO policy_decision_receipts VALUES (?, ?, ?)", (receipt["requestId"], digest, raw))
    return {"status": "RECORDED_DOCUMENTATION", "digest": digest, "receipt": receipt, "executionAllowed": False}


def correlate_resume_policy(context, reader):
    """Optional trusted host readback; project only bounded advisory fields."""
    if not callable(reader):
        return None
    unknown = {"status": "NOT_PROVEN", "executionAllowed": False}
    if (not isinstance(context, dict) or context.get("repository") != "SvenKulessa/Capital-AI"
            or type(context.get("pr")) is not int or context["pr"] < 1
            or not _sha(context.get("head")) or not _sha(context.get("main"))):
        return unknown
    expected = {k: context[k] for k in ("repository", "pr", "head", "main")}
    try:
        result = reader(dict(expected))
        if (not isinstance(result, dict) or result.get("status") != "SOURCE_CORRELATED"
                or result.get("authority") != "ADVISORY_ONLY" or result.get("executionAllowed") is not False
                or any(result.get(k) != v for k,v in expected.items())
                or not isinstance(result.get("rulesDigest"), str)
                or not re.fullmatch(r"[0-9a-f]{64}", result["rulesDigest"])):
            return unknown
        quality = result.get("quality")
        if quality not in ("NATIVE_CHECK_SUCCESS", "NATIVE_CHECK_FAILURE", "NOT_PROVEN"):
            return unknown
        return dict(expected, status="SOURCE_CORRELATED", rulesDigest=result["rulesDigest"],
                    quality=quality, executionAllowed=False, authority="ADVISORY_ONLY")
    except Exception:
        return unknown


def record_policy_on_host(db_path, receipt, *, context, now):
    """Explicit local host candidate, same lock as durable graph; never runs graph."""
    import fcntl
    import sqlite3
    import stat
    from pathlib import Path
    if not isinstance(context, dict) or context.get("owner_authenticated") is not True:
        raise ValueError("trusted owner context required")
    path = Path(db_path)
    if not path.is_absolute() or path.suffix != ".sqlite3" or not path.is_file():
        raise ValueError("existing private checkpoint required")
    parent = path.parent.resolve(strict=True)
    st = parent.stat()
    if not stat.S_ISDIR(st.st_mode) or st.st_mode & 0o077 or st.st_uid != os.getuid():
        raise ValueError("private checkpoint directory required")
    if path.is_symlink() or path.with_name(path.name+".lock").is_symlink():
        raise ValueError("checkpoint symlinks forbidden")
    flags = os.O_RDWR | getattr(os, "O_NOFOLLOW", 0)
    lockfd = os.open(str(path)+".lock", flags|os.O_CREAT, 0o600)
    try:
        lockstat = os.fstat(lockfd)
        if not stat.S_ISREG(lockstat.st_mode) or lockstat.st_mode & 0o077 or lockstat.st_uid != os.getuid() or lockstat.st_nlink != 1:
            raise ValueError("invalid private lock")
        fcntl.flock(lockfd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fd = os.open(path, flags)
        try:
            st = os.fstat(fd)
            if not stat.S_ISREG(st.st_mode) or st.st_mode & 0o077 or st.st_uid != os.getuid() or st.st_nlink != 1:
                raise ValueError("invalid private checkpoint")
            conn = sqlite3.connect(path, timeout=5.0)
            try:
                return record_policy_decision(conn, receipt, context=context, task_id=context.get("taskId"), now=now)
            finally:
                conn.close()
        finally:
            os.close(fd)
    finally:
        os.close(lockfd)


def persist_resume_policy(conn, task_id, evidence):
    """Deduplicate advisory observations by task and canonical evidence."""
    import hashlib
    import json
    if not isinstance(evidence, dict) or evidence.get("status") != "SOURCE_CORRELATED":
        return None
    if not isinstance(task_id, str) or not re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", task_id):
        raise ValueError("invalid task")
    if correlate_resume_policy(evidence, lambda _: evidence) != evidence:
        raise ValueError("invalid advisory evidence")
    raw = json.dumps(evidence, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    digest = hashlib.sha256(raw.encode("ascii")).hexdigest()
    with conn:
        conn.execute("CREATE TABLE IF NOT EXISTS policy_resume_history (task_id TEXT NOT NULL, digest TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(task_id,digest))")
        row = conn.execute("SELECT payload FROM policy_resume_history WHERE task_id=? AND digest=?", (task_id,digest)).fetchone()
        if row is not None:
            if row[0] != raw:
                raise ValueError("resume evidence integrity mismatch")
            return {"status":"DUPLICATE_DOCUMENTATION","digest":digest,"executionAllowed":False}
        conn.execute("INSERT INTO policy_resume_history VALUES (?, ?, ?)",(task_id,digest,raw))
    return {"status":"RECORDED_DOCUMENTATION","digest":digest,"executionAllowed":False}


def execute_durable(actions, authority: Authority, task_id: str, db_path: str, *,
                    hygiene_observer=None, improvement_observer=None,
                    policy_receipt=None, policy_context=None, policy_readback=None) -> LoopState:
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
    if policy_receipt is not None and (authority.read_only or not authority.allow_changes):
        raise ValueError("policy documentation write not authorized")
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
            if policy_receipt is not None:
                import time
                record_policy_decision(conn, policy_receipt, context=policy_context,
                                       task_id=task_id, now=int(time.time()))
            advisory = saved = None
            def decorate(value):
                if advisory is None:
                    return value
                return {**value, "policy_resume_evidence": advisory,
                        "policy_resume_receipt": saved}
            saver = SqliteSaver(conn)
            graph = build_graph(actions, authority, checkpointer=saver, hygiene_observer=hygiene_observer)
            config = {"configurable": {"thread_id": task_id}, "recursion_limit": 24}
            snapshot = graph.get_state(config)
            if snapshot and snapshot.values:
                # No automatic restart after a completed/blocked task.
                if not snapshot.next:
                    result = snapshot.values
                else:
                    if callable(policy_readback):
                        # Readback remains advisory, bound to the trusted task.
                        if not isinstance(policy_context, dict) or policy_context.get("taskId") != task_id:
                            advisory = {"status": "NOT_PROVEN", "executionAllowed": False}
                        else:
                            advisory = correlate_resume_policy(policy_context, policy_readback)
                        if not authority.read_only and authority.allow_changes:
                            saved = persist_resume_policy(conn, task_id, advisory)
                    result = graph.invoke(None, config, durability="sync")
            else:
                # Persist the completed superstep before another node can act.
                # Async writes can leave a stale/terminal-looking snapshot on crash.
                result = graph.invoke({"task_id": task_id, "attempts": 0, "history": []},
                                      config, durability="sync")
            if improvement_observer is None or authority.read_only or not authority.allow_changes:
                return decorate(result)
            # Re-read the durable terminal checkpoint; no WAIT/repair counts.
            # A trusted local observer may record a receipt, never grant graph authority.
            from improvement_handoff import TERMINAL
            if result.get("status") not in TERMINAL:
                return decorate(result)
            try:
                import copy
                terminal = graph.get_state(config)
                if terminal.next or terminal.values != result:
                    return decorate(result)
                receipt = improvement_observer(copy.deepcopy(terminal.values))
                status = receipt.get("status") if isinstance(receipt, dict) else None
                cycle = receipt.get("cycle_id") if isinstance(receipt, dict) else None
                if (status == "IMPROVEMENT_DUE" and isinstance(cycle, str)
                        and re.fullmatch(r"[a-f0-9]{64}", cycle)):
                    return decorate({**result, "improvement_handoff": {"status": status, "cycle_id": cycle}})
                if status == "RECORDED" and cycle is None:
                    return decorate({**result, "improvement_handoff": {"status": status, "cycle_id": None}})
            except Exception:
                # A completed merge cannot become a failed merge due to local learning I/O.
                pass
            return decorate({**result, "improvement_handoff": {"status": "NOT_PROVEN", "cycle_id": None}})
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
