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



class DevGuardV4Tests(unittest.TestCase):
    def index(self):
        return {"source":{"CVE-2026-1234":{"2-r1":{"main"}},
                          "CVE-2026-2345":{"0":{"main"}},
                          "CVE-2026-3456":{"0":{"main"},"2-r1":{"community"}},
                          "CVE-2026-4567":{"1-r0":{"main"},"3-r0":{"community"}}}}

    def test_group_subpackages_and_duplicate_inventory(self):
        import acodex_devguard_v4 as d
        rows = [("a","1-r0","source"),("a","1-r0","source"),("b","1-r0","source")]
        order = {"1-r0":0,"2-r1":1,"3-r0":2}
        counts, groups = d.triage_rows(rows,self.index(),lambda a,b:order[a]<order[b])
        self.assertEqual(counts["candidate_binary_rows"],2)
        self.assertEqual(counts["candidate_origin_version_cve_groups"],1)
        self.assertEqual(counts["unique_candidate_cves"],1)
        self.assertEqual(counts["subpackage_duplicate_rows"],1)
        self.assertEqual(counts["duplicate_inventory_rows"],1)
        self.assertEqual(counts["zero_only_exclusions"],2)
        self.assertEqual(counts["conflicting_zero_rows"],2)
        self.assertEqual(counts["mixed_threshold_rows"],2)
        self.assertEqual(len(groups),3)

    def test_distinct_origins_same_cve(self):
        import acodex_devguard_v4 as d
        index = {"a":{"CVE-2026-1234":{"2":{"main"}}},
                 "b":{"CVE-2026-1234":{"2":{"community"}}}}
        counts,_ = d.triage_rows([("a","1","a"),("b","1","b")],index,lambda a,b:int(a)<int(b))
        self.assertEqual(counts["unique_candidate_cves"],1)
        self.assertEqual(counts["candidate_origin_version_cve_groups"],2)

    def test_native_semantics_and_zero_not_compared(self):
        import acodex_devguard_v4 as d
        from unittest.mock import Mock
        cmp = Mock(return_value=False)
        counts,groups = d.triage_rows([("a","1-r10","source")],
            {"source":{"CVE-2026-1234":{"1-r2":{"main"}},"CVE-2026-2345":{"0":{"main"}}}},cmp)
        cmp.assert_called_once_with("1-r10","1-r2")
        self.assertEqual(counts["candidate_binary_rows"],0)
        self.assertEqual(groups,[])

    def test_cache_index_requires_name_and_origin_and_all_thresholds(self):
        import acodex_devguard_v4 as d
        counts,groups = d.triage_rows([("a","1","a")],
            {"a":{"CVE-2026-1234":{"2":{"main"},"3":{"community"}}}},lambda a,b:int(a)<int(b))
        index={("a","a"):{"2","3"},("a","wrong"):{"99"}}
        out=d.annotate_cache(groups,index,"LOCAL_INDEX_ONLY",lambda a,b:int(a)<int(b))
        self.assertEqual(out,{"CACHE_MEETS_ALL_RECORDED_FIXES":1})
        self.assertEqual(groups[0]["local_index"][0]["matching_versions"],["3"])
        self.assertEqual(groups[0]["installability"],"NOT_PROVEN")

    def test_cache_failure_is_not_safe(self):
        import acodex_devguard_v4 as d
        _,groups = d.triage_rows([("a","1","a")],
            {"a":{"CVE-2026-1234":{"2":{"main"}}}},lambda a,b:int(a)<int(b))
        self.assertEqual(d.annotate_cache(groups,{},"NOT_PROVEN_QUERY",lambda a,b:False),{"NOT_PROVEN":1})

    def test_severity_unknown_and_dedup(self):
        import acodex_devguard_v4 as d
        entry={"cve":{"id":"CVE-2026-1234","metrics":{"cvssMetricV31":[
            {"source":"nvd@nist.gov","type":"Primary","cvssData":{"version":"3.1","baseScore":9.8}}]}}}
        scores=d.nvd_scores([entry])
        self.assertEqual(scores["CVE-2026-1234"]["severity"],"CRITICAL")
        self.assertEqual(d.nvd_scores([entry,entry]),{})
        groups=[{"cve":"CVE-2026-1234","classification":"BELOW_ALL_RECORDED_FIXES"},
                {"cve":"CVE-2026-1234","classification":"BELOW_ALL_RECORDED_FIXES"},
                {"cve":"CVE-2026-2345","classification":"BELOW_ALL_RECORDED_FIXES"}]
        self.assertEqual(d.annotate_severity(groups,scores),{"CRITICAL":1,"UNKNOWN":1})

    def test_private_report_create_only_and_no_symlink(self):
        import acodex_devguard_v4 as d
        with tempfile.TemporaryDirectory(dir=Path.home()) as tmp:
            with patch.object(d,"PRIVATE",tmp):
                one=d.save_report({"findings":[{"cve":"CVE-2026-1234"}]})
                two=d.save_report({"findings":[]})
                self.assertEqual(one["status"],"CREATED_READBACK")
                self.assertNotEqual(one["name"],two["name"])
                self.assertEqual((Path(tmp)/one["name"]).stat().st_mode & 0o777,0o600)
                self.assertEqual(len(list(Path(tmp).iterdir())),2)
            with tempfile.TemporaryDirectory(dir=Path.home()) as other:
                alias=Path(other)/"alias"
                alias.symlink_to(tmp,target_is_directory=True)
                with patch.object(d,"PRIVATE",str(alias)):
                    self.assertEqual(d.save_report({})["status"],"BLOCKED_PRIVATE_REPORT")

    def test_nvd_input_pin_required(self):
        import acodex_devguard_v4 as d
        self.assertEqual(d.read_nvd(None),({},"NOT_PROVIDED"))
        self.assertEqual(d.read_nvd("invalid"),({},"NOT_PROVEN_PIN"))

    def test_input_rejects_option_and_control_characters(self):
        import acodex_devguard_v4 as d
        for invalid in ("-bad","x\nsecret","*"):
            with self.assertRaises(ValueError):
                d.rows_from([{"name":invalid,"version":"1","origin":"a"}])

    def test_bundle_unchanged(self):
        import acodex_devguard_v3 as v3
        import acodex_devguard_v4 as v4
        self.assertEqual(v3.BUNDLE,v4.BUNDLE)



    def test_existing_stage_collision_never_removed(self):
        import acodex_devguard_v4 as d
        from types import SimpleNamespace
        with tempfile.TemporaryDirectory(dir=Path.home()) as tmp:
            stage=Path(tmp)/(".devguard-cve-triage-v4-"+"a"*32+".json.tmp")
            stage.write_bytes(b"existing-private-file")
            with patch.object(d,"PRIVATE",tmp), patch.object(d.uuid,"uuid4",return_value=SimpleNamespace(hex="a"*32)):
                self.assertEqual(d.save_report({})["status"],"BLOCKED_PRIVATE_REPORT")
            self.assertEqual(stage.read_bytes(),b"existing-private-file")

    def test_writable_ancestor_denied(self):
        import acodex_devguard_v4 as d
        with tempfile.TemporaryDirectory(dir=Path.home()) as tmp:
            parent=Path(tmp)/"unsafe"
            parent.mkdir(mode=0o700)
            root=parent/"private"
            root.mkdir(mode=0o700)
            parent.chmod(0o777)
            with patch.object(d,"PRIVATE",str(root)):
                self.assertEqual(d.save_report({})["status"],"BLOCKED_PRIVATE_REPORT")
            parent.chmod(0o700)

    def test_cache_comparison_failure_preserves_candidate(self):
        import acodex_devguard_v4 as d
        _,groups=d.triage_rows([("a","1","a")],
            {"a":{"CVE-2026-1234":{"2":{"main"}}}},lambda a,b:int(a)<int(b))
        def fail(*args):
            raise ValueError("PRIVATE")
        self.assertEqual(d.annotate_cache(groups,{("a","a"):{"3"}},"LOCAL_INDEX_ONLY",fail),
                         {"NOT_PROVEN_COMPARISON":1})
        self.assertEqual(groups[0]["classification"],"BELOW_ALL_RECORDED_FIXES")

    def test_private_nvd_pin_and_malformed_source(self):
        import hashlib
        import acodex_devguard_v4 as d
        with tempfile.TemporaryDirectory(dir=Path.home()) as tmp:
            p=Path(tmp)/"nvd-cvss.json"
            raw=json.dumps({"vulnerabilities":[{"cve":{"id":"CVE-2026-1234","metrics":[]}}]}).encode()
            p.write_bytes(raw)
            p.chmod(0o600)
            with patch.object(d,"PRIVATE",tmp):
                self.assertEqual(d.read_nvd("0"*64),({},"NOT_PROVEN_PIN"))
                self.assertEqual(d.read_nvd(hashlib.sha256(raw).hexdigest()),({},"NOT_PROVEN_INPUT"))

    def test_cve_job_legacy_snapshot_summary_and_no_inventory_export(self):
        import acodex_devguard_v4 as d
        from types import SimpleNamespace
        modules=d.load_bundle()
        real=modules["acodex_session_security"]
        entries=[{"pkg":{"name":"origin","secfixes":{"2":["CVE-2026-1234"]}}}]
        inventory=[{"name":"a","version":"1","origin":"origin"},{"name":"b","version":"1","origin":"origin"}]
        security=SimpleNamespace(release_branch=lambda:"v3.24",read_secdb=lambda branch,repo:entries,
            index_fixes=real.index_fixes,assess=real.assess,older=lambda a,b:int(a)<int(b),
            run=lambda *a:SimpleNamespace(returncode=0,stdout=json.dumps(inventory)))
        with patch.object(d,"cache_index",return_value=({},"NOT_PROVEN_QUERY")):
            out=d.security_job(security)
        self.assertEqual(out["v3_candidate_rows_same_snapshot"],2)
        self.assertEqual(out["unique_candidate_cves"],1)
        self.assertEqual(out["candidate_origin_version_cve_groups"],1)
        self.assertEqual(out["severity_unique_candidate_cves"],{"UNKNOWN":1})
        self.assertNotIn("findings",out)
        self.assertNotIn('"origin"',json.dumps(out))


if __name__=='__main__':unittest.main()
