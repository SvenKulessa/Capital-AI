"""Read-only, non-activating binding of CI evidence to the continuous PR supervisor.

The trusted host injects a *trusted* candidate selector, an existing SafeHTTP
instance and private evidence recorder. No credentials are acquired here.
No terminal, GitHub write, merge, deploy, or background process is started.
Never pass PR/LLM text to selector as authority.
"""
from __future__ import annotations

from continuous_pr_supervisor import Candidate, CheckReadback
from provider_adapters import (
    CHECK_SOURCES, REQUIRED, OPTIONAL_SKIP, GitHubRenderActions, TrustedAssessment,
    required_workflow_group_verified,
)


CODEQL_ANALYZERS = frozenset((
    "Analyze (actions)", "Analyze (javascript-typescript)", "Analyze (python)", "Analyze (rust)",
))


class TrustedCIReadback:
    def __init__(self, http, *, select_candidate, record_result):
        if not callable(select_candidate) or not callable(record_result):
            raise ValueError("trusted selection and recorder callbacks required")
        self.http = http
        self.select_candidate = select_candidate
        self.record_result = record_result

    def next_candidate(self, already_processed):
        if not isinstance(already_processed, frozenset):
            raise ValueError("invalid processed scope")
        candidate = self.select_candidate(already_processed)
        if candidate is not None and not isinstance(candidate, Candidate):
            raise ValueError("selection is not a bound candidate")
        return candidate

    def read_ci(self, candidate):
        if not isinstance(candidate, Candidate):
            return CheckReadback("", "NOT_PROVEN")
        sha = candidate.head_sha
        try:
            # PR/branch/current-main checks are provided by the existing trusted adapter.
            actions = GitHubRenderActions(self.http, pr_number=candidate.pr_number,
                                          assessment=TrustedAssessment(), enable_merge=False)
            pr, main_sha = actions._current(observe_dependabot=True)
            if pr["head"]["sha"] != sha or pr["base"]["sha"] != main_sha:
                return CheckReadback(sha, "NOT_PROVEN")
            data = self.http.github(f"/commits/{sha}/check-runs?per_page=100")
            runs = data.get("check_runs") if isinstance(data, dict) else None
            if (not isinstance(runs, list) or not 1 <= len(runs) <= 100
                    or type(data.get("total_count")) is not int or data["total_count"] != len(runs)):
                return CheckReadback(sha, "NOT_PROVEN")
            states = {}
            seen_ids = set()
            required_groups = {name: [] for name in REQUIRED}
            for run in runs:
                if not isinstance(run, dict):
                    return CheckReadback(sha, "NOT_PROVEN")
                name, app = run.get("name"), run.get("app")
                run_id = run.get("id")
                if (not isinstance(name, str) or type(run_id) is not int or run_id <= 0
                        or run_id in seen_ids or (name in states and name not in required_groups)
                        or run.get("head_sha") != sha):
                    return CheckReadback(sha, "NOT_PROVEN")
                seen_ids.add(run_id)
                if name in CHECK_SOURCES and (
                        not isinstance(app, dict)
                        or (app.get("slug"), app.get("id")) != CHECK_SOURCES[name]):
                    return CheckReadback(sha, "NOT_PROVEN")
                if (name in CODEQL_ANALYZERS and
                        (not isinstance(app, dict)
                         or (app.get("slug"), app.get("id")) != CHECK_SOURCES[REQUIRED[0]])):
                    return CheckReadback(sha, "NOT_PROVEN")
                previous = states.get(name)
                if name in required_groups:
                    required_groups[name].append(run)
                status, conclusion = run.get("status"), run.get("conclusion")
                if status in ("queued", "in_progress", "pending", "waiting", "requested"):
                    states[name] = "PENDING"
                elif status == "completed" and name == "CodeQL" and conclusion == "neutral":
                    # GitHub briefly reports the native aggregate as neutral while its analyzers run.
                    states[name] = "INDETERMINATE"
                elif status == "completed":
                    states[name] = ("SUCCESS" if conclusion == "success" or
                                    (conclusion == "skipped" and name in OPTIONAL_SKIP)
                                    else "FAILED")
                else:
                    return CheckReadback(sha, "NOT_PROVEN")
                # Do not let a later success hide an earlier pending/failing run.
                if previous == "FAILED" or states[name] == "FAILED":
                    states[name] = "FAILED"
                elif previous == "PENDING":
                    states[name] = "PENDING"
            if not all(name in states for name in REQUIRED):
                return CheckReadback(sha, "NOT_PROVEN")
            for name, group in required_groups.items():
                if len(group) > 1 and not required_workflow_group_verified(
                        self.http, name, group, sha,
                        allow_pending=states[name] == "PENDING"):
                    return CheckReadback(sha, "NOT_PROVEN")
            # Actual pending evidence, not absence of required evidence.
            # A proven failure is terminal for this head, even while other checks
            # remain queued. Do not spin a 30-second wait on a failed candidate.
            if "FAILED" in states.values():
                return CheckReadback(sha, "FAILED")
            if states.get("CodeQL") == "INDETERMINATE":
                if any(states.get(name) == "PENDING" for name in CODEQL_ANALYZERS):
                    return CheckReadback(sha, "PENDING")
                return CheckReadback(sha, "NOT_PROVEN")
            if "PENDING" in states.values():
                return CheckReadback(sha, "PENDING")
            checks, ok, _ = actions._checks(sha)
            if not ok or any(checks.get(name) != "success" for name in REQUIRED):
                return CheckReadback(sha, "NOT_PROVEN")
            return CheckReadback(sha, "READY")
        except Exception:
            # Fail closed; no provider responses or secrets in persisted state.
            return CheckReadback(sha, "NOT_PROVEN")

    def execute_one(self, candidate):
        # Even after READY a second independent provider read is required.
        # This bridge is deliberately read-only. A future privileged executor
        # must use the existing exact-SHA private assessment, not this result.
        return ("READ_ONLY_COMPLETE" if self.read_ci(candidate).state == "READY"
                else "NOT_PROVEN")

    def record_cycle(self, candidate, result):
        if (not isinstance(candidate, Candidate) or
                result not in {"READ_ONLY_COMPLETE", "BLOCKED", "NOT_PROVEN"}):
            raise ValueError("untrusted cycle result")
        # Caller owns private durable evidence; this class never writes files.
        self.record_result(candidate.pr_number, candidate.head_sha, result)


