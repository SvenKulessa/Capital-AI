"""Reproducible browser distributions and review copy. No uploads."""
from pathlib import Path
import json
import shutil
import subprocess
import zipfile

home = Path(__file__).resolve().parent
core = home.parents[1] / 'shared/vocabulary-companion'
out = home / 'build'
out.mkdir(exist_ok=True)
copy = json.loads((home/'launch/copy.json').read_text())
lang = home/'android/fastlane/metadata/android/de-DE'
(lang/'changelogs').mkdir(parents=True,exist_ok=True)
for path, key in [('title','title'),('short_description','short'),('full_description','foss'),('changelogs/1','change')]:
    (lang/(path+'.txt')).write_text(copy[key]+'\n')
for name, text in copy.items():
    (out/(name+'.md')).write_text(text+'\n')
source = home/'extension'
base = json.loads((source/'manifest.json').read_text())
# Use the Android vector geometry as the single source of app icon paths.
import xml.etree.ElementTree as ET
ns = '{http://schemas.android.com/apk/res/android}'
paths = ET.parse(home/'android/app/src/main/res/drawable/cards.xml').getroot()
svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">'
for p in paths:
    svg += '<path fill="'+p.attrib[ns+'fillColor']+'" d="'+p.attrib[ns+'pathData']+'"/>'
(out/'icon.svg').write_text(svg+'</svg>')
for size in [16,48,128,512]:
    subprocess.run(['inkscape',str(out/'icon.svg'),'-w',str(size),'-o',str(out/f'{size}.png')],check=True)
for browser in ['chrome','firefox']:
    folder = out/browser
    if folder.exists():
        shutil.rmtree(folder)
    folder.mkdir()
    manifest = dict(base)
    if browser=='chrome':
        del manifest['browser_specific_settings']
        manifest['background']={'service_worker':'background.js'}
    (folder/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    (folder/'background.js').write_text((core/'core.mjs').read_text().replace('export ','')+'\n'+(source/'background.js').read_text())
    for icon in manifest['icons'].values():
        shutil.copyfile(out/icon,folder/icon)
    shutil.copyfile(source/'popup.html',folder/'popup.html')
    for module in ['core.mjs','trainer.mjs']:
        shutil.copyfile(core/module,folder/module)
    # Bundle isolated local trainer without eval, remote imports or web-accessible resources.
    js = (core/'core.mjs').read_text().replace('export ','')
    widget = (core/'trainer.mjs').read_text().split('\n',1)[1].split('if(typeof customElements')[0]
    (folder/'bubble.js').write_text('(()=>{\n'+js+widget+(source/'content.js').read_text()+'\n})();\n')
    with zipfile.ZipFile(out/(browser+'.zip'),'w') as archive:
        for f in sorted(folder.iterdir()):
            archive.writestr(zipfile.ZipInfo(f.name),f.read_bytes(),zipfile.ZIP_DEFLATED)
