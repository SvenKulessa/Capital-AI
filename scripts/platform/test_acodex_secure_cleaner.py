import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import acodex_secure_cleaner as c

class CleanerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
    def put(self,n,b=b'abc'):
        p=self.root/n;p.write_bytes(b);return p
    def scan(self,**kw):
        return c.inventory(str(self.root),allowed=(str(self.root),),**kw)
    def test_t01_read_only(self):
        p=self.put('a.pdf'); before=p.stat();self.scan();self.assertEqual(p.read_bytes(),b'abc');self.assertEqual(before.st_mtime_ns,p.stat().st_mtime_ns)
    def test_t02_duplicates(self):
        self.put('a.pdf');self.put('b.pdf');self.assertEqual(self.scan()['duplicate_candidates'],1)
    def test_t03_distinct(self):
        self.put('a.pdf');self.put('a.txt',b'xyz');self.assertEqual(self.scan()['duplicate_groups'],0)
    def test_t04_traversal(self):
        with self.assertRaisesRegex(ValueError,'SCOPE_DENIED'): c.inventory(str(self.root)+'/../',allowed=(str(self.root),))
    def test_t05_symlink(self):
        p=self.put('a.pdf');(self.root/'b.pdf').symlink_to(p);self.assertEqual(self.scan()['counts']['unsafe'],1)
    def test_t06_hardlink(self):
        p=self.put('a.pdf');os.link(p,self.root/'b.pdf');self.assertEqual(self.scan()['counts']['unsafe'],2)
    def test_t07_lock(self):
        self.put('live.lock');self.assertEqual(self.scan()['counts']['protected'],1)
    def test_t08_credentials(self):
        self.put('credentials.json');self.assertEqual(self.scan()['counts']['hashed'],0)
    def test_t09_worker(self):
        self.put('langgraph-worker.zip');self.assertEqual(self.scan()['counts']['protected'],1)
    def test_t10_swap(self):
        p=self.put('a.pdf'); original=os.open
        def swap(path,flags,*a,**kw):
            if path=='a.pdf':
                replacement=self.put('replacement',b'xyz');replacement.replace(p)
            return original(path,flags,*a,**kw)
        with patch.object(c.os,'open',side_effect=swap): self.assertEqual(self.scan()['status'],'INCOMPLETE')
    def test_t11_bounds(self):
        self.put('a.pdf');self.put('b.pdf');self.assertEqual(self.scan(max_entries=1)['status'],'INCOMPLETE');self.assertEqual(self.scan(max_file=2)['counts']['oversized'],2)
    def test_t12_plan(self):
        self.put('a.pdf');self.put('b.pdf');plan=self.scan()['quarantine_plan'];self.assertEqual(plan['candidate_count'],1);self.assertFalse(plan['authority_granted']);self.assertTrue(plan['restore_required'])
    def test_t13_redaction(self):
        self.put('private-name.pdf');out=json.dumps(self.scan());self.assertNotIn('private-name',out);self.assertNotIn(str(self.root),out)
    def test_t14_no_mutations(self):
        self.put('a.pdf');self.put('b.pdf');r=self.scan();self.assertEqual(r['files_deleted']+r['files_moved'],0);self.assertEqual(len(list(self.root.iterdir())),2)
    def test_t15_idempotent(self):
        self.put('a.pdf');self.assertEqual(self.scan(now=100),self.scan(now=100))
    def test_t16_writable_root_denied(self):
        self.root.chmod(0o777)
        with self.assertRaisesRegex(ValueError, 'UNSAFE_ROOT'):
            self.scan()

    def test_t17_executable_artifact_excluded(self):
        p = self.put('report.pdf')
        p.chmod(0o700)
        self.put('other.pdf')
        result = self.scan()
        self.assertEqual(result['counts']['unsafe'], 1)
        self.assertEqual(result['duplicate_candidates'], 0)

    def test_t18_special_mode_excluded(self):
        p = self.put('report.pdf')
        p.chmod(0o2600)
        self.assertEqual(self.scan()['counts']['unsafe'], 1)

    def test_t19_group_writable_artifact_excluded(self):
        p = self.put('report.pdf')
        p.chmod(0o660)
        self.assertEqual(self.scan()['counts']['unsafe'], 1)

    def test_root_symlink(self):
        (self.root/'alias').symlink_to(self.root,target_is_directory=True)
        with self.assertRaises(OSError): c.inventory(str(self.root/'alias'),allowed=(str(self.root/'alias'),))
    def test_unknown_and_subtree(self):
        self.put('a.exe');(self.root/'nested').mkdir();(self.root/'nested'/'a.pdf').write_bytes(b'abc');r=self.scan();self.assertEqual(r['counts']['unknown'],1);self.assertEqual(r['counts']['hashed'],0)


