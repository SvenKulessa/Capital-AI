"""DevGuard v4: standalone, read-only AcodeX audit. No apply command."""
import argparse
import functools
import hashlib
import json
import os
import select
import signal
import subprocess
import re
import stat
import uuid
import sys
import time
import types

SOURCE_BASE = "c8a72e071ee8110e680025d6ea3e8dc03e2b86a3"
VENV = "/public/.local/share/capital-ai-oci-readonly/venv"
EXPORTS = "/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/exports"
BUDGET = 300
# Verbatim embedded source bytes; release hash must be checked independently.
BUNDLE = {
    "acodex_architecture_policy": ("9cfb912a0173bcf5707f50f2dcb7519c995caf716781d0d5a55d6fefc0bd270a", "\"\"\"Shared conservative retention policy; name signals never grant deletion.\"\"\"\nimport re\nfrom datetime import date\n\nARCHITECTURE_MARKERS = (\"runner\", \"ghcr\", \"rusti\", \"docker\", \"container\",\n                        \"publication\", \"cutover\", \"startup\", \"bootstrap\",\n                        \"baseline\", \"acopy\", \"rclone\", \"integrity\", \"recovery\",\n                        \"pin\", \"delivery\", \"render\", \"deploy\", \"bridge\", \"restore\")\nNAME = re.compile(r\"([0-9]{4}-[0-9]{2}-[0-9]{2})_([A-Z]+)_([A-Z]+)_([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)_v([1-9][0-9]*)[.]([a-z0-9]+)\", re.ASCII)\n\ndef architecture_keep(name):\n    return any(marker in name.casefold() for marker in ARCHITECTURE_MARKERS)\n\ndef contract_valid(contract):\n    return (type(contract) is dict\n            and contract.get(\"schema\") == \"CAPITAL_AI_ACODE_SHARED_DELIVERY@1\"\n            and contract.get(\"filenameConvention\") == \"YYYY-MM-DD_BEREICH_URSPRUNG_THEMA_vN.erweiterung\"\n            and contract.get(\"generatedBy\") == \"CHATGPT\"\n            and contract.get(\"allowedDomains\") == [\"TRUST\", \"SECURITY\", \"PLATFORM\", \"PRODUCT\", \"GROWTH\", \"MARKET\"]\n            and contract.get(\"allowedExtensions\") == [\"sh\", \"py\", \"js\", \"mjs\"]\n            and contract.get(\"androidFolder\") == \"/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared\")\n\ndef name_conforms(name, contract):\n    if not contract_valid(contract):\n        raise ValueError(\"NAMING_CONTRACT\")\n    if not isinstance(name, str) or len(name) > 180:\n        return False\n    matched = NAME.fullmatch(name)\n    if not matched:\n        return False\n    day, domain, origin, _, _, ext = matched.groups()\n    try:\n        # JS validator also accepts year zero. Check calendar parity for that year.\n        date.fromisoformat((\"2000\" + day[4:]) if day.startswith(\"0000\") else day)\n    except ValueError:\n        return False\n    return (domain in contract[\"allowedDomains\"] and origin == contract[\"generatedBy\"]\n            and ext in contract[\"allowedExtensions\"])\n"),
    "acodex_secure_cleaner": ("a7f96954fc9a1c3df31f195847373534880b28880d989914fdc0ac21ff8f7b32", "\"\"\"Read-only bounded inventory of explicitly designated AcodeX export folders.\"\"\"\nimport argparse\nfrom acodex_architecture_policy import architecture_keep\nimport hashlib\nimport json\nimport os\nimport stat\nimport time\nfrom collections import defaultdict\nfrom pathlib import Path\n\nROOTS = ('/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/exports',)\nDIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC\nFILE_FLAGS = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC\nPROTECTED = ('secret', 'credential', 'token', 'password', 'key', 'lock', 'checkpoint', 'worker', 'venv', 'langgraph', 'drive', 'sync', 'backup', 'quarantine', 'android', 'git', 'config', 'claim', 'receipt')\nEXTENSIONS = {'.pdf', '.txt', '.md', '.csv', '.json', '.zip', '.png', '.webp', '.svg'}\n\n\ndef require(ok, reason):\n    if not ok:\n        raise ValueError(reason)\n\n\ndef protected(name):\n    lower = name.casefold()\n    return (architecture_keep(name) or lower.startswith('.') or any(x in lower for x in PROTECTED) or\n            any(ord(c) < 32 or ord(c) == 127 for c in name))\n\n\ndef signature(s):\n    return (s.st_dev, s.st_ino, s.st_mode, s.st_uid, s.st_nlink, s.st_size,\n            s.st_mtime_ns, s.st_ctime_ns)\n\n\ndef open_root(path, allowed):\n    require(isinstance(path, str) and path in allowed and path.startswith('/') and\n            str(Path(path)) == path and '..' not in Path(path).parts and path != '/', 'SCOPE_DENIED')\n    fd = os.open('/', DIR_FLAGS)\n    try:\n        for part in Path(path).parts[1:]:\n            child = os.open(part, DIR_FLAGS, dir_fd=fd)\n            os.close(fd)\n            fd = child\n        return fd\n    except BaseException:\n        os.close(fd)\n        raise\n\n\ndef inventory(path, *, allowed=ROOTS, max_entries=1000, max_bytes=64*1024*1024,\n              max_file=8*1024*1024, seconds=15, now=None):\n    require(all(type(x) is int and x > 0 for x in (max_entries,max_bytes,max_file,seconds)), 'LIMIT')\n    now = time.time() if now is None else now\n    deadline = time.monotonic() + seconds\n    counts = dict(entries=0, protected=0, unsafe=0, unknown=0, oversized=0,\n                  hashed=0, bytes_read=0, changed=0, errors=0)\n    groups = defaultdict(list)\n    ages = dict(recent=0, older=0)\n    complete = True\n    fd = open_root(path, allowed)\n    try:\n        root_stat = os.fstat(fd)\n        require(root_stat.st_uid == os.geteuid() and not root_stat.st_mode & 0o022,\n                'UNSAFE_ROOT')\n        root_before = signature(root_stat)\n        # Flat inventory only: no descent into repositories, mounts or subdirectories.\n        with os.scandir(fd) as entries:\n            for entry in entries:\n                if counts['entries'] >= max_entries or time.monotonic() >= deadline:\n                    complete = False\n                    break\n                counts['entries'] += 1\n                name = entry.name\n                if protected(name):\n                    counts['protected'] += 1\n                    continue\n                try:\n                    before = os.stat(name, dir_fd=fd, follow_symlinks=False)\n                    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_dev != root_before[0]:\n                        counts['unsafe'] += 1\n                        continue\n                    if before.st_uid != os.geteuid() or before.st_mode & 0o7133:\n                        counts['unsafe'] += 1\n                        continue\n                    if Path(name).suffix.casefold() not in EXTENSIONS:\n                        counts['unknown'] += 1\n                        continue\n                    if before.st_size > max_file:\n                        counts['oversized'] += 1\n                        continue\n                    if before.st_size > max_bytes - counts['bytes_read']:\n                        complete = False\n                        break\n                    with os.fdopen(os.open(name, FILE_FLAGS, dir_fd=fd), 'rb') as stream:\n                        opened = os.fstat(stream.fileno())\n                        if signature(opened) != signature(before):\n                            counts['changed'] += 1\n                            continue\n                        h = hashlib.sha256()\n                        remaining = before.st_size\n                        while remaining:\n                            if time.monotonic() >= deadline:\n                                complete = False\n                                break\n                            data = stream.read(min(65536, remaining))\n                            if not data:\n                                break\n                            remaining -= len(data)\n                            counts['bytes_read'] += len(data)\n                            h.update(data)\n                        if not complete:\n                            break\n                        after = os.fstat(stream.fileno())\n                    current = os.stat(name, dir_fd=fd, follow_symlinks=False)\n                    if remaining or signature(before) != signature(after) or signature(before) != signature(current):\n                        counts['changed'] += 1\n                        continue\n                    counts['hashed'] += 1\n                    ages['older' if now - before.st_mtime >= 30*86400 else 'recent'] += 1\n                    groups[(before.st_size,h.hexdigest())].append(name)\n                except OSError:\n                    counts['errors'] += 1\n        if signature(os.fstat(fd)) != root_before:\n            complete = False\n        # Reopen the allowlisted path without following symlinks to detect root replacement.\n        try:\n            check = open_root(path, allowed)\n            try:\n                if signature(os.fstat(check)) != root_before:\n                    complete = False\n            finally:\n                os.close(check)\n        except (OSError,ValueError):\n            complete = False\n    finally:\n        os.close(fd)\n    complete = complete and not counts['changed'] and not counts['errors']\n    # No filenames, hashes or paths leave this process. No actionable delete plan.\n    duplicates = [len(v) for v in groups.values() if len(v)>1] if complete else []\n    return {'schema':'CAPITAL_AI_ACODEX_CLEANER@1','mode':'DRY_RUN',\n            'status':'REVIEW_REQUIRED' if complete else 'INCOMPLETE',\n            'counts':counts,'ages':ages,'duplicate_groups':len(duplicates),\n            'duplicate_candidates':sum(n-1 for n in duplicates),\n            'quarantine_plan':{'status':'REVIEW_ONLY' if complete else 'HOLD',\n                               'candidate_count':sum(n-1 for n in duplicates),\n                               'restore_required':True,'retention_days_proposed':30,\n                               'authority_granted':False},\n            'open_handles':'NOT_PROVEN','files_moved':0,'files_deleted':0}\n\n\ndef main():\n    p=argparse.ArgumentParser(description=__doc__)\n    p.add_argument('--root',choices=ROOTS,required=True)\n    a=p.parse_args()\n    try:\n        result=inventory(a.root)\n    except (OSError,ValueError):\n        print(json.dumps({'status':'BLOCKED','files_moved':0,'files_deleted':0}))\n        return 2\n    print(json.dumps(result,sort_keys=True))\n    return 0 if result['status']=='REVIEW_REQUIRED' else 2\n\n\nif __name__=='__main__':\n    raise SystemExit(main())\n"),
    "acodex_session_security": ("4a3310dd621a5936df0e3e881f3a5274af2a52ff83d62718f0b09962bfdb085e", "#!/usr/bin/env python3\n\"\"\"Owner-run AcodeX/Alpine session audit; no secrets or automatic startup edits.\"\"\"\nimport argparse\nimport json\nimport os\nimport re\nimport ssl\nimport subprocess\nimport sys\nimport tempfile\nimport urllib.request\nfrom pathlib import Path\n\nCA = Path(\"/etc/ssl/certs/ca-certificates.crt\")\nSAFE_PATH = \"/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin\"\nUNSAFE_ENV = frozenset((\"GIT_SSL_NO_VERIFY\", \"RCLONE_NO_CHECK_CERTIFICATE\",\n                       \"SSL_CERT_FILE\", \"SSL_CERT_DIR\", \"CURL_CA_BUNDLE\",\n                       \"REQUESTS_CA_BUNDLE\", \"GIT_SSL_CAINFO\", \"GIT_SSL_CAPATH\",\n                       \"RCLONE_CA_CERT\", \"SSLKEYLOGFILE\", \"NODE_TLS_REJECT_UNAUTHORIZED\",\n                       \"ENV\", \"BASH_ENV\", \"PROMPT_COMMAND\", \"PS4\", \"SHELLOPTS\",\n                       \"BASHOPTS\", \"GCONV_PATH\", \"LOCPATH\"))\nUNSAFE_PREFIXES = (\"LD_\", \"DYLD_\", \"PYTHON\", \"OPENSSL_\", \"BASH_FUNC_\")\nPROXY_ENV = frozenset((\"http_proxy\", \"https_proxy\", \"no_proxy\", \"all_proxy\",\n                       \"HTTP_PROXY\", \"HTTPS_PROXY\", \"NO_PROXY\", \"ALL_PROXY\"))\n\n\ndef clean_environment(source):\n    # The explicit interactive session keeps its normal user context, but\n    # never forwards the known interpreter/loader/TLS override variables.\n    env = {key: value for key, value in source.items()\n           if key not in UNSAFE_ENV and not key.startswith(UNSAFE_PREFIXES)}\n    env[\"PATH\"] = SAFE_PATH\n    return env\n\n\ndef package_environment(source):\n    # Package commands do not need GitHub, cloud, or shell credentials.\n    # Preserve configured proxies to avoid silently changing network routes.\n    env = {key: value for key, value in source.items() if key in PROXY_ENV}\n    env.update(PATH=SAFE_PATH, LC_ALL=\"C\")\n    return env\n\n\ndef environment_selftest():\n    sample = {key: \"synthetic\" for key in (*UNSAFE_ENV, \"LD_PRELOAD\",\n              \"DYLD_INSERT_LIBRARIES\", \"PYTHONPATH\", \"PYTHONHTTPSVERIFY\",\n              \"OPENSSL_CONF\", \"BASH_FUNC_demo%%\", \"GH_TOKEN\", \"GITHUB_TOKEN\",\n              \"GOOGLE_APPLICATION_CREDENTIALS\", \"AWS_SECRET_ACCESS_KEY\", \"HOME\")}\n    sample.update(PATH=\"/untrusted\", https_proxy=\"http://example.invalid:8080\")\n    clean = clean_environment(sample)\n    if any(key in clean for key in sample if key in UNSAFE_ENV\n           or key.startswith(UNSAFE_PREFIXES)) or clean.get(\"PATH\") != SAFE_PATH:\n        raise AssertionError(\"SESSION_ENV_POLICY_REGRESSION\")\n    package = package_environment(sample)\n    if package != {\"PATH\": SAFE_PATH, \"LC_ALL\": \"C\",\n                   \"https_proxy\": sample[\"https_proxy\"]}:\n        raise AssertionError(\"PACKAGE_ENV_POLICY_REGRESSION\")\n    if clean.get(\"HOME\") != sample[\"HOME\"]:\n        raise AssertionError(\"SESSION_HOME_REGRESSION\")\n\n\nCLEAN = clean_environment(os.environ)\nAPK_ENV = package_environment(os.environ)\n\ndef run(args, timeout=60):\n    return subprocess.run(args, capture_output=True, text=True, timeout=timeout,\n                          env=APK_ENV, check=False)\n\ndef release_branch():\n    release = Path(\"/etc/alpine-release\").read_text().strip()\n    if not re.fullmatch(r\"3\\.[0-9]+\\.[0-9]+\", release):\n        raise ValueError(\"UNSUPPORTED_ALPINE_RELEASE\")\n    return \"v\" + \".\".join(release.split(\".\")[:2])\n\ndef install_ca(branch):\n    # Restrict this operation to the current stable release, official HTTPS\n    # repository, and apk's default package-signature verification.\n    local = Path(\"/usr/local/share/ca-certificates\")\n    if local.exists() and any(local.rglob(\"*.crt\")):\n        raise ValueError(\"CUSTOM_CA_PRESENT_REVIEW_REQUIRED\")\n    with tempfile.TemporaryDirectory(prefix=\"acodex-ca-\") as tmp:\n        repos = Path(tmp) / \"repositories\"\n        repos.write_text(\"https://dl-cdn.alpinelinux.org/alpine/\" + branch + \"/main\\n\")\n        result = run([\"apk\", \"--repositories-file\", str(repos), \"add\",\n                      \"--no-cache\", \"ca-certificates\"], 180)\n        if result.returncode:\n            raise ValueError(\"CA_PACKAGE_INSTALL_FAILED\")\n    result = run([\"update-ca-certificates\"], 60)\n    if result.returncode:\n        raise ValueError(\"CA_REBUILD_FAILED\")\n    print(\"CA_PACKAGE_SETUP=SUCCESS\")\n\nclass NoRedirect(urllib.request.HTTPRedirectHandler):\n    def redirect_request(self, *args, **kwargs):\n        return None\n\ndef tls_context():\n    # create_default_context reads SSLKEYLOGFILE from the parent environment.\n    # Use explicit client defaults and trust only the selected CA bundle.\n    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)\n    context.minimum_version = ssl.TLSVersion.TLSv1_2\n    context.load_verify_locations(cafile=str(CA))\n    if (context.keylog_filename is not None or not context.check_hostname\n            or context.verify_mode != ssl.CERT_REQUIRED):\n        raise ValueError(\"TLS_CONTEXT_POLICY_VIOLATION\")\n    return context\n\ndef read_secdb(branch, repo):\n    url = \"https://secdb.alpinelinux.org/\" + branch + \"/\" + repo + \".json\"\n    context = tls_context()\n    opener = urllib.request.build_opener(NoRedirect(),\n        urllib.request.HTTPSHandler(context=context))\n    with opener.open(url, timeout=25) as response:\n        if response.status != 200 or response.geturl() != url:\n            raise ValueError(\"SECDB_HTTP_FAILED\")\n        payload = response.read(16 * 1024 * 1024 + 1)\n    if len(payload) > 16 * 1024 * 1024:\n        raise ValueError(\"SECDB_TOO_LARGE\")\n    data = json.loads(payload)\n    if data.get(\"distroversion\") != branch or data.get(\"reponame\") != repo:\n        raise ValueError(\"SECDB_BRANCH_MISMATCH\")\n    if not isinstance(data.get(\"packages\"), list) or not data[\"packages\"]:\n        raise ValueError(\"SECDB_EMPTY\")\n    return data[\"packages\"]\n\ndef index_fixes(entries):\n    fixes = {}\n    for entry in entries:\n        pkg = entry[\"pkg\"]\n        name = pkg[\"name\"]\n        if not isinstance(name, str) or not isinstance(pkg[\"secfixes\"], dict):\n            raise ValueError(\"SECDB_SCHEMA\")\n        for version, ids in pkg[\"secfixes\"].items():\n            if not isinstance(ids, list):\n                raise ValueError(\"SECDB_SCHEMA\")\n            for cve in ids:\n                if isinstance(cve, str) and re.fullmatch(r\"CVE-[0-9]{4}-[0-9]{4,}\", cve):\n                    fixes.setdefault(name, {}).setdefault(cve, set()).add(version)\n    return fixes\n\ndef older(a, b):\n    result = run([\"apk\", \"version\", \"-t\", a, b], 10)\n    cmp = result.stdout.strip()\n    if result.returncode or cmp not in (\"<\", \"=\", \">\"):\n        raise ValueError(\"APK_VERSION_COMPARE_FAILED\")\n    return cmp == \"<\"\n\ndef assess(inventory, fixes, compare=older):\n    findings, unmatched = set(), 0\n    for pkg in inventory:\n        name, version, origin = (pkg.get(k) for k in (\"name\", \"version\", \"origin\"))\n        if not all(isinstance(v, str) and re.fullmatch(r\"[A-Za-z0-9_.+~-]+\", v)\n                   and not v.startswith(\"-\") for v in (name, version, origin)):\n            raise ValueError(\"APK_INVENTORY_SCHEMA\")\n        if origin not in fixes:\n            unmatched += 1\n            continue\n        for cve, versions in fixes[origin].items():\n            if all(compare(version, fix) for fix in versions):\n                findings.add((name, version, cve, \",\".join(sorted(versions))))\n    return sorted(findings), unmatched\n\ndef scan(branch):\n    result = run([\"apk\", \"query\", \"--installed\", \"--fields\",\n                  \"name,version,origin\", \"--format\", \"json\", \"*\"])\n    if result.returncode:\n        raise ValueError(\"APK_QUERY_FAILED\")\n    inventory = json.loads(result.stdout)\n    if not isinstance(inventory, list) or not inventory:\n        raise ValueError(\"APK_INVENTORY_UNAVAILABLE\")\n    fixes = index_fixes(read_secdb(branch, \"main\") + read_secdb(branch, \"community\"))\n    findings, unmatched = assess(inventory, fixes)\n    print(\"SECDB_TLS=VERIFIED\")\n    print(\"PACKAGES_SCANNED=\" + str(len(inventory)))\n    print(\"PACKAGES_WITHOUT_SECDB_MATCH=\" + str(unmatched))\n    print(\"CVE_CANDIDATES=\" + str(len(findings)))\n    for row in findings:\n        print(\"CVE_CANDIDATE=\" + \"|\".join(row))\n    print(\"SCOPE=ALPINE_RECORDED_FIXES_ONLY_NOT_FULL_CVE_OR_MALWARE_SCAN\")\n    return 2 if findings else 0\n\ndef session():\n    if not CA.is_file():\n        raise ValueError(\"CA_BUNDLE_MISSING\")\n    tls_context()\n    env = dict(CLEAN, SSL_CERT_FILE=str(CA), CURL_CA_BUNDLE=str(CA),\n               REQUESTS_CA_BUNDLE=str(CA), GIT_SSL_CAINFO=str(CA),\n               HISTFILE=\"/dev/null\", HISTSIZE=\"0\")\n    for key in (\"ENV\", \"BASH_ENV\", \"PROMPT_COMMAND\", \"PS4\"):\n        env.pop(key, None)\n    print(\"SESSION=NEW_CHILD_SHELL; UMASK=0077; HISTORY=DISABLED\", flush=True)\n    os.execve(\"/bin/sh\", [\"sh\", \"-i\"], env)\n\ndef selftest():\n    environment_selftest()\n    print(\"ENVIRONMENT_SELFTEST=PASS\")\n    from unittest.mock import patch\n    with tempfile.TemporaryDirectory(prefix=\"acodex-tls-test-\") as tmp:\n        keylog = Path(tmp) / \"keys.log\"\n        with patch.dict(os.environ, {\"SSLKEYLOGFILE\": str(keylog)}), \\\n                patch.object(ssl.SSLContext, \"load_verify_locations\") as load:\n            context = tls_context()\n            load.assert_called_once_with(cafile=str(CA))\n            if (context.keylog_filename is not None or keylog.exists()\n                    or not context.check_hostname\n                    or context.verify_mode != ssl.CERT_REQUIRED\n                    or context.minimum_version != ssl.TLSVersion.TLSv1_2):\n                raise AssertionError(\"TLS_KEYLOG_OR_VERIFICATION_REGRESSION\")\n    fixes = index_fixes([{\"pkg\": {\"name\": \"demo\", \"secfixes\":\n                         {\"2\": [\"CVE-2026-1234\"]}}}])\n    inventory = [{\"name\": \"demo-sub\", \"version\": \"1\", \"origin\": \"demo\"}]\n    assert assess(inventory, fixes, lambda a,b: int(a)<int(b))[0]\n    inventory[0][\"version\"] = \"2\"\n    assert not assess(inventory, fixes, lambda a,b: int(a)<int(b))[0]\n    assert assess([{\"name\":\"other\",\"version\":\"1\",\"origin\":\"other\"}], fixes)[1] == 1\n    try:\n        assess([{\"name\":\"-bad\",\"version\":\"1\",\"origin\":\"demo\"}], fixes)\n    except ValueError:\n        pass\n    else:\n        raise AssertionError(\"invalid package accepted\")\n    print(\"SELFTEST=PASS\")\n\ndef main():\n    parser = argparse.ArgumentParser(description=__doc__)\n    parser.add_argument(\"--install-ca\", action=\"store_true\",\n                        help=\"explicitly install/rebuild Alpine CA trust\")\n    parser.add_argument(\"--session\", action=\"store_true\",\n                        help=\"start hardened interactive child shell; no acopy\")\n    parser.add_argument(\"--self-test\", action=\"store_true\")\n    args = parser.parse_args()\n    os.umask(0o077)\n    if args.self_test:\n        selftest()\n        return 0\n    try:\n        branch = release_branch()\n        print(\"ALPINE_BRANCH=\" + branch)\n        print(\"HOME_PRIVACY=NOT_PROVEN\")\n        if args.install_ca:\n            install_ca(branch)\n        if args.session:\n            session()\n        if not CA.is_file():\n            raise ValueError(\"CA_BUNDLE_MISSING\")\n        tls_context()\n        print(\"CA_BUNDLE=LOADABLE\")\n        audit = run([\"apk\", \"audit\", \"--system\"], 120)\n        print(\"APK_AUDIT_EXIT=\" + str(audit.returncode))\n        print(\"APK_AUDIT_OUTPUT_LINES=\" + str(len(audit.stdout.splitlines())))\n        print(\"APK_AUDIT_CONTENT_NOT_CLASSIFIED\")\n        status = scan(branch)\n        return 1 if audit.returncode else status\n    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):\n        # No raw exception details (provider URLs, credentials, paths).\n        print(\"SCAN_OR_SETUP=NOT_PROVEN; CHECK_CA_APK_NETWORK_OR_SCHEMA\")\n        return 1\n\nif __name__ == \"__main__\":\n    sys.exit(main())\n"),
}

