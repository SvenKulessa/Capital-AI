import {createHash} from 'node:crypto';
import {createUnitEconomicsSourceAdapters} from './unit-economics-source-adapters.mjs';
import {createUnitEconomicsReconciliation} from './unit-economics-reconciliation.mjs';
import {createGoogleAnalyticsReadback} from './google-analytics-readback.mjs';
import {UNIT_ECONOMICS_SCHEMA} from './unit-economics-readmodel.mjs';
import {createKpiToRoiTranslator} from './kpi-to-roi-translator.mjs';

// Internal composition, not an HTTP endpoint. Never accept reader configuration
// or event IDs from an untrusted client. No automatic provider activation.
const fail=()=>{throw Error('KPI_HOST_UNAVAILABLE')};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const utc=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().replace('.000Z','Z')===x;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const keys=['revenue','paymentFees','directData','inference','tools','support','delivery','acquisition','visitors','leads','offers','subscriptions','agentRuns'];
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
export function createKpiToRoiHost({auth,db,stripeGet,readTaxAdjustment,ga4Env={},ga4Client,ga4Readback}={}){
 const adapters=createUnitEconomicsSourceAdapters({auth,db,stripeGet,readTaxAdjustment});
 const ga4=ga4Readback ?? createGoogleAnalyticsReadback({auth,env:ga4Env,client:ga4Client});
 if(typeof ga4.authorized!=='function'||typeof ga4.load!=='function')fail();
 return Object.freeze({
  async report(request){
   try{
    if(!exact(request,['principal','product','periodStart','periodEnd','stripeEventIds','agentRunIds']))fail();
    const {principal,product,periodStart,periodEnd,stripeEventIds,agentRunIds}=request;
    if(!/^[a-z][a-z0-9_-]{1,63}$/.test(product)||!utc(periodStart)||!utc(periodEnd)||periodStart>=periodEnd||
       !Array.isArray(stripeEventIds)||!Array.isArray(agentRunIds)||stripeEventIds.length+agentRunIds.length>100||
       stripeEventIds.some(x=>typeof x!=='string'||!/^evt_[A-Za-z0-9]{6,100}$/.test(x))||
       agentRunIds.some(x=>typeof x!=='string'||!uuid.test(x)))fail();
    const tenant=await adapters.resolveTenant(principal);
    if(!uuid.test(tenant))fail();
    const reconcile=createUnitEconomicsReconciliation({...adapters,resolveTenant:async()=>tenant});
    const slice=await reconcile.reconcile({principal,product,periodStart,periodEnd,stripeEventIds,agentRunIds});
    // A selected event/run slice is NOT proof of complete period coverage.
    // Unknown values use internal placeholders solely for the legacy readmodel;
    // all coverage flags false, so no numerical KPI is emitted as an observation.
    const snapshot={schemaVersion:UNIT_ECONOMICS_SCHEMA,provenanceKind:'UNVERIFIED_INPUT',currency:'EUR',product,periodStart,periodEnd,
      coverage:Object.fromEntries(keys.map(k=>[k,{complete:false,evidenceRefs:[]}])) ,
      financial:{recognizedNetRevenueMinor:0,paymentFeesMinor:0,directDataMinor:0,inferenceMinor:0,toolsMinor:0,supportMinor:0,deliveryMinor:0,acquisitionMinor:0},
      funnel:{eligibleConsentedVisitors:0,qualifiedLeads:0,newPaidCustomers:0,validOffers:0,acceptedOffers:0},
      subscriptions:{openingCustomers:0,lostCustomers:0,openingMrrMinor:0,lostMrrMinor:0,downgradeMrrMinor:0,expansionMrrMinor:0},
      agentRuns:{successfulRuns:0,failedRuns:0}};
    const translator=createKpiToRoiTranslator({resolveTenant:async()=>tenant,
      readSnapshot:async()=>({tenant,snapshot,evidenceSha256:hash([slice.snapshotSha256,snapshot])}),
      readFunnelEvidence:async()=>null});
    const report=await translator.report({principal,product,periodStart,periodEnd});
    return Object.freeze({...report,crmStatus:'NOT_PROVEN',ga4TenantAttribution:'NOT_PROVEN',
      accountingCoverage:'NOT_PROVEN',sliceEvidenceSha256:slice.snapshotSha256,
      selectedCashflowExTaxMinor:slice.stripeBusinessObjects? slice.netCashExcludingTaxMinor:null,
      selectedAgentCostsMinor:slice.agentRunCosts.length? slice.inferenceCostMinor+slice.toolCostMinor:null,
      selectedSliceQualification:slice.qualification,productionEligible:false});
   }catch{fail()}
  },
  // Separately authorized owner context; never fed into tenant reports.
  async ownerAnalytics(principal){
   try{
    if(!await ga4.authorized(principal?.req,principal?.res))fail();
    const result=await ga4.load('growth');
    return Object.freeze({status:result.status,scope:'OWNER_PROPERTY_ONLY',tenantAttribution:'NOT_PROVEN',metrics:result.metrics,
      observedAt:result.observedAt,publicPublishAllowed:false});
   }catch{fail()}
  }
 });
}
