"""Offline negative regression for advisory queue selection."""
import unittest
from unittest.mock import patch
from copy import deepcopy
from auto_loop import Authority
from provider_adapters import TrustedAssessment, REPO
from run_reviewed_pr import TrustedHostBinding
from queue_candidate_selector import QueueCandidateSelector
from trusted_ci_round_adapter import TrustedReviewedPRAdapter

H, M = "a"*40, "b"*40
R = {"id": 1293009324, "full_name": REPO}
ROW = {"number": 1121, "head": H, "base": M, "reasons": ["HOLD_NOT_CLEARED"], "state": "WAIT_OR_REVIEW", "mergeAuthority": False}

class QueueTests(unittest.TestCase):
    def setUp(self):
        self.report = {"schema": "CAPITAL_AI_PR_QUEUE@1", "authority": "READ_ONLY_EVIDENCE", "mergeAuthority": False, "mainSha": M, "queue": [deepcopy(ROW)], "edges": []}
        self.pr = {"number":1121,"state":"open","draft":False,"mergeable":True,"mergeable_state":"clean","title":"candidate","body":"","labels":[],"head":{"sha":H,"ref":"capital-ai-trust/test-20261209","repo":R},"base":{"sha":M,"ref":"main","repo":R}}
        self.rights = Authority(allow_changes=True, allow_merge=True)
        self.review = TrustedAssessment(True, True, True, True)
        self.binding = TrustedHostBinding(REPO, 1293009324, "fixture", 0, 0, 0)
        self.adapter = TrustedReviewedPRAdapter.from_queue(self, read_queue=lambda:self.report, record_result=lambda *_:None, host_binding=self.binding, authority_reader=lambda *_:self.rights)
        self.selector = self.adapter.select_candidate

    def github(self, path):
        if path == "/branches/main":
            return {"commit":{"sha":M}}
        if path == "/pulls/1121":
            return self.pr
        raise AssertionError(path)

    def select(self, done=frozenset()):
        with patch("queue_candidate_selector._verify_host_binding"), patch("queue_candidate_selector.assessment_from_private_file", return_value=({"head_sha":H,"base_sha":M}, self.review)):
            return self.adapter.next_candidate(done)

    def test_independent_assessment_resolves_unknown_hold(self):
        self.assertFalse(self.adapter.enable_execution)
        self.assertEqual(self.select().key, (1121,H))
        self.assertIsNone(self.select(frozenset({(1121,H)})))

    def test_queue_cannot_grant_authority(self):
        self.rights = {"allow_merge":True}
        self.assertIsNone(self.select())
        self.rights = Authority(read_only=True)
        self.assertIsNone(self.select())

    def test_private_review_denies(self):
        self.review = TrustedAssessment()
        self.assertIsNone(self.select())

    def test_stale_and_forged_report(self):
        for key,value in (("mainSha","c"*40),("mergeAuthority",True),("authority","MERGE")):
            old=self.report[key]
            self.report[key]=value
            self.assertIsNone(self.select())
            self.report[key]=old

    def test_other_blockers_and_drift(self):
        self.report["queue"][0]["reasons"].append("CI_NOT_PROVEN")
        self.assertIsNone(self.select())
        self.report["queue"][0]=deepcopy(ROW)
        self.pr["head"]["sha"]="c"*40
        self.assertIsNone(self.select())

    def test_explicit_hold_never_cleared_by_queue(self):
        self.pr["labels"]=[{"name":"HOLD"}]
        self.assertIsNone(self.select())

    def test_host_missing(self):
        self.assertIsNone(self.selector(frozenset()))

if __name__ == "__main__":
    unittest.main()
