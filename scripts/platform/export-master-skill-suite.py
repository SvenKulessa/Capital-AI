"""Deterministic private review package; no provider inventory or credentials."""
import hashlib, json, pathlib, sys, zipfile, subprocess
root=pathlib.Path(__file__).resolve().parents[2]
base=root/'packages/eif-product/master-skills'
registry=json.loads((base/'registry.json').read_text(encoding='utf-8'))
ids=[s['id'] for s in registry['skills']]
assert len(ids)==len(set(ids))==30
assert all(i.isascii() and i.isalpha() for i in ids)
files={f'skills/{i}/SKILL.md':(base/i/'SKILL.md').read_bytes() for i in ids}
for name in ['README.md','MARKETING.md','registry.json','EXAMPLES.md','LICENSE-STATUS.md']:
    files[name]=(base/name).read_bytes()
files['routing/master-skills.mjs']=(base.parent/'cai-act-master-skills.mjs').read_bytes()
files['SOURCE.json']=(json.dumps({'sourceSha':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'status':'PRIVATE_REVIEW_NOT_FOR_SALE'},sort_keys=True)+'\n').encode()
files['SHA256SUMS']=(''.join(f'{hashlib.sha256(v).hexdigest()}  {k}\n' for k,v in sorted(files.items()))).encode()
out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
archive=out/'CAPITAL-AI-Master-Skill-Suite.zip'
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_STORED) as z:
    for name,data in sorted(files.items()):
        info=zipfile.ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;z.writestr(info,data)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None and set(z.namelist())==set(files)
    assert all(z.read(k)==v for k,v in files.items())
(out/'SHA256SUMS').write_text(hashlib.sha256(archive.read_bytes()).hexdigest()+'  '+archive.name+'\n',encoding='utf-8')
