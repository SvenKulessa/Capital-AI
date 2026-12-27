"""E25 R2: actual isolated SQLite transactions, competing processes and restart."""
import ast
import json
import multiprocessing as mp
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile
import unittest

from e25_dispatch_ledger import (
    OfflineLedger, Rejected, create_fixture, digest, LEASE_MS, MAX_RUN_MS,
)

MAIN = "a" * 40
POLICY = "b" * 64


def request(task="01", tenant="fixture-tenant-a", scope="fixture-scope-one"):
    return dict(project="CAPITAL-AI", repo_id=1293009324, tenant=tenant,
                task_id="E25-FIXTURE-" + task, revision=1, action_id="action-1",
                operation="SYNTHETIC_TEST", scope=scope, target="fixture-target-1",
                payload_sha256="c" * 64, main_sha=MAIN, head_sha="d" * 40,
                policy_sha256=POLICY, provider="NONE", budget_micro_eur=0)


def claim_child(path, membership, req, token, ready, result_pipe):
    ledger = OfflineLedger(path, membership)
    if not ready.wait(10):
        raise RuntimeError("fixture barrier timeout")
    result_pipe.send(ledger.claim(req, token))
    result_pipe.close()


def crash_after_intent_child(path, membership, req, token, pipe):
    ledger = OfflineLedger(path, membership)
    out = ledger.claim(req, token)
    ticket = out["ticket"]
    ledger.transition(req, token, ticket, "ack")
    intent = ledger.transition(req, token, ticket, "intent")
    pipe.send({"ticket": ticket, "intent": intent})
    pipe.close()
    # Deliberate abrupt termination of only this test child, after durable commit.
    os._exit(37)


def receipt_child(path, membership, req, token, pipe):
    ledger = OfflineLedger(path, membership)
    out = ledger.claim(req, token)
    ticket = out["ticket"]
    ack = ledger.transition(req, token, ticket, "ack")
    intent = ledger.transition(req, token, ticket, "intent")
    receipt = ledger.transition(req, token, ticket, "receipt")
    pipe.send({"ticket": ticket, "ack": ack, "intent": intent, "receipt": receipt})
    pipe.close()


