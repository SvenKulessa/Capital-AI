import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
// Owner-only projection. Provider provenance is derived from fixed server readers,
// never from request JSON, client flags, or an inferred host admission.
import { reconcile } from './plugin-update-manager.mjs';
const sha = v => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v) && !/^0+$/.test(v) ? v : null;
const products = ['cai-act','capital-intelligence-mcp','cai-orchester','growth','vie','spe'];
export function projectPluginIntelligence({runtimeIdentity, analytics, engineEvidence, now} = {}) {
  const runtimeSha = runtimeIdentity?.evidence === 'RENDER_DEPLOYMENT_ENVIRONMENT' ? sha(runtimeIdentity.sourceSha) : null;
  const observed = typeof analytics?.observedAt === 'string' ? Date.parse(analytics.observedAt) : NaN;
  const analyticsVerified = analytics?.schema === 'CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1' &&
    analytics?.status === 'PROVIDER_READ_VERIFIED' && analytics?.private === true && analytics?.readOnly === true &&
    Number.isFinite(observed) && Number.isFinite(now) && observed <= now;
  const rows = products.map(product => ({
    product,
    // Render environment is only a source claim for CAPITAL MCP, not host or release proof.
    sourceSha: product === 'capital-intelligence-mcp' ? runtimeSha : null,
    sourceEvidence: product === 'capital-intelligence-mcp' && runtimeSha ? 'RENDER_ENVIRONMENT_CLAIM_ONLY' : 'NOT_PROVEN',
    ...reconcile({}),
    clientCatalog: 'NOT_PROVEN', artifact: 'NOT_PROVEN', hostRefresh: 'NOT_PROVEN'
  }));
  return Object.freeze({schema:'CAI_PLUGIN_INTELLIGENCE_OWNER@1',private:true,readOnly:true,authorityGranted:false,
    rows, engineEvidence:engineEvidence??unknown(),
    // No trusted host receipt reader is registered. Never infer update history from Render or discovery.
    updateHistory:Object.freeze({schema:'CAI_ACT_UPDATE_HISTORY@1',state:'NOT_PROVEN',rows:Object.freeze([]),authorityGranted:false,readOnly:true}), analytics:{state:!analyticsVerified?'NOT_PROVEN':now-observed>=14400000?'STALE':'CURRENT',
    observedAt:analyticsVerified?analytics.observedAt:null}, periodicRefreshActive:false});
}

