"""Owner-operated controller for the inactive signed Acode runner.
No transport, background polling, key generation, merge or remote shell.
"""
import argparse
import base64
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time

import acode_script_runner as r

DER_PREFIX = bytes.fromhex("302a300506032b6570032100")
ENV = {"PATH":"/usr/bin:/bin","HOME":"/nonexistent","LANG":"C","NO_COLOR":"1"}

def load_policy(root, expected_base):
    r.secure_root(root)
    p = r.decode(r.read_file(root/"device-policy.json"))
    r.require(r.shape(p,["device_id","base_sha","device_public_key_sha256"]), "CONTROLLER_POLICY")
    r.require(all(type(p[k]) is str for k in p), "CONTROLLER_POLICY_TYPE")
    r.require(r.ID.fullmatch(p["device_id"]) and r.SHA.fullmatch(expected_base) and p["base_sha"] == expected_base and r.HEX.fullmatch(p["device_public_key_sha256"]), "CONTROLLER_BINDING")
    pub = r.read_file(root/"device-public.der",limit=128)
    r.require(len(pub)==44 and pub.startswith(DER_PREFIX) and r.digest(pub)==p["device_public_key_sha256"], "DEVICE_KEY_PIN")
    return p,pub

def sign_job(root, job, device_pub):
    key=root/"controller-signing.pem"
    r.read_file(key,limit=1024)
    pub=r.read_file(root/"controller-signing-public.der",limit=128)
    r.require(len(pub)==44 and pub.startswith(DER_PREFIX) and pub!=device_pub,"KEY_ROLE_COLLISION")
    out=subprocess.run(["/usr/bin/openssl","pkey","-in",str(key),"-pubout","-outform","DER"],env=ENV,cwd="/",stdin=subprocess.DEVNULL,capture_output=True,timeout=5)
    r.require(out.returncode==0 and out.stdout==pub,"CONTROLLER_KEY_MISMATCH")
    with tempfile.TemporaryDirectory(prefix="job-",dir=root) as td:
        msg=Path(td)/"message"
        r.write_new(msg,job)
        out=subprocess.run(["/usr/bin/openssl","pkeyutl","-sign","-inkey",str(key),"-rawin","-in",str(msg)],env=ENV,cwd="/",stdin=subprocess.DEVNULL,capture_output=True,timeout=5)
    r.require(out.returncode==0 and len(out.stdout)==64 and r.verify_ed25519(pub,r.canonical(job),out.stdout,root),"JOB_SIGNATURE")
    return {"job":job,"signature":base64.b64encode(out.stdout).decode("ascii")}

def issue(root, expected_base, operation, *, now=None):
    p,device_pub=load_policy(root,expected_base)
    r.require(operation in r.OPS,"OPERATION_DENIED")
    now=int(time.time()) if now is None else now
    job={"schema":r.SCHEMA,"job_id":secrets.token_hex(16),"repository":r.REPO,"device_id":p["device_id"],"base_sha":expected_base,"operation":operation,"issued_at":now,"expires_at":now+300}
    envelope=sign_job(root,job,device_pub)
    # Persist original signed job before giving it to an authorized transport.
    r.write_new(root/("issued-"+job["job_id"]+".json"),envelope)
    return envelope

def accept(root, expected_base, job_id, envelope, *, now=None):
    p,pub=load_policy(root,expected_base)
    r.require(type(job_id) is str and r.ID.fullmatch(job_id),"JOB_ID")
    original=r.decode(r.read_file(root/("issued-"+job_id+".json")))
    r.require(r.shape(original,["job","signature"]),"ISSUED_ENVELOPE")
    job=original["job"]
    r.require(type(job) is dict and job.get("job_id")==job_id and job.get("device_id")==p["device_id"] and job.get("base_sha")==expected_base and job.get("repository")==r.REPO and job.get("operation") in r.OPS,"ISSUED_BINDING")
    # Reverify our saved original signature, even after the job's admission window.
    own=r.read_file(root/"controller-signing-public.der",limit=128)
    r.require(own!=pub,"KEY_ROLE_COLLISION")
    policy={"device_id":p["device_id"],"base_sha":expected_base,"public_key_sha256":r.digest(own),"operations":sorted(r.OPS)}
    r.admit(original,policy,own,root,now=job["issued_at"])
    result=r.consume_verified_receipt(envelope,job,pub,p["device_public_key_sha256"],root,now=now)
    r.write_new(root/("accepted-"+job_id+".json"),result)
    return {"result":result,"next":r.next_candidate(result["receipt"]),"transport":"OWNER_OPERATED","runtime_attestation":"NOT_PROVEN","score_promotion_allowed":False}

def prepare_chat_guard(root, authenticated_principal_id, request, *, current_main, now=None):
    """Inactive admission adapter. Caller must independently authenticate the
    principal and read Main. Never expose this as an unauthenticated tool.
    No job signing, dispatch or worker activation from this entrypoint.
    """
    from acode_chat_admission import authorize_guard
    r.secure_root(root)
    policy=r.decode(r.read_file(root/"chat-grants.json"))
    return authorize_guard(policy,authenticated_principal_id,request,
                           current_main=current_main,script_pin=r.V3_PIN,
                           now=int(time.time()) if now is None else now)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--base-sha",required=True)
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--issue",choices=sorted(r.OPS))
    g.add_argument("--accept",metavar="JOB_ID")
    a=p.parse_args()
    os.umask(0o077)
    root=Path.home()/".cai-script-controller-v1"
    r.require(not any(root==Path(x) or Path(x) in root.parents for x in ("/public","/storage","/sdcard","/mnt")),"CONTROLLER_HOME_NOT_PRIVATE")
    # Explicit SHA is a policy binding, not independent proof of current GitHub Main.
    if a.issue:
        result=issue(root,a.base_sha,a.issue)
    else:
        result=accept(root,a.base_sha,a.accept,r.decode(sys.stdin.buffer.read(r.MAX+1)))
    print(r.canonical(result).decode("ascii"))
    return 0

if __name__=="__main__":
    try: sys.exit(main())
    except (OSError,ValueError,TypeError,KeyError,RecursionError,subprocess.SubprocessError):
        print("ACODE_CONTROLLER=BLOCKED")
        sys.exit(3)
