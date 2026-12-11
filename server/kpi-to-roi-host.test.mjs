import test from 'node:test';
import assert from 'node:assert/strict';
import {createKpiToRoiHost} from './kpi-to-roi-host.mjs';
const tenant='11111111-1111-4111-8111-111111111111';
const req={method:'GET'},res={};
const input={principal:{req,res},product:'saas-pro-monthly',periodStart:'2026-11-01T00:00:00Z',periodEnd:'2026-12-01T00:00:00Z',stripeEventIds:[],agentRunIds:[]};
function setup({subject=tenant,dbRead,provider,role=false}={}){
 let calls=0;
 const host=createKpiToRoiHost({auth:{verify:async()=>({userId:tenant,subject,emailVerified:true,email:'owner@example.test'}),authorizeIamRole:async()=>role},
 db:{read:async(...a)=>{calls++;return dbRead?dbRead(...a):null}},stripeGet:async(...a)=>{calls++;return provider?provider(...a):null},
 readTaxAdjustment:async()=>null,ga4Env:{},ga4Client:{listTools:async()=>{calls++;return []}}});
 return {host,calls:()=>calls};
}
test('H01 authenticated principal required',async()=>{const {host}=setup({subject:'foreign'});await assert.rejects(host.report(input),/KPI_HOST_UNAVAILABLE/);});
test('H02 rejects caller tenant override',async()=>{const {host,calls}=setup();await assert.rejects(host.report({...input,tenant:'foreign'}));assert.equal(calls(),0);});
test('H03 Stripe provider never read before processed ingress',async()=>{let providerCalls=0;const {host}=setup({dbRead:()=>({status:'pending'}),provider:()=>{providerCalls++;}});await assert.rejects(host.report({...input,stripeEventIds:['evt_ABC123456']}));assert.equal(providerCalls,0);});
test('H04 CRM join absent is not proven',async()=>{const {host}=setup();const r=await host.report(input);assert.equal(r.crmStatus,'NOT_PROVEN');assert.equal(r.funnelEvidenceSha256,null);});
test('H05 owner analytics denied before provider access',async()=>{const {host,calls}=setup();await assert.rejects(host.ownerAnalytics(input.principal));assert.equal(calls(),0);});
test('H06 no consented funnel fabricated',async()=>{const {host}=setup();const r=await host.report(input);assert.equal(r.attribution,'NO_CAUSAL_CLAIM');assert.doesNotMatch(r.report,/Lead-to-Paid-Quote/);});
test('H07 invalid scope rejected before source read',async()=>{const {host,calls}=setup();await assert.rejects(host.report({...input,periodEnd:input.periodStart}));await assert.rejects(host.report({...input,product:'../foreign'}));assert.equal(calls(),0);});
test('H08 cashflow not recognized revenue',async()=>{const {host}=setup();const r=await host.report(input);assert.equal(r.roi,null);assert.equal(r.accountingCoverage,'NOT_PROVEN');assert.equal(r.selectedCashflowExTaxMinor,null);});
test('H09 bounded source slice',async()=>{const {host,calls}=setup();await assert.rejects(host.report({...input,stripeEventIds:Array(101).fill('evt_ABC123456')}));assert.equal(calls(),0);});
test('H10 absent sources never reported as zero',async()=>{const {host}=setup();const r=await host.report(input);assert.equal(r.selectedAgentCostsMinor,null);assert.equal(r.ga4TenantAttribution,'NOT_PROVEN');assert.match(r.report,/BITTE ERGÄNZEN/);});
test('H11 redact source failures and identity',async()=>{const {host}=setup({dbRead:()=>{throw Error('private-test-marker')}});await assert.rejects(host.report({...input,stripeEventIds:['evt_ABC123456']}),{message:'KPI_HOST_UNAVAILABLE'});assert.doesNotMatch(JSON.stringify(await host.report(input)),new RegExp(tenant));});
test('H12 composed host remains non-authorizing',async()=>{const {host,calls}=setup();const r=await host.report(input);assert.equal(r.productionEligible,false);assert.equal(r.permissionExpansion,false);assert.equal(r.commercialActivation,false);assert.equal(r.publicPublishAllowed,false);assert.match(r.sliceEvidenceSha256,/^[a-f0-9]{64}$/);assert.equal(calls(),0);});
