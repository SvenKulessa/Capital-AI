"""Native regression tests for the inactive CAP-146 candidate."""
import copy
import os
import tempfile
import unittest
from pathlib import Path
from operating_contract import CONTRACT, SCHEMA, load_json, digest, validate_candidate, prepare_contract_bootstrap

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


    def test_missing_and_truncated_json(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "contract.json"
            with self.assertRaises(OSError):
                load_json(path)
            path.write_bytes(b'{"parts":[1,2,3')
            with self.assertRaises(ValueError):
                load_json(path)

    def test_duplicate_nested_fields_and_nonfinite(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "contract.json"
            for raw in (b'{"source":{"sha":"a","sha":"b"}}',
                        b'{"value":NaN}', b'{"value":Infinity}'):
                with self.subTest(raw=raw):
                    path.write_bytes(raw)
                    with self.assertRaises(ValueError):
                        load_json(path)

    def test_utf8_only_and_object_required(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "contract.json"
            for raw in ('{}'.encode("utf-16"), b'\xff', b'[]', b'null'):
                with self.subTest(raw=raw):
                    path.write_bytes(raw)
                    with self.assertRaises(ValueError):
                        load_json(path)
            path.write_bytes(b'{"valid":true}')
            self.assertEqual(load_json(path), {"valid": True})

    def test_symlink_leaf_and_directory(self):
        with tempfile.TemporaryDirectory() as root:
            directory = Path(root)
            path = directory / "contract.json"
            path.write_text("{}", encoding="utf-8")
            alias = directory / "alias.json"
            alias.symlink_to(path)
            with self.assertRaises(OSError):
                load_json(alias)
            nested = directory / "real"
            nested.mkdir()
            (nested / "contract.json").write_text("{}", encoding="utf-8")
            alias_dir = directory / "alias"
            alias_dir.symlink_to(nested, target_is_directory=True)
            with self.assertRaises(OSError):
                load_json(alias_dir / "contract.json")

    def test_special_file_and_size_limit(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "contract.json"
            os.mkfifo(path)
            with self.assertRaises(ValueError):
                load_json(path)
            path.unlink()
            path.write_bytes(b" " * 262145)
            with self.assertRaises(ValueError):
                load_json(path)
            path.write_bytes(b"")
            with self.assertRaises(ValueError):
                load_json(path)

    def test_dotdot_path_rejected(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "contract.json"
            path.write_text("{}", encoding="utf-8")
            (Path(root) / "nested").mkdir()
            with self.assertRaises(ValueError):
                load_json(Path(root) / "nested" / ".." / path.name)

    def bootstrap(self, **overrides):
        args = {**self.kwargs,
                "current_source_reader": lambda: copy.deepcopy(self.contract["source"]),
                "profile_bundle_digest": "a" * 64}
        args.update(overrides)
        return prepare_contract_bootstrap(ROOT, **args)

    def test_bootstrap_pinned_candidate_and_resume(self):
        binding = self.bootstrap()
        metadata = binding.checkpoint_metadata()
        self.assertIs(metadata["activation"], False)
        self.assertIs(metadata["authority_granted"], False)
        self.assertEqual(self.bootstrap(checkpoint_metadata=metadata), binding)

    def test_bootstrap_rejects_source_drift(self):
        sources = iter([copy.deepcopy(self.contract["source"]), {}])
        with self.assertRaises(ValueError):
            self.bootstrap(current_source_reader=lambda: next(sources))

    def test_bootstrap_rejects_missing_trusted_inputs(self):
        for overrides in ({"current_source_reader": None},
                          {"profile_bundle_digest": None},
                          {"expected_digest": "0" * 64}):
            with self.subTest(overrides=overrides), self.assertRaises(ValueError):
                self.bootstrap(**overrides)

    def test_bootstrap_rejects_checkpoint_authority_or_drift(self):
        original = self.bootstrap().checkpoint_metadata()
        for key, value in (("authority_granted", True), ("activation", True),
                           ("contract_digest", "0" * 64),
                           ("profile_bundle_digest", "b" * 64),
                           ("source_sha", "0" * 40)):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.bootstrap(checkpoint_metadata={**original, key: value})
        with self.assertRaises(ValueError):
            self.bootstrap(checkpoint_metadata={})

    def test_bootstrap_rejects_profile_change_on_resume(self):
        with self.assertRaises(ValueError):
            self.bootstrap(profile_bundle_digest="b" * 64,
                           checkpoint_metadata=self.bootstrap().checkpoint_metadata())



if __name__ == "__main__":
    unittest.main()
