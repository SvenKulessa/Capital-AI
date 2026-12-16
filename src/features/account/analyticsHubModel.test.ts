import test from 'node:test';
import assert from 'node:assert/strict';
import {projectAnalyticsHub,analyticsHubFreshness,ANALYTICS_REFRESH_MS} from './analyticsHubModel.ts';
const now=Date.parse('2026-12-15T12:00:00Z');
const base={schema:'CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1',private:true,readOnly:true,status:'PROVIDER_READ_VERIFIED',observedAt:new Date(now).toISOString(),realtime:{events:[{eventName:'page_view',eventCount:0}]},sevenDay:{events:[]}};
test('verified zero preserved, absent rows remain empty',()=>{const r=projectAnalyticsHub(base,now);assert.equal(r?.realtime[0].eventCount,0);assert.deepEqual(r?.sevenDay,[]);});
test('unverified or public evidence rejected',()=>{assert.equal(projectAnalyticsHub({...base,status:'DEMO'},now),null);assert.equal(projectAnalyticsHub({...base,private:false},now),null);});
test('future and malformed counts rejected',()=>{assert.equal(projectAnalyticsHub(base,now-1),null);assert.equal(projectAnalyticsHub({...base,realtime:{events:[{eventName:'page_view',eventCount:-1}]}},now),null);});
test('four hour freshness boundary',()=>{const r=projectAnalyticsHub(base,now);assert.equal(analyticsHubFreshness(r,now+ANALYTICS_REFRESH_MS-1),'CURRENT');assert.equal(analyticsHubFreshness(r,now+ANALYTICS_REFRESH_MS),'STALE');assert.equal(analyticsHubFreshness(null,now),'NOT_PROVEN');});

test('plugin rows reject client authority and cross-product source claims',async()=>{
  const {projectPluginRows}=await import('./analyticsHubModel.ts');
  const rows=['cai-act','capital-intelligence-mcp','cai-orchester','growth','vie','spe'].map(product=>({product,sourceSha:null,sourceEvidence:'NOT_PROVEN',state:'RELEASE_NOT_PROVEN',clientCatalog:'NOT_PROVEN',automaticHostRefresh:false}));
  const value={schema:'CAI_PLUGIN_INTELLIGENCE_OWNER@1',private:true,readOnly:true,authorityGranted:false,rows};
  assert.equal(projectPluginRows(value)?.length,6);
  assert.equal(projectPluginRows({...value,authorityGranted:true}),null);
  assert.equal(projectPluginRows({...value,rows:[{...rows[0],sourceSha:'a'.repeat(40),sourceEvidence:'RENDER_ENVIRONMENT_CLAIM_ONLY'},...rows.slice(1)]}),null);
});

test('update history rejects authority, forged unknown rows, duplicate receipts and future dates',async()=>{
 const {projectUpdateHistory}=await import('./analyticsHubModel.ts');
 const rows=['cai-act','capital-intelligence-mcp','cai-orchester','growth','vie','spe'].map(product=>({product,sourceSha:null,sourceEvidence:'NOT_PROVEN',state:'RELEASE_NOT_PROVEN',clientCatalog:'NOT_PROVEN',automaticHostRefresh:false}));
 const row={receiptId:'r1',sourceSha:'a'.repeat(40),artifactDigest:'b'.repeat(64),version:'1.0.1',observedAt:now,state:'OBSERVED',secret:'excluded'};
 const h={schema:'CAI_ACT_UPDATE_HISTORY@1',state:'NOT_PROVEN',rows:[],authorityGranted:false,readOnly:true};
 const value={schema:'CAI_PLUGIN_INTELLIGENCE_OWNER@1',private:true,readOnly:true,authorityGranted:false,rows,updateHistory:h};
 assert.deepEqual(projectUpdateHistory(value,now),{state:'NOT_PROVEN',rows:[]});
 assert.equal(projectUpdateHistory({...value,updateHistory:{...h,rows:[row]}},now),null);
 assert.equal(projectUpdateHistory({...value,updateHistory:{...h,authorityGranted:true}},now),null);
 const read={...h,state:'READ_ONLY',rows:[row]};
 assert.equal(projectUpdateHistory({...value,updateHistory:read},now)?.rows.length,1);
 assert.equal(Object.hasOwn(projectUpdateHistory({...value,updateHistory:read},now)!.rows[0],'secret'),false);
 assert.equal(projectUpdateHistory({...value,updateHistory:{...read,rows:[row,row]}},now),null);
 assert.equal(projectUpdateHistory({...value,updateHistory:{...read,rows:[{...row,observedAt:now+1}]}},now),null);
});

