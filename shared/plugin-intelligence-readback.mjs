// Owner-only projection. Provider provenance is derived from fixed server readers,
// never from request JSON, client flags, or an inferred host admission.
import { reconcile } from './plugin-update-manager.mjs';
const sha = v => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v) && !/^0+$/.test(v) ? v : null;
const products = ['cai-act','capital-intelligence-mcp','cai-orchester','growth','vie','spe'];
export function projectPluginIntelligence({runtimeIdentity, analytics, now} = {}) {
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
    rows, analytics:{state:!analyticsVerified?'NOT_PROVEN':now-observed>=14400000?'STALE':'CURRENT',
    observedAt:analyticsVerified?analytics.observedAt:null}, periodicRefreshActive:false});
}
