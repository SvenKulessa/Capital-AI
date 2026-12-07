import base64
import copy
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest import mock

SOURCE = Path(__file__).resolve().parents[1] / "asset_audit.py"
spec = importlib.util.spec_from_file_location("audit", SOURCE)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def profile():
    return {"schema": "GOOGLE_ASSET_AUDIT@1", "repo": "sample/demo", "repo_id": "123",
            "project_id": "sample-project", "project_number": "456", "branch": "main",
            "required_services": ["drive.googleapis.com", "youtube.googleapis.com"],
            "operator": "audit-reader@sample-project.iam.gserviceaccount.com",
            "channel_id": "UCsample", "assets": [], "max_workflow_runs": 0,
            "admin_account_sha256": m.digest(b"owner@example.test"),
            "clients": [{"name": "youtube", "scopes": ["https://www.googleapis.com/auth/youtube.readonly"],
                         "source_paths": ["src/auth.py"]}],
            "authorization": {"owner_authorized": True, "evidence": "fixture only",
                              "operations": ["services.enable", "service_account.ensure", "iam.viewer.bind"]}}


class Fake:
    def __init__(self):
        self.calls = []
        self.enabled = set()
        self.account = True
        self.bound = True
        self.fail_write = False
        self.fail_cloud = False
        self.bad_repo = False
        self.truncated = False
        self.fail_iam = False
        self.bad_identity = False
        self.conditional = False
        self.overprivileged = False
        self.raw = b'scopes = "https://www.googleapis.com/auth/youtube.readonly"'

    def call(self, args, json_output=True):
        self.calls.append(args)
        if args[0] == "gh":
            path = args[-1]
            blob = hashlib.sha1(b"blob " + str(len(self.raw)).encode() + b"\0" + self.raw).hexdigest()
            if "/branches/" in path:
                return {"commit": {"sha": "a" * 40}}
            if "/git/trees/" in path:
                return {"truncated": self.truncated, "tree": [{"path": "src/auth.py", "type": "blob", "mode": "100644", "sha": blob}]}
            if "/git/blobs/" in path:
                return {"encoding": "base64", "content": base64.b64encode(self.raw).decode()}
            return {"full_name": "sample/demo", "id": 999 if self.bad_repo else 123}
        if args[1:3] == ["projects", "describe"]:
            if self.fail_cloud:
                raise m.Stop("CLI_FAILED_GCLOUD")
            return {"projectId": "sample-project", "projectNumber": "456", "lifecycleState": "ACTIVE"}
        if args[1:3] == ["auth", "list"]:
            return [{"account": "intruder@example.test" if self.bad_identity else "owner@example.test"}]
        if args[1:3] == ["config", "list"]:
            return {"core": {"account": "owner@example.test"}}
        if args[1:3] == ["services", "list"]:
            return [{"config": {"name": x}} for x in self.enabled]
        if args[1:3] == ["services", "enable"]:
            if self.fail_write:
                raise m.Stop("CLI_TIMEOUT_OR_OSERROR_GCLOUD")
            self.enabled.add(args[3])
            return {}
        if args[1:4] == ["iam", "service-accounts", "list"]:
            return [{"email": "audit-reader@sample-project.iam.gserviceaccount.com"}] if self.account else []
        if args[1:3] == ["projects", "get-iam-policy"]:
            if self.fail_iam:
                raise m.Stop("CLI_FAILED_GCLOUD")
            if self.conditional:
                return {"bindings": [{"role": m.ROLE, "condition": {"expression": "request.time < timestamp('2027-01-01T00:00:00Z')"},
                                      "members": ["serviceAccount:audit-reader@sample-project.iam.gserviceaccount.com"]}]}
            if self.overprivileged:
                return {"bindings": [{"role": "roles/owner", "members": ["serviceAccount:audit-reader@sample-project.iam.gserviceaccount.com"]}]}
            return {"bindings": [{"role": m.ROLE, "members": ["serviceAccount:audit-reader@sample-project.iam.gserviceaccount.com"]}] if self.bound else []}
        if args[1:4] == ["iam", "service-accounts", "create"]:
            self.account = True
            return {}
        if args[1:3] == ["projects", "add-iam-policy-binding"]:
            self.bound = True
            return {}
        raise AssertionError(args)


class AuditTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.p = profile()
        self.fake = Fake()

    def tearDown(self):
        self.temp.cleanup()

    def audit(self, root=None):
        return m.Audit(self.p, root or self.root, self.fake)

    def test_profile_valid(self):
        self.assertEqual(m.validate(self.p)["repo"], "sample/demo")

    def test_examples_cannot_target_remote(self):
        self.p["repo"] = "YOUR_ORG/YOUR_REPO"
        with self.assertRaises(m.Stop): m.validate(self.p)

    def test_profile_rejects_shell_project(self):
        self.p["project_id"] = "sample;touch /tmp/x"
        with self.assertRaises(m.Stop): m.validate(self.p)

    def test_unknown_service_rejected(self):
        self.p["required_services"].append("compute.googleapis.com")
        with self.assertRaises(m.Stop): m.validate(self.p)

    def test_privilege_escalation_operation_rejected(self):
        self.p["authorization"]["operations"].append("owner.bind")
        with self.assertRaises(m.Stop): m.validate(self.p)

    def test_source_traversal_rejected(self):
        self.p["clients"][0]["source_paths"] = ["../secrets"]
        with self.assertRaises(m.Stop): m.validate(self.p)

    def test_source_inventory_and_pinned_blob(self):
        a = self.audit()
        with a.lock(): a.source()
        self.assertEqual(a.state["tasks"]["source"]["status"], "VERIFIED")
        self.assertEqual(a.state["head"], "a" * 40)

    def test_repo_mismatch_rejected(self):
        self.fake.bad_repo = True
        with self.assertRaises(m.Stop): self.audit().source()

    def test_truncated_source_tree_rejected(self):
        self.fake.truncated = True
        with self.assertRaises(m.Stop): self.audit().source()

    def test_source_scope_broadening_action_needed(self):
        self.fake.raw += b' "https://www.googleapis.com/auth/drive.readonly"'
        a = self.audit()
        a.source()
        self.assertEqual(a.state["tasks"]["source"]["status"], "ACTION_NEEDED")

    def test_external_client_not_called_scope_mismatch(self):
        self.p["clients"].append({"name": "external-drive", "source_paths": [],
                                 "scopes": ["https://www.googleapis.com/auth/drive.readonly"]})
        a = self.audit()
        a.source()
        self.assertEqual(a.state["tasks"]["source"]["reason"], "EXTERNAL_CLIENT_SOURCE_EVIDENCE_REQUIRED")

    def test_google_invalid_grant_classification_without_secret(self):
        runner = m.Runner()
        result = m.subprocess.CompletedProcess(["gcloud"], 1, b"", b"invalid_grant synthetic-secret")
        with mock.patch.object(m.shutil, "which", return_value="/bin/gcloud"), mock.patch.object(m.subprocess, "run", return_value=result):
            with self.assertRaises(m.Stop) as error:
                runner.call(["gcloud", "projects", "describe", "sample-project"])
        self.assertEqual(error.exception.code, "REAUTH_REQUIRED_GCLOUD")
        self.assertNotIn("synthetic-secret", str(error.exception))

    def test_403_does_not_trigger_reauthentication(self):
        runner = m.Runner()
        result = m.subprocess.CompletedProcess(["gh"], 1, b"", b"HTTP 403 forbidden")
        with mock.patch.object(m.shutil, "which", return_value="/bin/gh"), mock.patch.object(m.subprocess, "run", return_value=result):
            with self.assertRaises(m.Stop) as error:
                runner.call(["gh", "api", "example"])
        self.assertEqual(error.exception.code, "CLI_FAILED_GH")

    def test_missing_cli_creates_packet_and_nonzero(self):
        self.fake.fail_cloud = True
        a = self.audit()
        with a.lock(): code = a.run()
        self.assertEqual(code, 20)
        self.assertTrue((self.root / "TODO.md").is_file())
        self.assertEqual(json.loads((self.root / "report.json").read_text())["provider_approval"], "NOT_PROVEN")

    def test_admin_enables_only_missing_services(self):
        self.fake.enabled = {"drive.googleapis.com"}
        a = self.audit()
        with a.lock(): a.admin()
        writes = [x for x in self.fake.calls if x[1:3] == ["services", "enable"]]
        self.assertEqual(len(writes), 1)
        self.assertEqual(writes[0][3], "youtube.googleapis.com")
        with a.lock(): a.admin()
        self.assertEqual(len([x for x in self.fake.calls if x[1:3] == ["services", "enable"]]), 1)

    def test_unauthorized_write_blocked(self):
        self.p["authorization"]["owner_authorized"] = False
        a = self.audit()
        with self.assertRaises(m.Stop): a.admin()
        self.assertFalse(any(x[1:3] == ["services", "enable"] for x in self.fake.calls))

    def test_wrong_admin_identity_no_write(self):
        self.fake.bad_identity = True
        with self.assertRaises(m.Stop): self.audit().admin()
        self.assertFalse(any(x[1:3] == ["services", "enable"] for x in self.fake.calls))

    def test_existing_conditional_binding_not_broadened(self):
        self.fake.enabled = set(m.SERVICES)
        self.fake.conditional = True
        a = self.audit()
        with a.lock(): a.admin()
        self.assertEqual(a.state["tasks"]["iam"]["status"], "BLOCKED")
        self.assertFalse(any(x[1:3] == ["projects", "add-iam-policy-binding"] for x in self.fake.calls))

    def test_overprivileged_operator_not_reinforced(self):
        self.fake.enabled = set(m.SERVICES)
        self.fake.overprivileged = True
        a = self.audit()
        with a.lock(): a.admin()
        self.assertEqual(a.state["tasks"]["iam"]["status"], "BLOCKED")
        self.assertFalse(any(x[1:3] == ["projects", "add-iam-policy-binding"] for x in self.fake.calls))

    def test_auth_override_cannot_bypass_account_pin(self):
        with mock.patch.dict(os.environ, {"CLOUDSDK_AUTH_ACCESS_TOKEN": "synthetic-token"}):
            with self.assertRaises(m.Stop): self.audit().admin()
        self.assertFalse(any(x[1:3] == ["services", "enable"] for x in self.fake.calls))

    def test_lock_excludes_parallel_process_handle(self):
        a = self.audit()
        with a.lock():
            with self.assertRaises(m.Stop):
                with self.audit().lock(): pass

    def test_runner_never_exports_cli_error_body(self):
        a = self.audit()
        runner = m.Runner()
        runner.audit = a
        result = m.subprocess.CompletedProcess(["gh"], 1, b"synthetic-private-output", b"synthetic-secret-error")
        with a.lock(), mock.patch.object(m.shutil, "which", return_value="/bin/gh"), mock.patch.object(m.subprocess, "run", return_value=result):
            with self.assertRaises(m.Stop) as err: runner.call(["gh", "api", "example"])
        logged = (self.root / "events.jsonl").read_text()
        self.assertNotIn("synthetic-secret", logged + str(err.exception))
        self.assertNotIn("synthetic-private", logged)

    def test_no_admin_pin_no_write(self):
        self.p.pop("admin_account_sha256")
        with self.assertRaises(m.Stop): self.audit().admin()
        self.assertFalse(any(x[1:3] == ["services", "enable"] for x in self.fake.calls))

    def test_uncertain_write_not_retried(self):
        self.fake.fail_write = True
        a = self.audit()
        with a.lock():
            with self.assertRaises(m.Stop) as err: a.admin()
        self.assertEqual(err.exception.exit_code, 30)
        count = len([x for x in self.fake.calls if x[1:3] == ["services", "enable"]])
        with a.lock():
            with self.assertRaises(m.Stop): a.admin()
        self.assertEqual(len([x for x in self.fake.calls if x[1:3] == ["services", "enable"]]), count)

    def test_unknown_iam_not_assumed_absent(self):
        self.fake.enabled = set(m.SERVICES)
        self.fake.fail_iam = True
        a = self.audit()
        with a.lock(): a.admin()
        self.assertFalse(any(x[1:4] == ["iam", "service-accounts", "create"] for x in self.fake.calls))

    def test_minimal_account_creation_and_role(self):
        self.fake.enabled = set(m.SERVICES)
        self.fake.account = self.fake.bound = False
        a = self.audit()
        with a.lock(): a.admin()
        writes = [x for x in self.fake.calls if x[1:3] == ["projects", "add-iam-policy-binding"]]
        self.assertEqual(len(writes), 1)
        self.assertIn("--role=" + m.ROLE, writes[0])
        self.assertNotIn("roles/owner", " ".join(writes[0]))

    def test_profile_change_cannot_reuse_old_evidence(self):
        with self.audit().lock(): pass
        self.p["repo_id"] = "999"
        with self.assertRaises(m.Stop):
            with self.audit().lock(): pass

    def test_log_tamper_detected(self):
        a = self.audit()
        with a.lock(): a.event("test", {"x": 1})
        log = self.root / "events.jsonl"
        log.write_text(log.read_text().replace('"x":1', '"x":2'))
        with self.assertRaises(m.Stop):
            with self.audit().lock(): pass

    def test_symlink_state_rejected(self):
        link = self.root / "link"
        link.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(m.Stop): self.audit(link)

    def test_public_state_permissions_rejected(self):
        self.root.chmod(0o755)
        with self.assertRaises(m.Stop): self.audit()

    def test_output_symlink_rejected(self):
        victim = self.root / "victim"
        victim.write_text("unchanged")
        (self.root / "TODO.md").symlink_to(victim)
        with self.assertRaises(m.Stop): self.audit().packet()
        self.assertEqual(victim.read_text(), "unchanged")

    def test_receipt_cross_project_rejected(self):
        path = self.root / "receipt.json"
        path.write_text(json.dumps({"project_id": "other", "repo": "sample/demo"}))
        with self.assertRaises(m.Stop): self.audit().record("review", path)

    def test_approval_claim_never_becomes_provider_verified(self):
        path = self.root / "receipt.json"
        obj = {"project_id": self.p["project_id"], "repo": self.p["repo"], "evidence_kind": "operator_attestation",
               "observed_at": m.now(), "supporting_file_sha256": "a" * 64, "decision": "approved", "procedure": "oauth"}
        path.write_text(json.dumps(obj))
        a = self.audit()
        with a.lock():
            a.record("review", path)
            a.packet()
        self.assertEqual(json.loads((self.root / "report.json").read_text())["provider_approval"], "NOT_PROVEN")

    def test_stale_receipt_rejected(self):
        path = self.root / "receipt.json"
        path.write_text(json.dumps({"project_id": self.p["project_id"], "repo": self.p["repo"], "evidence_kind": "operator_attestation",
                                   "observed_at": (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2)).isoformat()}))
        with self.assertRaises(m.Stop): self.audit().record("review", path)

    def test_dispatch_budget_zero_no_post(self):
        self.p["authorization"]["operations"].append("workflow.readback")
        with self.assertRaises(m.Stop): self.audit().dispatch()
        self.assertFalse(any("POST" in x for x in self.fake.calls))

    def test_assets_hash_mismatch(self):
        path = self.root / "clip.mp4"
        path.write_bytes(b"not video")
        self.p["assets"] = [{"name": "demo", "path": str(path), "sha256": "0" * 64}]
        with self.assertRaises(m.Stop): self.audit().assets()

    def test_assets_never_infer_rights_from_hash(self):
        path = self.root / "clip.mp4"
        path.write_bytes(b"not video")
        self.p["assets"] = [{"name": "demo", "path": str(path), "sha256": m.digest(b"not video")}]
        a = self.audit()
        a.assets()
        self.assertEqual(a.state["tasks"]["assets"]["status"], "ACTION_NEEDED")


if __name__ == "__main__":
    unittest.main()
