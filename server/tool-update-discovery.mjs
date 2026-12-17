import { createHash } from 'node:crypto';
import { dependencyEvidence, catalogDigest, reconcile } from '../shared/plugin-update-manager.mjs';
// Read-only update discovery. Registry/GitHub metadata is not a verified binary or a release approval.
const NPM = 'https://registry.npmjs.org/';
const GH = 'https://api.github.com/repos/';
const SHA = /^[a-f0-9]{40}$/;
const INTEGRITY = /^sha512-[A-Za-z0-9+/]{86}==$/;
const PACKAGE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i;
const GH_REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const RELEASE_TAG = /^v?[0-9]+\.[0-9]+\.[0-9]+(?:[-.][a-zA-Z0-9.-]+)?$/;

export const DISCOVERY_LIMITS = Object.freeze({ npm: 48, actions: 8 });
const parseVersion = value => {
  const found = typeof value === 'string' && /^([0-9]+)\.([0-9]+)\.([0-9]+)$/.exec(value);
  return found ? found.slice(1).map(Number) : null;
};
export function newerStableVersion(current, candidate) {
  const left = parseVersion(current), right = parseVersion(candidate);
  if (!left || !right) return null;
  for (let i = 0; i < 3; i++) {
    if (right[i] !== left[i]) return right[i] > left[i];
  }
  return false;
}
export function evaluateNpmCandidate(row, metadata) {
  const latest = metadata?.version, dist = metadata?.dist;
  if (!row || !PACKAGE.test(row.name) || metadata?.name !== row.name ||
      typeof latest !== 'string' || !SHA.test(dist?.shasum || '') ||
      !INTEGRITY.test(dist?.integrity || '')) {
    return { state: 'NOT_PROVEN', reason: 'MISSING_REGISTRY_SHA_AND_SHA512',
      latestVersion: typeof latest === 'string' ? latest : null };
  }
  const newer = newerStableVersion(row.version, latest);
  if (newer === null) return { state: 'REVIEW_REQUIRED', reason: 'NON_STABLE_OR_UNRESOLVED_VERSION',
    latestVersion: latest, latestLicenseDeclared: typeof metadata.license === 'string' ? metadata.license : null };
  if (!newer) return { state: 'CURRENT_OR_NEWER', checkedVersion: latest, latestVersion: latest,
    latestLicenseDeclared: typeof metadata.license === 'string' ? metadata.license : null };
  return {
    state: 'UPDATE_CANDIDATE', version: latest, latestVersion: latest,
    latestLicenseDeclared: typeof metadata.license === 'string' ? metadata.license : null,
    sha: dist.shasum,
    integrity: dist.integrity, source: 'NPM_REGISTRY_METADATA',
    verification: 'HASH_DECLARED_NOT_TARBALL_VERIFIED',
  };
}
export function evaluateActionCandidate(row, releaseTag, commitSha) {
  if (!row || !SHA.test(row.revisionSha || '') ||
      !RELEASE_TAG.test(releaseTag || '') || !SHA.test(commitSha || '')) {
    return { state: 'NOT_PROVEN', reason: 'INVALID_RELEASE_OR_COMMIT_SHA' };
  }
  if (commitSha === row.revisionSha) return { state: 'CURRENT_OR_NEWER', checkedVersion: releaseTag,
    latestVersion: releaseTag };
  const newer = newerStableVersion(String(row.version || '').replace(/^v/, ''), releaseTag.replace(/^v/, ''));
  if (newer !== true) return { state: 'REVIEW_REQUIRED', version: releaseTag, latestVersion: releaseTag,
    sha: commitSha, reason: 'UNORDERED_OR_CHANGED_PIN' };
  return {
    state: 'UPDATE_CANDIDATE', version: releaseTag, latestVersion: releaseTag, sha: commitSha,
    source: 'GITHUB_RELEASE_REF_AND_COMMIT',
    verification: 'REPO_COMMIT_EXISTS_CODE_REVIEW_REQUIRED',
  };
}
async function boundedJson(fetchImpl, url, maxBytes = 90_000) {
  const response = await fetchImpl(url, {
    method: 'GET', redirect: 'error',
    headers: { Accept: url.startsWith(GH) ? 'application/vnd.github+json' : 'application/json' },
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok || !response.body?.getReader) throw new Error('UPDATE_SOURCE_UNAVAILABLE');
  const reader = response.body.getReader();
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('UPDATE_SOURCE_TOO_LARGE');
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function mapBounded(items, concurrency, fn) {
  const output = new Array(items.length);
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    for (;;) {
      const i = index++;
      if (i >= items.length) break;
      try { output[i] = await fn(items[i]); }
      catch { output[i] = { state: 'NOT_PROVEN', reason: 'UPDATE_SOURCE_UNAVAILABLE' }; }
    }
  }));
  return output;
}
async function actionCommitSha(fetchImpl, repo, tag) {
  if (!GH_REPO.test(repo) || !RELEASE_TAG.test(tag)) throw new Error('INVALID_ACTION_REF');
  const base = GH + repo + '/';
  const ref = await boundedJson(fetchImpl, base + 'git/ref/tags/' + encodeURIComponent(tag));
  let obj = ref?.object;
  for (let i = 0; i < 2 && obj?.type === 'tag'; i++) {
    if (!SHA.test(obj.sha || '')) throw new Error('INVALID_TAG');
    obj = (await boundedJson(fetchImpl, base + 'git/tags/' + obj.sha)).object;
  }
  if (obj?.type !== 'commit' || !SHA.test(obj.sha || '')) throw new Error('NOT_COMMIT');
  const commit = await boundedJson(fetchImpl, base + 'commits/' + obj.sha, 100_000);
  if (commit?.sha !== obj.sha) throw new Error('INVALID_COMMIT_PROVENANCE');
  return obj.sha;
}