// Read-only, single-entry ZIP subset. Never extract to disk.
const ZIP_LIMIT=262144, JSON_LIMIT=262144, AGE=86400000;
const entryName='plugin-live-discovery.json';
const digest=b=>createHash('sha256').update(b).digest('hex');
const fresh=(v,now)=>typeof v==='string'&&Number.isFinite(now)&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=now&&now-Date.parse(v)<=AGE;
function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
export function decodePluginEvidenceZip(zip,expectedDigest){
 if(!Buffer.isBuffer(zip)||zip.length<98||zip.length>ZIP_LIMIT||!/^sha256:[a-f0-9]{64}$/.test(expectedDigest||'')||'sha256:'+digest(zip)!==expectedDigest)throw Error('ARTIFACT_INTEGRITY');
 const end=zip.length-22;
 if(zip.readUInt32LE(end)!==0x06054b50||zip.readUInt16LE(end+4)||zip.readUInt16LE(end+6)||zip.readUInt16LE(end+8)!==1||zip.readUInt16LE(end+10)!==1||zip.readUInt16LE(end+20))throw Error('ZIP_DIRECTORY');
 const c=zip.readUInt32LE(end+16),length=zip.readUInt32LE(end+12);
 if(c+length!==end||c<30||length<46||zip.readUInt32LE(c)!==0x02014b50)throw Error('ZIP_DIRECTORY');
 const flags=zip.readUInt16LE(c+8),method=zip.readUInt16LE(c+10),compressed=zip.readUInt32LE(c+20),size=zip.readUInt32LE(c+24),nameLen=zip.readUInt16LE(c+28),extra=zip.readUInt16LE(c+30),comment=zip.readUInt16LE(c+32);
 if(flags&~0x080e||![0,8].includes(method)||!size||size>JSON_LIMIT||!compressed||compressed>ZIP_LIMIT||46+nameLen+extra+comment!==length||zip.readUInt16LE(c+34)||zip.readUInt32LE(c+42)!==0||((zip.readUInt32LE(c+38)>>>16)&0xf000)===0xa000||zip.subarray(c+46,c+46+nameLen).toString('utf8')!==entryName)throw Error('ZIP_ENTRY');
 if(zip.readUInt32LE(0)!==0x04034b50||zip.readUInt16LE(6)!==flags||zip.readUInt16LE(8)!==method||zip.readUInt16LE(26)!==nameLen||zip.subarray(30,30+nameLen).toString('utf8')!==entryName)throw Error('ZIP_LOCAL');
 const start=30+nameLen+zip.readUInt16LE(28),stop=start+compressed;
 if(stop>c||(!(flags&8)&&stop!==c)||((flags&8)&&![12,16].includes(c-stop)))throw Error('ZIP_BOUNDS');
 const crc=zip.readUInt32LE(c+16);
 if(flags&8){
  const d=stop+(c-stop===16?4:0);
  if((d!==stop&&zip.readUInt32LE(stop)!==0x08074b50)||zip.readUInt32LE(d)!==crc||zip.readUInt32LE(d+4)!==compressed||zip.readUInt32LE(d+8)!==size)throw Error('ZIP_DESCRIPTOR');
  for(const [offset,expected] of [[14,crc],[18,compressed],[22,size]])if(zip.readUInt32LE(offset)!==0&&zip.readUInt32LE(offset)!==expected)throw Error('ZIP_LOCAL_METADATA');
 }else if(zip.readUInt32LE(14)!==crc||zip.readUInt32LE(18)!==compressed||zip.readUInt32LE(22)!==size)throw Error('ZIP_LOCAL_METADATA');
 const bytes=method===0?zip.subarray(start,stop):inflateRawSync(zip.subarray(start,stop),{maxOutputLength:JSON_LIMIT});
 if(bytes.length!==size||crc32(bytes)!==crc)throw Error('ZIP_SIZE');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
const engines=['GIE','VIE','SPE'];
const unknown=()=>({state:'NOT_PROVEN',sourceSha:null,observedAt:null,candidates:[],remoteCatalog:'NOT_PROVEN',installationAllowed:false,authorityGranted:false});
export function projectEngineArtifact(value,expectedSha,now){
 const release=value?.release,remote=value?.remote;
 if(!sha(expectedSha)||release?.schema!=='CAPITAL_AI_ENGINE_RELEASE_EVIDENCE@1'||release.sourceSha!==expectedSha||!fresh(release.observedAt,now)||release.automaticInstall!==false||release.automaticActivation!==false||release.autoMerge!==false||release.additionalBudgetEur!==0||!Array.isArray(release.candidates)||release.candidates.length>3)return unknown();
 const candidates=[];
 for(const row of release.candidates){
  if(typeof row?.repository!=='string'||! /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(row.repository)||row.repository.length>200||!Array.isArray(row.engines)||!row.engines.length||row.engines.length>3||row.engines.some(e=>!engines.includes(e))||row.installAllowed!==false||row.activationAllowed!==false||row.commercialRights!=='NOT_PROVEN'||!fresh(row.observedAt,now))return unknown();
  const revision=sha(row.exactRevision),v=row.vulnerability;
  const bound=revision&&v?.source==='OSV'&&v.queryCommit===revision&&fresh(v.observedAt,now)&&v.securityApproved===false&&Array.isArray(v.advisoryIds)&&v.advisoryIds.length<=3000&&Array.isArray(v.cveIds)&&v.cveIds.length<=3000&&v.cveIds.every(x=>typeof x==='string'&&/^CVE-\d{4}-\d{4,}$/.test(x));
  const cveState=bound&&v.advisoryIds.length&&v.state==='ADVISORIES_FOUND'?'ADVISORIES_FOUND':bound&&v.complete===true&&!v.advisoryIds.length&&!v.cveIds.length&&v.state==='NO_MATCHES_REPORTED'?'NO_MATCHES_REPORTED':'NOT_PROVEN';
  candidates.push({repository:row.repository,engines:[...new Set(row.engines)],version:revision&&typeof row.version==='string'&&/^v?\d+\.\d+\.\d+$/.test(row.version)?row.version:null,releaseSha:revision,license:revision&&sha(row.licenseBlobSha)&&/^[a-f0-9]{64}$/.test(row.licenseDigest||'')&&typeof row.declaredLicense==='string'&&/^[A-Za-z0-9.+-]{1,40}$/.test(row.declaredLicense)?row.declaredLicense:null,cveState,cveIds:bound?[...new Set(v.cveIds)].slice(0,20):[],securityBlocked:cveState==='ADVISORIES_FOUND'||row.state==='SECURITY_BLOCKED',installationAllowed:false});
 }
 return {state:'ARTIFACT_OBSERVED',sourceSha:expectedSha,observedAt:release.observedAt,candidates,remoteCatalog:remote?.product==='cai-act'&&remote.kind==='REMOTE_SERVER'&&remote.state==='SERVER_CATALOG_OBSERVED'&&remote.clientCatalogVerified===false&&fresh(remote.observedAt,now)?'SERVER_OBSERVED_ONLY':'NOT_PROVEN',installationAllowed:false,authorityGranted:false};
}
const repo='https://api.github.com/repos/SvenKulessa/Capital-AI';
async function boundedBytes(response,max){
 if(!response.ok||!response.body?.getReader)throw Error('ARTIFACT_UNAVAILABLE');
 const reader=response.body.getReader(),chunks=[];let total=0;
 for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error('ARTIFACT_LIMIT');}chunks.push(value);}
 return Buffer.concat(chunks);
}
export async function readPluginEvidenceArtifact({sourceSha,token,fetchImpl=fetch,now=Date.now}={}){
 if(!sha(sourceSha)||typeof token!=='string'||!token.trim())return unknown();
 const signal=AbortSignal.timeout(8000),headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token.trim(),'X-GitHub-Api-Version':'2022-11-28'};
 const get=path=>fetchImpl(repo+path,{method:'GET',headers,redirect:'error',signal});
 const json=async path=>JSON.parse((await boundedBytes(await get(path),524288)).toString('utf8'));
 try{
  const runs=await json('/actions/workflows/daily-dependency-security-watch.yml/runs?branch=main&head_sha='+sourceSha+'&status=completed&per_page=5');
  const run=runs.workflow_runs?.[0];
  if(!Number.isSafeInteger(run?.id)||run.id<=0||run.head_sha!==sourceSha||run.head_branch!=='main'||run.repository?.id!==1293009324||run.head_repository?.id!==1293009324||!['.github/workflows/daily-dependency-security-watch.yml'].includes(run.path)||!['schedule','workflow_dispatch'].includes(run.event)||run.status!=='completed'||!['success','failure'].includes(run.conclusion)||!fresh(run.updated_at,now()))return unknown();
  const name='plugin-live-discovery-'+run.id;
  const list=await json('/actions/runs/'+run.id+'/artifacts?name='+name+'&per_page=10');
  const rows=list.artifacts;
  if(list.total_count!==1||!Array.isArray(rows)||rows.length!==1)return unknown();
  const a=rows[0];
  if(a.name!==name||a.expired!==false||!Number.isSafeInteger(a.id)||a.id<=0||!Number.isSafeInteger(a.size_in_bytes)||a.size_in_bytes<=0||a.size_in_bytes>ZIP_LIMIT||!/^sha256:[a-f0-9]{64}$/.test(a.digest||'')||!fresh(a.created_at,now()))return unknown();
  if(!a.workflow_run||a.workflow_run.id!==run.id||a.workflow_run.head_sha!==sourceSha||a.workflow_run.repository_id!==1293009324||a.workflow_run.head_repository_id!==1293009324||a.workflow_run.head_branch!=='main')return unknown();
  const redirect=await fetchImpl(repo+'/actions/artifacts/'+a.id+'/zip',{method:'GET',headers,redirect:'manual',signal});
  if(redirect.status!==302)return unknown();
  const target=new URL(redirect.headers.get('location'));
  if(target.protocol!=='https:'||target.username||target.password||target.port||!(/^[a-z0-9-]+\.blob\.core\.windows\.net$/.test(target.hostname)||/^[a-z0-9-]+\.actions\.githubusercontent\.com$/.test(target.hostname)))return unknown();
  const zip=await boundedBytes(await fetchImpl(target.href,{method:'GET',redirect:'error',signal}),ZIP_LIMIT);
  if(zip.length!==a.size_in_bytes)return unknown();
  return projectEngineArtifact(decodePluginEvidenceZip(zip,a.digest),sourceSha,now());
 }catch{return unknown();}
}
