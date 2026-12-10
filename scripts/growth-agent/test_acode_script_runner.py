import base64
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import acode_script_runner as r

class SignedRunnerTests(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.root=Path(self.t.name)
        self.key=b"x"*44
        self.policy={"device_id":"device_1234567890","base_sha":"a"*40,"public_key_sha256":r.digest(self.key),"operations":["RELEASE_GUARD","RELEASE_CHECK"]}
        self.job={"schema":r.SCHEMA,"job_id":"job_123456789012","repository":r.REPO,"device_id":self.policy["device_id"],"base_sha":self.policy["base_sha"],"operation":"RELEASE_GUARD","issued_at":100,"expires_at":200}
        self.sig=base64.b64encode(b"s"*64).decode()
    def admit(self,job=None,verify=True):
        return r.admit({"job":job or self.job,"signature":self.sig},self.policy,self.key,self.root,now=150,verifier=lambda *args:verify)
    def test_scope_and_signature(self):
        self.assertEqual(self.admit(),self.job)
        for changes in ({"base_sha":"b"*40},{"device_id":"wrong"},{"operation":"SHELL"},{"expires_at":149},{"issued_at":151},{"expires_at":401},{"command":"echo test"}):
            with self.assertRaises(ValueError): self.admit({**self.job,**changes})
        with self.assertRaises(ValueError): self.admit(verify=False)
    def test_replay_and_safe_next(self):
        calls=[]
        result=r.execute_once(self.root,self.admit(),operation=lambda op:(calls.append(op) or ("VERIFIED",0)))
        self.assertEqual(result["status"],"VERIFIED")
        with self.assertRaisesRegex(ValueError,"JOB_ALREADY_CLAIMED"): r.execute_once(self.root,self.job,operation=lambda op:calls.append(op))
        self.assertEqual(calls,["RELEASE_GUARD"])
        self.assertFalse(r.next_candidate(result)["execution_allowed"])
        self.assertFalse(r.next_candidate(result)["score_promotion_allowed"])
    def test_crash_claim_and_failure(self):
        r.write_new(self.root/(self.job["job_id"]+".claim"),{"job_digest":"x"})
        with self.assertRaises(ValueError): r.execute_once(self.root,self.job,operation=lambda _:self.fail("replay"))
        j={**self.job,"job_id":"job_999999999999"}
        def fail(_): raise OSError("private raw error")
        self.assertEqual(r.execute_once(self.root,j,operation=fail)["exit_code"],3)
    def test_duplicate_and_key_pin(self):
        with self.assertRaises(ValueError): r.decode(b'{"a":1,"a":2}')
        self.policy["public_key_sha256"]="b"*64
        with self.assertRaises(ValueError): self.admit()
    def test_wrong_script_pin(self):
        with self.assertRaises(ValueError): r.extract_payload(b"PAYLOAD='print(1)'")
    @unittest.skipUnless(shutil.which("openssl")=="/usr/bin/openssl","system OpenSSL unavailable")
    def test_real_ed25519(self):
        key=self.root/"test-key.pem";pub=self.root/"test-public.der";msg=self.root/"message";sig=self.root/"signature"
        def cmd(*args): subprocess.run(["/usr/bin/openssl",*map(str,args)],check=True,capture_output=True)
        cmd("genpkey","-algorithm","ED25519","-out",key)
        cmd("pkey","-in",key,"-pubout","-outform","DER","-out",pub)
        msg.write_bytes(r.canonical(self.job))
        cmd("pkeyutl","-sign","-inkey",key,"-rawin","-in",msg,"-out",sig)
        k=pub.read_bytes();s=sig.read_bytes()
        self.assertTrue(r.verify_ed25519(k,msg.read_bytes(),s,self.root))
        self.assertFalse(r.verify_ed25519(k,msg.read_bytes()+b"x",s,self.root))

    def test_worker_projection(self):
        from acode_failure_event import script_receipt_task
        result=r.execute_once(self.root,self.admit(),operation=lambda _:("VERIFIED",0))
        task=script_receipt_task(result)
        self.assertEqual(task["schema"],"CAPITAL_AI_OFFLINE_RESEARCH@1")
        self.assertIn("unauthenticated",task["query"])
        self.assertEqual(task,script_receipt_task(result))
        for change in ({"source_authentication":"VERIFIED"},{"permission_expansion":True},{"raw_output":"private"},{"exit_code":True}):
            with self.assertRaises(ValueError): script_receipt_task({**result,**change})
    def test_invalid_direct_claim_id(self):
        with self.assertRaises(ValueError):
            r.execute_once(self.root,{**self.job,"job_id":"../unsafe"},operation=lambda _:self.fail("unsafe"))

    @unittest.skipUnless(shutil.which("openssl")=="/usr/bin/openssl","system OpenSSL unavailable")
    def test_signed_return_binding(self):
        key=self.root/"device-signing.pem"; pub=self.root/"device-public.der"
        subprocess.run(["/usr/bin/openssl","genpkey","-algorithm","ED25519","-out",str(key)],check=True,capture_output=True)
        key.chmod(0o600)
        subprocess.run(["/usr/bin/openssl","pkey","-in",str(key),"-pubout","-outform","DER","-out",str(pub)],check=True,capture_output=True)
        j=self.admit(); receipt=r.execute_once(self.root,j,operation=lambda _:("VERIFIED",0))
        signed=r.sign_receipt(receipt,j,key,self.root,now=150)
        p=pub.read_bytes()
        result=r.verify_receipt(signed,j,p,r.digest(p),self.root,now=151)
        self.assertEqual(result["source_authentication"],"DEVICE_KEY_SIGNATURE_VERIFIED")
        self.assertFalse(result["score_promotion_allowed"])
        for other in ({**j,"job_id":"job_888888888888"},{**j,"base_sha":"b"*40}):
            with self.assertRaises(ValueError): r.verify_receipt(signed,other,p,r.digest(p),self.root,now=151)
        with self.assertRaises(ValueError): r.verify_receipt(signed,j,p,"0"*64,self.root,now=151)
        with self.assertRaises(ValueError): r.verify_receipt(signed,j,p,r.digest(p),self.root,now=500)
        tampered={**signed,"body":{**signed["body"],"receipt":{**receipt,"status":"BLOCKED","exit_code":3}}}
        with self.assertRaises(ValueError): r.verify_receipt(tampered,j,p,r.digest(p),self.root,now=151)

    def test_healthz_correlation(self):
        j=self.admit()
        receipt=r.execute_once(self.root,j,operation=lambda _:("VERIFIED",0))
        d={"receipt":receipt,"source_authentication":"DEVICE_KEY_SIGNATURE_VERIFIED","score_promotion_allowed":False}
        rid="00000000-0000-4000-8000-000000000001"
        h={"schema":"CAPITAL_AI_FEDERATED_HEALTHZ@1","requestId":rid,"expectedMainSha":j["base_sha"],"readOnly":True,"permissionExpansion":False,"signedRuntimeIdentity":"NOT_PROVEN","status":"HTTP_SHA_CLAIM_MATCH_ONLY","runtimeSha":j["base_sha"],"httpStatus":200,"reason":"HTTP_OK"}
        x=r.correlate_healthz(d,h,expected_job=j,expected_request_id=rid)
        self.assertEqual(x["health_observation"],"HTTP_SHA_CLAIM_MATCH_ONLY")
        self.assertEqual(x["runtime_attestation"],"NOT_PROVEN")
        self.assertFalse(x["score_promotion_allowed"])
        self.assertEqual(r.correlate_healthz(d,{**h,"runtimeSha":"b"*40},expected_job=j,expected_request_id=rid)["health_observation"],"NOT_PROVEN")
        with self.assertRaises(ValueError): r.correlate_healthz(d,{**h,"requestId":"wrong"},expected_job=j,expected_request_id=rid)
        with self.assertRaises(ValueError): r.correlate_healthz({**d,"source_authentication":"NOT_PROVEN"},h,expected_job=j,expected_request_id=rid)
    def test_controller_replay_claim(self):
        from unittest.mock import patch
        j=self.admit(); receipt=r.execute_once(self.root,j,operation=lambda _:("VERIFIED",0))
        envelope={"body":receipt,"signature":"synthetic"}
        result={"receipt":receipt,"source_authentication":"DEVICE_KEY_SIGNATURE_VERIFIED","score_promotion_allowed":False}
        # Isolated test of claim mechanics; real verification tested separately.
        with patch.object(r,"secure_root"), patch.object(r,"verify_receipt",return_value=result):
            self.assertEqual(r.consume_verified_receipt(envelope,j,b"key","pin",self.root),result)
            with self.assertRaisesRegex(ValueError,"RETURN_ALREADY_CONSUMED"): r.consume_verified_receipt(envelope,j,b"key","pin",self.root)

    def test_langgraph_admission_opt_in_and_no_arguments(self):
        job = {**self.job, "operation": r.LANGGRAPH_READONLY}
        with self.assertRaises(ValueError):
            self.admit(job)
        self.policy["operations"].append(r.LANGGRAPH_READONLY)
        self.assertEqual(self.admit(job), job)
        for extra in ({"pr": 1163}, {"command": "echo"}, {"path": "/tmp/x"},
                      {"base_sha": "b"*40}, {"expires_at": 149}):
            with self.assertRaises(ValueError):
                self.admit({**job, **extra})
        with self.assertRaises(ValueError):
            r.run_operation(r.LANGGRAPH_READONLY)

    def test_langgraph_fixed_owner_worker_route(self):
        from unittest.mock import patch
        job = {**self.job, "operation": r.LANGGRAPH_READONLY}
        target = {"base_sha": job["base_sha"], "pr": 1108}
        value = {"workerId": "OWNER_ENGINEERING", "mode": "READ_ONLY", "pr": 1108,
                 "cycleStatus": "READ_ONLY_COMPLETE", "providerMutation": False}
        with patch.object(r, "secure_root"), patch.object(r, "read_file", return_value=r.canonical(target)), \
             patch.object(r.sys, "prefix", "existing-venv"), patch.object(r.time, "time", return_value=150), \
             patch.object(r.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, r.canonical(value), b"")) as call:
            self.assertEqual(r.execute_once(self.root, job)["status"], "VERIFIED")
            argv = call.call_args.args[0]
            self.assertEqual(argv[-4:], ["--expected-head", job["base_sha"], "--run-readonly", "1108"])
            self.assertNotIn("--merge", argv)
            self.assertNotIn("GITHUB_TOKEN", call.call_args.kwargs["env"])
            with self.assertRaisesRegex(ValueError, "JOB_ALREADY_CLAIMED"):
                r.execute_once(self.root, job)
            self.assertEqual(call.call_count, 1)

    def test_langgraph_invalid_target_and_result_fail_closed(self):
        from unittest.mock import patch
        job = {**self.job, "operation": r.LANGGRAPH_READONLY}
        with patch.object(r, "secure_root"), patch.object(r.sys, "prefix", "existing-venv"), \
             patch.object(r.time, "time", return_value=150), patch.object(r.subprocess, "run") as call:
            for target in ({"base_sha": "b"*40, "pr": 1108},
                           {"base_sha": job["base_sha"], "pr": True},
                           {"base_sha": job["base_sha"], "pr": 1108, "command": "x"}):
                with patch.object(r, "read_file", return_value=r.canonical(target)), self.assertRaises(ValueError):
                    r.run_langgraph_readonly(self.root, job)
            call.assert_not_called()
            with patch.object(r, "read_file", return_value=r.canonical({"base_sha": job["base_sha"], "pr": 1108})):
                call.return_value = subprocess.CompletedProcess([], 0, b'{"providerMutation":true}', b"")
                self.assertEqual(r.execute_once(self.root, job)["status"], "BLOCKED")


if __name__=="__main__": unittest.main()
