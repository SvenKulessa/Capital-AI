"""Opt-in Acode signed job runner reference. No listener, scheduler or shell.
Transport and keys are separately owner-provisioned. A receipt is not attestation.
"""
from __future__ import annotations

import argparse
import ast
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import time

SCHEMA = "CAPITAL_AI_ACODE_SCRIPT_JOB@1"
RECEIPT = "CAPITAL_AI_ACODE_SCRIPT_RECEIPT@1"
REPO = "SvenKulessa/Capital-AI"
ROOT = Path("/var/lib/acodex-security/script-runner-v1")
V3 = Path("/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared/2026-11-28_PLATFORM_CHATGPT_ACODE_STARTUP_INTEGRATION_v3.py")
V3_PIN = "7b741500231d0d7ae9efa57d313ae9b8188823f131887fddcc095f180bf45d33"
LANGGRAPH_READONLY = "LANGGRAPH_READONLY_OPERATION"
OPS = frozenset(("RELEASE_GUARD", "RELEASE_CHECK", LANGGRAPH_READONLY))
HEX = re.compile(r"[a-f0-9]{64}\Z")
SHA = re.compile(r"[a-f0-9]{40}\Z")
ID = re.compile(r"[A-Za-z0-9_-]{16,64}\Z")
MAX = 16384
SAFE_ENV = {"PATH":"/usr/bin:/bin", "HOME":"/public", "LANG":"C", "NO_COLOR":"1", "SSL_CERT_FILE":"/etc/ssl/certs/ca-certificates.crt"}

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

def canonical(obj):
    return json.dumps(obj, ensure_ascii=True, sort_keys=True, separators=(",",":"), allow_nan=False).encode("ascii")

def decode(raw):
    require(isinstance(raw, bytes) and 0 < len(raw) <= MAX, "SIZE_INVALID")
    def pairs(items):
        out = {}
        for k, v in items:
            require(k not in out, "DUPLICATE_KEY")
            out[k] = v
        return out
    return json.loads(raw.decode("utf-8","strict"), object_pairs_hook=pairs,
                      parse_constant=lambda _: (_ for _ in ()).throw(ValueError("NUMBER_INVALID")))

def shape(obj, keys):
    return type(obj) is dict and set(obj) == set(keys)

def host_owner_pairs():
    virtual = (os.geteuid(), os.getegid())
    pairs = {virtual}
    rows = {}
    for line in Path("/proc/self/status").read_text().splitlines():
        if line.startswith(("Uid:", "Gid:")):
            key, raw = line.split(":", 1)
            ids = [int(x) for x in raw.split()]
            require(len(ids) == 4 and len(set(ids)) == 1, "HOST_ID_AMBIGUOUS")
            rows[key] = ids[0]
    require(set(rows) == {"Uid","Gid"}, "HOST_ID_MISSING")
    host = (rows["Uid"], rows["Gid"])
    if virtual == (0,0) and host[0] > 0 and host[0] == host[1]:
        pairs.add(host)
    return pairs

def secure_root(root):
    require(root.is_absolute(), "ROOT_PATH")
    owners = host_owner_pairs()
    for p in (root,*root.parents):
        m = p.lstat()
        allowed = owners if p == root else owners | {(0,0)}
        require(stat.S_ISDIR(m.st_mode) and (m.st_uid,m.st_gid) in allowed and not m.st_mode & 0o022, "ROOT_METADATA")
    require(stat.S_IMODE(root.lstat().st_mode) == 0o700, "ROOT_MODE")

def read_file(path, *, private=True, limit=MAX):
    a = path.lstat()
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK),"rb") as f:
        b = os.fstat(f.fileno())
        require(stat.S_ISREG(a.st_mode) and stat.S_ISREG(b.st_mode) and (a.st_dev,a.st_ino)==(b.st_dev,b.st_ino), "FILE_IDENTITY")
        if private:
            owners = host_owner_pairs()
            require(all((x.st_uid,x.st_gid) in owners and x.st_nlink==1 and stat.S_IMODE(x.st_mode)==0o600 for x in (a,b)), "FILE_METADATA")
        raw = f.read(limit+1)
    require(len(raw)<=limit, "FILE_LIMIT")
    return raw

