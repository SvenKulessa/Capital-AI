"""Offline candidate-only verification; no archive publication or host installation."""
from pathlib import Path
import hashlib
import json
import struct
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
PACKAGER = ROOT / "CAPITAL-AI-PRODUCT/cai-act-public-plugin/package.py"
FILES = {
    ".codex-plugin/plugin.json": "shared/cai-act-public-plugin/plugin.json",
    ".mcp.json": "shared/cai-act-public-plugin/mcp.json",
    "assets/icon.png": "shared/cai-act-public-plugin/cai-act-icon.png",
    "assets/logo.png": "shared/cai-act-public-plugin/cai-act-logo.png",
}

def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)

def sha(data):
    return hashlib.sha256(data).hexdigest()

with tempfile.TemporaryDirectory(prefix="cai-act-qa-") as tmp:
    paths = [Path(tmp) / name / "candidate.zip" for name in ("first", "second")]
    for path in paths:
        subprocess.run([sys.executable, str(PACKAGER), str(path)], cwd=ROOT, check=True)
    first, second = [path.read_bytes() for path in paths]
    require(first == second and sha(first) == sha(second), "ZIP_REPRODUCIBILITY")
    with zipfile.ZipFile(paths[0]) as archive:
        require(archive.namelist() == sorted(FILES), "ZIP_ENTRY_ALLOWLIST")
        require(archive.testzip() is None, "ZIP_CRC")
        for name, source in FILES.items():
            raw = archive.read(name)
            require(raw == (ROOT / source).read_bytes(), "ZIP_SOURCE_MISMATCH")
            if name.endswith(".png"):
                require(raw[:8] == bytes.fromhex("89504e470d0a1a0a") and raw[12:16] == b"IHDR", "PNG_HEADER")
                expected = 256 if name.endswith("icon.png") else 512
                require(struct.unpack(">II", raw[16:24]) == (expected, expected), "PNG_DIMENSIONS")
            print(json.dumps({"entry": name, "bytes": len(raw), "sha256": sha(raw)}))
        manifest = json.loads(archive.read(".codex-plugin/plugin.json"))
        require(manifest["name"] == "cai-act" and manifest["interface"]["displayName"] == "ACTION INTELLIGENCE CENTER", "PLUGIN_IDENTITY")
        brand = json.loads((ROOT / "shared/cai-act-public-plugin/cai-act-branding.json").read_text())
        for name, key in (("assets/icon.png", "symbol"), ("assets/logo.png", "primary")):
            require(sha(archive.read(name)) == brand[key]["sha256"], "APPROVED_BRAND_DIGEST")
        icon_size = len(archive.read("assets/icon.png"))
        require(icon_size <= 10000, "ICON_SIZE_LIMIT")
        print(json.dumps({"ZIP_REPRODUCIBILITY":"VERIFIED", "sha256":sha(first), "entries":4, "icon_limit_10000_bytes":"PASS" if icon_size <= 10000 else "HOLD", "publicationAllowed":False}))

    if len(sys.argv) == 2:
        destination = Path(sys.argv[1]).resolve()
        destination.parent.mkdir(parents=True, exist_ok=True)
        with destination.open('xb') as output:
            output.write(first)
        require(sha(destination.read_bytes()) == sha(first), 'EXPORTED_ZIP_DIGEST')
        print(json.dumps({'candidate': str(destination), 'sha256': sha(first), 'publicationAllowed': False}))