export async function discoverRepositoryUpdates({ entries, sourceSha, blockedUpdates = [], fetchImpl = fetch, now = Date.now } = {}) {
  if (!SHA.test(sourceSha || '') || !Array.isArray(entries)) throw new Error('UPDATE_INVALID_SNAPSHOT');
  const npm = entries.filter(row => row.id?.startsWith('npm:') &&
    ['NPM_RUNTIME', 'NPM_DEVTOOL', 'NPM_PRODUCTION_BOUNDARY', 'NPM_SECURITY_PATCH'].includes(row.kind) &&
    PACKAGE.test(row.name || '')).sort((a, b) => a.id.localeCompare(b.id));
  // Scan the most security-relevant runtime dependencies before build-only packages.
  npm.sort((a, b) => {
    const priority = r => r.kind === 'NPM_RUNTIME' || r.kind === 'NPM_PRODUCTION_BOUNDARY' ? 0 : 1;
    return priority(a) - priority(b) || a.id.localeCompare(b.id);
  });
  const actions = entries.filter(row => row.kind === 'GITHUB_ACTION_PIN' &&
    SHA.test(row.revisionSha || '') && GH_REPO.test(row.actionRepository || ''))
    .sort((a, b) => a.id.localeCompare(b.id));
  const npmSelected = npm.slice(0, DISCOVERY_LIMITS.npm);
  const actionSelected = actions.slice(0, DISCOVERY_LIMITS.actions);
  const npmResult = await mapBounded(npmSelected, 6, async row => {
    const manifest = await boundedJson(fetchImpl, NPM + encodeURIComponent(row.name) + '/latest');
    return evaluateNpmCandidate(row, manifest);
  });
  const actionResult = await mapBounded(actionSelected, 3, async row => {
    const release = await boundedJson(fetchImpl, GH + row.actionRepository + '/releases/latest');
    const tag = release?.tag_name;
    if (!RELEASE_TAG.test(tag || '')) return { state: 'NOT_PROVEN', reason: 'NO_STABLE_RELEASE_TAG' };
    return evaluateActionCandidate(row, tag, await actionCommitSha(fetchImpl, row.actionRepository, tag));
  });
  const holds = new Map((Array.isArray(blockedUpdates) ? blockedUpdates : [])
    .filter(hold => hold?.name && hold?.version && hold?.state === 'BLOCKED')
    .map(hold => [hold.name + '@' + hold.version, hold]));
  const blockCandidate = (row, value) => {
    const hold = holds.get(row.name + '@' + (value?.latestVersion || value?.version));
    if (!hold || value.state !== 'UPDATE_CANDIDATE') return value;
    return { ...value, state: 'BLOCKED', reason: hold.reasonCode || 'SECURITY_REVIEW_BLOCKED',
      evidencePath: hold.evidencePath, latestVersion: value.latestVersion,
      verification: 'METADATA_ONLY_BINARY_SECURITY_REVIEW_REQUIRED' };
  };
  const findings = [
    ...npmSelected.map((row, i) => ({ id: row.id, name: row.name, kind: row.kind, installed: row.version, ...blockCandidate(row, npmResult[i]) })),
    ...actionSelected.map((row, i) => ({ id: row.id, name: row.name, kind: row.kind, installed: row.version, installedSha: row.revisionSha, ...actionResult[i] })),
  ];
  return {
    schema: 'CAPITAL_AI_TOOL_UPDATES@1',
    sourceSha, observedAt: new Date(now()).toISOString(),
    metadataOnly: true, autoApply: false, autoMerge: false,
    coverage: { npmTotal: npm.length, npmChecked: npmSelected.length,
      actionTotal: actions.length, actionChecked: actionSelected.length },
    findings, candidates: findings.filter(x => x.state === 'UPDATE_CANDIDATE').length,
    requiresReview: findings.filter(x => x.state === 'REVIEW_REQUIRED').length,
  };
}

