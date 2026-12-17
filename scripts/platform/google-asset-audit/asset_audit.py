#!/usr/bin/env python3
"""Google Asset Audit Kit 0.1.0. Python standard library; no credential exports.

Exit: 0 preparation complete, 10 action needed, 20 blocked/config, 30 uncertain write.
Provider approval is deliberately never inferred from local evidence or tests.
"""
import argparse
import base64
import contextlib
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile

VERSION = "0.2.0-rc1"
DEFAULT_PROFILE = None  # injected only into the private owner delivery
WORKFLOW_ADAPTER = None  # existing owner workflow only; no generic dispatch authority
SCOPE = re.compile(r"https://www\.googleapis\.com/auth/[a-zA-Z0-9._/-]+")
HEX = re.compile(r"[a-f0-9]{64}")
SERVICES = {"youtube.googleapis.com", "drive.googleapis.com"}
ROLE = "roles/serviceusage.serviceUsageViewer"
STATES = {"VERIFIED", "NOT_PROVEN", "BLOCKED", "ACTION_NEEDED", "UNCERTAIN"}


class Stop(Exception):
    def __init__(self, code, exit_code=20):
        self.code, self.exit_code = code, exit_code


def require(ok, code):
    if not ok:
        raise Stop(code)


def canonical(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def read_json(path):
    require(path.is_file() and not path.is_symlink(), "REGULAR_INPUT_REQUIRED")
    require(path.stat().st_size <= 2_000_000, "INPUT_TOO_LARGE")
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, UnicodeError):
        raise Stop("JSON_INVALID") from None


def private_dir(path):
    path = Path(os.path.abspath(path))
    # Check every existing ancestor before mkdir: no symlinks or path traversal.
    for parent in [*reversed(path.parents), path]:
        if parent.exists() or parent.is_symlink():
            require(not parent.is_symlink() and parent.is_dir(), "UNSAFE_STATE_ANCESTRY")
    path.mkdir(parents=True, mode=0o700, exist_ok=True)
    s = path.stat()
    require(s.st_uid == os.geteuid() and not s.st_mode & 0o077, "STATE_MUST_BE_PRIVATE_0700")
    return path