def emit(line):
    print(line, flush=True)


def load_bundle():
    # Verify all sources before any module code executes.
    for expected, source in BUNDLE.values():
        if hashlib.sha256(source.encode("utf-8")).hexdigest() != expected:
            raise ValueError("BUNDLE_DIGEST")
    modules = {}
    for name, (_, source) in BUNDLE.items():
        module = types.ModuleType(name)
        module.__file__ = name + ".py"
        sys.modules[name] = module
        exec(compile(source, module.__file__, "exec"), module.__dict__)
        modules[name] = module
    return modules


def audit_job(security):
    try:
        audit = security.run(["apk", "audit", "--system"], 45)
    except subprocess.TimeoutExpired:
        return {"status": "TIMEOUT", "reason": "APK_AUDIT_TIMEOUT"}
    return {"status": "REVIEW_REQUIRED", "apk_audit_exit": audit.returncode,
            "apk_audit_output_lines": len(audit.stdout.splitlines()),
            "apk_audit_content": "NOT_CLASSIFIED"}


PRIVATE = "/var/lib/acodex-security"
MAX_REPORT = 4 * 1024 * 1024
MAX_NVD = 16 * 1024 * 1024
TOKEN = re.compile(r"[A-Za-z0-9_.+~-]{1,256}", re.ASCII)
CVE = re.compile(r"CVE-[0-9]{4}-[0-9]{4,16}", re.ASCII)


