import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verifyNodemailerEvidence } from './nodemailer-lock-evidence.mjs';

const version = '10.6.3';
const integrity = 'sha512-' + 'A'.repeat(86) + '==';
const license = Buffer.from('synthetic license fixture');
const notice = 'docs/licenses/nodemailer-10.1.0-MIT-0.txt';
const reviewPath = 'docs/licenses/nodemailer-license-review.json';
const registry = 'https://registry.npmjs.org';
const tarball = registry + '/nodemailer/-/nodemailer-' + version + '.tgz';
const hash = data => createHash('sha256').update(data).digest('hex');
const make = () => {
  const f = {[reviewPath]:{package:'nodemailer',version,declaredLicense:'MIT-0',licenseFile:notice,licenseTextSha256:hash(license),
    registry,tarball,integrity,tarballSha256:'c'.repeat(64),deployEligible:false},[notice]:license};
  for (const prefix of ['', 'deploy/runtime/']) {
    f[prefix+'package.json']={dependencies:{nodemailer:version}};
    f[prefix+'package-lock.json']={packages:{'':{dependencies:{nodemailer:version}},'node_modules/nodemailer':{
      version, resolved:tarball, integrity, license:'MIT-0',
    }}};
    f[prefix+'node_modules/nodemailer/package.json']={name:'nodemailer',version,license:'MIT-0'};
    f[prefix+'node_modules/nodemailer/LICENSE']=license;
  }
  return f;
};
const run = (f, installed) => verifyNodemailerEvidence(path => {
  if(!Object.hasOwn(f,path)) throw new Error('missing');
  return Buffer.isBuffer(f[path]) ? f[path] : Buffer.from(JSON.stringify(f[path]));
}, {installed});
test('both lockfiles and installed snapshots agree; never confers deploy authority',()=>{
  assert.deepEqual(run(make(),true),{version,scopes:['root','runtime'],installed:true,deployEligible:false});
});
test('reject split update in either scope including a stale manifest',()=>{
  for (const dir of ['', 'deploy/runtime/']) {
    const f=make(); f[dir+'package.json'].dependencies.nodemailer='10.6.1'; assert.throws(()=>run(f),/manifest/);
    const g=make(); g[dir+'package-lock.json'].packages['node_modules/nodemailer'].version='10.6.1';
    assert.throws(()=>run(g),/locked artifact/);
  }
});
test('reject altered origin, integrity, license and added dependencies',()=>{
  for (const delta of [{resolved:'https://example.test/a.tgz'},{integrity:integrity.replace('A','B')},
    {license:'MIT'},{dependencies:{extra:'1.0.0'}}]) {
    const f=make(); Object.assign(f['deploy/runtime/package-lock.json'].packages['node_modules/nodemailer'],delta);
    assert.throws(()=>run(f),/locked artifact/);
  }
});
test('reject missing archive evidence, modified notice and authority escalation',()=>{
  const f=make(); f[reviewPath].tarballSha256=null;assert.throws(()=>run(f),/archive evidence/);
  const g=make(); g[notice]=Buffer.from('changed notice');assert.throws(()=>run(g),/retained license bytes/);
  const h=make(); h[reviewPath].deployEligible=true;assert.throws(()=>run(h),/authority-expanding/);
});
test('reject installed runtime name/license drift; source-only check remains separately scoped',()=>{
  const f=make(); f['deploy/runtime/node_modules/nodemailer/LICENSE']=Buffer.from('different');
  assert.equal(run(f).installed,false);
  assert.throws(()=>run(f,true),/runtime: installed package or notice/);
  const g=make();g['node_modules/nodemailer/package.json'].name='similar';assert.throws(()=>run(g,true),/root: installed package or notice/);
});
