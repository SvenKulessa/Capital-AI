#!/usr/bin/env python3
"""Deterministic local packaging. No provider calls; explicit allowlisted inputs."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "delivery"
NAME = "2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_AUDIT_v1.py"


def sha(b):
    return hashlib.sha256(b).hexdigest()


def archive(path, files):
    manifest = "".join(sha(v) + "  " + k + "\n" for k, v in sorted(files.items())).encode()
    files = {**files, "MANIFEST.sha256": manifest}
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in sorted(files.items()):
            assert not name.startswith("/") and ".." not in Path(name).parts
            info = zipfile.ZipInfo(name, (2026, 12, 4, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            z.writestr(info, data)


def main():
    OUT.mkdir(exist_ok=True)
    result = subprocess.run([sys.executable, "-B", "-m", "unittest", "discover", "-s", str(ROOT / "tests"), "-v"],
                            capture_output=True, check=False)
    (OUT / "unit-test-results.txt").write_bytes(result.stdout + result.stderr)
    if result.returncode:
        raise SystemExit("TESTS_FAILED_NOT_PACKAGED")
    source = (ROOT / "asset_audit.py").read_text()
    compile(source, "asset_audit.py", "exec")
    owner = json.loads((ROOT / "profiles/capital-ai.json").read_text())
    adapter = {k: owner[k] for k in ("repo", "repo_id", "project_id")}
    own_source = source.replace("DEFAULT_PROFILE = None  # injected only into the private owner delivery",
                                "DEFAULT_PROFILE = json.loads(" + repr(json.dumps(owner)) + ")")
    own_source = own_source.replace("WORKFLOW_ADAPTER = None  # existing owner workflow only; no generic dispatch authority",
                                    "WORKFLOW_ADAPTER = " + repr(adapter))
    compile(own_source, NAME, "exec")
    (OUT / NAME).write_text(own_source)
    (OUT / (NAME + ".sha256")).write_text(sha(own_source.encode()) + "  " + NAME + "\n")
    universal_paths = ["asset_audit.py", "tests/test_asset_audit.py", "profiles/example.json", "docs/RECEIPTS.md", "docs/LICENSE-DRAFT.md"]
    universal = {p: (ROOT / p).read_bytes() for p in universal_paths}
    universal["README.md"] = (ROOT / "docs/UNIVERSAL_QUICKSTART.md").read_bytes()
    story = (ROOT / "docs/DEMO_STORYBOARD.md").read_text()
    story = "\n\n".join(p for p in story.split("\n\n") if not p.startswith("Für Capital-AI ist ein Film"))
    universal["docs/DEMO_STORYBOARD.md"] = story.encode()
    references = (ROOT / "docs/SOURCES.md").read_text().split("## Eigener Pilot:")[0]
    universal["docs/SOURCES.md"] = references.encode()
    test_line = next(line for line in result.stderr.decode().splitlines() if line.startswith("Ran "))
    universal["RELEASE.json"] = json.dumps({"version": "0.1.0-rc1", "test_result": "PASS", "tests": test_line,
        "provider_responses": "SYNTHETIC_TESTS", "android_device": "NOT_PROVEN", "google_approval": "NOT_PROVEN",
        "sales_publication": "NOT_PUBLISHED", "license": "DRAFT_PENDING_OWNER_FINALIZATION"}, indent=2).encode()
    # No pilot profile, identifiers, private states, logs, owner authorization or vendor data.
    forbidden = [owner["repo"], owner["project_id"], owner["project_number"], owner["repo_id"],
                 owner["operator"], owner["channel_id"], "rRdMW8Za3Hs", "owner_authorized\": true"]
    for path, body in universal.items():
        assert not any(term.encode() in body for term in forbidden), "OWNER_DATA_IN_UNIVERSAL:" + path
    archive(OUT / "Google_Asset_Audit_Kit_Universal_v0.1_RC1.zip", universal)
    pilot = {p: (ROOT / p).read_bytes() for p in ["README.md", "profiles/capital-ai.json", "docs/DEMO_STORYBOARD.md",
        "docs/RECEIPTS.md", "docs/SOURCES.md", "docs/GUMROAD_DRAFT.md", "docs/LICENSE-DRAFT.md"]}
    pilot[NAME] = own_source.encode()
    pilot[NAME + ".sha256"] = (OUT / (NAME + ".sha256")).read_bytes()
    pilot["TEST_RESULTS.txt"] = result.stdout + result.stderr
    pilot["Google_Asset_Audit_Kit_Universal_v0.1_RC1.zip"] = (OUT / "Google_Asset_Audit_Kit_Universal_v0.1_RC1.zip").read_bytes()
    if (OUT / "actual-cli-readback.txt").exists():
        pilot["ACTUAL_CLI_READBACK.txt"] = (OUT / "actual-cli-readback.txt").read_bytes()
    archive(OUT / "Capital_AI_Google_Asset_Audit_Pilot_v0.1_RC1.zip", pilot)
    for p in sorted(OUT.glob("*.zip")):
        with zipfile.ZipFile(p) as z:
            assert z.testzip() is None
            for line in z.read("MANIFEST.sha256").decode().splitlines():
                checksum, name = line.split("  ", 1)
                assert sha(z.read(name)) == checksum
        (OUT / (p.name + ".sha256")).write_text(sha(p.read_bytes()) + "  " + p.name + "\n")
    print(json.dumps({"tests": test_line, "runner_sha256": sha(own_source.encode()),
                      "files": [p.name for p in sorted(OUT.iterdir()) if p.is_file()]}))


if __name__ == "__main__":
    main()
