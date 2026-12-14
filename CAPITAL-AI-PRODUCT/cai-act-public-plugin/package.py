"""Build a reproducible public plugin ZIP from an explicit safe file allowlist."""
from pathlib import Path
import hashlib
import json
import sys
import zipfile

root = Path(__file__).resolve().parents[2]
source = root / "shared/cai-act-public-plugin"
target = Path(sys.argv[1]).resolve()
files = {
    ".codex-plugin/plugin.json": source / "plugin.json",
    ".mcp.json": source / "mcp.json",
    "assets/icon.png": root / "public/branding/asset-pack/favicon/favicon-256x256.png",
    "assets/logo.png": root / "public/branding/asset-pack/favicon/favicon-512x512.png",
}
for name in (".codex-plugin/plugin.json", ".mcp.json"):
    json.loads(files[name].read_text())
target.parent.mkdir(parents=True, exist_ok=True)
with target.open("xb") as output:
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, path in sorted(files.items()):
            data = path.read_bytes()
            info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)
print(json.dumps({"file":str(target),"size":target.stat().st_size,"sha256":hashlib.sha256(target.read_bytes()).hexdigest(),"entries":sorted(files)}))
