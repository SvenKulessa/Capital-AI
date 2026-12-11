import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindKpiRuntime,getKpiRuntime} from './kpi-to-roi-runtime.mjs';
const tenant='11111111-1111-4111-8111-111111111111';
const principal={req:{},res:{}};
const scope={product:'saas-pro-monthly',periodStart:'2026-11-01T00:00:00Z',periodEnd:'2026-12-01T00:00:00Z'};
function fixture({enabled=true,actor=()=>({userId:tenant,subject:tenant}),selection=x=>({...x,stripeEventIds:[],agentRunIds:[]}),owner=false,env,authority=true}={}){
 let reads=0,selects=0,ga4=0;
 const server={};
 const service=bindKpiRuntime(server,{auth:{verify:async()=>actor()},ga4Readback:{authorized:async()=>owner,load:async()=>{ga4++;return {status:'PROVIDER_READ_VERIFIED',metrics:{sessions:2},observedAt:'2026-12-01T00:00:00Z'}}},env:env??{SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_'+'a'.repeat(30),STRIPE_SECRET_KEY:'rk_live_'+'a'.repeat(30)},fetchImpl:async()=>{reads++;throw Error('private-source-marker')},authority:authority?{enabled,selectEvidence:async x=>{selects++;return selection(x)}}:undefined});
 return {server,service,counts:()=>({reads,selects,ga4})};
}
test('R01 existing auth rejects anonymous principal',async()=>{const f=fixture({actor:()=>null});await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().selects,0)});
test('R02 existing GA4 instance and owner gate',async()=>{const a=fixture();await assert.rejects(a.service.ownerAnalytics(principal));assert.equal(a.counts().ga4,0);const b=fixture({owner:true});const v=await b.service.ownerAnalytics(principal);assert.equal(v.scope,'OWNER_PROPERTY_ONLY');assert.equal(b.counts().ga4,1)});
test('R03 Stripe selection only from trusted authority',async()=>{const f=fixture({selection:x=>({...x,stripeEventIds:['evt_ABC123456'],agentRunIds:[]})});await assert.rejects(f.service.report(principal,scope),{message:'KPI_RUNTIME_UNAVAILABLE'});assert.equal(f.counts().reads,1)});
test('R04 cross tenant evidence rejected before reads',async()=>{const f=fixture({selection:x=>({...x,tenant:'foreign',stripeEventIds:[],agentRunIds:[]})});await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().reads,0)});
test('R05 client source identifiers rejected',async()=>{const f=fixture();await assert.rejects(f.service.report(principal,{...scope,stripeEventIds:[]}));assert.equal(f.counts().selects,0)});
test('R06 missing config fail closed',async()=>{const f=fixture({env:{}});assert.equal(f.service.status,'NOT_PROVEN');await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().reads,0)});
test('R07 construction has zero provider calls',()=>{const f=fixture();assert.deepEqual(f.counts(),{reads:0,selects:0,ga4:0});assert.equal(getKpiRuntime(f.server),f.service)});
test('R08 credentials alone cannot activate',async()=>{const f=fixture({authority:false});assert.equal(f.service.status,'NOT_PROVEN');await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().reads,0)});
test('R09 missing CRM remains not proven',async()=>{const f=fixture();const x=await f.service.report(principal,scope);assert.equal(x.crmStatus,'NOT_PROVEN');assert.equal(x.funnelEvidenceSha256,null)});
test('R10 incomplete accounting never becomes ROI',async()=>{const f=fixture();const x=await f.service.report(principal,scope);assert.equal(x.roi,null);assert.equal(x.accountingCoverage,'NOT_PROVEN');assert.equal(x.selectedCashflowExTaxMinor,null)});
test('R11 source errors redacted and no identity leak',async()=>{const f=fixture({selection:()=>{throw Error('private-source-marker')}});await assert.rejects(f.service.report(principal,scope),{message:'KPI_RUNTIME_UNAVAILABLE'});const x=await fixture().service.report(principal,scope);assert.ok(!JSON.stringify(x).includes(tenant));assert.equal(x.permissionExpansion,false)});
test('R12 entrypoint binding and default deny contract',async()=>{const source=readFileSync(new URL('./index.mjs',import.meta.url),'utf8');assert.match(source,/bindKpiRuntime\(server, \{ auth, ga4Readback: googleAnalyticsReadback/);assert.doesNotMatch(source,/\/api\/[^'"]*kpi-to-roi/);const f=fixture({enabled:false});assert.equal(f.service.status,'NOT_PROVEN');await assert.rejects(f.service.report(principal,scope));assert.equal(getKpiRuntime({}),null)});

test('R13 third authentication drift blocks host before economic I/O',async()=>{
 let n=0;const f=fixture({actor:()=>++n<3?{userId:tenant,subject:tenant}:{userId:'22222222-2222-4222-8222-222222222222',subject:'22222222-2222-4222-8222-222222222222'}});
 await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().reads,0);assert.equal(n,3);
});
test('R14 issuer drift rejects evidence',async()=>{let n=0;const f=fixture({actor:()=>({userId:tenant,subject:tenant,issuer:++n===1?'issuer-a':'issuer-b'})});await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().reads,0)});
test('R15 caller scope is captured before await',async()=>{const mutable={...scope};const f=fixture({selection:x=>{mutable.product='other-product';return {...x,stripeEventIds:[],agentRunIds:[]}}});const a=await f.service.report(principal,mutable);assert.equal(a.crmStatus,'NOT_PROVEN');assert.equal(a.roi,null)});
test('R16 evidence arrays cannot change during reauthentication',async()=>{let n=0;const ids=[];const f=fixture({actor:()=>{if(++n===2)ids.push('evt_ABC123456');return {userId:tenant,subject:tenant}},selection:x=>({...x,stripeEventIds:ids,agentRunIds:[]})});await f.service.report(principal,scope);assert.equal(f.counts().reads,0)});
test('R17 drift immediately before first source I/O',async()=>{let n=0;const other='22222222-2222-4222-8222-222222222222';const f=fixture({actor:()=>{const id=++n<4?tenant:other;return {userId:id,subject:id}},selection:x=>({...x,stripeEventIds:['evt_ABC123456'],agentRunIds:[]})});await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().reads,0)});
test('R18 result withheld on final identity drift',async()=>{let n=0;const f=fixture({actor:()=>++n<4?{userId:tenant,subject:tenant}:null});await assert.rejects(f.service.report(principal,scope));assert.equal(f.counts().reads,0)});