def policy_ok(p):
    return (shape(p,["device_id","base_sha","public_key_sha256","operations"]) and
            all(isinstance(p[k],str) for k in ("device_id","base_sha","public_key_sha256")) and
            ID.fullmatch(p["device_id"]) is not None and SHA.fullmatch(p["base_sha"]) is not None and HEX.fullmatch(p["public_key_sha256"]) is not None and
            type(p["operations"]) is list and 1 <= len(p["operations"]) <= len(OPS) and
            all(type(x) is str and x in OPS for x in p["operations"]) and len(set(p["operations"]))==len(p["operations"]))

def verify_ed25519(key, message, signature, temp_root):
    # Exact DER SubjectPublicKeyInfo encoding for Ed25519. No private key on device.
    require(len(key)==44 and key.startswith(bytes.fromhex("302a300506032b6570032100")), "PUBLIC_KEY_TYPE")
    require(len(signature)==64, "SIGNATURE_LENGTH")
    with tempfile.TemporaryDirectory(prefix="verify-",dir=temp_root) as td:
        p=Path(td)
        for name, data in (("key.der",key),("message",message),("signature",signature)):
            with os.fdopen(os.open(p/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600),"wb") as f:
                f.write(data)
        cmd=["/usr/bin/openssl","pkeyutl","-verify","-pubin","-keyform","DER","-inkey",str(p/"key.der"),"-rawin","-in",str(p/"message"),"-sigfile",str(p/"signature")]
        return subprocess.run(cmd,env=SAFE_ENV,cwd="/",stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=5).returncode==0

def admit(envelope, policy, key, root, *, now=None, verifier=verify_ed25519):
    require(policy_ok(policy), "POLICY_INVALID")
    require(digest(key)==policy["public_key_sha256"], "KEY_PIN")
    require(shape(envelope,["job","signature"]), "ENVELOPE_INVALID")
    j=envelope["job"]
    require(shape(j,["schema","job_id","repository","device_id","base_sha","operation","issued_at","expires_at"]), "JOB_FIELDS")
    require(j["schema"]==SCHEMA and j["repository"]==REPO and j["device_id"]==policy["device_id"] and j["base_sha"]==policy["base_sha"], "SCOPE_MISMATCH")
    require(type(j["job_id"]) is str and ID.fullmatch(j["job_id"]) is not None and type(j["operation"]) is str and j["operation"] in policy["operations"], "OPERATION_DENIED")
    now=int(time.time()) if now is None else now
    a,b=j["issued_at"],j["expires_at"]
    require(type(a) is int and type(b) is int and 0 < b-a <= 300 and a<=now<b, "JOB_EXPIRED_OR_FUTURE")
    s=envelope["signature"]
    require(type(s) is str and len(s)==88, "SIGNATURE_FORMAT")
    sig=base64.b64decode(s,validate=True)
    require(len(sig)==64 and base64.b64encode(sig).decode("ascii")==s, "SIGNATURE_FORMAT")
    require(verifier(key,canonical(j),sig,root), "SIGNATURE_INVALID")
    return j

def extract_payload(raw):
    require(digest(raw)==V3_PIN, "V3_PIN_MISMATCH")
    tree=ast.parse(raw)
    values=[ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id=="PAYLOAD"]
    require(len(values)==1 and isinstance(values[0],str), "V3_PAYLOAD_INVALID")
    compile(values[0],"<pinned-release-guard>","exec")
    return values[0]

def run_operation(operation):
    require(operation in ("RELEASE_GUARD", "RELEASE_CHECK"), "OPERATION_DENIED")
    # Reuse exact V3 bytes. No generated commands, user flags, installation or profile mutations.
    payload=extract_payload(read_file(V3,private=False,limit=131072))
    args=["/usr/bin/python3","-I","-B","-c",payload]
    if operation=="RELEASE_GUARD":
        args.append("--preflight")
    p=subprocess.run(args,env=SAFE_ENV,cwd="/",stdin=subprocess.DEVNULL,capture_output=True,text=True,timeout=45)
    require(len(p.stdout)<=8192,"RESULT_LIMIT")
    lines=p.stdout.splitlines()
    if "ACODE_RELEASE_GUARD=VERIFIED" not in lines or p.returncode not in (0,2):
        return "BLOCKED",3
    if operation=="RELEASE_GUARD":
        return ("VERIFIED",0) if p.returncode==0 else ("NOT_PROVEN",2)
    if "ACODE_UPDATE_EXIT="+str(p.returncode) not in lines:
        return "NOT_PROVEN",2
    return ("VERIFIED",0) if p.returncode==0 else ("NOT_PROVEN",2)