def token(value):
    return isinstance(value, str) and not value.startswith("-") and TOKEN.fullmatch(value) is not None


def rows_from(data):
    if not isinstance(data, list) or len(data) > 20000:
        raise ValueError("APK_INVENTORY_SCHEMA")
    rows = []
    for p in data:
        if not isinstance(p, dict):
            raise ValueError("APK_INVENTORY_SCHEMA")
        row = tuple(p.get(k) for k in ("name", "version", "origin"))
        if not all(token(v) for v in row):
            raise ValueError("APK_INVENTORY_SCHEMA")
        rows.append(row)
    return rows


def canonical(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=True, allow_nan=False,
                      separators=(",", ":")).encode("ascii")


def build_index(security, feeds):
    index = {}
    for repo, entries in feeds.items():
        for origin, ids in security.index_fixes(entries).items():
            if not token(origin):
                raise ValueError("SECDB_ORIGIN_SCHEMA")
            for cve, versions in ids.items():
                if not CVE.fullmatch(cve) or not versions or not all(token(v) for v in versions):
                    raise ValueError("SECDB_FIX_SCHEMA")
                for version in versions:
                    index.setdefault(origin, {}).setdefault(cve, {}).setdefault(version, set()).add(repo)
    return index


def triage_rows(inventory, index, older):
    groups = {}
    counts = dict(inventory_rows=len(inventory), duplicate_inventory_rows=len(inventory)-len(set(inventory)),
                  packages_without_secdb_match=0, zero_only_exclusions=0, conflicting_zero_rows=0,
                  mixed_threshold_rows=0, candidate_binary_rows=0)
    for name, installed, origin in sorted(set(inventory)):
        if origin not in index:
            counts["packages_without_secdb_match"] += 1
            continue
        for cve, version_sources in index[origin].items():
            versions = sorted(v for v in version_sources if v != "0")
            if "0" in version_sources:
                if not versions:
                    counts["zero_only_exclusions"] += 1
                    continue
                status = "CONFLICTING_ZERO_REVIEW"
                counts["conflicting_zero_rows"] += 1
            else:
                below = [older(installed, v) for v in versions]
                if all(below):
                    status = "BELOW_ALL_RECORDED_FIXES"
                    counts["candidate_binary_rows"] += 1
                elif any(below):
                    status = "MIXED_FIX_THRESHOLDS_REVIEW"
                    counts["mixed_threshold_rows"] += 1
                else:
                    continue
            key = (origin, installed, cve)
            group = groups.setdefault(key, {"origin": origin, "installed_version": installed,
                "cve": cve, "classification": status,
                "recorded_fixes": [{"version": v, "secdb_repositories": sorted(version_sources[v])}
                                   for v in sorted(version_sources)], "binary_packages": []})
            group["binary_packages"].append(name)
    details = [groups[k] for k in sorted(groups)]
    candidates = [g for g in details if g["classification"] == "BELOW_ALL_RECORDED_FIXES"]
    counts.update(candidate_origin_version_cve_groups=len(candidates),
                  unique_candidate_cves=len({g["cve"] for g in candidates}),
                  affected_candidate_origins=len({g["origin"] for g in candidates}),
                  candidate_binary_packages=len({p for g in candidates for p in g["binary_packages"]}),
                  subpackage_duplicate_rows=counts["candidate_binary_rows"]-len(candidates),
                  review_groups=len(details))
    return counts, details


