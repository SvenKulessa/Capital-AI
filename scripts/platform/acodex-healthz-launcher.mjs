// FEDERATED_HEALTHZ@1 / ACODE_ACOPY_INTEGRATION@1.
// Versioned foreground entrypoint: no checkout, new credential, scheduler or bridge.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'SvenKulessa/Capital-AI';
const SHA = /^[a-f0-9]{40}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const FILES = ['scripts/platform/federated-healthz.mjs','scripts/trust-runtime-readback.mjs'];
const STATES = Object.freeze({
  HTTP_SHA_CLAIM_MATCH_ONLY:'HTTP_OK',
  NOT_PROVEN_RUNTIME_SHA_DRIFT:'RUNTIME_SHA_DRIFT',
  NOT_PROVEN_HEALTH:'HEALTH_UNAVAILABLE',
  NOT_PROVEN_WORKFLOW_SHA:'WORKFLOW_SHA_MISMATCH',
  NOT_PROVEN_TRANSPORT:'DISPATCH_OR_READBACK_UNAVAILABLE',
});
const ENV = {...process.env, GH_PROMPT_DISABLED:'1', NO_COLOR:'1', GH_HOST:'github.com'};
function api(path) {
  return JSON.parse(execFileSync('gh',['api','--hostname','github.com',path],
    {env:ENV,encoding:'utf8',timeout:20000,maxBuffer:1024*1024,stdio:['ignore','pipe','ignore']}));
}
export function verifiedBlob(file, path) {
  if (file?.type!=='file' || file.path!==path || file.encoding!=='base64' ||
      typeof file.sha!=='string' || !SHA.test(file.sha) ||
      typeof file.content!=='string' || file.content.length>350000 ||
      !/^[A-Za-z0-9+/=\r\n]+$/.test(file.content)) throw Error('SOURCE_DENIED');
  const b=Buffer.from(file.content,'base64');
  if (b.length!==file.size || b.length>262144 ||
      createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==file.sha)
    throw Error('SOURCE_DENIED');
  return b;
}
// Only whole status lines and known enum values; existing ACOPY owns local TTY rendering.
// This program emits plain data only, including when NO_COLOR is unset.
export function classify(line) {
  if (/^(SOURCE_INTEGRITY=VERIFIED|HEALTHZ_STATUS=HTTP_SHA_CLAIM_MATCH_ONLY)$/.test(line))
    return line.startsWith('SOURCE_')?'verified':'review';
  if (/^(HEALTHZ_STATUS=NOT_PROVEN(?:_[A-Z_]+)?|DEVICE_SYNC=NOT_PROVEN|SIGNED_RUNTIME_IDENTITY=NOT_PROVEN)$/.test(line))
    return 'review';
  if (/^(HEALTHZ_STATUS=BLOCKED|SOURCE_INTEGRITY=BLOCKED)$/.test(line)) return 'error';
  if (/^HEALTHZ_STATUS=STARTING$/.test(line)) return 'running';
  return null;
}
export function project(p,sha,mode,exit) {
  if (!p || p.schema!=='CAPITAL_AI_FEDERATED_HEALTHZ@1' ||
      typeof p.requestId!=='string' || !UUID.test(p.requestId) || p.expectedMainSha!==sha ||
      p.readOnly!==true || p.permissionExpansion!==false || p.signedRuntimeIdentity!=='NOT_PROVEN' ||
      !Object.hasOwn(STATES,p.status) || p.reason!==STATES[p.status] ||
      typeof p.observedAt!=='string' || !Number.isFinite(Date.parse(p.observedAt)) ||
      Math.abs(Date.now()-Date.parse(p.observedAt))>300000) throw Error('RECEIPT_DENIED');
  const ok=p.status==='HTTP_SHA_CLAIM_MATCH_ONLY';
  if ((ok?0:2)!==exit) throw Error('RECEIPT_DENIED');
  if (ok && (p.runtimeSha!==sha || p.httpStatus!==200 ||
      (mode==='federated' && (!Number.isSafeInteger(p.workflowRunId)||p.workflowRunId<=0))))
    throw Error('RECEIPT_DENIED');
  if (p.status==='NOT_PROVEN_RUNTIME_SHA_DRIFT' &&
      (p.httpStatus!==200 || p.runtimeSha===sha)) throw Error('RECEIPT_DENIED');
  return {schema:p.schema,requestId:p.requestId,expectedMainSha:sha,
    observedAt:new Date(p.observedAt).toISOString(),status:p.status,reason:p.reason,
    readOnly:true,permissionExpansion:false,signedRuntimeIdentity:'NOT_PROVEN',
    httpStatus:p.httpStatus===200?200:null,
    runtimeSha:typeof p.runtimeSha==='string'&&SHA.test(p.runtimeSha)?p.runtimeSha:null,
    buildBound:typeof p.buildBound==='boolean'?p.buildBound:null,
    workflowRunId:Number.isSafeInteger(p.workflowRunId)&&p.workflowRunId>0?p.workflowRunId:null};
}
export function run(mode,{get=api,invoke=runChild,emit=console.log}={}) {
  if (!['local','federated'].includes(mode)) {emit('HEALTHZ_STATUS=BLOCKED');return 2;}
  emit('HEALTHZ_STATUS=STARTING');
  let dir;
  let sourced=false;
  try {
    const sha=get('repos/'+REPO+'/branches/main')?.commit?.sha;
    if (typeof sha!=='string'||!SHA.test(sha)) throw Error('MAIN_DENIED');
    dir=mkdtempSync(join(tmpdir(),'cai-healthz-'));
    for (const path of FILES) {
      const bytes=verifiedBlob(get('repos/'+REPO+'/contents/'+path+'?ref='+sha),path);
      const dest=join(dir,path);
      mkdirSync(dirname(dest),{recursive:true,mode:0o700});
      writeFileSync(dest,bytes,{mode:0o600,flag:'wx'});
    }
    sourced=true;
    emit('MAIN_SHA='+sha);
    emit('SOURCE_INTEGRITY=VERIFIED');
    const result=invoke(join(dir,FILES[0]),mode,sha);
    if (![0,2].includes(result.status)||typeof result.stdout!=='string'||result.stdout.length>8192)
      throw Error('RECEIPT_DENIED');
    const p=project(JSON.parse(result.stdout),sha,mode,result.status);
    emit('HEALTHZ_STATUS='+p.status);
    emit('SIGNED_RUNTIME_IDENTITY=NOT_PROVEN');
    emit(JSON.stringify(p));
    return result.status;
  } catch {
    if(!sourced) emit('SOURCE_INTEGRITY=BLOCKED');
    emit(sourced?'HEALTHZ_STATUS=NOT_PROVEN':'HEALTHZ_STATUS=BLOCKED');
    return 2;
  } finally {if(dir)rmSync(dir,{recursive:true,force:true});}
}
function runChild(path,mode,sha) {
  return spawnSync(process.execPath,[path,mode,sha],{env:ENV,encoding:'utf8',
    timeout:240000,maxBuffer:8192,stdio:['ignore','pipe','ignore']});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  process.exitCode=run(process.argv[2]??'local');
}
