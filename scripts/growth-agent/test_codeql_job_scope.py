"""Offline regression using observed PR1008 dynamic CodeQL identifiers."""
import unittest
from copy import deepcopy
from provider_adapters import scoped_check_runs, REPO

HEAD = "a5cd474c391eaece442f9d21f7c163a435a43791"
RID = 148098962987
WID = 48244336357
SUITE = 130417382483
REPOSITORY = {"id": 1293009324}
PR = {"number": 1008, "head": {"sha": HEAD, "ref": "capital-ai-platform/acopy-color-v6-upgrade-20261128", "repo": REPOSITORY}, "base": {"sha": "e244f9880512050b877e88f49d9f1bff54f02469", "ref": "main", "repo": REPOSITORY}}
CHECK = {"id": RID, "name": "Analyze (python)", "head_sha": HEAD, "pull_requests": [], "app": {"slug": "github-actions", "id": 15368}, "check_suite": {"id": SUITE}, "details_url": f"https://github.com/{REPO}/actions/runs/{WID}/job/{RID}", "status": "completed", "conclusion": "success"}

class HTTP:
    def __init__(self):
        self.workflow = {"id": WID, "workflow_id": 371667033, "path": "dynamic/github-code-scanning/codeql", "event": "dynamic", "head_branch": "refs/pull/1008/head", "head_sha": HEAD, "check_suite_id": SUITE, "pull_requests": [], "repository": REPOSITORY, "head_repository": REPOSITORY}
        self.job = {"id": RID, "run_id": WID, "head_sha": HEAD, "name": CHECK["name"], "check_run_url": f"https://api.github.com/repos/{REPO}/check-runs/{RID}", "status": "completed", "conclusion": "success"}
        self.total = 1

    def github(self, path):
        if path == f"/actions/runs/{WID}":
            return self.workflow
        if path == f"/actions/runs/{WID}/jobs?per_page=100":
            return {"total_count": self.total, "jobs": [self.job]}
        raise AssertionError(path)

class CodeQLScopeTests(unittest.TestCase):
    def test_exact_dynamic_job(self):
        self.assertEqual(scoped_check_runs([CHECK], PR, http=HTTP()), [CHECK])

    def test_workflow_drift(self):
        for key, value in (("head_branch", "refs/pull/1124/head"), ("check_suite_id", 1), ("workflow_id", 1), ("event", "push"), ("head_sha", "f"*40), ("repository", {"id": 1})):
            with self.subTest(key=key):
                http = HTTP()
                http.workflow[key] = value
                with self.assertRaises(ValueError):
                    scoped_check_runs([CHECK], PR, http=http)

    def test_job_drift(self):
        for key, value in (("id", 1), ("run_id", 1), ("check_run_url", "https://example.invalid"), ("conclusion", "failure"), ("name", "Analyze (rust)")):
            with self.subTest(key=key):
                http = HTTP()
                http.job[key] = value
                with self.assertRaises(ValueError):
                    scoped_check_runs([CHECK], PR, http=http)

    def test_missing_and_truncated_and_required_check(self):
        http = HTTP()
        http.total = 2
        with self.assertRaises(ValueError):
            scoped_check_runs([CHECK], PR, http=http)
        with self.assertRaises(ValueError):
            scoped_check_runs([CHECK], PR)
        for name in ("Docker Security Gate", "Domain Governance", "CodeQL", "unknown"):
            with self.assertRaises(ValueError):
                scoped_check_runs([{**CHECK, "name": name}], PR, http=HTTP())

if __name__ == "__main__":
    unittest.main()