def cache_index(security, details):
    names = sorted({p for g in details for p in g["binary_packages"]})
    if not names:
        return {}, "NOT_NEEDED"
    # Exact, validated package names. No package index refresh and no downloads.
    if len(names) > 1000:
        return {}, "NOT_PROVEN_LIMIT"
    try:
        q = security.run(["apk", "--network=no", "query", "--from", "repositories",
                          "--available", "--all-matches", "--fields", "name,version,origin",
                          "--format", "json", *names], 20)
        if q.returncode or len(q.stdout) > 4 * 1024 * 1024:
            return {}, "NOT_PROVEN_QUERY"
        data = rows_from(json.loads(q.stdout))
        result = {}
        for name, version, origin in data:
            if name in names:
                result.setdefault((name, origin), set()).add(version)
        return result, "LOCAL_INDEX_ONLY"
    except (OSError, ValueError, subprocess.SubprocessError):
        return {}, "NOT_PROVEN_QUERY"


def annotate_cache(details, available, state, older):
    counts = {}
    for group in details:
        fixes = [x["version"] for x in group["recorded_fixes"] if x["version"] != "0"]
        cache = []
        for name in group["binary_packages"]:
            if group["classification"] == "CONFLICTING_ZERO_REVIEW":
                result = "CONFLICT_REVIEW"
                matched = []
            elif state != "LOCAL_INDEX_ONLY":
                result = "NOT_PROVEN"
                matched = []
            else:
                versions = sorted(available.get((name, group["origin"]), ()))
                try:
                    matched = [v for v in versions if all(not older(v, fix) for fix in fixes)]
                    result = "CACHE_MEETS_ALL_RECORDED_FIXES" if matched else "NO_MATCH_IN_LOCAL_INDEX"
                except (ValueError, OSError, subprocess.SubprocessError):
                    matched = []
                    result = "NOT_PROVEN_COMPARISON"
            cache.append({"package": name, "status": result, "matching_versions": matched})
            counts[result] = counts.get(result, 0) + 1
        group["local_index"] = cache
        group["installability"] = "NOT_PROVEN"
    return counts


