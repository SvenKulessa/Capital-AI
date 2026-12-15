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
