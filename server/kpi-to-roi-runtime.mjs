import {createKpiToRoiHost} from './kpi-to-roi-host.mjs';
import {createUnitEconomicsSupabaseReader,createUnitEconomicsStripeReader} from './unit-economics-source-adapters.mjs';

// Private process-local registry; no HTTP route, environment-only activation,
// automatic scheduler or client-controlled evidence selection.
const services=new WeakMap();
const unavailable=()=>{throw Error('KPI_RUNTIME_UNAVAILABLE')};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const utc=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().replace('.000Z','Z')===x;
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
export function bindKpiRuntime(server,{auth,ga4Readback,env={},fetchImpl=fetch,authority}={}){
 if(services.has(server))unavailable();
 // Explicit host-owned capability required; env credentials alone are insufficient.
 let host=null;
 if(authority?.enabled===true && typeof authority.selectEvidence==='function' && typeof auth?.verify==='function' &&
    typeof ga4Readback?.authorized==='function' && typeof ga4Readback?.load==='function'){
  try{
   const db=createUnitEconomicsSupabaseReader({origin:env.SUPABASE_URL||env.VITE_SUPABASE_URL,serviceKey:env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY,fetchImpl});
   const stripeGet=createUnitEconomicsStripeReader({secret:env.STRIPE_SECRET_KEY,fetchImpl});
   host=createKpiToRoiHost({auth,db,stripeGet,ga4Readback,readTaxAdjustment:async()=>null});
  }catch{host=null}
 }
 const service=Object.freeze({
  status:host?'INTERNAL_CANDIDATE':'NOT_PROVEN',
  async report(principal,scope){
   try{
    if(!host||!exact(scope,['product','periodStart','periodEnd'])||typeof scope.product!=='string'||!/^[a-z][a-z0-9_-]{1,63}$/.test(scope.product)||!utc(scope.periodStart)||!utc(scope.periodEnd)||scope.periodStart>=scope.periodEnd)unavailable();
    const actor=await auth.verify(principal?.req,principal?.res);
    if(typeof actor?.userId!=='string'||!uuid.test(actor.userId)||actor.subject!==actor.userId)unavailable();
    const tenant=actor.userId;
    const selection=await authority.selectEvidence(Object.freeze({tenant,...scope}));
    if(!exact(selection,['tenant','product','periodStart','periodEnd','stripeEventIds','agentRunIds'])||selection.tenant!==tenant||selection.product!==scope.product||selection.periodStart!==scope.periodStart||selection.periodEnd!==scope.periodEnd)unavailable();
    // Pin the verified identity for the same request; reject auth drift before reader I/O.
    const recheck=await auth.verify(principal?.req,principal?.res);
    if(recheck?.userId!==tenant||recheck.subject!==tenant)unavailable();
    return await host.report({principal,...scope,stripeEventIds:selection.stripeEventIds,agentRunIds:selection.agentRunIds});
   }catch{unavailable()}
  },
  async ownerAnalytics(principal){
   try{if(!host)unavailable();return await host.ownerAnalytics(principal)}catch{unavailable()}
  }
 });
 services.set(server,service);
 return service;
}
export function getKpiRuntime(server){return services.get(server)??null}