def private_dir():
    fd = os.open("/", os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in PRIVATE.split("/")[1:]:
            info = os.fstat(fd)
            if info.st_uid not in (0, os.geteuid()) or info.st_mode & 0o022:
                raise ValueError("PRIVATE_ANCESTOR")
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        info = os.fstat(fd)
        if ((info.st_uid, info.st_gid) != (os.geteuid(), os.getegid())
                or stat.S_IMODE(info.st_mode) != 0o700):
            raise ValueError("PRIVATE_DIR_MODE")
        return fd
    except BaseException:
        os.close(fd)
        raise


def read_nvd(pin):
    if pin is None:
        return {}, "NOT_PROVIDED"
    if re.fullmatch(r"[a-f0-9]{64}", pin) is None:
        return {}, "NOT_PROVEN_PIN"
    try:
        fd = private_dir()
        try:
            with os.fdopen(os.open("nvd-cvss.json", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                                   dir_fd=fd), "rb") as stream:
                info = os.fstat(stream.fileno())
                if (not stat.S_ISREG(info.st_mode)
                        or (info.st_uid, info.st_gid) != (os.geteuid(), os.getegid())
                        or info.st_nlink != 1 or stat.S_IMODE(info.st_mode) != 0o600
                        or info.st_size > MAX_NVD):
                    raise ValueError("NVD_FILE_TYPE")
                raw = stream.read(MAX_NVD+1)
        finally:
            os.close(fd)
        if len(raw) > MAX_NVD or hashlib.sha256(raw).hexdigest() != pin:
            return {}, "NOT_PROVEN_PIN"
        data = json.loads(raw)
        if not isinstance(data, dict) or not isinstance(data.get("vulnerabilities"), list):
            raise ValueError("NVD_SCHEMA")
        return nvd_scores(data["vulnerabilities"]), "OWNER_PINNED_NVD_FORMAT"
    except (OSError, ValueError, TypeError, KeyError, AttributeError, OverflowError):
        return {}, "NOT_PROVEN_INPUT"


def nvd_scores(entries):
    scores = {}
    seen = set()
    for entry in entries:
        cve = entry["cve"]
        ident = cve.get("id")
        if not isinstance(ident, str) or not CVE.fullmatch(ident):
            raise ValueError("NVD_CVE")
        # Conflicting or duplicate CVE records are deliberately not resolved by order.
        if ident in seen:
            scores.pop(ident, None)
            continue
        seen.add(ident)
        if cve.get("vulnStatus") == "Rejected":
            continue
        for key, version in (("cvssMetricV40", "4.0"), ("cvssMetricV31", "3.1"),
                             ("cvssMetricV30", "3.0")):
            vals = set()
            for item in cve.get("metrics", {}).get(key, []):
                if item.get("source") != "nvd@nist.gov" or item.get("type") != "Primary":
                    continue
                metric = item["cvssData"]
                score = metric.get("baseScore")
                if (metric.get("version") == version and type(score) in (int, float)
                        and 0 <= score <= 10):
                    vals.add(score)
            if vals:
                if len(vals) == 1:
                    score = vals.pop()
                    level = ("CRITICAL" if score >= 9 else "HIGH" if score >= 7 else
                             "MEDIUM" if score >= 4 else "LOW" if score > 0 else "NONE")
                    scores[ident] = {"severity": level, "base_score": score, "cvss": version,
                                     "declared_source": "nvd@nist.gov"}
                break
    return scores


def annotate_severity(details, scores):
    counts = {}
    ids = {g["cve"] for g in details if g["classification"] == "BELOW_ALL_RECORDED_FIXES"}
    for group in details:
        group["severity"] = scores.get(group["cve"], {"severity": "UNKNOWN"})
    for cve in ids:
        level = scores.get(cve, {}).get("severity", "UNKNOWN")
        counts[level] = counts.get(level, 0) + 1
    return counts


def save_report(report):
    # Create-only private report, atomically publish a complete file. No shared path.
    raw = canonical(report)
    if len(raw) > MAX_REPORT:
        return {"status": "BLOCKED_LIMIT"}
    fd = None
    temp = None
    owned = None
    try:
        fd = private_dir()
        name = "devguard-cve-triage-v4-" + uuid.uuid4().hex + ".json"
        temp = "." + name + ".tmp"
        with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                               0o600, dir_fd=fd), "wb") as stream:
            info = os.fstat(stream.fileno())
            owned = (info.st_dev, info.st_ino)
            if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
                    or (info.st_uid, info.st_gid) != (os.geteuid(), os.getegid())
                    or stat.S_IMODE(info.st_mode) != 0o600):
                raise ValueError("PRIVATE_REPORT_MODE")
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
        info = os.stat(temp, dir_fd=fd, follow_symlinks=False)
        if (info.st_dev, info.st_ino) != owned:
            raise ValueError("REPORT_STAGE_CHANGED")
        os.link(temp, name, src_dir_fd=fd, dst_dir_fd=fd, follow_symlinks=False)
        os.unlink(temp, dir_fd=fd)
        temp = None
        with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                               dir_fd=fd), "rb") as stream:
            info = os.fstat(stream.fileno())
            if ((info.st_dev, info.st_ino) != owned or info.st_nlink != 1
                    or (info.st_uid, info.st_gid) != (os.geteuid(), os.getegid())
                    or stat.S_IMODE(info.st_mode) != 0o600
                    or stream.read(MAX_REPORT+1) != raw):
                raise ValueError("REPORT_READBACK")
        os.fsync(fd)
        return {"status": "CREATED_READBACK", "name": name, "bytes": len(raw),
                "sha256": hashlib.sha256(raw).hexdigest()}
    except (OSError, ValueError):
        return {"status": "BLOCKED_PRIVATE_REPORT"}
    finally:
        if fd is not None:
            if temp is not None and owned is not None:
                try:
                    info = os.stat(temp, dir_fd=fd, follow_symlinks=False)
                    if (info.st_dev, info.st_ino) == owned:
                        os.unlink(temp, dir_fd=fd)
                except OSError:
                    pass
            os.close(fd)