class DevGuardTests(unittest.TestCase):
    def test_pinned_sources(self):
        import acodex_devguard as d
        self.assertEqual(set(d.read_sources(str(Path(__file__).resolve().parent))), set(d.PINS))

    def test_changed_source_denied(self):
        import acodex_devguard as d
        with tempfile.TemporaryDirectory() as tmp:
            for filename, _ in d.PINS.values():
                (Path(tmp) / filename).write_bytes(b"modified")
            with self.assertRaisesRegex(ValueError, "SOURCE_DIGEST"):
                d.read_sources(tmp)

    def test_symlink_source_denied(self):
        import acodex_devguard as d
        with tempfile.TemporaryDirectory() as tmp:
            first = next(iter(d.PINS.values()))[0]
            (Path(tmp) / first).symlink_to(Path(__file__).resolve())
            with self.assertRaises(OSError):
                d.read_sources(tmp)

    def test_security_output_allowlist(self):
        import acodex_devguard as d
        from types import SimpleNamespace
        def fake():
            print("PACKAGES_SCANNED=12")
            print("SECRET=private")
            return 0
        out = d.security_scan(SimpleNamespace(main=fake))
        self.assertEqual(out["counts"], {"PACKAGES_SCANNED": 12})
        self.assertNotIn("private", json.dumps(out))



class DevGuardV2Tests(unittest.TestCase):
    def test_bundle_matches_originals(self):
        import hashlib
        import acodex_devguard_v2 as d
        names = {"acodex_architecture_policy": "acodex_architecture_policy.py",
                 "acodex_secure_cleaner": "acodex_secure_cleaner.py",
                 "acodex_session_security": "acodex-session-security.py"}
        for name, (pin, source) in d.BUNDLE.items():
            raw = (Path(__file__).parent / names[name]).read_bytes()
            self.assertEqual(raw, source.encode("utf-8"))
            self.assertEqual(hashlib.sha256(raw).hexdigest(), pin)

    def test_bundle_tamper(self):
        import acodex_devguard_v2 as d
        with patch.dict(d.BUNDLE, {"acodex_secure_cleaner": ("0"*64, "pass")}):
            with self.assertRaisesRegex(ValueError, "BUNDLE_DIGEST"):
                d.load_bundle()

    def test_phase_success(self):
        import time
        import acodex_devguard_v2 as d
        result = d.phase("TEST", lambda: {"status": "VERIFIED"}, time.monotonic()+3)
        self.assertEqual(result["status"], "VERIFIED")

    def test_phase_timeout(self):
        import time
        import acodex_devguard_v2 as d
        start = time.monotonic()
        result = d.phase("TEST", lambda: time.sleep(5), start+0.15)
        self.assertEqual(result["status"], "TIMEOUT")
        self.assertLess(time.monotonic()-start, 2)

    def test_phase_exception_redacted(self):
        import time
        import acodex_devguard_v2 as d
        def fail():
            raise ValueError("PRIVATE")
        result = d.phase("TEST", fail, time.monotonic()+3)
        self.assertEqual(result["status"], "BLOCKED")
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_cache_reuses_native_comparison(self):
        import acodex_devguard_v2 as d
        from types import SimpleNamespace
        inventory = [{"name":"x","version":"1","origin":"x"}]
        def assess(rows, fixes, compare):
            self.assertTrue(compare("1","2"))
            self.assertTrue(compare("1","2"))
            return [], 0
        older = unittest.mock.Mock(return_value=True)
        s = SimpleNamespace(release_branch=lambda:"v3.24",
                            run=lambda *a:SimpleNamespace(returncode=0, stdout=json.dumps(inventory)),
                            read_secdb=lambda *a:[], index_fixes=lambda *a:{},
                            assess=assess, older=older)
        result = d.security_job(s)
        self.assertEqual(result["unique_comparisons"], 1)
        self.assertEqual(result["cache_hits"], 1)
        older.assert_called_once_with("1","2")



