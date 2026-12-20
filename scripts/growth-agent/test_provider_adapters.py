"""Offline negative and positive tests for production GitHub/Render adapter."""
import importlib.util
from pathlib import Path
import sys
import unittest

root = Path(__file__).parent
for name in ("auto_loop", "provider_adapters"):
    spec = importlib.util.spec_from_file_location(name, root / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)

from provider_adapters import GitHubRenderActions, TrustedAssessment, SafeHTTP, MERGE_URL_RE

MAIN = "a" * 40
HEAD = "b" * 40
MERGE = "c" * 40
GOOD = TrustedAssessment(True, True, True, True)


class FakeHTTP:
    def __init__(self):
        self.calls = []
        self.main = MAIN
        self.head = HEAD
        self.base = MAIN
        self.title = "[CAPITAL-AI-PLATFORM] Example"
        self.change_after_checks = {}
        self.workflow_overrides = {}
        self.merged = False
        self.mergeable = True
        self.merge_state = "clean"
        self.deploy_sha = MERGE
        self.health_sha = MERGE
        self.mutation_count = 0
        self.checks = [
            {"id": 1, "name": "Docker Security Gate", "status": "completed", "conclusion": "success"},
            {"id": 2, "name": "Domain Governance", "status": "completed", "conclusion": "success"},
            {"id": 3, "name": "CodeQL", "status": "completed", "conclusion": "success"},
            {"id": 4, "name": "Supabase Preview", "status": "completed", "conclusion": "skipped"},
        ]
        for check in self.checks:
            check["head_sha"] = HEAD
            check["pull_requests"] = [self.identity()]
            check["details_url"] = (f"https://github.com/SvenKulessa/Capital-AI/actions/runs/"
                                    f"{100 + check['id']}/job/{check['id']}")
            if check["name"] == "CodeQL":
                check["app"] = {"slug": "github-advanced-security", "id": 57789}
            else:
                check["app"] = {"slug": "github-actions", "id": 15368}

    def identity(self):
        return {"number": 42, "head": {"sha": self.head, "ref": "capital-ai-platform/execution-first-20261115", "repo": {"id": 1293009324}}, "base": {"sha": self.base, "ref": "main", "repo": {"id": 1293009324}}}

    def github(self, path, *, method="GET", body=None):
        self.calls.append((method, path))
        if method == "PUT":
            assert path == "/pulls/42/merge"
            assert body == {"sha": HEAD, "merge_method": "squash"}
            self.mutation_count += 1
            self.merged = True
            return {"merged": True, "sha": MERGE}
        if path == "/pulls/42":
            return {"number": 42, "title": self.title, "state": "open" if not self.merged else "closed",
                    "merged": self.merged, "merge_commit_sha": MERGE if self.merged else None,
                    "draft": False, "mergeable": self.mergeable,
                    "mergeable_state": self.merge_state, "changed_files": 2,
                    "head": {"sha": self.head, "ref": "capital-ai-platform/execution-first-20261115",
                             "repo": {"full_name": "SvenKulessa/Capital-AI", "id": 1293009324}},
                    "base": {"ref": "main", "sha": self.base, "repo": {"id": 1293009324}}}
        if path == "/branches/main":
            return {"commit": {"sha": self.main}}
        if path in ("/actions/runs/101", "/actions/runs/102", "/actions/runs/105"):
            run_id = int(path.rsplit("/", 1)[-1])
            workflow_id, file = ((370506106, "build-security") if run_id == 101 else (371617040, "domain-governance"))
            return {"id": run_id, "workflow_id": workflow_id, "path": f".github/workflows/{file}.yml",
                    "head_sha": HEAD, "event": "pull_request", "status": "completed",
                    "conclusion": "success", **self.workflow_overrides}
        if path.startswith("/commits/") and path.endswith("/check-runs?per_page=100"):
            for field, value in self.change_after_checks.items():
                setattr(self, field, value)
            return {"total_count": len(self.checks),
                    "check_runs": self.checks}
        raise ValueError("unexpected path: " + path)

    def render(self, path):
        self.calls.append(("render", path))
        return [{"deploy": {"status": "live", "commit": {"id": self.deploy_sha}}}]

    def health(self):
        self.calls.append(("health", "/healthz"))
        return {"status": "ok", "ingress": "fail_closed",
                "runtimeIdentity": {"sourceSha": self.health_sha}}