def security_job(security, report_requested=False, nvd_pin=None):
    branch = security.release_branch()
    emit("SECURITY_PHASE=APK_INVENTORY")
    result = security.run(["apk", "--network=no", "query", "--installed", "--fields",
                           "name,version,origin", "--format", "json", "*"], 30)
    if result.returncode or len(result.stdout) > 4 * 1024 * 1024:
        raise ValueError("APK_QUERY_FAILED")
    inventory = rows_from(json.loads(result.stdout))
    if not inventory:
        raise ValueError("APK_INVENTORY_UNAVAILABLE")
    emit("SECURITY_PHASE=SECDB_MAIN")
    main = security.read_secdb(branch, "main")
    emit("SECURITY_PHASE=SECDB_COMMUNITY")
    community = security.read_secdb(branch, "community")
    feeds = {"main": main, "community": community}
    index = build_index(security, feeds)
    emit("SECURITY_PHASE=CVE_COMPARE")
    calls = 0

    @functools.lru_cache(maxsize=8192)
    def compare(a, b):
        nonlocal calls
        calls += 1
        if calls % 25 == 0:
            emit("APK_UNIQUE_COMPARISONS=" + str(calls))
        return security.older(a, b)

    counts, details = triage_rows(inventory, index, compare)
    # Re-run the exact v3 tuple-based calculation on these same feed and inventory bytes.
    legacy_rows, _ = security.assess([dict(zip(("name","version","origin"), row))
                                      for row in inventory],
                                     security.index_fixes(main + community), compare)
    counts["v3_candidate_rows_same_snapshot"] = len(legacy_rows)
    emit("SECURITY_PHASE=LOCAL_FIX_INDEX")
    available, state = cache_index(security, details)
    fix_counts = annotate_cache(details, available, state, compare)
    scores, severity_source = read_nvd(nvd_pin)
    severity = annotate_severity(details, scores)
    summary = {"status": "REVIEW_REQUIRED", **counts,
               "packages_scanned": len(set(inventory)),
               "cve_candidates": counts["candidate_binary_rows"],
               "unique_comparisons": calls, "cache_hits": compare.cache_info().hits,
               "scope": "ALPINE_RECORDED_FIXES_ONLY",
               "fix_index": state, "fix_index_counts": fix_counts,
               "severity_source": severity_source, "severity_unique_candidate_cves": severity,
               "installed_repository_provenance": "NOT_PROVEN",
               "exploitability": "NOT_PROVEN"}
    if report_requested:
        emit("SECURITY_PHASE=PRIVATE_REPORT")
        report = {"schema": "CAPITAL_AI_DEVGUARD_CVE_TRIAGE@1", "source_base": SOURCE_BASE,
                  "branch": branch, "secdb_normalized_sha256": {
                      k: hashlib.sha256(canonical(v)).hexdigest() for k, v in feeds.items()},
                  "severity_input_sha256": nvd_pin if severity_source == "OWNER_PINNED_NVD_FORMAT" else None,
                  "summary": summary, "findings": details,
                  "privacy": "LOCAL_ONLY_NO_AUTOMATIC_EXPORT"}
        summary["private_report"] = save_report(report)
    else:
        summary["private_report"] = {"status": "NOT_REQUESTED"}
    return summary


