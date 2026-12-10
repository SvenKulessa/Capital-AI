import base64
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import acode_script_runner as r
import acode_script_controller as c

@unittest.skipUnless(shutil.which("openssl")=="/usr/bin/openssl","system OpenSSL unavailable")
class ControllerRoundtripTests(unittest.TestCase):
    def setUp(self):
        # Use a process-owned private fixture below the existing home, not shared /tmp.
        self.tmp=tempfile.TemporaryDirectory(prefix="cai-controller-test-",dir=Path.home())
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.controller=self.root/"controller"; self.controller.mkdir(mode=0o700)
        self.device=self.root/"device"; self.device.mkdir(mode=0o700)
        r.secure_root(self.controller)
        r.secure_root(self.device)
        self.base="a"*40; self.did="device_1234567890"
        self.owner_pub=self.keypair(self.controller,"controller-signing")
        self.device_pub=self.keypair(self.device,"device-signing")
        (self.controller/"device-public.der").write_bytes(self.device_pub)
        (self.controller/"device-public.der").chmod(0o600)
        r.write_new(self.controller/"device-policy.json",{"device_id":self.did,"base_sha":self.base,"device_public_key_sha256":r.digest(self.device_pub)})
        self.policy={"device_id":self.did,"base_sha":self.base,"public_key_sha256":r.digest(self.owner_pub),"operations":["RELEASE_GUARD"]}
    def keypair(self,root,name):
        key=root/(name+".pem");pub=root/(name+"-public.der")
        subprocess.run(["/usr/bin/openssl","genpkey","-algorithm","ED25519","-out",str(key)],check=True,capture_output=True)
        key.chmod(0o600)
        subprocess.run(["/usr/bin/openssl","pkey","-in",str(key),"-pubout","-outform","DER","-out",str(pub)],check=True,capture_output=True)
        pub.chmod(0o600)
        return pub.read_bytes()
    def test_full_signed_synthetic_roundtrip(self):
        envelope=c.issue(self.controller,self.base,"RELEASE_GUARD",now=100)
        j=r.admit(envelope,self.policy,self.owner_pub,self.device,now=101)
        calls=[]
        receipt=r.execute_once(self.device,j,operation=lambda op:(calls.append(op) or ("VERIFIED",0)))
        signed=r.sign_receipt(receipt,j,self.device/"device-signing.pem",self.device,now=102)
        result=c.accept(self.controller,self.base,j["job_id"],signed,now=103)
        self.assertEqual(result["result"]["source_authentication"],"DEVICE_KEY_SIGNATURE_VERIFIED")
        self.assertFalse(result["score_promotion_allowed"])
        self.assertEqual(calls,["RELEASE_GUARD"])
        with self.assertRaises(ValueError): r.execute_once(self.device,j,operation=lambda _:self.fail("replay"))
        with self.assertRaises(ValueError): c.accept(self.controller,self.base,j["job_id"],signed,now=104)
    def test_signed_langgraph_roundtrip(self):
        self.policy["operations"].append(r.LANGGRAPH_READONLY)
        env = c.issue(self.controller, self.base, r.LANGGRAPH_READONLY, now=100)
        job = r.admit(env, self.policy, self.owner_pub, self.device, now=101)
        receipt = r.execute_once(self.device, job, operation=lambda _: ("VERIFIED", 0))
        signed = r.sign_receipt(receipt, job, self.device/"device-signing.pem", self.device, now=102)
        result = c.accept(self.controller, self.base, job["job_id"], signed, now=103)
        self.assertEqual(result["result"]["receipt"]["operation"], r.LANGGRAPH_READONLY)
        self.assertEqual(result["runtime_attestation"], "NOT_PROVEN")
        with self.assertRaises(ValueError):
            c.accept(self.controller, self.base, job["job_id"], signed, now=104)

    def test_invalid_job_and_return(self):
        with self.assertRaises(ValueError): c.issue(self.controller,"b"*40,"RELEASE_GUARD",now=100)
        with self.assertRaises(ValueError): c.issue(self.controller,self.base,"SHELL",now=100)
        env=c.issue(self.controller,self.base,"RELEASE_GUARD",now=100)
        j=r.admit(env,self.policy,self.owner_pub,self.device,now=101)
        with self.assertRaises(ValueError): r.admit(env,self.policy,self.owner_pub,self.device,now=400)
        receipt=r.execute_once(self.device,j,operation=lambda _:("VERIFIED",0))
        signed=r.sign_receipt(receipt,j,self.device/"device-signing.pem",self.device,now=102)
        bad={**signed,"signature":base64.b64encode(b"x"*64).decode("ascii")}
        with self.assertRaises(ValueError): c.accept(self.controller,self.base,j["job_id"],bad,now=103)
        self.assertFalse((self.controller/("accepted-"+j["job_id"]+".json")).exists())
        with self.assertRaises(ValueError): c.accept(self.controller,self.base,"../not-a-job",signed,now=103)
        self.assertEqual(c.accept(self.controller,self.base,j["job_id"],signed,now=103)["runtime_attestation"],"NOT_PROVEN")

class PrivateRootTests(unittest.TestCase):
    def test_private_leaf_with_trusted_ancestors(self):
        with tempfile.TemporaryDirectory(dir=Path.home()) as tmp:
            root=Path(tmp)
            root.chmod(0o700)
            r.secure_root(root)
            root.chmod(0o755)
            with self.assertRaises(ValueError):
                r.secure_root(root)

if __name__=="__main__": unittest.main()
