// Browser-side projection of the existing authenticated owner endpoint.
export const ANALYTICS_REFRESH_MS = 4 * 60 * 60 * 1000;
export type AnalyticsEvent = { eventName: string; eventCount: number };
export type AnalyticsSnapshot = { observedAt: string; realtime: AnalyticsEvent[]; sevenDay: AnalyticsEvent[] };
function events(value: unknown): AnalyticsEvent[] | null {
  if (!Array.isArray(value) || value.length > 25) return null;
  const seen = new Set<string>();
  const result: AnalyticsEvent[] = [];
  for (const row of value) {
    if (!row || typeof row.eventName !== 'string' || !/^[a-zA-Z0-9_]{1,128}$/.test(row.eventName) ||
        !Number.isSafeInteger(row.eventCount) || row.eventCount < 0 || seen.has(row.eventName)) return null;
    seen.add(row.eventName);
    result.push({ eventName: row.eventName, eventCount: row.eventCount });
  }
  return result;
}
export function projectAnalyticsHub(value: unknown, now: number): AnalyticsSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (body.schema !== 'CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1' || body.private !== true ||
      body.readOnly !== true || body.status !== 'PROVIDER_READ_VERIFIED' || typeof body.observedAt !== 'string') return null;
  const observed = Date.parse(body.observedAt);
  if (!Number.isFinite(now) || !Number.isFinite(observed) || observed > now) return null;
  const realtime = events((body.realtime as {events?: unknown} | null)?.events);
  const sevenDay = events((body.sevenDay as {events?: unknown} | null)?.events);
  return realtime && sevenDay ? { observedAt: body.observedAt, realtime, sevenDay } : null;
}
export function analyticsHubFreshness(snapshot: AnalyticsSnapshot | null, now: number) {
  if (!snapshot) return 'NOT_PROVEN';
  const age = now - Date.parse(snapshot.observedAt);
  return !Number.isFinite(age) || age < 0 ? 'NOT_PROVEN' : age >= ANALYTICS_REFRESH_MS ? 'STALE' : 'CURRENT';
}

export type PluginIntelligenceRow = {product:string;sourceSha:string|null;sourceEvidence:string;state:string};
export function projectPluginRows(value:unknown): PluginIntelligenceRow[] | null {
  if (!value || typeof value !== 'object') return null;
  const v=value as Record<string,unknown>;
  if(v.schema!=='CAI_PLUGIN_INTELLIGENCE_OWNER@1'||v.private!==true||v.readOnly!==true||v.authorityGranted!==false||!Array.isArray(v.rows)||v.rows.length!==6)return null;
  const products=['cai-act','capital-intelligence-mcp','cai-orchester','growth','vie','spe'];
  const result:PluginIntelligenceRow[]=[];
  for(const row of v.rows){
    if(!row||!products.includes(row.product)||result.some(r=>r.product===row.product)||row.state!=='RELEASE_NOT_PROVEN'||row.clientCatalog!=='NOT_PROVEN'||row.automaticHostRefresh!==false)return null;
    if(row.sourceSha!==null&&(row.product!=='capital-intelligence-mcp'||typeof row.sourceSha!=='string'||!/^[a-f0-9]{40}$/.test(row.sourceSha)||row.sourceEvidence!=='RENDER_ENVIRONMENT_CLAIM_ONLY'))return null;
    if(row.sourceSha===null&&row.sourceEvidence!=='NOT_PROVEN')return null;
    result.push({product:row.product,sourceSha:row.sourceSha,sourceEvidence:row.sourceEvidence,state:row.state});
  }
  return result;
}

