#!/usr/bin/env node
// CAPITAL_AI_RUSTI_SNAPSHOT_READBACK@1 — local operator-only, fixed GET paths.
// Derived from the existing GA4 Render config diagnostic contract; no provider write.
import { pathToFileURL } from 'node:url';

const BASE_SHA = '4884b5889d9a8143c0e6168d97c7b0638bb385f3';
const OWNER = 'tea-d90o4rj7uimc739i86ug';
const SERVICE = 'srv-dc83ipnlot8c73fc3pag';
const DISK = 'dsk-dc83ipvlot8c73fc3q0g';
const MOUNT = '/var/lib/capital-ai-agent';
const ORIGIN = 'https://api.render.com/v1';
const PATHS = Object.freeze({service: `/services/${SERVICE}`, disk: `/disks/${DISK}`, snapshots: `/disks/${DISK}/snapshots`});
const LIMIT = 65536;
const MAX_ROWS = 128;
const STATUS_CODES = Object.freeze({401:'HTTP_401_UNAUTHORIZED',403:'HTTP_403_FORBIDDEN',404:'HTTP_404_NOT_FOUND',410:'HTTP_410_GONE',429:'HTTP_429_RATE_LIMITED'});
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
class SafeFailure extends Error { constructor(code, stage) { super(code); this.code = code; this.stage = stage; } }
const reject = (code, stage) => { throw new SafeFailure(code, stage); };
const safeReceipt = (status, reason, stage, extra = {}) => ({
  schema:'CAPITAL_AI_RUSTI_SNAPSHOT_READBACK@1', sourceBaseline:BASE_SHA,
  workspaceId:OWNER, serviceId:SERVICE, diskId:DISK,
  status, reason, stage, snapshotCount:null, snapshotTimesUtc:[],
  backupIntegrity:'NOT_PROVEN', restore:'NOT_PROVEN', retirement:'HOLD', ...extra
});
function tokenFrom(env) {
  const values = ['RENDER_API_KEY','RENDER_API_TOKEN','RENDER_API'].map(k => env[k]).filter(x => x !== undefined && x !== '');
  if (!values.length) reject('RENDER_API_NOT_CONFIGURED','admission');
  if (values.some(x => typeof x !== 'string' || !/^[\x21-\x7e]{1,4096}$/.test(x))) reject('RENDER_CREDENTIAL_INVALID','admission');
  if (new Set(values).size !== 1) reject('RENDER_CREDENTIAL_AMBIGUOUS','admission');
  return values[0];
}
async function readJson(stage, token, fetchImpl) {
  const url = ORIGIN + PATHS[stage];
  let response;
  try { response = await fetchImpl(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(8000)}); }
  catch { reject('RENDER_API_UNAVAILABLE',stage); }
  const cancel = async () => { try { await response?.body?.cancel(); } catch {} };
  if (!response || !Number.isInteger(response.status)) reject('RENDER_RESPONSE_INVALID',stage);
  if (response.redirected || (response.url && response.url !== url) || (response.status >= 300 && response.status < 400) || response.type === 'opaqueredirect') {
    await cancel(); reject('RENDER_REDIRECT_REJECTED',stage);
  }
  // Render documents 201 for the GET snapshot list; other two GETs are 200.
  if (response.status !== (stage === 'snapshots' ? 201 : 200)) {
    await cancel(); reject(STATUS_CODES[response.status] || 'RENDER_HTTP_UNEXPECTED',stage);
  }
  const length = response.headers?.get?.('content-length');
  if (length != null && (!/^\d+$/.test(length) || Number(length) > LIMIT)) { await cancel(); reject('RENDER_RESPONSE_LIMIT',stage); }
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers?.get?.('content-type') || '')) { await cancel(); reject('RENDER_RESPONSE_INVALID',stage); }
  let reader, size = 0, data = '';
  try {
    reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8',{fatal:true});
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > LIMIT) reject('RENDER_RESPONSE_LIMIT',stage);
      data += decoder.decode(value,{stream:true});
    }
    data += decoder.decode();
    return JSON.parse(data);
  } catch (e) {
    try { await reader?.cancel(); } catch {}
    if (e instanceof SafeFailure) throw e;
    reject('RENDER_RESPONSE_INVALID',stage);
  } finally { reader?.releaseLock(); }
}
function validateService(x) {
  if (!isObject(x) || x.id !== SERVICE || x.ownerId !== OWNER || x.name !== 'capital-ai-rusti-http' || x.type !== 'private_service' || x.serviceDetails?.region !== 'frankfurt') reject('SERVICE_SCOPE_MISMATCH','service');
  if (x.suspended !== 'suspended' || x.autoDeploy !== 'no' || x.serviceDetails?.numInstances !== 1) reject('SERVICE_STATE_MISMATCH','service');
  const d=x.serviceDetails?.disk;
  if (!isObject(d) || d.id !== DISK || d.name !== 'rusti-http-data' || d.mountPath !== MOUNT || d.sizeGB !== 5) reject('DISK_SCOPE_MISMATCH','service');
}
function validateDisk(x) {
  if (!isObject(x) || x.id !== DISK || x.serviceId !== SERVICE || x.name !== 'rusti-http-data' || x.mountPath !== MOUNT || x.sizeGB !== 5) reject('DISK_SCOPE_MISMATCH','disk');
}
function utcTimestamp(s) {
  if (typeof s !== 'string') reject('SNAPSHOT_SCHEMA_INVALID','snapshots');
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(s);
  if (!m) reject('SNAPSHOT_SCHEMA_INVALID','snapshots');
  const [y,mo,d,h,mi,se]=m.slice(1,7).map(Number);
  const leap=y%4===0&&(y%100!==0||y%400===0);
  if (y<2000||y>2099||mo<1||mo>12||d<1||d>[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][mo-1]||h>23||mi>59||se>59) reject('SNAPSHOT_SCHEMA_INVALID','snapshots');
  if(m[8]!=='Z' && (+m[8].slice(1,3)>23||+m[8].slice(4)>59)) reject('SNAPSHOT_SCHEMA_INVALID','snapshots');
  const t=Date.parse(s);
  if (!Number.isFinite(t)) reject('SNAPSHOT_SCHEMA_INVALID','snapshots');
  return new Date(t).toISOString();
}
function summarize(rows) {
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) reject('SNAPSHOT_SCHEMA_INVALID','snapshots');
  const seen=new Set(), instances=new Set(), times=[];
  for(const row of rows) {
    if(!isObject(row)||typeof row.snapshotKey!=='string'||row.snapshotKey.length<1||row.snapshotKey.length>8192||typeof row.instanceId!=='string'||row.instanceId.length<1||row.instanceId.length>256) reject('SNAPSHOT_SCHEMA_INVALID','snapshots');
    const key=JSON.stringify([row.instanceId,row.snapshotKey]);
    if(seen.has(key)) reject('SNAPSHOT_DUPLICATE','snapshots');
    seen.add(key); instances.add(row.instanceId); times.push(utcTimestamp(row.createdAt));
  }
  return {snapshotCount:rows.length,snapshotTimesUtc:times.sort(),instanceCount:instances.size};
}
export async function runSnapshotReadback(env=process.env,fetchImpl=fetch) {
  try {
    const token=tokenFrom(env);
    validateService(await readJson('service',token,fetchImpl));
    validateDisk(await readJson('disk',token,fetchImpl));
    const result=summarize(await readJson('snapshots',token,fetchImpl));
    return safeReceipt('VERIFIED',result.snapshotCount ? 'SNAPSHOT_METADATA_READ' : 'SNAPSHOT_LIST_EMPTY','snapshots',result);
  } catch(e) { return e instanceof SafeFailure ? safeReceipt('BLOCKED',e.code,e.stage) : safeReceipt('BLOCKED','RENDER_API_UNAVAILABLE','unknown'); }
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result=process.argv.length===2 ? await runSnapshotReadback() : safeReceipt('BLOCKED','CLI_ARGUMENTS_NOT_ALLOWED','admission');
  process.stdout.write(JSON.stringify(result)+'\n');
  process.exitCode=result.status==='VERIFIED'?0:10;
}