def write_new(path, obj):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"wb") as f:
        f.write(canonical(obj));f.flush();os.fsync(f.fileno())
    fd=os.open(path.parent,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try: os.fsync(fd)
    finally: os.close(fd)

def run_langgraph_readonly(root, job):
    """Owner-provisioned fixed PR target; no job-supplied path, flags or token.

    The reviewed checkout and existing venv are deployment prerequisites.
    The existing Owner Worker verifies repository, source and owner credentials.
    """
    require(job.get("operation") == LANGGRAPH_READONLY, "OPERATION_DENIED")
    secure_root(root)
    target = decode(read_file(root / "langgraph-readonly.json"))
    require(shape(target, ["base_sha", "pr"]) and
            target["base_sha"] == job["base_sha"] and
            type(target["pr"]) is int and 1 <= target["pr"] <= 999999,
            "LANGGRAPH_TARGET_DENIED")
    require(sys.prefix != sys.base_prefix, "EXISTING_VENV_REQUIRED")
    require(job["issued_at"] <= int(time.time()) < job["expires_at"],
            "JOB_EXPIRED_OR_FUTURE")
    checkout = Path(__file__).resolve().parents[2]
    worker = checkout / "scripts/growth-agent/acodex_owner_worker.py"
    require(worker.is_file() and not worker.is_symlink(), "OWNER_WORKER_MISSING")
    # HOME is taken from the OS account, never the job or inherited HOME.
    import pwd
    home = pwd.getpwuid(os.geteuid()).pw_dir
    require(Path(home).is_absolute(), "OWNER_HOME_NOT_PROVEN")
    env = {**SAFE_ENV, "HOME": home, "GIT_CONFIG_NOSYSTEM": "1",
           "GIT_CONFIG_GLOBAL": os.devnull, "GH_PROMPT_DISABLED": "1",
           "LANGSMITH_TRACING": "false", "LANGCHAIN_TRACING_V2": "false"}
    args = [sys.executable, "-E", "-s", "-B", str(worker),
            "--expected-head", job["base_sha"], "--run-readonly", str(target["pr"])]
    result = subprocess.run(args, cwd=checkout, env=env, stdin=subprocess.DEVNULL,
                            capture_output=True, timeout=130, close_fds=True)
    require(result.returncode == 0 and len(result.stdout) <= MAX,
            "OWNER_WORKER_NOT_PROVEN")
    value = decode(result.stdout)
    require(shape(value, ["workerId", "mode", "pr", "cycleStatus", "providerMutation"])
            and value["workerId"] == "OWNER_ENGINEERING"
            and value["mode"] == "READ_ONLY"
            and type(value["pr"]) is int and value["pr"] == target["pr"]
            and value["cycleStatus"] == "READ_ONLY_COMPLETE"
            and value["providerMutation"] is False, "OWNER_WORKER_RESULT_DENIED")
    # A signed observation is not native runtime attestation or restart proof.
    return "VERIFIED", 0


def execute_once(root, j, *, operation=run_operation):
    # Claim before side effects. After crash a claim is never auto-replayed.
    require(type(j) is dict and type(j.get("job_id")) is str and ID.fullmatch(j["job_id"]) and type(j.get("operation")) is str and j["operation"] in OPS and type(j.get("base_sha")) is str and SHA.fullmatch(j["base_sha"]), "JOB_BINDING_INVALID")
    claim=root/(j["job_id"]+".claim")
    binding=digest(canonical(j))
    try:
        write_new(claim,{"job_digest":binding})
    except FileExistsError:
        raise ValueError("JOB_ALREADY_CLAIMED")
    try:
        if j["operation"] == LANGGRAPH_READONLY and operation is run_operation:
            status,rc=run_langgraph_readonly(root,j)
        else:
            status,rc=operation(j["operation"])
        require((status,rc) in (("VERIFIED",0),("NOT_PROVEN",2),("BLOCKED",3)),"INVALID_RESULT")
    except (OSError,ValueError,TypeError,subprocess.SubprocessError):
        status,rc="BLOCKED",3
    r={"schema":RECEIPT,"job_id":j["job_id"],"job_digest":binding,"repository":REPO,"base_sha":j["base_sha"],"operation":j["operation"],"status":status,"exit_code":rc,"source_authentication":"NOT_PROVEN","runtime_attestation":"NOT_PROVEN","permission_expansion":False}
    write_new(root/(j["job_id"]+".receipt"),r)
    return r

def next_candidate(receipt):
    # Only fixed sanitized fields, never code or free-text from a receipt.
    require(type(receipt) is dict and receipt.get("schema")==RECEIPT and receipt.get("repository")==REPO and type(receipt.get("base_sha")) is str and SHA.fullmatch(receipt["base_sha"]) and receipt.get("operation") in OPS and (receipt.get("status"),receipt.get("exit_code")) in (("VERIFIED",0),("NOT_PROVEN",2),("BLOCKED",3)), "RECEIPT_INVALID")
    return {"schema":"CAPITAL_AI_ACODE_NEXT_PROMPT@1","mode":"CANDIDATE_ONLY","prompt":"SOLO2 /RESUME /VERIFY /QUALITY /OPTIMIZE; REPOSITORY="+REPO+"; BASE="+receipt["base_sha"]+"; OP="+receipt["operation"]+"; OBSERVATION="+receipt["status"]+"; Authenticate the receipt and revalidate current Main. Reuse verified evidence; repair only within existing authority; no implicit dispatch.","execution_allowed":False,"score_promotion_allowed":False}


def receipt_message(receipt, job, device_id, issued_at):
    require(type(issued_at) is int and type(device_id) is str and ID.fullmatch(device_id), "RECEIPT_IDENTITY")
    require(shape(receipt,["schema","job_id","job_digest","repository","base_sha","operation","status","exit_code","source_authentication","runtime_attestation","permission_expansion"]), "RECEIPT_FIELDS")
    require(receipt["schema"]==RECEIPT and receipt["repository"]==REPO and receipt["job_id"]==job["job_id"] and receipt["job_digest"]==digest(canonical(job)) and receipt["base_sha"]==job["base_sha"] and receipt["operation"]==job["operation"] and device_id==job["device_id"], "RECEIPT_BINDING")
    require(receipt["source_authentication"]=="NOT_PROVEN" and receipt["runtime_attestation"]=="NOT_PROVEN" and receipt["permission_expansion"] is False and type(receipt["exit_code"]) is int and (receipt["status"],receipt["exit_code"]) in (("VERIFIED",0),("NOT_PROVEN",2),("BLOCKED",3)), "RECEIPT_RESULT")
    require(job["issued_at"] <= issued_at <= job["expires_at"]+60, "RECEIPT_TIME")
    return {"schema":"CAPITAL_AI_ACODE_SIGNED_RECEIPT@1","device_id":device_id,"issued_at":issued_at,"receipt":receipt}

def sign_receipt(receipt, job, private_key, root, *, now=None):
    require(private_key==root/"device-signing.pem","PRIVATE_KEY_PATH")
    read_file(private_key,limit=1024)
    body=receipt_message(receipt,job,job["device_id"],int(time.time()) if now is None else now)
    with tempfile.TemporaryDirectory(prefix="receipt-",dir=root) as td:
        msg=Path(td)/"message"
        with os.fdopen(os.open(msg,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600),"wb") as f:
            f.write(canonical(body))
        p=subprocess.run(["/usr/bin/openssl","pkeyutl","-sign","-inkey",str(private_key),"-rawin","-in",str(msg)],env=SAFE_ENV,cwd="/",stdin=subprocess.DEVNULL,capture_output=True,timeout=5)
    require(p.returncode==0 and len(p.stdout)==64,"RECEIPT_SIGNING_FAILED")
    return {"body":body,"signature":base64.b64encode(p.stdout).decode("ascii")}

def verify_receipt(envelope, job, device_public_key, expected_key_sha, root, *, now=None, verifier=verify_ed25519):
    """Trusted supervisor supplies exact dispatched job and enrolled device pin.
    Authenticated origin does not prove the device's runtime or CI claims.
    """
    require(shape(envelope,["body","signature"]) and digest(device_public_key)==expected_key_sha,"RETURN_KEY_PIN")
    body=envelope["body"]
    require(shape(body,["schema","device_id","issued_at","receipt"]),"RETURN_FIELDS")
    expected=receipt_message(body["receipt"],job,job["device_id"],body["issued_at"])
    require(body==expected,"RETURN_BINDING")
    now=int(time.time()) if now is None else now
    require(0<=now-body["issued_at"]<=300,"RETURN_STALE")
    sig=envelope["signature"]
    require(type(sig) is str and len(sig)==88,"RETURN_SIGNATURE")
    decoded=base64.b64decode(sig,validate=True)
    require(len(decoded)==64 and base64.b64encode(decoded).decode("ascii")==sig and verifier(device_public_key,canonical(body),decoded,root),"RETURN_SIGNATURE")
    return {"receipt":body["receipt"],"source_authentication":"DEVICE_KEY_SIGNATURE_VERIFIED","runtime_attestation":"NOT_PROVEN","score_promotion_allowed":False}


def consume_verified_receipt(envelope, job, device_public_key, expected_key_sha, root, *, now=None):
    """Owner-private controller only. Replay is denied before downstream use.
    On crash, a claimed receipt is not automatically applied a second time.
    """
    secure_root(root)
    result=verify_receipt(envelope,job,device_public_key,expected_key_sha,root,now=now)
    token=digest(canonical(job))
    try:
        write_new(root/("received-"+token+".claim"),{"receipt_digest":digest(canonical(envelope))})
    except FileExistsError:
        raise ValueError("RETURN_ALREADY_CONSUMED")
    return result

def correlate_healthz(device_result, health, *, expected_job, expected_request_id):
    """Correlate observations only; caller must obtain Healthz from existing
    trusted FEDERATED_HEALTHZ adapter, not an arbitrary inbox value.
    """
    require(type(device_result) is dict and device_result.get("source_authentication")=="DEVICE_KEY_SIGNATURE_VERIFIED" and device_result.get("score_promotion_allowed") is False,"DEVICE_RESULT_UNVERIFIED")
    r=device_result.get("receipt")
    require(type(r) is dict and r.get("job_digest")==digest(canonical(expected_job)) and r.get("base_sha")==expected_job["base_sha"],"DEVICE_JOB_MISMATCH")
    require(type(expected_request_id) is str and re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}",expected_request_id),"HEALTH_REQUEST_ID")
    require(type(health) is dict and health.get("schema")=="CAPITAL_AI_FEDERATED_HEALTHZ@1" and health.get("requestId")==expected_request_id and health.get("expectedMainSha")==expected_job["base_sha"] and health.get("readOnly") is True and health.get("permissionExpansion") is False and health.get("signedRuntimeIdentity")=="NOT_PROVEN","HEALTH_BINDING")
    match=(health.get("status")=="HTTP_SHA_CLAIM_MATCH_ONLY" and health.get("runtimeSha")==expected_job["base_sha"] and health.get("httpStatus")==200 and health.get("reason")=="HTTP_OK")
    return {"schema":"CAPITAL_AI_ACODE_FEDERATED_CORRELATION@1","job_digest":r["job_digest"],"base_sha":r["base_sha"],"health_request_id":expected_request_id,"device_source_authentication":"DEVICE_KEY_SIGNATURE_VERIFIED","device_observation":r["status"],"health_observation":"HTTP_SHA_CLAIM_MATCH_ONLY" if match else "NOT_PROVEN","runtime_attestation":"NOT_PROVEN","score_promotion_allowed":False,"execution_allowed":False}


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--once",action="store_true",required=True)
    p.parse_args()
    os.umask(0o077)
    secure_root(ROOT)
    policy=decode(read_file(ROOT/"policy.json"))
    key=read_file(ROOT/"owner-public.der",limit=128)
    read_file(ROOT/"device-signing.pem",limit=1024)
    job=admit(decode(sys.stdin.buffer.read(MAX+1)),policy,key,ROOT)
    receipt=execute_once(ROOT,job)
    signed=sign_receipt(receipt,job,ROOT/"device-signing.pem",ROOT)
    write_new(ROOT/(job["job_id"]+".signed-receipt"),signed)
    print(json.dumps({"signed_receipt":signed,"next":next_candidate(receipt)},sort_keys=True))
    return receipt["exit_code"]

if __name__=="__main__":
    try: sys.exit(main())
    except (OSError,ValueError,TypeError,KeyError,RecursionError,subprocess.SubprocessError):
        print("ACODE_SCRIPT_RUNNER=BLOCKED")
        sys.exit(3)
