"""Inactive chat admission reference for the existing Acode controller.

Only an independently authenticated transport adapter may supply principal_id
and a trusted GitHub reader may supply current_main. This module does not
perform authentication, sign, dispatch, run scripts or modify governance.
"""
import re

REPO = "SvenKulessa/Capital-AI"
SCHEMA = "CAPITAL_AI_ACODE_CHAT_GRANTS@1"
AGENTS = frozenset(("ZERO_BACKLOG_A", "ZERO_BACKLOG_B", "ZERO_BACKLOG_C", "ZERO_BACKLOG_D"))
OPERATION = "RELEASE_GUARD"
ADMISSION_SECONDS = 300


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def matches(value, pattern):
    return type(value) is str and re.fullmatch(pattern, value) is not None


def exact(obj, fields):
    return type(obj) is dict and set(obj) == set(fields)


def authorize_guard(policy, principal_id, request, *, current_main, script_pin, now):
    """Validate private owner grants; return attribution, never a dispatch."""
    require(exact(policy, ("schema", "repository", "base_sha", "authorization_id", "expires_at", "principals")), "GRANT_FIELDS")
    require(policy["schema"] == SCHEMA and policy["repository"] == REPO, "GRANT_SCOPE")
    require(matches(current_main, r"[a-f0-9]{40}") and policy["base_sha"] == current_main, "GRANT_BASE")
    require(matches(policy["authorization_id"], r"[A-Za-z0-9_-]{16,64}"), "GRANT_ID")
    require(type(now) is int and now >= 0 and type(policy["expires_at"]) is int and now + ADMISSION_SECONDS <= policy["expires_at"], "GRANT_EXPIRED")
    require(matches(principal_id, r"[A-Za-z0-9_-]{16,64}") and principal_id not in AGENTS, "PRINCIPAL_INVALID")
    entries = policy["principals"]
    require(type(entries) is list and 1 <= len(entries) <= 64, "GRANT_PRINCIPALS")
    seen = {}
    for entry in entries:
        require(exact(entry, ("principal_id", "agent_id", "operations")), "PRINCIPAL_FIELDS")
        pid, agent = entry["principal_id"], entry["agent_id"]
        require(matches(pid, r"[A-Za-z0-9_-]{16,64}") and pid not in AGENTS and pid not in seen, "PRINCIPAL_DUPLICATE_OR_INVALID")
        require(type(agent) is str and agent in AGENTS and entry["operations"] == [OPERATION], "ROLE_OR_OPERATION_DENIED")
        seen[pid] = agent
    require(principal_id in seen, "PRINCIPAL_NOT_ENROLLED")
    require(exact(request, ("repository", "base_sha", "task_id", "operation", "script_sha256")), "REQUEST_FIELDS")
    require(request["repository"] == REPO and request["base_sha"] == current_main, "REQUEST_SCOPE")
    require(matches(request["task_id"], r"[A-Za-z0-9_-]{1,64}"), "TASK_ID")
    require(request["operation"] == OPERATION, "OPERATION_DENIED")
    require(matches(script_pin, r"[a-f0-9]{64}") and request["script_sha256"] == script_pin, "SCRIPT_PIN")
    return {"schema": "CAPITAL_AI_ACODE_CHAT_ADMISSION@1", "authorization_id": policy["authorization_id"],
            "agent_id": seen[principal_id], "task_id": request["task_id"], "repository": REPO,
            "base_sha": current_main, "operation": OPERATION, "script_sha256": script_pin,
            "admitted_at": now, "expires_at": now + ADMISSION_SECONDS,
            "dispatch_allowed": False, "runtime_attestation": "NOT_PROVEN"}