def atomic(path, data):
    require(not path.is_symlink(), "UNSAFE_OUTPUT")
    fd, temp = tempfile.mkstemp(prefix=".audit-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
        directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def validate(c):
    require(isinstance(c, dict) and c.get("schema") == "GOOGLE_ASSET_AUDIT@1", "PROFILE_SCHEMA")
    require(re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", c.get("repo", "")), "REPO_INVALID")
    require(c["repo"] != "YOUR_ORG/YOUR_REPO" and c.get("project_id") != "your-project-id", "REPLACE_EXAMPLE_TARGETS")
    require(re.fullmatch(r"[1-9][0-9]*", str(c.get("repo_id", ""))), "REPO_ID_REQUIRED")
    require(re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", c.get("project_id", "")), "PROJECT_INVALID")
    require(re.fullmatch(r"[1-9][0-9]*", str(c.get("project_number", ""))), "PROJECT_NUMBER_REQUIRED")
    require(re.fullmatch(r"[A-Za-z0-9_.-]+", c.get("branch", "main")), "BRANCH_INVALID")
    require(isinstance(c.get("clients"), list) and 0 < len(c["clients"]) <= 10, "CLIENTS_REQUIRED")
    names = set()
    for client in c["clients"]:
        require(re.fullmatch(r"[a-z][a-z0-9_-]{0,40}", client.get("name", "")), "CLIENT_NAME")
        require(client["name"] not in names, "CLIENT_DUPLICATE")
        names.add(client["name"])
        scopes = client.get("scopes", [])
        require(isinstance(scopes, list) and scopes and len(scopes) == len(set(scopes))
                and all(SCOPE.fullmatch(s) for s in scopes), "SCOPES_INVALID")
        for path in client.get("source_paths", []):
            require(isinstance(path, str) and not path.startswith(("/", "-"))
                    and all(x not in ("", ".", "..") for x in path.split("/"))
                    and "?" not in path and "#" not in path, "SOURCE_PATH_INVALID")
        cid = client.get("client_id", "")
        require(not cid or re.fullmatch(r"[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com", cid), "CLIENT_ID_INVALID")
    require(set(c.get("required_services", [])) <= SERVICES, "SERVICE_NOT_ALLOWLISTED")
    auth = c.get("authorization", {})
    require(isinstance(auth, dict), "AUTHORIZATION_INVALID")
    require(set(auth.get("operations", [])) <= {"services.enable", "service_account.ensure", "iam.viewer.bind", "workflow.readback"}, "OPERATION_NOT_ALLOWLISTED")
    require(c.get("max_workflow_runs", 0) in (0, 1), "WORKFLOW_BUDGET_INVALID")
    sa = c.get("operator", "")
    require(not sa or re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]@" + re.escape(c["project_id"]) + r"\.iam\.gserviceaccount\.com", sa), "OPERATOR_INVALID")
    require(isinstance(c.get("assets", []), list), "ASSETS_INVALID")
    return c


class Runner:
    def __init__(self):
        self.audit = None

    def call(self, argv, json_output=True):
        require(argv[0] in {"gh", "gcloud", "ffprobe"}, "EXECUTABLE_NOT_ALLOWLISTED")
        require(shutil.which(argv[0]), "CLI_MISSING_" + argv[0].upper())
        env = dict(os.environ)
        for key in ("GH_DEBUG", "CLOUDSDK_CORE_LOG_HTTP", "CLOUDSDK_CORE_VERBOSITY"):
            env.pop(key, None)
        env.update({"GH_PROMPT_DISABLED": "1", "GH_PAGER": "cat", "PAGER": "cat",
                    "CLOUDSDK_CORE_DISABLE_PROMPTS": "1", "CLOUDSDK_CORE_LOG_HTTP": "false",
                    "CLOUDSDK_CORE_VERBOSITY": "error"})
        try:
            p = subprocess.run(argv, stdin=subprocess.DEVNULL, capture_output=True,
                               timeout=90, env=env, check=False)
        except (subprocess.TimeoutExpired, OSError):
            if self.audit:
                self.audit.event("command", {"tool": argv[0], "exit": "TIMEOUT_OR_OSERROR"})
            raise Stop("CLI_TIMEOUT_OR_OSERROR_" + argv[0].upper()) from None
        if self.audit:
            self.audit.event("command", {"tool": argv[0], "exit": p.returncode})
        # Never output raw stderr/stdout, command arguments, auth sessions or tokens.
        if p.returncode and argv[0] == "gcloud" and b"invalid_grant" in p.stderr.lower():
            raise Stop("REAUTH_REQUIRED_GCLOUD")
        if p.returncode and argv[0] == "gh" and any(code in p.stderr.lower() for code in (b"refresh_expired", b"http 401")):
            raise Stop("REAUTH_REQUIRED_GH")
        require(p.returncode == 0, "CLI_FAILED_" + argv[0].upper())
        require(len(p.stdout) <= 16_000_000, "CLI_OUTPUT_LIMIT")
        if not json_output:
            return None
        try:
            return json.loads(p.stdout)
        except (ValueError, UnicodeError):
            raise Stop("CLI_JSON_INVALID") from None


class Audit:
    def __init__(self, config, root, runner=None):
        self.c = validate(config)
        self.root = private_dir(root)
        self.runner = runner or Runner()
        self.runner.audit = self
        self.binding = digest(canonical(self.c))
        self.state = {"schema": 1, "binding": self.binding, "tasks": {}, "writes": {}, "receipts": {}}
        self.previous = "0" * 64
        self.admin_account = None

    @contextlib.contextmanager
    def lock(self):
        fd = os.open(self.root / "lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "r+") as handle:
            s = os.fstat(handle.fileno())
            require(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid()
                    and not s.st_mode & 0o077, "LOCK_UNSAFE")
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Stop("RUN_ALREADY_ACTIVE") from None
            if (self.root / "state.json").exists():
                self.state = read_json(self.root / "state.json")
                require(self.state.get("binding") == self.binding, "PROFILE_CHANGED_USE_NEW_STATE_DIR")
            log = self.root / "events.jsonl"
            self.previous = "0" * 64
            if log.exists():
                require(not log.is_symlink() and log.stat().st_size <= 16_000_000, "LOG_UNSAFE_OR_LIMIT")
                for line in log.read_text().splitlines():
                    event = json.loads(line)
                    sha = event.pop("sha256")
                    require(event["previous"] == self.previous and digest(canonical(event)) == sha, "LOG_INTEGRITY_FAILED")
                    self.previous = sha
            try:
                yield self
            finally:
                self.save()

    def save(self):
        atomic(self.root / "state.json", canonical(self.state) + b"\n")

    def event(self, kind, details):
        event = {"time": now(), "kind": kind, "details": details, "previous": self.previous}
        sha = digest(canonical(event))
        event["sha256"] = sha
        fd = os.open(self.root / "events.jsonl", os.O_WRONLY | os.O_APPEND | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "ab") as stream:
            stream.write(canonical(event) + b"\n")
            stream.flush()
            os.fsync(stream.fileno())
        self.previous = sha

    def task(self, name, status, reason, **data):
        require(status in STATES and re.fullmatch(r"[A-Z0-9_]+", reason), "INTERNAL_STATUS_INVALID")
        result = {"status": status, "reason": reason, "time": now(), **data}
        self.state["tasks"][name] = result
        self.event("task", {"name": name, **result})
        self.save()
        print(name.upper() + "=" + status + ":" + reason)

    def attempt(self, name, fn):
        try:
            fn()
        except Stop as e:
            self.task(name, "BLOCKED", e.code)

    def gh(self, endpoint):
        return self.runner.call(["gh", "api", "--hostname", "github.com", "--method", "GET", endpoint])

    def gc(self, args):
        account = ["--account=" + self.admin_account] if self.admin_account else []
        return self.runner.call(["gcloud", *args, *account, "--project=" + self.c["project_id"], "--format=json", "--quiet"])

    def source(self):
        repo = self.c["repo"]
        obj = self.gh("repos/" + repo)
        require(obj.get("full_name") == repo and str(obj.get("id")) == str(self.c["repo_id"]), "REPOSITORY_ID_MISMATCH")
        branch = self.gh("repos/" + repo + "/branches/" + self.c.get("branch", "main"))
        sha = branch.get("commit", {}).get("sha", "")
        require(re.fullmatch(r"[a-f0-9]{40}", sha), "HEAD_INVALID")
        tree = self.gh("repos/" + repo + "/git/trees/" + sha + "?recursive=1")
        require(tree.get("truncated") is False and isinstance(tree.get("tree"), list), "TREE_INCOMPLETE")
        entries = {x["path"]: x for x in tree["tree"]}
        self.state["head"] = sha
        findings = []
        complete = True
        scope_mismatch = False
        for client in self.c["clients"]:
            seen = set()
            paths = client.get("source_paths", [])
            if not paths:
                complete = False
            for path in paths:
                entry = entries.get(path, {})
                require(entry.get("type") == "blob" and entry.get("mode") in ("100644", "100755"), "SOURCE_MISSING_OR_LINK")
                blob = self.gh("repos/" + repo + "/git/blobs/" + entry["sha"])
                require(blob.get("encoding") == "base64", "BLOB_ENCODING")
                try:
                    raw = base64.b64decode(blob["content"].replace("\n", ""), validate=True)
                    require(hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest() == entry["sha"], "GIT_BLOB_HASH_MISMATCH")
                    text = raw.decode("utf-8")
                except (ValueError, UnicodeError):
                    raise Stop("BLOB_INVALID") from None
                seen.update(SCOPE.findall(text))
            expected = set(client["scopes"])
            findings.append({"client": client["name"], "expected": sorted(expected), "observed_literals": sorted(seen),
                             "source_status": "EXTERNAL_CLIENT_SOURCE_NOT_IN_REPO" if not paths else
                             "SCOPE_LITERAL_MATCH" if seen == expected else "SCOPE_LITERAL_MISMATCH"})
            if paths and seen != expected:
                complete = False
                scope_mismatch = True
        self.state["source_scope_literals"] = findings
        # A literal scan is an inventory: it cannot prove the effective runtime request.
        self.task("source", "VERIFIED" if complete else "ACTION_NEEDED",
                  "SOURCE_LITERAL_INVENTORY" if complete else "CLIENT_SCOPE_LITERAL_MISMATCH" if scope_mismatch
                  else "EXTERNAL_CLIENT_SOURCE_EVIDENCE_REQUIRED", head=sha)

    def cloud(self):
        p = self.gc(["projects", "describe", self.c["project_id"]])
        require(p.get("projectId") == self.c["project_id"] and str(p.get("projectNumber")) == str(self.c["project_number"])
                and p.get("lifecycleState") == "ACTIVE", "CLOUD_PROJECT_MISMATCH")
        self.task("cloud", "VERIFIED", "PROJECT_ID_NUMBER_ACTIVE")

    def services(self):
        require(self.state["tasks"].get("cloud", {}).get("status") == "VERIFIED", "CLOUD_IDENTITY_REQUIRED")
        data = self.gc(["services", "list", "--enabled"])
        require(isinstance(data, list), "SERVICES_INVALID")
        enabled = {x.get("config", {}).get("name") for x in data}
        missing = sorted(set(self.c["required_services"]) - enabled)
        self.state["missing_services"] = missing
        self.task("services", "ACTION_NEEDED" if missing else "VERIFIED",
                  "REQUIRED_SERVICES_MISSING" if missing else "REQUIRED_SERVICES_ENABLED")

    def iam(self):
        require(self.state["tasks"].get("cloud", {}).get("status") == "VERIFIED", "CLOUD_IDENTITY_REQUIRED")
        sa = self.c.get("operator")
        require(sa, "OPERATOR_NOT_CONFIGURED")
        accounts = self.gc(["iam", "service-accounts", "list"])
        require(isinstance(accounts, list), "SERVICE_ACCOUNT_LIST_INVALID")
        present = any(x.get("email") == sa and not x.get("disabled", False) for x in accounts)
        policy = self.gc(["projects", "get-iam-policy", self.c["project_id"]])
        require(isinstance(policy.get("bindings"), list), "IAM_POLICY_INVALID")
        target_bindings = [x for x in policy["bindings"] if "serviceAccount:" + sa in x.get("members", [])]
        require(not any(x.get("role") in {"roles/owner", "roles/editor"} for x in target_bindings),
                "OPERATOR_OVERPRIVILEGED_REQUIRES_SCOPED_REMEDIATION")
        require(not any(x.get("role") == ROLE and "condition" in x for x in target_bindings),
                "CONDITIONAL_BINDING_MUST_NOT_BE_BROADENED")
        bound = any(x.get("role") == ROLE and "condition" not in x
                    and "serviceAccount:" + sa in x.get("members", []) for x in policy["bindings"])
        self.state["operator_present"] = present
        self.state["viewer_bound"] = bound
        self.task("iam", "VERIFIED" if present and bound else "ACTION_NEEDED",
                  "OPERATOR_VIEWER_BINDING_READ" if present and bound else "OPERATOR_OR_VIEWER_BINDING_MISSING")

    def assets(self):
        records, complete = [], bool(self.c.get("assets"))
        for asset in self.c.get("assets", []):
            require(re.fullmatch(r"[A-Za-z0-9_-]+", asset.get("name", "")), "ASSET_NAME_INVALID")
            path = Path(asset.get("path", ""))
            require(path.is_absolute() and path.is_file() and not path.is_symlink(), "ASSET_INPUT_MISSING")
            expected = asset.get("sha256", "")
            require(HEX.fullmatch(expected), "ASSET_HASH_REQUIRED")
            h = hashlib.sha256()
            with path.open("rb") as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    h.update(chunk)
            require(h.hexdigest() == expected, "ASSET_HASH_MISMATCH")
            # Rights are declarations, not machine-verified copyright clearance.
            rights = asset.get("rights_evidence_sha256", "")
            require(not rights or HEX.fullmatch(rights), "RIGHTS_REFERENCE_INVALID")
            complete = complete and bool(rights)
            records.append({"name": asset["name"], "sha256": expected,
                            "rights_evidence_sha256": rights, "rights_status": "DECLARED_NOT_LEGALLY_VERIFIED"})
        self.state["assets"] = records
        self.task("assets", "VERIFIED" if complete else "ACTION_NEEDED",
                  "ASSET_HASHES_AND_RIGHTS_REFERENCES_PRESENT" if complete else "ASSET_OR_RIGHTS_REFERENCE_MISSING")

    def authorized(self, operation):
        auth = self.c.get("authorization", {})
        require(auth.get("owner_authorized") is True and operation in auth.get("operations", [])
                and isinstance(auth.get("evidence"), str) and bool(auth["evidence"].strip()), "OWNER_OPERATION_NOT_AUTHORIZED")

    def mutation(self, key, operation, args, probe):
        self.authorized(operation)
        record = self.state["writes"].get(key)
        if record:
            if probe():
                self.state["writes"][key]["state"] = "READBACK_VERIFIED"
                self.save()
                return
            raise Stop("PRIOR_WRITE_REQUIRES_RECONCILIATION", 30)
        if probe():
            return
        # Persist an intent BEFORE the request; no blind retry after interruption.
        self.state["writes"][key] = {"state": "INTENT", "operation": operation, "time": now()}
        self.save()
        self.event("write_intent", {"key": key, "operation": operation})
        try:
            self.gc(args)
            require(probe(), "WRITE_READBACK_MISSING")
        except BaseException:
            self.state["writes"][key]["state"] = "UNCERTAIN"
            self.save()
            raise Stop("WRITE_UNCERTAIN_RECONCILE_FIRST", 30) from None
        self.state["writes"][key]["state"] = "READBACK_VERIFIED"
        self.save()

    def admin(self):
        # Always bind live project before any write, even on resume.
        self.cloud()
        expected = self.c.get("admin_account_sha256", "")
        require(HEX.fullmatch(expected), "PIN_ADMIN_ACCOUNT_SHA256_BEFORE_WRITES")
        require(not any(os.environ.get(k) for k in (
            "CLOUDSDK_AUTH_ACCESS_TOKEN", "CLOUDSDK_AUTH_ACCESS_TOKEN_FILE",
            "CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE", "CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT")),
            "ADMIN_AUTH_OVERRIDE_NOT_SUPPORTED")
        cfg = self.gc(["config", "list"])
        require(not cfg.get("auth", {}).get("impersonate_service_account")
                and not cfg.get("auth", {}).get("credential_file_override")
                and not cfg.get("auth", {}).get("access_token_file"), "ADMIN_IMPERSONATION_NOT_SUPPORTED")
        active = self.gc(["auth", "list", "--filter=status:ACTIVE"])
        require(isinstance(active, list) and len(active) == 1
                and digest(active[0].get("account", "").encode()) == expected,
                "ADMIN_IDENTITY_MISMATCH")
        self.admin_account = active[0]["account"]
        self.services()
        for service in self.state.get("missing_services", []):
            def enabled(s=service):
                self.services()
                return s not in self.state["missing_services"]
            self.mutation("enable:" + service, "services.enable", ["services", "enable", service], enabled)
        self.attempt("iam", self.iam)
        # An inaccessible IAM read is never treated as an absent account or grant.
        if self.state["tasks"].get("iam", {}).get("status") == "BLOCKED":
            return
        sa = self.c.get("operator")
        def present():
            self.iam()
            return self.state["operator_present"]
        def bound():
            self.iam()
            return self.state["viewer_bound"]
        if not self.state["operator_present"]:
            self.mutation("sa:" + sa, "service_account.ensure",
                          ["iam", "service-accounts", "create", sa.split("@")[0], "--display-name=Asset Audit Reader"], present)
        if not self.state["viewer_bound"]:
            self.mutation("viewer:" + sa, "iam.viewer.bind",
                          ["projects", "add-iam-policy-binding", self.c["project_id"], "--member=serviceAccount:" + sa,
                           "--role=" + ROLE, "--condition=None"], bound)
        self.iam()

    def record(self, kind, path):
        require(kind in {"console", "youtube", "drive", "review"}, "RECEIPT_KIND_INVALID")
        obj = read_json(path)
        require(obj.get("project_id") == self.c["project_id"] and obj.get("repo") == self.c["repo"], "RECEIPT_TARGET_MISMATCH")
        require(obj.get("evidence_kind") == "operator_attestation", "ATTESTATION_KIND_REQUIRED")
        observed = obj.get("observed_at", "")
        try:
            timestamp = dt.datetime.fromisoformat(observed.replace("Z", "+00:00"))
            require(timestamp.utcoffset() is not None, "RECEIPT_TIMESTAMP_INVALID")
            age = (dt.datetime.now(dt.timezone.utc) - timestamp).total_seconds()
            require(0 <= age <= 86400, "RECEIPT_NOT_FRESH")
        except ValueError:
            raise Stop("RECEIPT_TIMESTAMP_INVALID") from None
        require(HEX.fullmatch(obj.get("supporting_file_sha256", "")), "SUPPORTING_HASH_REQUIRED")
        summary = {"kind": kind, "digest": digest(canonical(obj)), "time": observed,
                   "supporting_file_sha256": obj["supporting_file_sha256"], "classification": "OPERATOR_REPORTED_NOT_INDEPENDENTLY_VERIFIED"}
        if kind == "console":
            submitted = obj.get("scopes", [])
            expected = sorted({s for client in self.c["clients"] for s in client["scopes"]})
            require(isinstance(submitted, list) and sorted(submitted) == expected, "CONSOLE_SCOPE_MISMATCH")
            ids = obj.get("client_ids", {})
            require(set(ids) == {x["name"] for x in self.c["clients"]}, "CLIENT_BINDING_MISSING")
            for client in self.c["clients"]:
                cid = ids[client["name"]]
                require(re.fullmatch(r"[A-Za-z0-9_-]+\.apps\.googleusercontent\.com", cid), "CLIENT_ID_INVALID")
                require(not client.get("client_id") or cid == client["client_id"], "CLIENT_ID_MISMATCH")
            require(obj.get("branding_matches") is True and obj.get("privacy_recipients_disclosed") is True,
                    "BRANDING_OR_PRIVACY_ACTION_NEEDED")
        elif kind in {"youtube", "drive"}:
            require(obj.get("live_feature_demonstrated") is True and obj.get("consent_english") is True,
                    "LIVE_DEMO_REQUIRED")
            if kind == "youtube":
                require(obj.get("channel_id") == self.c.get("channel_id") and bool(obj.get("channel_id")), "CHANNEL_MISMATCH")
            require(obj.get("client") in {x["name"] for x in self.c["clients"]}, "CLIENT_UNKNOWN")
        else:
            require(obj.get("decision") in {"submitted", "changes_requested", "approved", "rejected"}, "DECISION_INVALID")
            require(obj.get("procedure") in {"oauth", "youtube_api_audit"}, "PROCEDURE_REQUIRED")
            summary["decision_reported"] = obj["decision"]
            summary["procedure"] = obj["procedure"]
        self.state["receipts"][kind] = summary
        self.event("receipt", summary)
        self.save()
        print("RECEIPT=OPERATOR_REPORTED_NOT_INDEPENDENTLY_VERIFIED")

    def demo(self, path):
        require(path.is_file() and not path.is_symlink(), "DEMO_FILE_MISSING")
        require(path.suffix.lower() == ".mp4", "DEMO_MP4_REQUIRED")
        info = self.runner.call(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height",
                                 "-of", "json", "--", str(path.resolve())])
        video = [s for s in info.get("streams", []) if s.get("codec_type") == "video"]
        require(video and 0 < float(info.get("format", {}).get("duration", 0)) <= 3600, "DEMO_MEDIA_INVALID")
        h = hashlib.sha256()
        with path.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                h.update(chunk)
        self.state["demo"] = {"sha256": h.hexdigest(), "bytes": path.stat().st_size,
                              "content_review": "NOT_PROVEN"}
        self.task("demo_media", "VERIFIED", "MEDIA_CONTAINER_ONLY")

    def dispatch(self):
        self.authorized("workflow.readback")
        require(self.c.get("max_workflow_runs", 0) == 1, "WORKFLOW_QUOTA_NOT_ALLOCATED")
        # A generic package never acquires the pilot's dispatch authority.
        require(WORKFLOW_ADAPTER and all(str(self.c[k]) == str(WORKFLOW_ADAPTER[k])
                for k in ("repo", "repo_id", "project_id")), "WORKFLOW_ADAPTER_NOT_CONFIGURED")
        self.source()
        key = "workflow.readback"
        require(key not in self.state["writes"], "DISPATCH_ALREADY_REQUESTED_RECONCILE_FIRST")
        self.state["writes"][key] = {"state": "INTENT", "head": self.state["head"], "time": now()}
        self.save()
        try:
            self.runner.call(["gh", "api", "--hostname", "github.com", "--method", "POST",
                              "repos/" + self.c["repo"] + "/actions/workflows/google-cloud-admin.yml/dispatches",
                              "-f", "ref=main", "-f", "inputs[operation]=readback"], json_output=False)
        except Stop:
            raise Stop("DISPATCH_UNCERTAIN_RECONCILE_FIRST", 30) from None
        self.state["writes"][key]["state"] = "ACCEPTED_RUN_NOT_PROVEN"
        self.save()
        print("DISPATCH=ACCEPTED_RUN_NOT_PROVEN")

    def packet(self):
        tasks = self.state["tasks"]
        rows = ["# TODO — Google Asset Audit", "", "Run: " + now(), "", "| Task | State | Reason |", "| --- | --- | --- |"]
        for name, result in tasks.items():
            rows.append("| " + name + " | " + result["status"] + " | " + result["reason"] + " |")
        rows += ["", "## External evidence still required", "",
                 "- Console: exact project, public client IDs, actual project-wide submitted scopes, brand and privacy recipients.",
                 "- YouTube: real English consent and channel-bound read + private test upload through the existing application.",
                 "- Drive: separate Desktop client consent and real read-only feature, if drive.readonly is actually required.",
                 "- Review: existing Google case, accessible genuine demo, submission receipt and provider decision.",
                 "- Assets: byte hashes, provenance and applicable rights; hashes alone do not prove copyright ownership.",
                 "", "All imported receipts are operator attestations. No automatic Google approval is claimed."]
        atomic(self.root / "TODO.md", "\n".join(rows).encode())
        tree = ('flowchart TD\n  A["Bind repo and cloud project"] --> B{"Credentials available?"}\n'
                '  B -->|No| C["Continue independent preparation"]\n  B -->|Yes| D["Read source, services and IAM"]\n'
                '  D --> E{"Missing allowed resource?"}\n  E -->|Yes| F["Owner-authorized narrow repair"]\n'
                '  F --> G{"Readback confirmed?"}\n  G -->|No| H["Reconcile uncertain write"]\n'
                '  G -->|Yes| I["Prepare review dossier"]\n  E -->|No| I\n  C --> I\n'
                '  I --> J["Real consent and feature video"]\n  J --> K["Submit existing Google case"]\n'
                '  K --> L{"Google decision"}\n  L -->|Changes| I\n  L -->|Accepted| M["Record provider evidence"]\n')
        atomic(self.root / "logic.mmd", tree.encode())
        draft = ["# Verification follow-up — DRAFT", "", "Project: " + self.c["project_id"],
                 "Source revision: " + self.state.get("head", "NOT_PROVEN"), "",
                 "This packet is preparation, not a declaration of provider approval.", "",
                 "## Client and scope mapping", ""]
        for client in self.c["clients"]:
            draft += ["### " + client["name"], *["- " + s for s in client["scopes"]], ""]
        draft += ["Describe each actual feature, minimum permission rationale, data recipients, retention, deletion/revocation and safeguards.",
                  "Attach an accessible video showing the submitted app, full English consent, return flow and each scope-dependent feature.",
                  "Do not assert that a feature, deployment, scope, assessment or right has been verified unless its actual evidence exists.",
                  "Reply in the existing Google verification case. OAuth and YouTube API compliance/quota audit are separate procedures."]
        atomic(self.root / "reviewer_en_DRAFT.md", "\n".join(draft).encode())
        report = {"version": VERSION, "binding": self.binding, "head": self.state.get("head"),
                  "tasks": tasks, "provider_approval": "NOT_PROVEN", "receipts": self.state["receipts"],
                  "assets": self.state.get("assets", []), "evidence_scope": "CLI_RESULTS_AND_OPERATOR_ATTESTATIONS"}
        atomic(self.root / "report.json", canonical(report) + b"\n")

    def run(self):
        self.event("owner_authorization", {"config_sha256": self.binding,
                   "classification": "OWNER_STATEMENT_NOT_PROVIDER_APPROVAL",
                   "operations": self.c.get("authorization", {}).get("operations", [])})
        for name, function in (("source", self.source), ("cloud", self.cloud), ("services", self.services),
                               ("iam", self.iam), ("assets", self.assets)):
            self.attempt(name, function)
        self.packet()
        print("PREPARATION=COMPLETED_WITH_EXTERNAL_ACTIONS")
        print("GOOGLE_APPROVAL=NOT_PROVEN")
        return 20 if any(t["status"] == "BLOCKED" for t in self.state["tasks"].values()) else 10


def main(argv=None):
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path)
    parser.add_argument("--state-dir", type=Path, default=Path.home() / ".local/state/google-asset-audit")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("run")
    sub.add_parser("status")
    sub.add_parser("admin", help="Apply only profile-authorized allowlisted repairs").add_argument("--apply", action="store_true", required=True)
    sub.add_parser("dispatch-readback").add_argument("--apply", action="store_true", required=True)
    receipt = sub.add_parser("record")
    receipt.add_argument("--kind", choices=["console", "youtube", "drive", "review"], required=True)
    receipt.add_argument("--file", type=Path, required=True)
    demo = sub.add_parser("demo-check")
    demo.add_argument("--file", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        require(args.config is not None or DEFAULT_PROFILE is not None, "CONFIG_REQUIRED")
        config = read_json(args.config) if args.config else DEFAULT_PROFILE
        audit = Audit(config, args.state_dir)
        with audit.lock():
            if args.command == "run":
                return audit.run()
            if args.command == "admin":
                audit.admin()
            elif args.command == "dispatch-readback":
                audit.dispatch()
            elif args.command == "record":
                audit.record(args.kind, args.file)
            elif args.command == "demo-check":
                audit.demo(args.file)
            audit.packet()
            print("GOOGLE_APPROVAL=NOT_PROVEN")
        return 0
    except Stop as e:
        print("AUDIT=BLOCKED:" + e.code)
        return e.exit_code
    except (OSError, ValueError, TypeError, KeyError):
        print("AUDIT=BLOCKED:INPUT_OR_IO_INVALID")
        return 20
    except KeyboardInterrupt:
        print("AUDIT=INTERRUPTED_RESTART_WITH_SAME_STATE")
        return 130


if __name__ == "__main__":
    sys.exit(main())
