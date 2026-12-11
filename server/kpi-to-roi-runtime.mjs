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
 const selectEvidence=authority?.enabled===true && typeof authority.selectEvidence==='function' ? authority.selectEvidence.bind(authority) : null;
 const verify=typeof auth?.verify==='function' ? auth.verify.bind(auth) : null;
 const checkedIdentity=(actor,expected)=>typeof actor?.userId==='string'&&uuid.test(actor.userId)&&actor.subject===actor.userId&&(!expected||(actor.userId===expected.userId&&actor.issuer===expected.issuer));
 if(selectEvidence && verify &&
    typeof ga4Readback?.authorized==='function' && typeof ga4Readback?.load==='function'){
  try{
   const db=createUnitEconomicsSupabaseReader({origin:env.SUPABASE_URL||env.VITE_SUPABASE_URL,serviceKey:env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY,fetchImpl});
   const stripeGet=createUnitEconomicsStripeReader({secret:env.STRIPE_SECRET_KEY,fetchImpl});
   host=Object.freeze({db,stripeGet});
  }catch{host=null}
 }
 const service=Object.freeze({
  status:host?'INTERNAL_CANDIDATE':'NOT_PROVEN',
  async report(principal,scope){
   try{
    if(!host||!exact(scope,['product','periodStart','periodEnd'])||typeof scope.product!=='string'||!/^[a-z][a-z0-9_-]{1,63}$/.test(scope.product)||!utc(scope.periodStart)||!utc(scope.periodEnd)||scope.periodStart>=scope.periodEnd)unavailable();
    const frozenScope=Object.freeze({product:scope.product,periodStart:scope.periodStart,periodEnd:scope.periodEnd});
    const boundPrincipal=Object.freeze({req:principal?.req,res:principal?.res});
    const actor=await verify(boundPrincipal.req,boundPrincipal.res);
    if(!checkedIdentity(actor))unavailable();
    const identity=Object.freeze({userId:actor.userId,issuer:actor.issuer});
    const tenant=identity.userId;
    const selection=await selectEvidence(Object.freeze({tenant,...frozenScope}));
    if(!exact(selection,['tenant','product','periodStart','periodEnd','stripeEventIds','agentRunIds'])||selection.tenant!==tenant||selection.product!==frozenScope.product||selection.periodStart!==frozenScope.periodStart||selection.periodEnd!==frozenScope.periodEnd||!Array.isArray(selection.stripeEventIds)||!Array.isArray(selection.agentRunIds)||selection.stripeEventIds.length+selection.agentRunIds.length>100)unavailable();
    const stripeEventIds=Object.freeze([...selection.stripeEventIds]);
    const agentRunIds=Object.freeze([...selection.agentRunIds]);
    if(stripeEventIds.some(x=>typeof x!=='string'||!/^evt_[A-Za-z0-9]{6,100}$/.test(x))||agentRunIds.some(x=>typeof x!=='string'||!uuid.test(x)))unavailable();
    const assertIdentity=async()=>{
      const current=await verify(boundPrincipal.req,boundPrincipal.res);
      if(!checkedIdentity(current,identity))unavailable();
      return current;
    };
    await assertIdentity();
    // Request-local adapter enforces the same actor even at the host's own
    // authentication boundary and immediately before each economic source read.
    const scopedHost=createKpiToRoiHost({
      auth:{verify:async(req,res)=>{if(req!==boundPrincipal.req||res!==boundPrincipal.res)unavailable();return assertIdentity()}},
      db:{read:async(...args)=>{await assertIdentity();return host.db.read(...args)}},
      stripeGet:async(...args)=>{await assertIdentity();return host.stripeGet(...args)},
      ga4Readback,readTaxAdjustment:async()=>null
    });
    const report=await scopedHost.report({principal:boundPrincipal,...frozenScope,stripeEventIds,agentRunIds});
    await assertIdentity();
    return report;
   }catch{unavailable()}
  },
  async ownerAnalytics(principal){
   try{if(!host)unavailable();if(!await ga4Readback.authorized(principal?.req,principal?.res))unavailable();const result=await ga4Readback.load('growth');if(!await ga4Readback.authorized(principal?.req,principal?.res))unavailable();return Object.freeze({status:result.status,scope:'OWNER_PROPERTY_ONLY',tenantAttribution:'NOT_PROVEN',metrics:result.metrics,observedAt:result.observedAt,publicPublishAllowed:false})}catch{unavailable()}
  }
 });
 services.set(server,service);
 return service;
}
export function getKpiRuntime(server){return services.get(server)??null}