// Only the server's reduced owner evidence is accepted; no raw artifact or HTML.
export type EngineEvidence = {observedAt:string;sourceSha:string;remoteCatalog:string;candidates:{repository:string;engines:string[];version:string|null;releaseSha:string|null;license:string|null;cveState:string;cveIds:string[];securityBlocked:boolean}[]};
export function projectEngineEvidence(value:unknown,now:number):EngineEvidence|null {
 if(!projectPluginRows(value))return null;
 const e=(value as {engineEvidence?:any}).engineEvidence;
 if(!e||e.state!=='ARTIFACT_OBSERVED'||e.installationAllowed!==false||e.authorityGranted!==false||typeof e.sourceSha!=='string'||!/^[a-f0-9]{40}$/.test(e.sourceSha)||!Number.isFinite(now)||!Number.isFinite(Date.parse(e.observedAt))||Date.parse(e.observedAt)>now||now-Date.parse(e.observedAt)>86400000||!Array.isArray(e.candidates)||e.candidates.length>3)return null;
 const rows:EngineEvidence['candidates']=[];
 for(const c of e.candidates){
  if(!c||typeof c.repository!=='string'||! /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(c.repository)||c.repository.length>200||!Array.isArray(c.engines)||!c.engines.length||c.engines.length>3||c.engines.some((x:unknown)=>!['GIE','VIE','SPE'].includes(String(x)))||c.installationAllowed!==false||typeof c.securityBlocked!=='boolean'||!['ADVISORIES_FOUND','NO_MATCHES_REPORTED','NOT_PROVEN'].includes(c.cveState)||!Array.isArray(c.cveIds)||c.cveIds.length>20||c.cveIds.some((x:unknown)=>typeof x!=='string'||!/^CVE-\d{4}-\d{4,}$/.test(x)))return null;
  if(c.releaseSha!==null&&(typeof c.releaseSha!=='string'||!/^[a-f0-9]{40}$/.test(c.releaseSha)))return null;
  if(c.version!==null&&(typeof c.version!=='string'||!/^v?\d+\.\d+\.\d+$/.test(c.version)))return null;
  if(c.license!==null&&(typeof c.license!=='string'||!/^[A-Za-z0-9.+-]{1,40}$/.test(c.license)))return null;
  rows.push({repository:c.repository,engines:c.engines,version:c.version,releaseSha:c.releaseSha,license:c.license,cveState:c.cveState,cveIds:c.cveIds,securityBlocked:c.securityBlocked});
 }
 return {observedAt:e.observedAt,sourceSha:e.sourceSha,remoteCatalog:e.remoteCatalog==='SERVER_OBSERVED_ONLY'?'SERVER_OBSERVED_ONLY':'NOT_PROVEN',candidates:rows};
}


export type UpdateHistoryRow={receiptId:string;sourceSha:string;artifactDigest:string;version:string;observedAt:number;state:'OBSERVED'|'NOT_PROVEN'|'BLOCKED'};
export type UpdateHistory={state:'NOT_PROVEN'|'READ_ONLY';rows:UpdateHistoryRow[]};
export function projectUpdateHistory(value:unknown,now:number):UpdateHistory|null {
 if(!projectPluginRows(value))return null;
 return projectHistoryEnvelope((value as {updateHistory?:unknown}).updateHistory,now);
}
function projectHistoryEnvelope(h:unknown,now:number):UpdateHistory|null {
 if(!Number.isSafeInteger(now))return null;
 if(!h||typeof h!=='object')return null;
 const v=h as Record<string,unknown>;
 if(v.schema!=='CAI_ACT_UPDATE_HISTORY@1'||v.authorityGranted!==false||v.readOnly!==true||(v.state!=='NOT_PROVEN'&&v.state!=='READ_ONLY')||!Array.isArray(v.rows)||v.rows.length>100||(v.state==='NOT_PROVEN'&&v.rows.length!==0))return null;
 const rows:UpdateHistoryRow[]=[];const seen=new Set<string>();
 for(const x of v.rows){
  if(!x||typeof x.receiptId!=='string'||!(/^[a-zA-Z0-9_-]{1,128}$/).test(x.receiptId)||seen.has(x.receiptId)||typeof x.sourceSha!=='string'||!(/^[a-f0-9]{40}$/).test(x.sourceSha)||typeof x.artifactDigest!=='string'||!(/^[a-f0-9]{64}$/).test(x.artifactDigest)||typeof x.version!=='string'||!(/^\d+\.\d+\.\d+$/).test(x.version)||!Number.isSafeInteger(x.observedAt)||x.observedAt<0||x.observedAt>now||!['OBSERVED','NOT_PROVEN','BLOCKED'].includes(x.state))return null;
  seen.add(x.receiptId);rows.push({receiptId:x.receiptId,sourceSha:x.sourceSha,artifactDigest:x.artifactDigest,version:x.version,observedAt:x.observedAt,state:x.state});
 }
 return {state:v.state,rows};
}

