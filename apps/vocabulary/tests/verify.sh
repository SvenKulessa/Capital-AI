#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
node --test server/vocabulary-*.test.mjs server/select-due-vocabulary.test.mjs \
  server/security-headers.test.mjs server/learning-isolation.test.mjs apps/vocabulary/tests/companion.test.mjs
python3 apps/vocabulary/package.py
node --check apps/vocabulary/build/chrome/bubble.js
node --check apps/vocabulary/build/firefox/background.js
python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET
import json, zipfile
root=Path('apps/vocabulary')
for f in (root/'android/app/src').rglob('*.xml'): ET.parse(f)
for target in ['chrome','firefox']:
    with zipfile.ZipFile(root/'build'/(target+'.zip')) as z:
        m=json.loads(z.read('manifest.json'))
        assert set(m['permissions'])=={'activeTab','scripting','storage'}
        assert m['manifest_version']==3
        assert 'background.js' in z.namelist()
        assert ('service_worker' in m['background'])==(target=='chrome')
        assert ('browser_specific_settings' in m)==(target=='firefox')
        assert all(p in z.namelist() for p in m['icons'].values())
lock=(root/'android/app/gradle.lockfile').read_text()
assert not any(s in lock for s in ['com.android.billingclient','com.google.android.gms','com.google.firebase'])
assert 'android.permission.INTERNET' not in (root/'android/app/src/main/AndroidManifest.xml').read_text()
PY
sha256sum apps/vocabulary/build/*.zip