def kill_worker(pid):
    # The worker is our unreaped child and creates its own process group.
    try:
        os.killpg(pid, signal.SIGKILL)
    except ProcessLookupError:
        try:
            os.kill(pid, signal.SIGKILL)
        except ProcessLookupError:
            pass


def phase(name, job, deadline):
    started = time.monotonic()
    emit("PHASE=" + name + ";STATUS=STARTING")
    if started >= deadline:
        return {"status": "TIMEOUT", "seconds": 0}
    reader, writer = os.pipe()
    try:
        pid = os.fork()
    except OSError:
        os.close(reader)
        os.close(writer)
        raise
    if pid == 0:
        os.close(reader)
        try:
            os.setsid()
            try:
                result = job()
            except subprocess.TimeoutExpired:
                result = {"status": "TIMEOUT", "reason": "SUBPROCESS_TIMEOUT"}
            except Exception:
                result = {"status": "BLOCKED", "reason": "PHASE_EXCEPTION"}
            data = json.dumps(result, ensure_ascii=True, sort_keys=True).encode("ascii")
            if len(data) > 4096:
                data = b'{"status":"BLOCKED"}'
            with os.fdopen(writer, "wb") as stream:
                stream.write(data)
        except BaseException:
            pass
        finally:
            os._exit(0)
    os.close(writer)
    os.set_blocking(reader, False)
    data = bytearray()
    last = started
    reaped = False
    result = {"status": "BLOCKED"}
    try:
        while True:
            now = time.monotonic()
            if now >= deadline:
                result = {"status": "TIMEOUT"}
                break
            if now - last >= 10:
                emit("PHASE=" + name + ";ELAPSED_SECONDS=" + str(int(now - started)))
                last = now
            readable, _, _ = select.select([reader], [], [], min(0.5, max(0, deadline - now)))
            if readable:
                chunk = os.read(reader, 4097)
                data.extend(chunk)
                if len(data) > 4096:
                    break
            # Reap only after EOF; a dead child cannot leave a valid result unconsumed.
            if readable and not chunk:
                waited, status = os.waitpid(pid, os.WNOHANG)
                if waited:
                    reaped = True
                    if os.WIFEXITED(status) and os.WEXITSTATUS(status) == 0 and data:
                        parsed = json.loads(data)
                        if isinstance(parsed, dict) and isinstance(parsed.get("status"), str):
                            result = parsed
                    break
    except (OSError, ValueError):
        result = {"status": "BLOCKED"}
    finally:
        os.close(reader)
        if not reaped:
            kill_worker(pid)
            # Do not let an uninterruptible kernel operation block the parent indefinitely.
            until = time.monotonic() + 0.25
            while time.monotonic() < until:
                waited, _ = os.waitpid(pid, os.WNOHANG)
                if waited:
                    break
                time.sleep(0.01)
    result["seconds"] = round(time.monotonic() - started, 3)
    emit("PHASE=" + name + ";STATUS=" + result["status"] + ";SECONDS=" + str(result["seconds"]))
    return result