/** Bounded public discovery for NEW content tools. Metadata never constitutes a commercial grant. */
export const ENGINE_DISCOVERY_TOPICS = Object.freeze({
  GIE:Object.freeze(['seo','marketing-automation','analytics','content-generation']),
  VIE:Object.freeze(['webgpu','3d-rendering','video-editing','text-to-speech','speech-recognition']),
  SPE:Object.freeze(['social-media','video-editing','oauth']),
  CINEMATIC:Object.freeze(['opentimelineio','ffmpeg','storyboard'])
});
export const GROWTH_TOOL_TOPICS = Object.freeze([...new Set(['webgpu','3d-rendering','video-editing','mcp-server','content-generation',...Object.values(ENGINE_DISCOVERY_TOPICS).flat()])]);
const enginesForTopic=topic=>Object.entries(ENGINE_DISCOVERY_TOPICS).filter(([,topics])=>topics.includes(topic)).map(([engine])=>engine);
const PERMISSIVE = new Set(['MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC','MPL-2.0']);
export async function discoverGrowthTools({fetchImpl=fetch,now=Date.now}={}) {
  const observedAt=new Date(now()).toISOString();
  const rows=await mapBounded(GROWTH_TOOL_TOPICS,2,async topic=>{
    const url=new URL('https://api.github.com/search/repositories');
    url.searchParams.set('q','topic:'+topic+' archived:false fork:false stars:>=20');
    url.searchParams.set('sort','updated');url.searchParams.set('order','desc');url.searchParams.set('per_page','8');
    try {
      const response=await boundedJson(fetchImpl,url.href,350000);
      if(!Array.isArray(response.items))throw Error('DISCOVERY_INVALID');
      const candidates=response.items.slice(0,8).filter(item=>GH_REPO.test(item?.full_name||'')&&item.archived===false&&item.fork===false)
        .map(item=>{
          const license=typeof item.license?.spdx_id==='string'&&/^[A-Za-z0-9.+-]{1,40}$/.test(item.license.spdx_id)?item.license.spdx_id:null;
          return {repository:item.full_name,officialUrl:'https://github.com/'+item.full_name,
            declaredLicense:license,topic,engines:enginesForTopic(topic),commercialCandidate:PERMISSIVE.has(license),
            state:PERMISSIVE.has(license)?'REVIEW_REQUIRED':'BLOCKED_UNKNOWN_OR_COMPLEX_LICENSE',
            exactRevision:null,artifactDigest:null,commercialRights:'NOT_PROVEN',outputRights:'NOT_PROVEN',
            installAllowed:false,activationAllowed:false};
        });
      return {topic,status:'METADATA_OBSERVED',candidates};
    } catch {return {topic,status:'NOT_PROVEN',candidates:[]};}
  });
  const byRepo=new Map();
  for(const candidate of rows.flatMap(row=>row.candidates||[])){const key=candidate.repository.toLowerCase();const prior=byRepo.get(key);if(!prior)byRepo.set(key,candidate);else{prior.engines=[...new Set([...prior.engines,...candidate.engines])];if(prior.declaredLicense!==candidate.declaredLicense){prior.declaredLicense=null;prior.commercialCandidate=false;prior.state='BLOCKED_UNKNOWN_OR_COMPLEX_LICENSE';}}}
  const candidates=[...byRepo.values()];
  return {schema:'CAPITAL_AI_GROWTH_TOOL_RADAR@1',observedAt,metadataOnly:true,automaticInstall:false,
    publicPublishAllowed:false,paidProviderCalls:0,topics:rows.map(({topic,status})=>({topic,status})),candidates};
}