export function projectCustomerUpdateHistory(value:unknown,userId:string,now:number):{productEntitlement:'VERIFIED'|'NOT_PROVEN';history:UpdateHistory}|null {
 if(!value||typeof value!=='object')return null;
 const v=value as Record<string,unknown>;
 if(v.schema!=='CAI_ACT_CUSTOMER_ANALYTICS@1'||v.profileId!==userId||v.private!==true||v.readOnly!==true||v.authorityGranted!==false||(v.productEntitlement!=='VERIFIED'&&v.productEntitlement!=='NOT_PROVEN'))return null;
 const history=projectHistoryEnvelope(v.updateHistory,now);
 if(!history||(v.productEntitlement==='NOT_PROVEN'&&(history.state!=='NOT_PROVEN'||history.rows.length!==0)))return null;
 return {productEntitlement:v.productEntitlement,history};
}

export type CaiActUpdateStatus={observedAt:string;serverVersion:string|null;releaseVersion:string|null;releaseSourceSha:string|null;versionState:string;catalogSha256:string|null;uiSha256:string|null;uiIntegrity:string;artifactSha256:string|null;artifactIntegrity:string;securityState:string;hostState:string;reconciliation:string};
export function projectCaiActUpdateStatus(value:unknown,now:number):CaiActUpdateStatus|null {
 if(!projectPluginRows(value))return null;
 const x=(value as {caiActUpdate?:any}).caiActUpdate;
 if(!x||x.schema!=='CAI_ACT_UPDATE_STATUS@1'||x.readOnly!==true||x.authorityGranted!==false||x.automaticHostRefresh!==false||x.additionalBudgetEur!==0||x.execution!=='NOT_EXECUTED'||x.hostState!=='NOT_PROVEN'||x.reconciliation!=='RELEASE_NOT_PROVEN'||typeof x.observedAt!=='string'||!Number.isFinite(now)||!Number.isFinite(Date.parse(x.observedAt))||Date.parse(x.observedAt)>now||now-Date.parse(x.observedAt)>86400000)return null;
 const valid=(v:unknown,r:RegExp)=>v===null||(typeof v==='string'&&r.test(v));
 if(!valid(x.serverVersion,/^\d{1,8}\.\d{1,8}\.\d{1,8}$/)||!valid(x.releaseVersion,/^\d{1,8}\.\d{1,8}\.\d{1,8}$/)||!valid(x.releaseSourceSha,/^[a-f0-9]{40}$/)||!['NOT_PROVEN','UPDATE_CANDIDATE','SAME_VERSION','SERVER_NEWER'].includes(x.versionState)||!['NOT_PROVEN','SERVER_BYTES_MATCH','DIGEST_MISMATCH'].includes(x.uiIntegrity)||!['NOT_PROVEN','DECLARED_NOT_BYTES_VERIFIED','ZIP_BYTES_MATCH','DIGEST_MISMATCH'].includes(x.artifactIntegrity)||!['NOT_PROVEN','ADVISORIES_FOUND','NO_MATCHES_REPORTED'].includes(x.securityState))return null;
 for(const k of ['catalogSha256','uiSha256','artifactSha256'])if(!valid(x[k],/^[a-f0-9]{64}$/))return null;
 if((x.uiIntegrity!=='NOT_PROVEN'&&!x.uiSha256)||(x.artifactIntegrity!=='NOT_PROVEN'&&!x.artifactSha256)||(x.versionState!=='NOT_PROVEN'&&(!x.serverVersion||!x.releaseVersion||!x.releaseSourceSha)))return null;
 return {observedAt:x.observedAt,serverVersion:x.serverVersion,releaseVersion:x.releaseVersion,releaseSourceSha:x.releaseSourceSha,versionState:x.versionState,catalogSha256:x.catalogSha256,uiSha256:x.uiSha256,uiIntegrity:x.uiIntegrity,artifactSha256:x.artifactSha256,artifactIntegrity:x.artifactIntegrity,securityState:x.securityState,hostState:x.hostState,reconciliation:x.reconciliation};
}
