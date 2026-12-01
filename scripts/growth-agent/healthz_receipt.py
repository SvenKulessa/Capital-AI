"""Trusted-host receipt boundary; no network or subprocess at import.

The caller selects an existing authenticated transport, not task/RAG text.
A receipt is HTTP evidence only and never substitutes for runtime acceptance.
"""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
from uuid import uuid4

UUID = re.compile(r"[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}")
SHA = re.compile(r"[a-f0-9]{40}")
SCHEMA = "CAPITAL_AI_FEDERATED_HEALTHZ@1"
STATES = {
    "HTTP_SHA_CLAIM_MATCH_ONLY": "HTTP_OK",
    "NOT_PROVEN_RUNTIME_SHA_DRIFT": "RUNTIME_SHA_DRIFT",
    "NOT_PROVEN_HEALTH": "HEALTH_UNAVAILABLE",
    "NOT_PROVEN_WORKFLOW_SHA": "WORKFLOW_SHA_MISMATCH",
    "NOT_PROVEN_TRANSPORT": "DISPATCH_OR_READBACK_UNAVAILABLE",
}


def _match(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def project_receipt(value, request_id, target):
    if not isinstance(value, dict) or not _match(UUID, request_id) or not _match(SHA, target):
        return None
    status = value.get("status")
    if (not isinstance(status, str) or status not in STATES
            or value.get("reason") != STATES[status] or value.get("schema") != SCHEMA
            or value.get("requestId") != request_id or value.get("expectedMainSha") != target
            or value.get("readOnly") is not True or value.get("permissionExpansion") is not False
            or value.get("signedRuntimeIdentity") != "NOT_PROVEN"):
        return None
    try:
        observed = datetime.fromisoformat(value["observedAt"])
        if abs((datetime.now(timezone.utc) - observed).total_seconds()) > 300:
            return None
    except (KeyError, TypeError, ValueError, OverflowError):
        return None
    runtime, http, bound, run = (value.get(k) for k in
                                  ("runtimeSha", "httpStatus", "buildBound", "workflowRunId"))
    if (runtime is not None and not _match(SHA, runtime)
            or http is not None and (type(http) is not int or http != 200)
            or bound is not None and type(bound) is not bool
            or run is not None and (type(run) is not int or run <= 0)):
        return None
    if status == "HTTP_SHA_CLAIM_MATCH_ONLY" and (runtime != target or http != 200 or run is None):
        return None
    if status == "NOT_PROVEN_RUNTIME_SHA_DRIFT" and (runtime == target or http != 200):
        return None
    if status in {"NOT_PROVEN_HEALTH", "NOT_PROVEN_WORKFLOW_SHA", "NOT_PROVEN_TRANSPORT"} and any(
            v is not None for v in (runtime, http, bound)):
        return None
    return {"schema": SCHEMA, "requestId": request_id, "expectedMainSha": target,
            "observedAt": observed.astimezone(timezone.utc).isoformat(),
            "status": status, "reason": STATES[status], "readOnly": True,
            "permissionExpansion": False, "signedRuntimeIdentity": "NOT_PROVEN",
            "runtimeSha": runtime, "httpStatus": http, "buildBound": bound, "workflowRunId": run}


def request_receipt(runner, target):
    if not _match(SHA, target) or not callable(runner):
        return None
    request_id = str(uuid4())
    try:
        value = project_receipt(runner(request_id, target), request_id, target)
        if value is not None:
            return value
    except Exception:
        pass
    return project_receipt({
        "schema": SCHEMA, "requestId": request_id, "expectedMainSha": target,
        "observedAt": datetime.now(timezone.utc).isoformat(), "status": "NOT_PROVEN_TRANSPORT",
        "reason": STATES["NOT_PROVEN_TRANSPORT"], "readOnly": True,
        "permissionExpansion": False, "signedRuntimeIdentity": "NOT_PROVEN",
    }, request_id, target)


def run_federated_healthz(request_id, target):
    """Explicit trusted host adapter only; never invoked by the offline worker."""
    if not _match(UUID, request_id) or not _match(SHA, target):
        raise ValueError("invalid healthz binding")
    script = Path(__file__).resolve().parents[1] / "platform" / "federated-healthz.mjs"
    result = subprocess.run(["node", str(script), "federated", target, request_id],
                            capture_output=True, timeout=220, check=False)
    if result.returncode not in (0, 2) or len(result.stdout) > 8192:
        return None
    value = json.loads(result.stdout)
    projected = project_receipt(value, request_id, target)
    if projected is None or (result.returncode == 0) != (projected["status"] == "HTTP_SHA_CLAIM_MATCH_ONLY"):
        return None
    return projected