class ProviderAdapterTests(unittest.TestCase):
    def test_seo_reader_only_after_verified_runtime(self):
        client = FakeHTTP()
        calls = []
        adapter = GitHubRenderActions(client, pr_number=42, assessment=GOOD,
                                      seo_reader=lambda: calls.append("read") or {"seoStatus":"PASS"})
        self.assertEqual(adapter.verify_runtime({"merge_sha":MERGE,"observed_sha":"d"*40}), {})
        self.assertEqual(calls, [])
        self.assertEqual(adapter.verify_runtime({"merge_sha":MERGE,"observed_sha":MERGE})["seo_report"], {"seoStatus":"PASS"})
        self.assertEqual(calls, ["read"])

    def adapter(self, client=None, assessment=GOOD, merge=True):
        return GitHubRenderActions(client or FakeHTTP(), pr_number=42,
                                   assessment=assessment, enable_merge=merge,
                                   approved_head_sha=HEAD if merge else None,
                                   approved_base_sha=MAIN if merge else None)

    def test_foreign_pr_success_never_supplies_required_check(self):
        c = FakeHTTP()
        c.checks[0]["pull_requests"][0]["number"] = 1124
        self.assertFalse(self.adapter(c)._checks(HEAD)[1])
        self.assertEqual(c.mutation_count, 0)

    def test_merge_response_without_independent_readback_is_not_success(self):
        c = FakeHTTP()
        adapter = self.adapter(c)
        evidence = adapter.evidence({})
        original = c.github
        def github(path, **kwargs):
            result = original(path, **kwargs)
            if kwargs.get("method") == "PUT":
                c.merged = False
            return result
        c.github = github
        self.assertEqual(adapter.merge({"evidence": evidence}), {})
        self.assertEqual(c.mutation_count, 1)

    def test_direct_adapter_integration_with_trusted_fake_transport(self):
        client = FakeHTTP()
        a = self.adapter(client)
        evidence = a.evidence({})
        self.assertTrue(sys.modules["auto_loop"].merge_evidence_verified(evidence))
        merged = a.merge({"evidence": evidence})
        self.assertEqual(merged["sha"], MERGE)
        self.assertEqual(client.mutation_count, 1)
        deployed = a.observe_deployment({"merge_sha": merged["sha"]})
        self.assertEqual(deployed["deployed_sha"], MERGE)
        verified = a.verify_runtime({"merge_sha": merged["sha"], "observed_sha": deployed["deployed_sha"]})
        self.assertTrue(verified["verified"])
        self.assertIn(("health", "/healthz"), client.calls)

    def test_federated_receipt_returns_without_promoting_signature(self):
        from datetime import datetime, timezone
        from healthz_receipt import SCHEMA
        calls = []
        def runner(request_id, target):
            calls.append((request_id, target))
            return {"schema": SCHEMA, "requestId": request_id, "expectedMainSha": target,
                    "observedAt": datetime.now(timezone.utc).isoformat(),
                    "readOnly": True, "permissionExpansion": False,
                    "signedRuntimeIdentity": "NOT_PROVEN", "status": "HTTP_SHA_CLAIM_MATCH_ONLY",
                    "reason": "HTTP_OK", "runtimeSha": target, "httpStatus": 200,
                    "buildBound": False, "workflowRunId": 123, "secret": "not retained"}
        client = FakeHTTP()
        a = GitHubRenderActions(client, pr_number=42, assessment=GOOD, enable_merge=True,
                                approved_head_sha=HEAD, approved_base_sha=MAIN, healthz_runner=runner)
        evidence = a.evidence({})
        merged = a.merge({"evidence": evidence})
        self.assertEqual(merged["sha"], MERGE)
        observed = a.observe_deployment({"merge_sha": MERGE})
        self.assertEqual(observed["deployed_sha"], MERGE)
        state = a.verify_runtime({"merge_sha": MERGE, "observed_sha": observed["deployed_sha"]})
        self.assertTrue(state["verified"])
        self.assertEqual(len(calls), 1)
        self.assertEqual(state["healthz_receipt"]["requestId"], calls[0][0])
        self.assertEqual(state["healthz_receipt"]["signedRuntimeIdentity"], "NOT_PROVEN")
        self.assertNotIn("secret", state["healthz_receipt"])
        client.health_sha = MAIN
        outcome = a.verify_runtime({"merge_sha": MERGE, "observed_sha": MERGE})
        self.assertNotIn("verified", outcome)
        self.assertEqual(outcome["healthz_receipt"]["status"], "HTTP_SHA_CLAIM_MATCH_ONLY")

    def test_federated_foreign_receipt_is_not_proven(self):
        from healthz_receipt import request_receipt
        value = request_receipt(lambda request_id, target: {"requestId": "foreign"}, MERGE)
        self.assertEqual(value["status"], "NOT_PROVEN_TRANSPORT")
        self.assertIsNone(value["workflowRunId"])

    def test_repair_executor_requires_current_approved_scope_even_without_merge(self):
        class Executor:
            calls = 0

            def repair(self, state):
                self.calls += 1
                return True

        with self.assertRaises(ValueError):
            GitHubRenderActions(FakeHTTP(), pr_number=42, assessment=GOOD,
                                executor=Executor())
        for drift in ({"head": "d" * 40}, {"base": "d" * 40},
                      {"main": "d" * 40}, {"title": "[HOLD] pending"},
                      {"merged": True}):
            with self.subTest(drift=drift):
                client = FakeHTTP()
                executor = Executor()
                adapter = GitHubRenderActions(
                    client, pr_number=42, assessment=GOOD, executor=executor,
                    approved_head_sha=HEAD, approved_base_sha=MAIN)
                for key, value in drift.items():
                    setattr(client, key, value)
                self.assertEqual(adapter.repair({}), {
                    "ok": False, "failure_class": "PERMISSION_STOP"})
                self.assertEqual(executor.calls, 0)
                self.assertEqual(client.mutation_count, 0)
        client = FakeHTTP()
        executor = Executor()
        adapter = GitHubRenderActions(
            client, pr_number=42, assessment=GOOD, executor=executor,
            approved_head_sha=HEAD, approved_base_sha=MAIN)
        self.assertEqual(adapter.repair({}), {"ok": True})
        self.assertEqual(executor.calls, 1)
        self.assertEqual(client.mutation_count, 0)

    def test_adapter_does_not_merge_when_authority_missing(self):
        client = FakeHTTP()
        a = self.adapter(client, merge=False)
        evidence = a.evidence({})
        self.assertEqual(a.merge({"evidence": evidence}), {})
        self.assertEqual(client.mutation_count, 0)

    def test_untrusted_assessment_is_rejected(self):
        with self.assertRaises(TypeError):
            GitHubRenderActions(FakeHTTP(), pr_number=42, assessment={"scope_complete": True})
        with self.assertRaises(ValueError):
            GitHubRenderActions(FakeHTTP(), pr_number=True, assessment=GOOD)

    def test_all_required_gates_fail_closed(self):
        loop = sys.modules["auto_loop"]
        for status, name in [("failure", "Docker Security Gate"), ("cancelled", "CodeQL"),
                             ("pending", "Domain Governance")]:
            with self.subTest(status=status, name=name):
                c = FakeHTTP()
                for run in c.checks:
                    if run["name"] == name:
                        run["conclusion"] = status
                        if status == "pending":
                            run["status"] = "in_progress"
                adapter = self.adapter(c)
                evidence = adapter.evidence({})
                self.assertFalse(loop.merge_evidence_verified(evidence))
                self.assertEqual(adapter.merge({"evidence": evidence}), {})
                self.assertEqual(c.mutation_count, 0)

    def test_mergeable_true_with_blocked_native_merge_state_never_mutates(self):
        """GitHub's mergeable boolean may be true while protections still block."""
        loop = sys.modules["auto_loop"]
        for status in ("blocked", "behind", "dirty", "unknown", None):
            with self.subTest(mergeable_state=status):
                client = FakeHTTP()
                client.merge_state = status
                adapter = self.adapter(client)
                evidence = adapter.evidence({})
                self.assertFalse(loop.merge_evidence_verified(evidence))
                self.assertEqual(adapter.merge({"evidence": evidence}), {})
                self.assertEqual(client.mutation_count, 0)

    def test_direct_ci_pending_is_wait_not_repair_and_failed_provenance_is_not_wait(self):
        client = FakeHTTP()
        run = next(r for r in client.checks if r["name"] == "Docker Security Gate")
        run.update(status="in_progress", conclusion=None)
        adapter = self.adapter(client)
        self.assertEqual(adapter.test({}), {"passed": False, "status": "WAIT", "failure_class": "CI_PENDING"})
        run["head_sha"] = "f" * 40
        self.assertNotEqual(adapter.test({}).get("status"), "WAIT")
        self.assertEqual(client.mutation_count, 0)

    def test_optional_skips_do_not_block_but_unknown_skip_does(self):
        c = FakeHTTP()
        self.assertTrue(self.adapter(c)._checks(HEAD)[1])
        c.checks.append({"id": 5, "name": "Critical unknown", "head_sha": HEAD, "status": "completed", "conclusion": "skipped"})
        self.assertFalse(self.adapter(c)._checks(HEAD)[1])

    def test_duplicate_or_truncated_check_results_fail_closed(self):
        c = FakeHTTP()
        c.checks.append(c.checks[0].copy())
        with self.assertRaisesRegex(ValueError, "repeated GitHub check ID"):
            self.adapter(c)._checks(HEAD)
        class Truncated(FakeHTTP):
            def github(self, path, *, method="GET", body=None):
                result = super().github(path, method=method, body=body)
                if "check-runs?" in path:
                    result["total_count"] += 1
                return result
        with self.assertRaises(ValueError):
            self.adapter(Truncated())._checks(HEAD)

    def test_check_name_requires_expected_app_and_exact_head(self):
        for case in ("wrong_source", "wrong_head", "missing_codeql", "wrong_codeql"):
            with self.subTest(case=case):
                client = FakeHTTP()
                if case == "wrong_source":
                    client.checks[0]["app"]["id"] = 1
                if case == "wrong_head":
                    client.checks[0]["head_sha"] = MAIN
                if case == "missing_codeql":
                    client.checks.pop(2)
                if case == "wrong_codeql":
                    client.checks[2]["app"]["id"] = 1
                self.assertFalse(self.adapter(client)._checks(HEAD)[1])

    def test_repeat_required_workflow_needs_each_independent_run_to_be_green(self):
        client = FakeHTTP()
        duplicate = {**client.checks[1], "id": 5,
                     "details_url": "https://github.com/SvenKulessa/Capital-AI/actions/runs/105/job/5"}
        client.checks.append(duplicate)
        self.assertTrue(self.adapter(client)._checks(HEAD)[1])
        for result in ("failure", "neutral", "skipped"):
            with self.subTest(result=result):
                duplicate["conclusion"] = result
                self.assertFalse(self.adapter(client)._checks(HEAD)[1])
        duplicate.update(status="in_progress", conclusion=None)
        self.assertFalse(self.adapter(client)._checks(HEAD)[1])
        duplicate.update(status="completed", conclusion="success")
        duplicate["details_url"] = duplicate["details_url"].replace("/105/", "/102/")
        self.assertFalse(self.adapter(client)._checks(HEAD)[1])

    def test_required_workflow_is_bound_to_job_head_and_workflow_identity(self):
        for override in ({"workflow_id": 1}, {"path": ".github/workflows/other.yml"},
                         {"head_sha": MAIN}, {"event": "push"}, {"id": 99}):
            with self.subTest(override=override):
                client = FakeHTTP()
                client.workflow_overrides = override
                self.assertFalse(self.adapter(client)._checks(HEAD)[1])
        client = FakeHTTP()
        client.checks[0]["details_url"] = client.checks[0]["details_url"].removesuffix("/1") + "/9"
        self.assertFalse(self.adapter(client)._checks(HEAD)[1])

    def test_provider_eligibility_change_during_ci_readback_prevents_put(self):
        for update in ({"merge_state": "blocked"}, {"title": "[HOLD: PRIVATE] Example"},
                       {"main": "d" * 40}, {"head": "d" * 40}):
            with self.subTest(update=update):
                client = FakeHTTP()
                adapter = self.adapter(client)
                evidence = adapter.evidence({})
                client.change_after_checks = update
                self.assertEqual(adapter.merge({"evidence": evidence}), {})
                self.assertEqual(client.mutation_count, 0)

    def test_base_changed_between_evidence_and_merge_no_mutation(self):
        client = FakeHTTP()
        adapter = self.adapter(client)
        evidence = adapter.evidence({})
        client.main = "d" * 40
        self.assertEqual(adapter.merge({"evidence": evidence}), {})
        self.assertEqual(client.mutation_count, 0)

    def test_already_merged_is_idempotent_after_crash(self):
        client = FakeHTTP()
        adapter = self.adapter(client)
        evidence = adapter.evidence({})
        client.merged = True  # Remote merge committed before process lost state.
        result = adapter.merge({"evidence": evidence})
        self.assertEqual(result["sha"], MERGE)
        self.assertEqual(client.mutation_count, 0)

    def test_drifted_runtime_does_not_become_verified(self):
        c = FakeHTTP()
        adapter = self.adapter(c)
        c.deploy_sha = "d" * 40
        self.assertEqual(adapter.observe_deployment({"merge_sha": MERGE}), {})
        c.deploy_sha = MERGE
        c.health_sha = "d" * 40
        self.assertEqual(adapter.verify_runtime({
            "merge_sha": MERGE, "observed_sha": MERGE}), {})

    def test_exact_head_base_binding_is_required_for_mutation(self):
        with self.assertRaises(ValueError):
            GitHubRenderActions(FakeHTTP(), pr_number=42, assessment=GOOD, enable_merge=True)
        fake = FakeHTTP()
        adapter = self.adapter(fake)
        evidence = adapter.evidence({})
        fake.head = "d" * 40
        self.assertEqual(adapter.merge({"evidence": evidence}), {})
        self.assertEqual(fake.mutation_count, 0)

    def test_only_latest_active_render_deploy_can_be_verified(self):
        class Historical(FakeHTTP):
            def render(self, path):
                return [{"deploy": {"status": "live", "commit": {"id": "d" * 40}}},
                        {"deploy": {"status": "live", "commit": {"id": MERGE}}}]
        a = self.adapter(Historical())
        self.assertEqual(a.observe_deployment({"merge_sha": MERGE}), {})
        self.assertEqual(a.verify_runtime({
            "merge_sha": MERGE, "observed_sha": MERGE}), {})

    def test_traversal_and_unlisted_provider_paths_fail_closed(self):
        t = SafeHTTP(github_token="sample", render_token="sample")
        for path in ("/pulls/42/../../admin", "/actions/runs/1/jobs", "/actions/runs/01",
                     "/pulls/42?allow=1", "/commits/not-a-sha/check-runs?per_page=100"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                t.github(path)
        with self.assertRaises(ValueError):
            t.github("/actions/runs/101", method="PUT")
        for path in ("/deploys/../secrets", "/deploys?limit=100"):
            with self.assertRaises(ValueError):
                t.render(path)

    def test_merge_url_regex_does_not_match_spoofed_host(self):
        self.assertIsNotNone(MERGE_URL_RE.fullmatch(
            "https://api.github.com/repos/SvenKulessa/Capital-AI/pulls/42/merge"))
        for spoof in ("https://apiXgithubYcom/repos/SvenKulessa/Capital-AI/pulls/42/merge",
                      "https://api.githubXcom/repos/SvenKulessa/Capital-AI/pulls/42/merge"):
            self.assertIsNone(MERGE_URL_RE.fullmatch(spoof))

    def test_no_redirect_or_other_domain_or_manual_deploy(self):
        t = SafeHTTP(github_token="sample", render_token="sample")
        for url, kwargs in [
            ("https://evil.example/healthz", {}),
            ("http://capital-ai.online/healthz", {}),
            ("https://api.render.com/v1/services/srv-wrong/deploys", {}),
            ("https://api.render.com/v1/services/srv-dau1rp893c1s73cdhm1g/deploys", {"method": "PUT"}),
        ]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                t._request(url, **kwargs)


if __name__ == "__main__":
    unittest.main()
