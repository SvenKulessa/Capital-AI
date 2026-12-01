import copy
import unittest
from acode_chat_admission import AGENTS, OPERATION, REPO, SCHEMA, authorize_guard


class ChatAdmissionTests(unittest.TestCase):
    def setUp(self):
        self.main = "a" * 40
        self.pin = "b" * 64
        self.ids = [f"principal_fixture_{i}" for i in range(4)]
        self.policy = {"schema": SCHEMA, "repository": REPO, "base_sha": self.main,
                       "authorization_id": "authorization_fixture", "expires_at": 1000,
                       "principals": [{"principal_id": pid, "agent_id": role, "operations": [OPERATION]}
                                      for pid, role in zip(self.ids, sorted(AGENTS))]}
        self.req = {"repository": REPO, "base_sha": self.main, "task_id": "pr1036",
                    "operation": OPERATION, "script_sha256": self.pin}

    def admit(self, *, policy=None, principal=None, request=None, main=None, now=100):
        return authorize_guard(self.policy if policy is None else policy,
                               self.ids[0] if principal is None else principal,
                               self.req if request is None else request,
                               current_main=self.main if main is None else main, script_pin=self.pin, now=now)

    def test_all_four_roles_and_no_dispatch(self):
        for pid, role in zip(self.ids, sorted(AGENTS)):
            with self.subTest(role=role):
                result = self.admit(principal=pid)
                self.assertEqual(result["agent_id"], role)
                self.assertEqual(result["expires_at"], 400)
                self.assertFalse(result["dispatch_allowed"])
                self.assertEqual(result["runtime_attestation"], "NOT_PROVEN")

    def test_unenrolled_and_role_spoof(self):
        for pid in ("unregistered_fixture", "ZERO_BACKLOG_D", ""):
            with self.subTest(pid=pid), self.assertRaises(ValueError):
                self.admit(principal=pid)
        with self.assertRaisesRegex(ValueError, "PRINCIPAL_INVALID"):
            authorize_guard(self.policy, None, self.req, current_main=self.main, script_pin=self.pin, now=100)
        with self.assertRaises(ValueError):
            self.admit(request={**self.req, "agent_id": "ZERO_BACKLOG_A"})

    def test_revoked_principal(self):
        p = copy.deepcopy(self.policy)
        p["principals"].pop(0)
        with self.assertRaisesRegex(ValueError, "PRINCIPAL_NOT_ENROLLED"):
            self.admit(policy=p)

    def test_expiry_and_exact_boundary(self):
        self.assertEqual(self.admit(now=700)["expires_at"], 1000)
        for now in (701, 1000, True, -1):
            with self.subTest(now=now), self.assertRaises(ValueError):
                self.admit(now=now)

    def test_main_and_repository_drift(self):
        with self.assertRaises(ValueError):
            self.admit(main="c" * 40)
        for changes in ({"base_sha": "c" * 40}, {"repository": "other/repo"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.admit(request={**self.req, **changes})

    def test_no_write_merge_or_shell_even_for_operational_roles(self):
        for pid in self.ids:
            for op in ("RELEASE_CHECK", "WRITE", "MERGE", "SHELL", "TEST", "TRANSPORT", "WORKER"):
                with self.subTest(principal=pid, op=op), self.assertRaisesRegex(ValueError, "OPERATION_DENIED"):
                    self.admit(principal=pid, request={**self.req, "operation": op})

    def test_pin_and_untrusted_arguments(self):
        for changes in ({"script_sha256": "c" * 64}, {"args": ["--anything"]}, {"script": "x"}, {"task_id": "../other"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.admit(request={**self.req, **changes})

    def test_malformed_grants_fail_closed(self):
        variants = []
        for changes in ({"operations": ["SHELL"]}, {"agent_id": "UNKNOWN"}, {"agent_id": []}, {"principal_id": self.ids[1]}):
            p = copy.deepcopy(self.policy)
            p["principals"][0].update(changes)
            variants.append(p)
        variants += [{**self.policy, "enabled": True}, {**self.policy, "expires_at": "1000"}, {**self.policy, "principals": []}]
        for p in variants:
            with self.subTest(policy=p), self.assertRaises(ValueError):
                self.admit(policy=p)


if __name__ == "__main__":
    unittest.main()
