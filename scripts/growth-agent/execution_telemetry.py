"""Opt-in, non-authorizing projection of observed Auto Loop transitions."""
from datetime import datetime, timezone
from uuid import uuid4

STEPS = frozenset("analyze task_binding_denied write_denied implement test_denied test_blocked wait_ci test test_not_proven repair_denied repair_budget_exhausted repair_no_progress repair evidence_denied evidence merge_not_authorized merge_authorized merge_denied merge observe_denied wait_deploy observe_deployment verify_denied verify_runtime resume_denied resume_wait".split())
STATUSES = frozenset("ANALYZED BLOCKED IMPLEMENTED WAIT TESTED TEST_FAILED NOT_PROVEN REPAIRED READ_ONLY_COMPLETE MERGE_NOT_PROVEN MERGE_READY MERGED DEPLOYED DEPLOYMENT_NOT_PROVEN VERIFIED".split())
DOMAINS = frozenset(("PLATFORM", "TRUST", "PRODUCT", "GROWTH", "MARKET"))
SCHEMA = "CAPITAL_AI_EXECUTION_TELEMETRY@1"


class ExecutionTelemetry:
    """Trusted caller injects a sink; no network, storage or permission changes here."""
    def __init__(self, *, enabled=False, sink=None):
        self.enabled = enabled is True
        self.sink = sink
        self.run_id = uuid4().hex
        self.sequence = 0
        self.previous_step = None
        self.failed = False

    def observe(self, state, step, updates):
        if not self.enabled or self.failed or not callable(self.sink):
            return
        if step not in STEPS or self.sequence >= 256:
            self.failed = True
            return
        status = updates.get("status", state.get("status"))
        domain = state.get("domain")
        event = {
            "schema": SCHEMA, "run_id": self.run_id,
            "sequence": self.sequence + 1,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "step": step, "previous_step": self.previous_step,
            "status": status if isinstance(status, str) and status in STATUSES else "NOT_PROVEN",
            "domain": domain if isinstance(domain, str) and domain in DOMAINS else None,
            "authority_granted": False,
        }
        try:
            self.sink(event)
        except Exception:
            self.failed = True
            return
        self.sequence += 1
        self.previous_step = step
