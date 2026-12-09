"""Native regression tests for the inactive CAP-146 candidate."""
import copy
import unittest
from pathlib import Path
from operating_contract import CONTRACT, SCHEMA, load_json, digest, validate_candidate

ROOT = Path(__file__).resolve().parents[2]


class OperatingContractTests(unittest.TestCase):
    def setUp(self):
        self.contract = load_json(ROOT / CONTRACT)
        self.schema = load_json(ROOT / SCHEMA)
        self.kwargs = dict(expected_digest=digest(self.contract),
                           expected_schema_digest=digest(self.schema),
                           expected_source=copy.deepcopy(self.contract["source"]))

    def test_candidate_remains_inactive(self):
        result = validate_candidate(self.contract, self.schema, **self.kwargs)
        self.assertEqual(result["status"], "PARTIAL_VALIDATED")
        self.assertIs(result["activation"], False)
        self.assertIs(result["authority_granted"], False)

    def test_mutated_digest(self):
        self.contract["activation"] = True
        with self.assertRaises(ValueError):
            validate_candidate(self.contract, self.schema, **self.kwargs)

    def test_unknown_field_with_matching_digest(self):
        self.contract["mergeAuthority"] = True
        self.kwargs["expected_digest"] = digest(self.contract)
        with self.assertRaises(ValueError):
            validate_candidate(self.contract, self.schema, **self.kwargs)

    def test_stale_source(self):
        self.kwargs["expected_source"]["base_sha"] = "0" * 40
        with self.assertRaises(ValueError):
            validate_candidate(self.contract, self.schema, **self.kwargs)

    def test_schema_tampering(self):
        self.schema["additionalProperties"] = True
        with self.assertRaises(ValueError):
            validate_candidate(self.contract, self.schema, **self.kwargs)

    def test_rollback_mismatch(self):
        self.contract["rollback"]["baseline_sha"] = "0" * 40
        self.kwargs["expected_digest"] = digest(self.contract)
        with self.assertRaises(ValueError):
            validate_candidate(self.contract, self.schema, **self.kwargs)


if __name__ == "__main__":
    unittest.main()