test('CH01 customer projects only own licensed receipts',async()=>{
 const {projectCustomerUpdateHistory}=await import('./analyticsHubModel.ts');
 const row={receiptId:'r1',sourceSha:'a'.repeat(40),artifactDigest:'b'.repeat(64),version:'1.0.1',observedAt:now,state:'OBSERVED',secret:'excluded'};
 const h={schema:'CAI_ACT_UPDATE_HISTORY@1',state:'READ_ONLY',rows:[row],readOnly:true,authorityGranted:false};
 const v={schema:'CAI_ACT_CUSTOMER_ANALYTICS@1',profileId:'buyer',private:true,readOnly:true,authorityGranted:false,productEntitlement:'VERIFIED',updateHistory:h};
 const p=projectCustomerUpdateHistory(v,'buyer',now);assert.equal(p?.history.rows.length,1);assert.equal(Object.hasOwn(p!.history.rows[0],'secret'),false);
 assert.equal(projectCustomerUpdateHistory(v,'foreign',now),null);
 assert.equal(projectCustomerUpdateHistory({...v,productEntitlement:'NOT_PROVEN'},'buyer',now),null);
 assert.equal(projectCustomerUpdateHistory({...v,authorityGranted:true},'buyer',now),null);
 assert.equal(projectCustomerUpdateHistory({...v,updateHistory:{...h,rows:[row,row]}},'buyer',now),null);
 assert.equal(projectCustomerUpdateHistory({...v,updateHistory:{...h,rows:[{...row,observedAt:now+1}]}},'buyer',now),null);
 assert.equal(projectCustomerUpdateHistory({...v,productEntitlement:'NOT_PROVEN',updateHistory:{...h,state:'NOT_PROVEN',rows:[]}},'buyer',now)?.history.state,'NOT_PROVEN');
});

test('R05_R02 owner update projection rejects authority, stale and foreign envelope',async()=>{
 const {projectCaiActUpdateStatus}=await import('./analyticsHubModel.ts');
 const rows=['cai-act','capital-intelligence-mcp','cai-orchester','growth','vie','spe'].map(product=>({product,sourceSha:null,sourceEvidence:'NOT_PROVEN',state:'RELEASE_NOT_PROVEN',clientCatalog:'NOT_PROVEN',automaticHostRefresh:false}));
 const x={schema:'CAI_ACT_UPDATE_STATUS@1',observedAt:new Date(now).toISOString(),readOnly:true,authorityGranted:false,automaticHostRefresh:false,additionalBudgetEur:0,execution:'NOT_EXECUTED',hostState:'NOT_PROVEN',reconciliation:'RELEASE_NOT_PROVEN',serverVersion:'0.2.0',releaseVersion:null,releaseSourceSha:null,versionState:'NOT_PROVEN',catalogSha256:null,uiSha256:null,uiIntegrity:'NOT_PROVEN',artifactSha256:null,artifactIntegrity:'NOT_PROVEN',securityState:'NOT_PROVEN'};
 const v={schema:'CAI_PLUGIN_INTELLIGENCE_OWNER@1',private:true,readOnly:true,authorityGranted:false,rows,caiActUpdate:x};
 assert.equal(projectCaiActUpdateStatus(v,now)?.serverVersion,'0.2.0');assert.equal(projectCaiActUpdateStatus(v,now+86400001),null);assert.equal(projectCaiActUpdateStatus({...v,caiActUpdate:{...x,hostState:'CURRENT'}},now),null);assert.equal(projectCaiActUpdateStatus({...v,private:false},now),null);
});
