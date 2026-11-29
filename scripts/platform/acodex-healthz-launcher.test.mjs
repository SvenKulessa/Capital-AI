import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {run,verifiedBlob,classify,project} from './acodex-healthz-launcher.mjs';
const sha='a'.repeat(40), id='12345678-1234-4234-8234-123456789abc';
const file=(path)=>{const b=Buffer.from('test');return {type:'file',path,encoding:'base64',
  content:b.toString('base64'),size:b.length,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')}};
const receipt=()=>({schema:'CAPITAL_AI_FEDERATED_HEALTHZ@1',requestId:id,expectedMainSha:sha,
  observedAt:new Date().toISOString(),readOnly:true,permissionExpansion:false,signedRuntimeIdentity:'NOT_PROVEN',
  status:'HTTP_SHA_CLAIM_MATCH_ONLY',reason:'HTTP_OK',runtimeSha:sha,httpStatus:200,buildBound:false});
test('cwd-independent exact main source, single invocation, plain receipt, cleanup',()=>{
  let path, calls=0;const lines=[];
  const get=p=>p.endsWith('/branches/main')?{commit:{sha}}:(assert.ok(p.endsWith('?ref='+sha)),file(p.split('/contents/')[1].split('?')[0]));
  assert.equal(run('local',{get,emit:l=>lines.push(l),invoke:(p,m,s)=>{
    path=p;calls++;assert.ok(existsSync(p));assert.equal(m,'local');assert.equal(s,sha);
    return {status:0,stdout:JSON.stringify({...receipt(),secret:'not retained'})};
  }}),0);
  assert.equal(calls,1);assert.equal(existsSync(path),false);
  assert.ok(lines.includes('SOURCE_INTEGRITY=VERIFIED'));
  assert.ok(lines.every(l=>!l.includes('\x1b')&&!l.includes('secret')));
});
test('blob drift, incorrect path and malformed input stop before invocation',()=>{
  assert.throws(()=>verifiedBlob({...file('x'),content:'YQ=='},'x'));
  assert.throws(()=>verifiedBlob(file('x'),'y'));
  let calls=0;
  assert.equal(run('local',{get:()=>({commit:{sha}}),emit:()=>{},invoke:()=>{calls++}}),2);
  assert.equal(calls,0);
});
test('federation requires actual run ID; transport failure preserves exit 2',()=>{
  assert.throws(()=>project(receipt(),sha,'federated',0));
  assert.equal(project({...receipt(),workflowRunId:12},sha,'federated',0).workflowRunId,12);
  assert.throws(()=>project(receipt(),sha,'local',2));
  assert.throws(()=>project({...receipt(),expectedMainSha:'b'.repeat(40)},sha,'local',0));
});
test('anchored semantic status and no green for HTTP claim or substring',()=>{
  assert.equal(classify('SOURCE_INTEGRITY=VERIFIED'),'verified');
  assert.equal(classify('HEALTHZ_STATUS=HTTP_SHA_CLAIM_MATCH_ONLY'),'review');
  assert.equal(classify('SIGNED_RUNTIME_IDENTITY=NOT_PROVEN'),'review');
  assert.equal(classify('HEALTHZ_STATUS=BLOCKED'),'error');
  assert.equal(classify('HEALTHZ_STATUS=STARTING'),'running');
  assert.equal(classify('prefix SOURCE_INTEGRITY=VERIFIED'),null);
});