def run_security_phases(security, deadline):
    # Independent lanes: a slow full filesystem audit is not a CVE verdict.
    audit = phase("APK_AUDIT", lambda: audit_job(security),
                  min(deadline - 20, time.monotonic() + 47))
    cve = phase("SECURITY_SCAN", lambda: security_job(security),
                min(deadline - 20, time.monotonic() + 220))
    return {"apk_audit": audit, "security": cve}


def run(args):
    started = time.monotonic()
    deadline = started + BUDGET
    receipt = {"schema": "CAPITAL_AI_DEVGUARD@4", "checkpoint": "DEVGUARD_CVE_TRIAGE_E37",
               "source_base": SOURCE_BASE, "mode": "READ_ONLY", "files_deleted": 0,
               "files_moved": 0, "drive_mutations": 0, "cleanup_authority": False,
               "drive_review": "PR1189_NOT_PROVEN", "drive_sync": "EXISTING_PULL_ONLY",
               "backup_restore": "HOLD", "langgraph": "NOT_STARTED",
               "deployment": "NOT_ATTEMPTED", "budget_seconds": BUDGET, "phases": {}}
    try:
        if not sys.flags.isolated or not sys.dont_write_bytecode:
            raise ValueError("INTERPRETER_FLAGS")
        if sys.prefix != VENV or sys.prefix == sys.base_prefix:
            raise ValueError("VENV_CONTEXT")
        os.umask(0o077)
        modules = load_bundle()
        emit("BUNDLE_INTEGRITY=VERIFIED")
        security = modules["acodex_session_security"]
        def tls():
            security.environment_selftest()
            security.tls_context()
            return {"status": "VERIFIED"}
        phases = receipt["phases"]
        phases["local_security"] = phase("LOCAL_SECURITY", tls, min(deadline, time.monotonic() + 15))
        if phases["local_security"]["status"] != "VERIFIED":
            receipt["status"] = "BLOCKED"
            return receipt, 1
        if args.cve_triage:
            phases["apk_audit"] = {"status": "NOT_REQUESTED"}
            phases["security"] = phase("CVE_TRIAGE", lambda: security_job(security, True, args.nvd_sha256),
                                       min(deadline - 20, time.monotonic() + 260))
        elif args.security_scan:
            phases.update(run_security_phases(security, deadline))
        else:
            phases.update(apk_audit={"status": "NOT_REQUESTED"},
                          security={"status": "NOT_REQUESTED"})
        phases["cleaner"] = (phase("CLEANER", lambda: modules["acodex_secure_cleaner"].inventory(EXPORTS),
                                   min(deadline, time.monotonic() + 20))
                             if args.exports_confirmed else {"status": "SCOPE_NOT_CONFIRMED"})
        receipt["status"] = "REVIEW_REQUIRED"
        return receipt, 2
    except (OSError, ValueError, RuntimeError):
        receipt["status"] = "BLOCKED"
        return receipt, 1
    finally:
        receipt["elapsed_seconds"] = round(time.monotonic() - started, 3)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--security-scan", action="store_true", help="Explicit bounded Alpine SecDB audit")
    parser.add_argument("--exports-confirmed", action="store_true", help="Owner-confirmed dedicated nonsync export scope")
    parser.add_argument("--cve-triage", action="store_true", help="CVE lane only; create private report")
    parser.add_argument("--nvd-sha256", help="Optional independently pinned private NVD-format input")
    args = parser.parse_args()
    if args.nvd_sha256 and not args.cve_triage:
        parser.error("--nvd-sha256 requires --cve-triage")
    if args.cve_triage and args.security_scan:
        parser.error("Choose one security mode")
    receipt, rc = run(args)
    emit(json.dumps(receipt, sort_keys=True, ensure_ascii=True))
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