// Freshness is observation coverage, not proof that all technologies are current.
export function assessGrowthRadarFreshness(report, now=Date.now()) {
  const maxAgeMs=24*60*60*1000;
  const observed=Date.parse(report?.observedAt);
  const ageMs=now-observed;
  const topics=ENGINE_DISCOVERY_TOPICS.GIE;
  const rows=Array.isArray(report?.topics)?report.topics:[];
  const valid=report?.schema==='CAPITAL_AI_GROWTH_TOOL_RADAR@1'&&report.metadataOnly===true&&report.automaticInstall===false&&report.publicPublishAllowed===false&&Number.isFinite(ageMs)&&ageMs>=0;
  const coverage=topics.map(topic=>({topic,observed:valid&&rows.filter(r=>r?.topic===topic).length===1&&rows.some(r=>r.topic===topic&&r.status==='METADATA_OBSERVED')}));
  return {state:!valid?'NOT_PROVEN':ageMs>maxAgeMs?'STALE':coverage.every(r=>r.observed)?'METADATA_CURRENT':'PARTIAL',ageMs:valid?ageMs:null,maxAgeMs,coverage,releaseCurrency:'NOT_PROVEN',autoInstall:false,autoMerge:false};
}

const liveEngines=['GIE','VIE','SPE'];
const validSha=x=>typeof x==='string'&&SHA.test(x)&&!/^0+$/.test(x);
const stableTag=x=>typeof x==='string'&&/^v?\d+\.\d+\.\d+$/.test(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
// OSV is a public advisory lookup, not an artifact scan or a clearance.
export async function readCommitVulnerabilities({commit,fetchImpl=fetch,now=Date.now}={}){
 const observedAt=new Date(now()).toISOString();
 const base={source:'OSV',queryCommit:validSha(commit)?commit:null,observedAt,state:'NOT_PROVEN',complete:false,advisoryIds:[],cveIds:[],securityApproved:false};
 if(!base.queryCommit)return base;
 const advisories=new Set(),cves=new Set(),tokens=new Set();
 let token;
 const result=(complete)=>({...base,complete,state:advisories.size?'ADVISORIES_FOUND':complete?'NO_MATCHES_REPORTED':'NOT_PROVEN',advisoryIds:[...advisories].sort(),cveIds:[...cves].sort()});
 try{
  for(let page=0;page<3;page++){
   const payload={commit,...(token?{page_token:token}:{})};
   const response=await fetchImpl('https://api.osv.dev/v1/query',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(6500)});
   if(!response.ok||!response.body?.getReader)return result(false);
   const reader=response.body.getReader(),chunks=[];let size=0;
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>500000){await reader.cancel();return result(false);}chunks.push(value);}
   const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['vulns','next_page_token'].includes(k)))return result(false);
   const rows=data.vulns===undefined?[]:data.vulns;
   if(!Array.isArray(rows)||rows.length>1000)return result(false);
   for(const row of rows){
    if(typeof row?.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(row.id))return result(false);
    advisories.add(row.id);
    for(const id of [row.id,...(Array.isArray(row.aliases)?row.aliases.slice(0,100):[])])if(typeof id==='string'&&/^CVE-\d{4}-\d{4,}$/.test(id))cves.add(id);
   }
   if(data.next_page_token===undefined||data.next_page_token==='')return result(true);
   token=data.next_page_token;
   if(typeof token!=='string'||token.length>4096||tokens.has(token))return result(false);
   tokens.add(token);
  }
 }catch{/* No source response or incomplete pagination is not a clean scan. */}
 return result(false);
}
// Bounded public metadata only; no download, install, tool call or host authorization.
export async function discoverEngineReleaseEvidence({radar,watch,sourceSha,fetchImpl=fetch,now=Date.now}={}){
 const timestamp=now(),observedAt=new Date(timestamp).toISOString();
 if(!validSha(sourceSha)||watch?.schema!=='CAPITAL_AI_DAILY_DEPENDENCY_EVIDENCE@1'||watch.sourceSha!==sourceSha||radar?.schema!=='CAPITAL_AI_GROWTH_TOOL_RADAR@1'||radar.metadataOnly!==true||radar.automaticInstall!==false||!Array.isArray(radar.candidates)||radar.candidates.length>120||!Number.isFinite(Date.parse(radar.observedAt))||Date.parse(radar.observedAt)>timestamp||timestamp-Date.parse(radar.observedAt)>86400000)throw Error('INVALID_E08_INPUT');
 const selected=new Map();
 for(const engine of liveEngines){
  const row=radar.candidates.find(c=>Array.isArray(c?.engines)&&c.engines.includes(engine)&&c.commercialCandidate===true&&typeof c.repository==='string'&&GH_REPO.test(c.repository)&&c.repository.split('/').every(x=>x!=='.'&&x!=='..'));
  if(row){const key=row.repository.toLowerCase();if(!selected.has(key))selected.set(key,{repository:row.repository,engines:[]});selected.get(key).engines.push(engine);}
 }
 const candidates=await mapBounded([...selected.values()],1,async row=>{
  const base=GH+row.repository+'/';
  const empty={...row,observedAt,version:null,exactRevision:null,declaredLicense:null,artifactDigest:null,licenseBlobSha:null,licenseDigest:null,releaseState:'NOT_PROVEN',candidateCveState:'NOT_PROVEN'};
  let value=empty;
  try{
   const release=await boundedJson(fetchImpl,base+'releases/latest',100000);
   if(release.draft!==false||release.prerelease!==false||!stableTag(release.tag_name))throw Error('NO_STABLE_RELEASE');
   const revision=await actionCommitSha(fetchImpl,row.repository,release.tag_name);
   value={...empty,version:release.tag_name,exactRevision:revision,releaseState:'RELEASE_COMMIT_OBSERVED'};
   const license=await boundedJson(fetchImpl,base+'license?ref='+revision,160000);
   if(!validSha(license.sha)||license.encoding!=='base64'||typeof license.content!=='string'||license.content.length>150000)throw Error('LICENSE_UNAVAILABLE');
   const encoded=license.content.replace(/\s/g,'');
   if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('LICENSE_INVALID');
   const bytes=Buffer.from(encoded,'base64');
   const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
   if(blob!==license.sha)throw Error('LICENSE_BLOB_MISMATCH');
   value={...value,licenseBlobSha:blob,licenseDigest:digest(bytes),declaredLicense:typeof license.license?.spdx_id==='string'&&/^[A-Za-z0-9.+-]{1,40}$/.test(license.license.spdx_id)?license.license.spdx_id:null};
  }catch{/* preserve partial observations; no implicit approval */}
  const vulnerability=await readCommitVulnerabilities({commit:value.exactRevision,fetchImpl,now:()=>timestamp});
  const candidate={...value,candidateCveState:vulnerability.state,vulnerability,...(vulnerability.advisoryIds.length?{state:'BLOCKED'}:{})};
  return {...candidate,...dependencyEvidence({candidate,watch,sourceSha,now:timestamp})};
 });
 return {schema:'CAPITAL_AI_ENGINE_RELEASE_EVIDENCE@1',sourceSha,observedAt,coverage:liveEngines.map(engine=>({engine,selected:[...selected.values()].some(x=>x.engines.includes(engine))})),repositoryAudit:watch.npmAudit==='success'?'PASS_REPOSITORY_ONLY':watch.npmAudit==='failure'?'FAIL_REPOSITORY_ONLY':'NOT_PROVEN',candidates,automaticInstall:false,automaticActivation:false,autoMerge:false,additionalBudgetEur:0};
}
// Fixed existing public endpoint. A server observation is not a ChatGPT host observation.
export async function readPublicMcpCatalog({fetchImpl=fetch,now=Date.now}={}){
 const empty={product:'cai-act',observedAt:new Date(now()).toISOString(),kind:'REMOTE_SERVER',sourceSha:null,clientCatalogVerified:false,execution:'NOT_EXECUTED',state:'NOT_PROVEN',tools:[]};
 try{
  const response=await fetchImpl('https://capital-ai.online/api/cai-act/public/mcp',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}}),signal:AbortSignal.timeout(6500)});
  if(!response.ok||!response.body?.getReader)return empty;
  const reader=response.body.getReader(),chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>90000){await reader.cancel();return empty;}chunks.push(value);}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(body.jsonrpc!=='2.0'||body.id!==1||body.error||body.result?.nextCursor||!Array.isArray(body.result?.tools)||body.result.tools.length>100)return empty;
  const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  const tools=body.result.tools.map(t=>{if(!t?.inputSchema||t.inputSchema.type!=='object')throw Error('INVALID_SCHEMA');return {name:t.name,schemaSha256:digest(JSON.stringify(canonical(t.inputSchema))) };});
  return {...empty,state:'SERVER_CATALOG_OBSERVED',tools,catalogSha256:catalogDigest(tools)};
 }catch{return empty;}
}

