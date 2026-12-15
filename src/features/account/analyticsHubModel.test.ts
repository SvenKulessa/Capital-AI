import test from 'node:test';
import assert from 'node:assert/strict';
import {projectAnalyticsHub,analyticsHubFreshness,ANALYTICS_REFRESH_MS} from './analyticsHubModel.ts';
const now=Date.parse('2026-12-15T12:00:00Z');
const base={schema:'CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1',private:true,readOnly:true,status:'PROVIDER_READ_VERIFIED',observedAt:new Date(now).toISOString(),realtime:{events:[{eventName:'page_view',eventCount:0}]},sevenDay:{events:[]}};
test('verified zero preserved, absent rows remain empty',()=>{const r=projectAnalyticsHub(base,now);assert.equal(r?.realtime[0].eventCount,0);assert.deepEqual(r?.sevenDay,[]);});
test('unverified or public evidence rejected',()=>{assert.equal(projectAnalyticsHub({...base,status:'DEMO'},now),null);assert.equal(projectAnalyticsHub({...base,private:false},now),null);});
test('future and malformed counts rejected',()=>{assert.equal(projectAnalyticsHub(base,now-1),null);assert.equal(projectAnalyticsHub({...base,realtime:{events:[{eventName:'page_view',eventCount:-1}]}},now),null);});
test('four hour freshness boundary',()=>{const r=projectAnalyticsHub(base,now);assert.equal(analyticsHubFreshness(r,now+ANALYTICS_REFRESH_MS-1),'CURRENT');assert.equal(analyticsHubFreshness(r,now+ANALYTICS_REFRESH_MS),'STALE');assert.equal(analyticsHubFreshness(null,now),'NOT_PROVEN');});