class DevGuardV3Tests(unittest.TestCase):
    def test_audit_timeout_is_explicit(self):
        import subprocess
        import acodex_devguard_v3 as d
        from types import SimpleNamespace
        def fail(*args):
            raise subprocess.TimeoutExpired("private", 45)
        result = d.audit_job(SimpleNamespace(run=fail))
        self.assertEqual(result, {"status": "TIMEOUT", "reason": "APK_AUDIT_TIMEOUT"})

    def test_audit_output_is_not_classified(self):
        import acodex_devguard_v3 as d
        from types import SimpleNamespace
        result = d.audit_job(SimpleNamespace(run=lambda *a:
            SimpleNamespace(returncode=1, stdout="PRIVATE\n")))
        self.assertEqual(result["status"], "REVIEW_REQUIRED")
        self.assertEqual(result["apk_audit_exit"], 1)
        self.assertEqual(result["apk_audit_output_lines"], 1)
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_cve_lane_continues_after_audit_timeout(self):
        import time
        import acodex_devguard_v3 as d
        with patch.object(d, "phase", side_effect=[
            {"status": "TIMEOUT"}, {"status": "LIMITED_SCAN_COMPLETE"}]) as p:
            out = d.run_security_phases(None, time.monotonic()+300)
        self.assertEqual(out["apk_audit"]["status"], "TIMEOUT")
        self.assertEqual(out["security"]["status"], "LIMITED_SCAN_COMPLETE")
        self.assertEqual([x.args[0] for x in p.call_args_list], ["APK_AUDIT", "SECURITY_SCAN"])

    def test_cve_job_does_not_run_full_audit(self):
        import acodex_devguard_v3 as d
        from types import SimpleNamespace
        query = unittest.mock.Mock(return_value=SimpleNamespace(
            returncode=0, stdout=json.dumps([{"name":"x","version":"1","origin":"x"}])))
        security = SimpleNamespace(release_branch=lambda:"v3.24", run=query,
            read_secdb=lambda *a:[], index_fixes=lambda *a:{},
            assess=lambda *a:([("x","1","CVE-2026-1234","2")],0), older=lambda *a:True)
        result = d.security_job(security)
        self.assertEqual(result["status"], "REVIEW_REQUIRED")
        self.assertEqual(result["cve_candidates"], 1)
        self.assertEqual(query.call_count, 1)
        self.assertEqual(query.call_args.args[0][1], "query")
        self.assertNotIn("apk_audit_exit", result)

    def test_subprocess_timeout_redacted(self):
        import subprocess
        import time
        import acodex_devguard_v3 as d
        def fail():
            raise subprocess.TimeoutExpired("PRIVATE", 1)
        result = d.phase("TEST", fail, time.monotonic()+3)
        self.assertEqual(result["status"], "TIMEOUT")
        self.assertEqual(result["reason"], "SUBPROCESS_TIMEOUT")
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_v3_bundle_unchanged(self):
        import acodex_devguard_v2 as v2
        import acodex_devguard_v3 as v3
        self.assertEqual(v2.BUNDLE, v3.BUNDLE)


if __name__=='__main__':unittest.main()