class TestE25Ledger(unittest.TestCase):
    def setUp(self):
        self.root, self.membership, self.control = create_fixture(MAIN, POLICY)
        self.addCleanup(shutil.rmtree, self.root)
        self.ledger = OfflineLedger(self.root, self.membership)
        self.req = request()
        self.token = self.ledger.provision(self.control, self.req, "TRUST", "fixture-worker-one", 3_600_000)

    def verify_safe(self, response, state):
        self.assertEqual(response["state"], state)
        self.assertIs(response["syntheticOnly"], True)
        self.assertIs(response["authorityGranted"], False)
        self.assertIs(response["activation"], False)
        self.assertEqual(response["effect"], "NONE")
        self.assertEqual(response["costMicroEur"], 0)
        return response

    def claim(self, req=None, token=None):
        return self.verify_safe(self.ledger.claim(req or self.req, token or self.token), "CLAIMED")["ticket"]

    def transition(self, ticket, action, state, sha=None, token=None, req=None):
        return self.verify_safe(self.ledger.transition(req or self.req, token or self.token,
                                                        ticket, action, sha), state)

    def intent(self):
        ticket = self.claim()
        self.transition(ticket, "ack", "ACKED")
        self.transition(ticket, "intent", "INTENT_DURABLE")
        return ticket

    def test_control_and_worker_membership_are_distinct(self):
        with self.assertRaises(Rejected):
            self.ledger.provision(self.membership, request("02"), "SUNNY",
                                  "fixture-worker-two", 100_000)
        with self.assertRaises(Rejected):
            OfflineLedger(self.root, self.control)
        with self.assertRaises(Rejected):
            self.ledger.provision(self.token, request("02"), "SUNNY",
                                  "fixture-worker-two", 100_000)
        with self.assertRaises(Rejected):
            self.ledger.provision(self.control, request("02"), "SUNNY_DOT",
                                  "fixture-worker-two", 100_000)
        with self.assertRaises(Rejected):
            self.ledger.provision(self.control, request("02"), "MUSE",
                                  "fixture-worker-two", 100_000)

    def test_other_project_repo_tenant_and_unregistered_identity_denied(self):
        for changed in ({"project": "PocketDefend"}, {"repo_id": 1},
                        {"tenant": "fixture-tenant-b"}, {"task_id": "E25-FIXTURE-02"}):
            self.verify_safe(self.ledger.claim({**self.req, **changed}, self.token), "HOLD")
        self.verify_safe(self.ledger.claim(self.req, "f" * 64), "HOLD")
        self.assertEqual(self.ledger.stats(self.control), {})

    def test_no_external_action_paid_provider_or_payload_input(self):
        for changed in ({"operation": "MERGE"}, {"operation": "READ_ONLY"},
                        {"provider": "GITHUB"}, {"budget_micro_eur": 1},
                        {"budget_micro_eur": False}, {"payload": "should not be accepted"},
                        {"payload_sha256": "bad"}, {"scope": "../other"}):
            self.verify_safe(self.ledger.claim({**self.req, **changed}, self.token), "HOLD")
        self.assertEqual(self.ledger.stats(self.control), {})

    def test_changed_request_cannot_allocate_new_effect_slot(self):
        for key, value in (("payload_sha256", "e" * 64), ("scope", "fixture-scope-two"),
                           ("head_sha", "e" * 40), ("target", "fixture-target-2")):
            out = self.verify_safe(self.ledger.claim({**self.req, key: value}, self.token), "HOLD")
            self.assertEqual(out["reason"], "IDEMPOTENCY_CONFLICT")
            with self.assertRaises(Rejected):
                self.ledger.provision(self.control, {**self.req, key: value}, "PLATFORM",
                                      "fixture-worker-other", 3_600_000)
        self.assertEqual(self.ledger.stats(self.control), {})

    def test_new_revision_blocked_until_resolved_then_old_grant_stale(self):
        ticket = self.claim()
        self.transition(ticket, "ack", "ACKED")
        revised = {**self.req, "revision": 2, "payload_sha256": "e" * 64,
                   "scope": "fixture-scope-revised"}
        with self.assertRaisesRegex(Rejected, "LOGICAL_TASK_UNRESOLVED"):
            self.ledger.provision(self.control, revised, "TRUST", "fixture-worker-revised", 3_600_000)
        self.transition(ticket, "intent", "INTENT_DURABLE")
        out = self.transition(ticket, "receipt", "RECEIPT_READY")
        sha = out["receipt_sha256"]
        self.transition(ticket, "verify_receipt", "RECEIPT_VERIFIED", sha)
        self.transition(ticket, "writeback_failed", "WRITEBACK_PENDING", sha)
        with self.assertRaisesRegex(Rejected, "LOGICAL_TASK_UNRESOLVED"):
            self.ledger.provision(self.control, revised, "TRUST", "fixture-worker-revised", 3_600_000)
        self.transition(ticket, "confirm_writeback", "DONE", sha)
        newer = self.ledger.provision(self.control, revised, "TRUST", "fixture-worker-revised", 3_600_000)
        self.assertEqual(self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")["reason"],
                         "STALE_TASK_REVISION")
        self.claim(revised, newer)
        with self.assertRaises(Rejected):
            self.ledger.provision(self.control, self.req, "TRUST", "fixture-worker-stale", 3_600_000)

    def test_not_ready_and_fixture_trigger_boundaries(self):
        self.ledger.set_ready(self.control, self.req, False)
        self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")
        self.ledger.set_ready(self.control, self.req, True)
        self.verify_safe(self.ledger.claim(self.req, self.token, trigger="unknown"), "HOLD")
        first = self.verify_safe(self.ledger.claim(self.req, self.token,
                  trigger="fixture-trigger-one", run="fixture-run-one"), "CLAIMED")
        self.verify_safe(self.ledger.claim(self.req, self.token,
                  trigger="fixture-trigger-two", run="fixture-run-two"), "BUSY")
        ticket = first["ticket"]
        self.transition(ticket, "ack", "ACKED")
        self.transition(ticket, "intent", "INTENT_DURABLE")
        receipt = self.transition(ticket, "receipt", "RECEIPT_READY")["receipt"]
        self.assertEqual(receipt["trigger_id"], "fixture-trigger-one")
        self.assertEqual(receipt["run_id"], "fixture-run-one")
        self.assertEqual(receipt["worker_id"], "fixture-worker-one")
        self.assertEqual(receipt["actor"], "TRUST")

    def test_ack_retains_scope_and_is_required_before_intent(self):
        ticket = self.claim()
        self.transition(ticket, "intent", "HOLD")
        self.transition(ticket, "receipt", "HOLD")
        self.assertEqual(self.ledger.stats(self.control), {"PENDING_ACK": 1})
        independently_reopened = OfflineLedger(self.root, self.membership)
        self.verify_safe(independently_reopened.transition(self.req, self.token, ticket, "ack"), "ACKED")
        self.transition(ticket, "intent", "INTENT_DURABLE")

    def test_two_processes_contend_same_slot_one_claim(self):
        ctx = mp.get_context("spawn")
        ready = ctx.Event()
        endpoints, workers = [], []
        second = self.ledger.provision(self.control, self.req, "PLATFORM",
                                       "fixture-worker-two", 3_600_000)
        try:
            for token in (self.token, second):
                recv, send = ctx.Pipe(duplex=False)
                worker = ctx.Process(target=claim_child,
                    args=(self.root, self.membership, self.req, token, ready, send))
                worker.start()
                send.close()
                endpoints.append(recv)
                workers.append(worker)
            ready.set()
            outputs = []
            for recv in endpoints:
                self.assertTrue(recv.poll(15), "contending child did not respond")
                outputs.append(recv.recv())
            for worker in workers:
                worker.join(10)
                self.assertEqual(worker.exitcode, 0)
            self.assertEqual(sorted(x["state"] for x in outputs), ["BUSY", "CLAIMED"])
            self.assertEqual(self.ledger.stats(self.control), {"PENDING_ACK": 1})
        finally:
            for worker in workers:
                if worker.is_alive():
                    worker.terminate()
                    worker.join(5)
            for endpoint in endpoints:
                endpoint.close()

    def test_two_processes_contend_distinct_slots_same_scope(self):
        ctx = mp.get_context("spawn")
        ready = ctx.Event()
        foreign_scope = request("02", tenant="fixture-tenant-b")
        token = self.ledger.provision(self.control, foreign_scope, "PLATFORM",
                                     "fixture-worker-b", 3_600_000)
        endpoints, workers = [], []
        try:
            for req, key in ((self.req, self.token), (foreign_scope, token)):
                recv, send = ctx.Pipe(duplex=False)
                worker = ctx.Process(target=claim_child,
                    args=(self.root, self.membership, req, key, ready, send))
                worker.start()
                send.close()
                endpoints.append(recv)
                workers.append(worker)
            ready.set()
            outputs = []
            for recv in endpoints:
                self.assertTrue(recv.poll(15))
                outputs.append(recv.recv())
            for worker in workers:
                worker.join(10)
                self.assertEqual(worker.exitcode, 0)
            self.assertEqual(sorted(x["state"] for x in outputs), ["BUSY", "CLAIMED"])
            self.assertEqual(self.ledger.stats(self.control), {"PENDING_ACK": 1})
        finally:
            for worker in workers:
                if worker.is_alive():
                    worker.terminate()
                    worker.join(5)
            for endpoint in endpoints:
                endpoint.close()

    def test_two_processes_contend_distinct_slots_distinct_scopes(self):
        ctx = mp.get_context("spawn")
        ready = ctx.Event()
        foreign_scope = request("02", tenant="fixture-tenant-b", scope="fixture-scope-two")
        token = self.ledger.provision(self.control, foreign_scope, "PLATFORM",
                                     "fixture-worker-b", 3_600_000)
        endpoints, workers = [], []
        try:
            for req, key in ((self.req, self.token), (foreign_scope, token)):
                recv, send = ctx.Pipe(duplex=False)
                worker = ctx.Process(target=claim_child,
                    args=(self.root, self.membership, req, key, ready, send))
                worker.start()
                send.close()
                endpoints.append(recv)
                workers.append(worker)
            ready.set()
            outputs = []
            for recv in endpoints:
                self.assertTrue(recv.poll(15))
                outputs.append(recv.recv())
            for worker in workers:
                worker.join(10)
                self.assertEqual(worker.exitcode, 0)
            self.assertEqual(sorted(x["state"] for x in outputs), ["BUSY", "CLAIMED"])
            self.assertEqual(next(x for x in outputs if x["state"] == "BUSY")["reason"], "WORKER_OCCUPIED")
            self.assertEqual(self.ledger.stats(self.control), {"PENDING_ACK": 1})
        finally:
            for worker in workers:
                if worker.is_alive():
                    worker.terminate()
                    worker.join(5)
            for endpoint in endpoints:
                endpoint.close()

    def test_one_worker_until_verified_receipt_even_across_independent_scopes(self):
        ticket = self.claim()
        other = request("02", tenant="fixture-tenant-b")
        token = self.ledger.provision(self.control, other, "PLATFORM", "fixture-worker-b", 3_600_000)
        out = self.verify_safe(self.ledger.claim(other, token), "BUSY")
        self.assertEqual(out["reason"], "CONFLICT_SCOPE")
        independent = request("03", tenant="fixture-tenant-b", scope="fixture-scope-two")
        token2 = self.ledger.provision(self.control, independent, "PLATFORM", "fixture-worker-b", 3_600_000)
        out = self.verify_safe(self.ledger.claim(independent, token2), "BUSY")
        self.assertEqual(out["reason"], "WORKER_OCCUPIED")
        self.transition(ticket, "ack", "ACKED")
        self.transition(ticket, "intent", "INTENT_DURABLE")
        receipt = self.transition(ticket, "receipt", "RECEIPT_READY")
        self.assertEqual(self.verify_safe(self.ledger.claim(other, token), "BUSY")["reason"],
                         "CONFLICT_SCOPE")
        self.assertEqual(self.verify_safe(self.ledger.claim(independent, token2), "BUSY")["reason"],
                         "WORKER_OCCUPIED")
        self.transition(ticket, "verify_receipt", "HOLD", "0" * 64)
        self.transition(ticket, "verify_receipt", "RECEIPT_VERIFIED", receipt["receipt_sha256"])
        # Independent scope can use the single free worker after separate receipt readback.
        self.claim(independent, token2)
        self.assertEqual(self.ledger.stats(self.control), {"PENDING_ACK": 1, "RECEIPT_VERIFIED": 1})

    def test_preprovisioned_action_and_new_revision_cannot_bypass_unknown_intent(self):
        action2 = {**self.req, "action_id": "action-2", "scope": "fixture-scope-other"}
        second = self.ledger.provision(self.control, action2, "PLATFORM", "fixture-worker-two", 3_600_000)
        ticket = self.intent()
        self.transition(ticket, "unknown", "HOLD")
        self.ledger.advance(self.control, LEASE_MS + 1)
        self.assertEqual(self.verify_safe(self.ledger.claim(action2, second), "HOLD")["reason"],
                         "LOGICAL_TASK_UNRESOLVED")
        for changed in ({"action_id": "action-3"}, {"revision": 2}, {"revision": 2, "action_id": "action-3"}):
            changed_req = {**self.req, **changed, "scope": "fixture-scope-revised"}
            with self.assertRaisesRegex(Rejected, "LOGICAL_TASK_UNRESOLVED"):
                self.ledger.provision(self.control, changed_req, "PLATFORM", "fixture-worker-three", 3_600_000)
        unrelated = request("02", scope="fixture-scope-other")
        grant = self.ledger.provision(self.control, unrelated, "PLATFORM", "fixture-worker-other", 3_600_000)
        self.assertEqual(self.verify_safe(self.ledger.claim(unrelated, grant), "BUSY")["reason"],
                         "WORKER_OCCUPIED")

    def test_different_grant_and_forged_fence_do_not_own_claim(self):
        ticket = self.claim()
        other = self.ledger.provision(self.control, self.req, "PLATFORM",
                                     "fixture-worker-two", 3_600_000)
        self.transition(ticket, "ack", "HOLD", token=other)
        self.transition({**ticket, "fence": ticket["fence"] + 1}, "ack", "HOLD")
        self.transition({**ticket, "fence": True}, "ack", "HOLD")
        self.transition(ticket, "ack", "ACKED")

    def test_revocation_after_ack_denies_intent(self):
        ticket = self.claim()
        self.transition(ticket, "ack", "ACKED")
        self.ledger.revoke(self.control, self.token)
        self.transition(ticket, "intent", "HOLD")
        self.assertEqual(self.ledger.stats(self.control), {"ACKED": 1})

    def test_logical_hold_cannot_be_bypassed_by_new_revision_action_or_scope(self):
        preprovisioned = {**self.req, "action_id": "action-2", "scope": "fixture-scope-two"}
        pregrant = self.ledger.provision(self.control, preprovisioned, "PLATFORM",
                                        "fixture-worker-two", 3_600_000)
        # HOLD must stick even if the original task has not been claimed.
        self.ledger.hold(self.control, self.req)
        self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")
        self.assertEqual(self.verify_safe(self.ledger.claim(preprovisioned, pregrant), "HOLD")["reason"],
                         "LOGICAL_TASK_HOLD")
        for changed in ({"revision": 2}, {"action_id": "action-3"},
                        {"revision": 2, "action_id": "action-3"}):
            next_req = {**self.req, **changed, "scope": "fixture-scope-other"}
            with self.assertRaisesRegex(Rejected, "LOGICAL_TASK_HOLD"):
                self.ledger.provision(self.control, next_req, "PLATFORM",
                                      "fixture-worker-other", 3_600_000)
        self.assertEqual(self.ledger.stats(self.control), {})

    def test_owner_stop_and_task_hold_are_sticky(self):
        ticket = self.claim()
        self.transition(ticket, "ack", "ACKED")
        self.ledger.hold(self.control, self.req)
        self.transition(ticket, "intent", "HOLD")
        independent = request("02", scope="fixture-scope-two")
        other = self.ledger.provision(self.control, independent, "PLATFORM", "fixture-worker-other", 3_600_000)
        self.ledger.stop(self.control)
        self.verify_safe(self.ledger.claim(independent, other), "HOLD")

    def test_sha_and_policy_drift_blocks_effect(self):
        ticket = self.intent()
        self.ledger.set_current(self.control, "e" * 40, POLICY)
        self.transition(ticket, "receipt", "HOLD")
        self.assertEqual(self.ledger.stats(self.control), {"INTENT_DURABLE": 1})
        self.ledger.set_current(self.control, MAIN, "e" * 64)
        self.transition(ticket, "receipt", "HOLD")

    def test_grant_expiry_and_lease_heartbeat_are_bounded(self):
        short_req = request("02", scope="fixture-scope-short")
        short = self.ledger.provision(self.control, short_req, "PLATFORM", "fixture-worker-short", 70_000)
        ticket = self.claim(short_req, short)
        self.ledger.advance(self.control, 20_000)
        out = self.transition(ticket, "heartbeat", "HEARTBEAT", token=short, req=short_req)
        self.assertEqual(out["lease_until"], 70_000)
        self.ledger.advance(self.control, 50_000)
        self.transition(ticket, "ack", "HOLD", token=short, req=short_req)

    def test_expired_grant_recovery_requires_separate_reconciliation(self):
        req = request("02", scope="fixture-scope-short")
        token = self.ledger.provision(self.control, req, "PLATFORM", "fixture-worker-short", 100)
        ticket = self.claim(req, token)
        self.ledger.advance(self.control, 100)
        self.ledger.mark_worker_stopped(self.control, req, ticket)
        out = self.verify_safe(self.ledger.recover_pre_intent(self.control, req, token, ticket), "HOLD")
        self.assertEqual(out["reason"], "REVOKED_OR_EXPIRED")
        self.assertEqual(self.ledger.stats(self.control), {"PENDING_ACK": 1})

    def test_expired_pre_intent_cannot_be_reclaimed_without_explicit_stop(self):
        ag = self.claim()
        self.ledger.advance(self.control, LEASE_MS)
        self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")
        self.verify_safe(self.ledger.recover_pre_intent(self.control, self.req, self.token, ag), "HOLD")
        self.ledger.mark_worker_stopped(self.control, self.req, ag)
        self.verify_safe(self.ledger.recover_pre_intent(self.control, self.req, self.token, ag), "RECLAIMABLE")
        new = self.claim()
        self.assertGreater(new["fence"], ag["fence"])
        self.assertNotEqual(new["claim_id"], ag["claim_id"])
        self.transition(ag, "ack", "HOLD")
        self.transition(new, "ack", "ACKED")

    def test_process_crash_after_durable_intent_no_ttl_takeover(self):
        ctx = mp.get_context("spawn")
        recv, send = ctx.Pipe(duplex=False)
        child = ctx.Process(target=crash_after_intent_child,
            args=(self.root, self.membership, self.req, self.token, send))
        child.start()
        send.close()
        try:
            self.assertTrue(recv.poll(15))
            response = recv.recv()
            self.verify_safe(response["intent"], "INTENT_DURABLE")
            child.join(10)
            self.assertEqual(child.exitcode, 37)
        finally:
            if child.is_alive():
                child.terminate()
                child.join(5)
            recv.close()
        restarted = OfflineLedger(self.root, self.membership)
        restarted.advance(self.control, LEASE_MS + 1)
        restarted.mark_worker_stopped(self.control, self.req, response["ticket"])
        self.verify_safe(restarted.recover_pre_intent(self.control, self.req, self.token,
                                                       response["ticket"]), "HOLD")
        self.verify_safe(restarted.claim(self.req, self.token), "HOLD")
        self.assertEqual(restarted.stats(self.control), {"INTENT_DURABLE": 1})
        different = request("02")
        token2 = restarted.provision(self.control, different, "PLATFORM", "fixture-worker-two", 3_600_000)
        self.verify_safe(restarted.claim(different, token2), "BUSY")

    def test_explicit_unknown_retains_claim_and_denies_another_receipt(self):
        ticket = self.intent()
        self.transition(ticket, "unknown", "HOLD")
        self.transition(ticket, "receipt", "HOLD")
        self.ledger.advance(self.control, LEASE_MS + 1)
        self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")
        self.assertEqual(self.ledger.stats(self.control), {"EFFECT_UNKNOWN": 1})

    def test_direct_writeback_confirmation_requires_explicit_persisted_verification(self):
        ticket = self.intent()
        ready = self.transition(ticket, "receipt", "RECEIPT_READY")
        sha = ready["receipt_sha256"]
        self.ledger = OfflineLedger(self.root, self.membership)
        replay = self.verify_safe(self.ledger.claim(self.req, self.token), "VERIFY_RECEIPT_ONLY")
        self.assertEqual(replay["receipt_sha256"], sha)
        denied = self.transition(ticket, "confirm_writeback", "HOLD", sha)
        self.assertEqual(denied["reason"], "RECEIPT_VERIFICATION_REQUIRED")
        self.assertEqual(self.ledger.stats(self.control), {"RECEIPT_READY": 1})
        self.transition(ticket, "verify_receipt", "RECEIPT_VERIFIED", sha)
        self.ledger = OfflineLedger(self.root, self.membership)
        self.verify_safe(self.ledger.claim(self.req, self.token), "WRITEBACK_ONLY")
        self.transition(ticket, "confirm_writeback", "DONE", sha)
        self.verify_safe(self.ledger.claim(self.req, self.token), "REUSE_RECEIPT")

    def test_writeback_failure_cannot_bypass_receipt_verification(self):
        ticket = self.intent()
        ready = self.transition(ticket, "receipt", "RECEIPT_READY")
        sha = ready["receipt_sha256"]
        self.ledger = OfflineLedger(self.root, self.membership)
        denied = self.transition(ticket, "writeback_failed", "HOLD", sha)
        self.assertEqual(denied["reason"], "RECEIPT_VERIFICATION_REQUIRED")
        self.assertEqual(self.ledger.stats(self.control), {"RECEIPT_READY": 1})
        other = request("02", scope="fixture-scope-two")
        token = self.ledger.provision(self.control, other, "PLATFORM", "fixture-worker-two", 3_600_000)
        self.assertEqual(self.verify_safe(self.ledger.claim(other, token), "BUSY")["reason"],
                         "WORKER_OCCUPIED")
        self.transition(ticket, "verify_receipt", "HOLD", "0" * 64)
        self.transition(ticket, "verify_receipt", "RECEIPT_VERIFIED", sha)
        self.transition(ticket, "writeback_failed", "WRITEBACK_PENDING", sha)
        self.ledger = OfflineLedger(self.root, self.membership)
        self.verify_safe(self.ledger.claim(self.req, self.token), "WRITEBACK_ONLY")
        self.transition(ticket, "writeback_failed", "WRITEBACK_PENDING", sha)
        self.transition(ticket, "confirm_writeback", "DONE", sha)

    def test_receipt_persists_across_reopen_writeback_only_and_replay(self):
        ticket = self.intent()
        out = self.transition(ticket, "receipt", "RECEIPT_READY")
        sha = out["receipt_sha256"]
        self.assertEqual(digest(out["receipt"]), sha)
        self.assertFalse(out["receipt"]["authorityGranted"])
        self.transition(ticket, "verify_receipt", "RECEIPT_VERIFIED", sha)
        self.transition(ticket, "writeback_failed", "WRITEBACK_PENDING", sha)
        self.ledger = OfflineLedger(self.root, self.membership)
        replay = self.verify_safe(self.ledger.claim(self.req, self.token), "WRITEBACK_ONLY")
        self.assertEqual(replay["receipt"], out["receipt"])
        self.transition(ticket, "intent", "HOLD")
        self.transition(ticket, "confirm_writeback", "HOLD", "0" * 64)
        self.transition(ticket, "confirm_writeback", "DONE", sha)
        replay = self.verify_safe(self.ledger.claim(self.req, self.token), "REUSE_RECEIPT")
        self.assertEqual(replay["receipt_sha256"], sha)
        self.assertEqual(self.ledger.stats(self.control), {"DONE": 1})
        more = request("02")
        token = self.ledger.provision(self.control, more, "PLATFORM", "fixture-worker-more", 3_600_000)
        later = self.claim(more, token)
        self.assertGreater(later["fence"], ticket["fence"])

    def test_receipt_committed_by_child_replayed_by_new_process_connection(self):
        ctx = mp.get_context("spawn")
        recv, send = ctx.Pipe(duplex=False)
        child = ctx.Process(target=receipt_child,
            args=(self.root, self.membership, self.req, self.token, send))
        child.start()
        send.close()
        try:
            self.assertTrue(recv.poll(15))
            out = recv.recv()
            child.join(10)
            self.assertEqual(child.exitcode, 0)
            self.verify_safe(out["ack"], "ACKED")
            self.verify_safe(out["intent"], "INTENT_DURABLE")
            self.verify_safe(out["receipt"], "RECEIPT_READY")
        finally:
            if child.is_alive():
                child.terminate()
                child.join(5)
            recv.close()
        reopened = OfflineLedger(self.root, self.membership)
        replay = self.verify_safe(reopened.claim(self.req, self.token), "VERIFY_RECEIPT_ONLY")
        self.assertEqual(replay["receipt_sha256"], out["receipt"]["receipt_sha256"])
        self.assertEqual(reopened.stats(self.control), {"RECEIPT_READY": 1})
        self.verify_safe(reopened.transition(self.req, self.token, out["ticket"],
                           "verify_receipt", replay["receipt_sha256"]), "RECEIPT_VERIFIED")
        reopened = OfflineLedger(self.root, self.membership)
        verified = self.verify_safe(reopened.claim(self.req, self.token), "WRITEBACK_ONLY")
        self.assertEqual(verified["receipt_sha256"], replay["receipt_sha256"])
        self.verify_safe(reopened.transition(self.req, self.token, out["ticket"],
                           "confirm_writeback", replay["receipt_sha256"]), "DONE")

    def test_tampered_receipt_detected_before_replay_or_writeback(self):
        ticket = self.intent()
        out = self.transition(ticket, "receipt", "RECEIPT_READY")
        # Only the disposable fixture is deliberately corrupted by this test harness.
        db = sqlite3.connect(self.root / "fixture.sqlite")
        try:
            data = {**out["receipt"], "effect": "FABRICATED"}
            db.execute("UPDATE claims SET receipt=?,receipt_hash=?",
                       (json.dumps(data), digest(data)))
            db.commit()
        finally:
            db.close()
        self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")
        self.transition(ticket, "verify_receipt", "HOLD", out["receipt_sha256"])
        self.transition(ticket, "confirm_writeback", "HOLD", out["receipt_sha256"])

    def test_three_attempt_cap_and_ten_minute_cap(self):
        for expected in range(1, 4):
            out = self.verify_safe(self.ledger.claim(self.req, self.token), "CLAIMED")
            self.assertEqual(out["attempt"], expected)
            ticket = out["ticket"]
            self.ledger.advance(self.control, LEASE_MS)
            self.ledger.mark_worker_stopped(self.control, self.req, ticket)
            self.verify_safe(self.ledger.recover_pre_intent(self.control, self.req, self.token, ticket),
                             "RECLAIMABLE")
        self.assertEqual(self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")["reason"],
                         "BOUNDED_LIMIT")
        other = request("02", scope="fixture-scope-other")
        token = self.ledger.provision(self.control, other, "PLATFORM", "fixture-worker-other", 3_600_000)
        first = self.claim(other, token)
        self.ledger.advance(self.control, MAX_RUN_MS)
        self.ledger.mark_worker_stopped(self.control, other, first)
        self.verify_safe(self.ledger.recover_pre_intent(self.control, other, token, first), "RECLAIMABLE")
        self.assertEqual(self.verify_safe(self.ledger.claim(other, token), "HOLD")["reason"],
                         "BOUNDED_LIMIT")

    def test_private_fixture_boundary_rejects_nonfixture_and_symlink(self):
        with tempfile.TemporaryDirectory() as arbitrary:
            with self.assertRaises(Rejected):
                OfflineLedger(Path(arbitrary), self.membership)
        source = self.root / "fixture.sqlite"
        moved = self.root / "alternate.sqlite"
        source.rename(moved)
        source.symlink_to(moved)
        self.verify_safe(self.ledger.claim(self.req, self.token), "HOLD")

    def test_no_network_or_execution_capability_in_module(self):
        path = Path(__file__).with_name("e25_dispatch_ledger.py")
        tree = ast.parse(path.read_text())
        imported = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imported.update(n.name for n in node.names)
            elif isinstance(node, ast.ImportFrom):
                imported.add(node.module)
        self.assertEqual(imported, {"contextlib", "hashlib", "json", "os", "pathlib",
                                    "re", "secrets", "sqlite3", "stat", "tempfile"})
        self.assertFalse(any(isinstance(node, ast.Call) and
                             isinstance(node.func, ast.Name) and node.func.id in ("exec", "eval")
                             for node in ast.walk(tree)))


if __name__ == "__main__":
    unittest.main()