// Owner-triggered CAI-ACT discovery. GitHub release metadata is not admission.
export async function readCaiActUpdateStatus({fetchImpl=fetch,now=Date.now}={}){
 const base={schema:'CAI_ACT_UPDATE_STATUS@1',observedAt:new Date(now()).toISOString(),serverVersion:null,releaseVersion:null,releaseSourceSha:null,versionState:'NOT_PROVEN',catalogSha256:null,uiSha256:null,uiIntegrity:'NOT_PROVEN',artifactSha256:null,artifactIntegrity:'NOT_PROVEN',securityState:'NOT_PROVEN',hostState:'NOT_PROVEN',authorityGranted:false,readOnly:true,automaticHostRefresh:false,additionalBudgetEur:0};
 const out={...base};
 const remote=await readPublicMcpCatalog({fetchImpl,now});
 if(remote.state==='SERVER_CATALOG_OBSERVED')out.catalogSha256=remote.catalogSha256;
 // Same fixed endpoint; no caller URL or credentials. Bound the complete UI response.
 const rpc=async(method,params,id)=>{
  const response=await fetchImpl('https://capital-ai.online/api/cai-act/public/mcp',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params}),signal:AbortSignal.timeout(6500)});
  if(!response.ok||!response.body?.getReader)throw Error('MCP_UNAVAILABLE');
  const reader=response.body.getReader(),chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>750000){await reader.cancel();throw Error('MCP_LIMIT');}chunks.push(value);}
  const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(b.jsonrpc!=='2.0'||b.id!==id||b.error)throw Error('MCP_RESPONSE');return b.result;
 };
 try{
  const v=await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'cai-act-owner-reader',version:'1.0.0'}},2);
  if(stableTag(v?.serverInfo?.version)&&v.serverInfo.name==='cai-act-public')out.serverVersion=v.serverInfo.version.replace(/^v/,'');
  const list=await rpc('resources/list',{},3);
  const items=list?.resources;
  if(!list?.nextCursor&&Array.isArray(items)&&items.length===1&&/^ui:\/\/cai-act\/control-center\/[a-f0-9]{64}\.html$/.test(items[0]?.uri||'')){
   const uri=items[0].uri;
   const reply=await rpc('resources/read',{uri},4);
   const item=reply?.contents?.[0];
   if(reply?.contents?.length===1&&item?.uri===uri&&item.mimeType==='text/html;profile=mcp-app'&&typeof item.text==='string'){
    const actual=digest(item.text);out.uiSha256=actual;out.uiIntegrity=uri.endsWith(actual+'.html')?'SERVER_BYTES_MATCH':'DIGEST_MISMATCH';
   }
  }
 }catch{/* partial observations only */}
 try{
  const releases=await boundedJson(fetchImpl,GH+'SvenKulessa/Capital-AI/releases?per_page=20',250000);
  const rows=Array.isArray(releases)?releases.filter(x=>x?.draft===false&&x?.prerelease===false&&/^cai-act-v\d+\.\d+\.\d+$/.test(x.tag_name||'')):[];
  rows.sort((a,b)=>{const x=a.tag_name.slice('cai-act-v'.length),y=b.tag_name.slice('cai-act-v'.length);return newerStableVersion(x,y)===true?1:newerStableVersion(y,x)===true?-1:0;});
  const release=rows[0];
  if(release){
   const version=release.tag_name.slice('cai-act-v'.length);
   const repo=GH+'SvenKulessa/Capital-AI/';
   const ref=await boundedJson(fetchImpl,repo+'git/ref/tags/'+encodeURIComponent(release.tag_name));
   let obj=ref?.object;
   for(let i=0;i<2&&obj?.type==='tag';i++){if(!validSha(obj.sha))throw Error('TAG');obj=(await boundedJson(fetchImpl,repo+'git/tags/'+obj.sha)).object;}
   if(obj?.type!=='commit'||!validSha(obj.sha)||(await boundedJson(fetchImpl,repo+'commits/'+obj.sha,100000))?.sha!==obj.sha)throw Error('COMMIT');
   out.releaseVersion=version;out.releaseSourceSha=obj.sha;
   const newer=newerStableVersion(out.serverVersion,version);
   out.versionState=newer===true?'UPDATE_CANDIDATE':newer===false?(out.serverVersion===version?'SAME_VERSION':'SERVER_NEWER'):'NOT_PROVEN';
   const assets=Array.isArray(release.assets)?release.assets.filter(x=>x?.name==='cai-act-'+version+'.zip'&&/^sha256:[a-f0-9]{64}$/.test(x.digest||'')):[];
   if(assets.length===1){
    const asset=assets[0];out.artifactSha256=asset.digest.slice(7);out.artifactIntegrity='DECLARED_NOT_BYTES_VERIFIED';
    try{
     if(!Number.isSafeInteger(asset.size)||asset.size<22||asset.size>2000000)throw Error('ASSET_SIZE');
     const url='https://github.com/SvenKulessa/Capital-AI/releases/download/'+encodeURIComponent(release.tag_name)+'/'+encodeURIComponent(asset.name);
     const signal=AbortSignal.timeout(8000);
     let response=await fetchImpl(url,{method:'GET',redirect:'manual',signal});
     if(response.status===302){
      const target=new URL(response.headers.get('location'));
      if(target.protocol!=='https:'||target.hostname!=='release-assets.githubusercontent.com'||target.username||target.password||target.port)throw Error('ASSET_REDIRECT');
      response=await fetchImpl(target.href,{method:'GET',redirect:'error',signal});
     }
     if(!response.ok||!response.body?.getReader)throw Error('ASSET_UNAVAILABLE');
     const reader=response.body.getReader(),chunks=[];let total=0;
     for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>asset.size){await reader.cancel();throw Error('ASSET_LIMIT');}chunks.push(value);}
     const bytes=Buffer.concat(chunks);
     out.artifactIntegrity=bytes.length===asset.size&&bytes.subarray(0,4).equals(Buffer.from('504b0304','hex'))&&digest(bytes)===out.artifactSha256?'ZIP_BYTES_MATCH':'DIGEST_MISMATCH';
    }catch{/* No package approval from missing bytes. */}
   }
   const sec=await readCommitVulnerabilities({commit:obj.sha,fetchImpl,now});
   out.securityState=sec.state;
  }
 }catch{/* release discovery is bounded and fail closed */}
 // Metadata cannot grant release admission or substitute for independent host evidence.
 const decision=reconcile({release:undefined,deployment:undefined,host:undefined});
 return Object.freeze({...out,reconciliation:decision.state,execution:decision.execution});
}