class TrustedReviewedPRAdapter(TrustedCIReadback):
    """Explicit host-only binding; the default remains the read-only bridge."""
    def __init__(self, http, *, select_candidate, record_result,
                 host_binding=None, authority_reader=None, enable_execution=False):
        super().__init__(http, select_candidate=select_candidate, record_result=record_result)
        from run_reviewed_pr import TrustedHostBinding
        if enable_execution is True and (not isinstance(host_binding, TrustedHostBinding)
                                         or not callable(authority_reader)):
            raise ValueError("authenticated host binding and authority reader required")
        self.host_binding, self.authority_reader = host_binding, authority_reader
        self.enable_execution = enable_execution is True
        self._execution_results = {}

    @classmethod
    def from_queue(cls, http, *, read_queue, record_result, host_binding,
                   authority_reader, enable_execution=False):
        from queue_candidate_selector import QueueCandidateSelector
        selector = QueueCandidateSelector(http, read_queue=read_queue,
                                          host_binding=host_binding,
                                          authority_reader=authority_reader)
        return cls(http, select_candidate=selector, record_result=record_result,
                   host_binding=host_binding, authority_reader=authority_reader,
                   enable_execution=enable_execution)

    def repair_one(self, candidate):
        """Route failure to review, without granting a development capability.

        This adapter owns only reviewed merge authority. A failed CI check
        cannot authorize development publication through its merge transport.
        """
        if not self.enable_execution:
            return "BLOCKED"
        from run_reviewed_pr import _verify_host_binding
        try:
            _verify_host_binding(self.host_binding)
            if not isinstance(candidate, Candidate):
                return "NOT_PROVEN"
            if self.read_ci(candidate).state != "FAILED":
                return "NOT_PROVEN"
            # Development execution is deliberately not bound here.
            return "BLOCKED"
        except Exception:
            return "NOT_PROVEN"

    def execute_one(self, candidate):
        if not self.enable_execution:
            return super().execute_one(candidate)
        state = self.read_ci(candidate).state
        if state == "PENDING":
            return "WAIT"
        if state == "FAILED":
            return "BLOCKED"
        if state != "READY":
            return "NOT_PROVEN"
        from provider_adapters import scoped_check_runs
        try:
            pr = self.http.github(f"/pulls/{candidate.pr_number}")
            data = self.http.github(f"/commits/{candidate.head_sha}/check-runs?per_page=100")
            runs = data.get("check_runs")
            if (not isinstance(runs, list) or data.get("total_count") != len(runs)
                    or not 1 <= len(runs) <= 100 or pr.get("number") != candidate.pr_number
                    or pr.get("head", {}).get("sha") != candidate.head_sha):
                return "NOT_PROVEN"
            scoped = scoped_check_runs(runs, pr, http=self.http)
            if not all(any(run.get("name") == name for run in scoped) for name in CHECK_SOURCES):
                return "NOT_PROVEN"
        except Exception:
            return "NOT_PROVEN"
        from run_reviewed_pr import execute_reviewed_candidate
        result = execute_reviewed_candidate(candidate, http=self.http,
                                            host_binding=self.host_binding,
                                            authority_reader=self.authority_reader)
        status = result.get("status")
        if status in {"MERGED", "VERIFIED"}:
            self._execution_results[candidate.key] = status
        return status if status in {"MERGED", "VERIFIED", "BLOCKED", "NOT_PROVEN", "WAIT"} else "NOT_PROVEN"

    def record_cycle(self, candidate, result):
        if not self.enable_execution:
            return super().record_cycle(candidate, result)
        if (not isinstance(candidate, Candidate)
                or result not in {"MERGED", "VERIFIED", "READ_ONLY_COMPLETE", "BLOCKED", "NOT_PROVEN"}):
            raise ValueError("untrusted cycle result")
        if result in {"MERGED", "VERIFIED"} and self._execution_results.get(candidate.key) != result:
            raise ValueError("missing bound execution result")
        self.record_result(candidate.pr_number, candidate.head_sha, result)
        self._execution_results.pop(candidate.key, None)
