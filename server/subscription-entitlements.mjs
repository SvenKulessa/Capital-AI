import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readCommercialSubject } from './cai-act-oauth-admission.mjs';
import { BILLING_CATALOG } from './billing-catalog.mjs';

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing']);
const PAID_TIERS = new Set(['starter', 'pro', 'enterprise']);

const priceToTier = new Map(
  Object.entries(BILLING_CATALOG.tiers).flatMap(([tier, item]) => [
    [item.monthlyPriceId, tier],
    [item.annualPriceId, tier],
  ]),
);

function canonicalTier(value) {
  const tier = String(value || '').trim().toLowerCase();
  return PAID_TIERS.has(tier) ? tier : null;
}

function stripeMetadata(subscription) {
  const direct = subscription?.metadata;
  if (direct && typeof direct === 'object' && !Array.isArray(direct)) return direct;
  const attrs = subscription?.attrs?.metadata;
  return attrs && typeof attrs === 'object' && !Array.isArray(attrs) ? attrs : {};
}

function stripeItems(subscription) {
  const direct = subscription?.items?.data;
  if (Array.isArray(direct)) return direct;
  const attrs = subscription?.attrs?.items?.data;
  return Array.isArray(attrs) ? attrs : [];
}

function itemPriceId(item) {
  if (typeof item?.price === 'string') return item.price;
  return typeof item?.price?.id === 'string' ? item.price.id : null;
}

export function paidTierForPriceId(priceId) {
  return priceToTier.get(String(priceId || '')) || null;
}

export function normalizeStripeSubscriptionTier(subscription) {
  const status = String(subscription?.status || subscription?.attrs?.status || '').trim().toLowerCase();
  if (!ACTIVE_SUBSCRIPTION_STATUSES.has(status)) return null;

  if ((subscription?.livemode ?? subscription?.attrs?.livemode) !== true) return null;
  const metadataPlan = String(stripeMetadata(subscription).plan_id || '').trim();
  const metadataTier = canonicalTier(metadataPlan);
  if (metadataPlan && !metadataTier) return null;
  const items = stripeItems(subscription);
  if (items.length !== 1) return null;
  const priceTier = paidTierForPriceId(itemPriceId(items[0]));
  if (!priceTier || (metadataTier && metadataTier !== priceTier)) return null;
  return priceTier;
}

export function normalizeStoredPaidTier(subscription) {
  const status = String(subscription?.status || '').trim().toLowerCase();
  if (!ACTIVE_SUBSCRIPTION_STATUSES.has(status)) return null;
  // Keep CADS website access aligned with the Learning SQL period-end gate.
  const periodEnd = subscription?.currentPeriodEnd;
  if (typeof periodEnd !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(periodEnd)) return null;
  const expiresAt = Date.parse(periodEnd);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
  return canonicalTier(subscription?.tier);
}

// Candidate only; never wired to public MCP. No actual entitlement granted.
// A separate product-specific server reader is mandatory before production admission.
export async function evaluateCaiActCommercialCandidate(admission,{readSubscription,sandboxPrices,now=Date.now}={}) {
  const deny=()=>Object.freeze({tier:'NONE',state:'DENIED',authorityGranted:false,publicAccess:false,privateWorkbench:false});
  const subject=readCommercialSubject(admission,now());
  if(!subject)return deny();
  const result=(tier,state)=>Object.freeze({tier,state,authorityGranted:false,publicAccess:false,privateWorkbench:subject.owner});
  if(subject.owner)return result('OWNER','OWNER_EXEMPT_CANDIDATE');
  if(typeof readSubscription!=='function')return result('FREE','CANDIDATE_ONLY');
  const controller=new AbortController();let timer;
  try {
    const row=await Promise.race([Promise.resolve().then(()=>readSubscription({userId:subject.userId,productId:'CAI_ACT',signal:controller.signal})),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('reader_timeout'));},2000);})]);
    if(!readCommercialSubject(admission,now()))return deny();
    if(!row)return result('FREE','CANDIDATE_ONLY');
    if(row.userId!==subject.userId||row.productId!=='CAI_ACT'||row.source!=='SERVER_VERIFIED_STRIPE_SANDBOX'||row.livemode!==false)return deny();
    if(row.revoked!==false||row.refunded!==false)return result('FREE','CANDIDATE_ONLY');
    const tier=normalizeStoredPaidTier(row);
    const priceTier=caiActSandboxPriceTier(row.priceId,sandboxPrices);
    return result(tier==='pro'&&priceTier==='PROFESSIONAL'?'PROFESSIONAL':tier==='enterprise'&&priceTier==='BUSINESS'?'BUSINESS':'FREE','SANDBOX_CANDIDATE_ONLY');
  }catch{return deny();}finally{clearTimeout(timer);}
}

// Sandbox candidate helpers. Never mount this as a live webhook endpoint.
const candidatePriceKeys=['professionalMonthly','professionalAnnual','businessMonthly','businessAnnual'];
export function caiActSandboxPriceTier(priceId,config){
  if(!config||config.livemode!==false||config.productId!=='CAI_ACT'||typeof priceId!=='string')return null;
  const ids=candidatePriceKeys.map(k=>config[k]);
  if(ids.some(id=>typeof id!=='string'||!/^price_[A-Za-z0-9_]{4,200}$/.test(id)||paidTierForPriceId(id)!==null)||new Set(ids).size!==4)return null;
  const index=ids.indexOf(priceId);
  return index<0?null:index<2?'PROFESSIONAL':'BUSINESS';
}
export function verifyCaiActSandboxWebhook(raw,header,secret,nowMs=Date.now()){
  if(!Buffer.isBuffer(raw)||raw.length===0||raw.length>65536||typeof header!=='string'||header.length>4096||typeof secret!=='string'||secret.length<16||!Number.isSafeInteger(nowMs))return null;
  const fields=header.split(',').map(p=>p.trim().split('='));
  const stamps=fields.filter(([k])=>k==='t');
  if(stamps.length!==1||!/^\d{10,12}$/.test(stamps[0][1]??''))return null;
  const ts=Number(stamps[0][1]);
  if(Math.abs(Math.floor(nowMs/1000)-ts)>300)return null;
  const expected=createHmac('sha256',secret).update(String(ts)).update('.').update(raw).digest();
  if(!fields.some(([k,v])=>k==='v1'&&/^[a-f0-9]{64}$/i.test(v??'')&&timingSafeEqual(expected,Buffer.from(v,'hex'))))return null;
  try{
    const event=JSON.parse(raw.toString('utf8'));
    if(event?.object!=='event'||event.livemode!==false||!/^evt_[A-Za-z0-9_]{4,200}$/.test(event.id??'')||!Number.isSafeInteger(event.created)||event.created<0||event.created>ts+300||!event.data?.object)return null;
    return event;
  }catch{return null;}
}
// Pure sandbox reducer. State and binding must originate from the trusted server.
// Atomic durable event ledger and authoritative Stripe readback remain a release gate.
export function reduceCaiActSandboxEvent({raw,header,secret,nowMs=Date.now(),binding,prices,state}={}){
  const reject=reason=>({state,decision:reason,authorityGranted:false,publicAccess:false});
  const e=verifyCaiActSandboxWebhook(raw,header,secret,nowMs);
  if(!e)return reject('INVALID_EVENT');
  if(!binding||binding.productId!=='CAI_ACT'||binding.livemode!==false||typeof binding.userId!=='string'||typeof binding.customerId!=='string'||typeof binding.subscriptionId!=='string'||typeof binding.chargeId!=='string')return reject('INVALID_BINDING');
  if(!state||!Array.isArray(state.seen)||state.seen.length>10000||state.userId!==binding.userId||state.subscriptionId!==binding.subscriptionId||state.customerId!==binding.customerId||state.productId!=='CAI_ACT'||state.livemode!==false)return reject('INVALID_STATE');
  if(state.seen.includes(e.id))return reject('DUPLICATE');
  if(state.seen.length===10000)return reject('LEDGER_FULL');
  const obj=e.data.object;
  const refund=e.type==='charge.refunded';
  const deleted=e.type==='customer.subscription.deleted';
  const updated=e.type==='customer.subscription.updated'||e.type==='customer.subscription.created';
  if(!refund&&!deleted&&!updated)return reject('UNSUPPORTED_EVENT');
  if(obj.customer!==binding.customerId||obj.livemode!==false|| (refund?obj.id!==binding.chargeId:obj.id!==binding.subscriptionId))return reject('FOREIGN_OBJECT');
  if(!refund&&!deleted&&(state.refunded===true||state.revoked===true))return reject('REVOCATION_LATCHED');
  if(!refund&&!deleted&&e.created<=(state.lastCreated??-1))return reject('STALE_OR_AMBIGUOUS');
  let next={...state,seen:[...state.seen,e.id],lastCreated:Math.max(state.lastCreated??-1,e.created)};
  if(refund||deleted){next={...next,tier:'FREE',refunded:refund||state.refunded===true,revoked:deleted||state.revoked===true};}
  else{
    const items=obj.items?.data;
    if(!Array.isArray(items)||items.length!==1)return reject('PRICE_MISMATCH');
    const price=items[0]?.price;
    const tier=caiActSandboxPriceTier(price?.id,prices);
    if(!tier||price.livemode!==false||price.currency!=='eur'||price.product!==binding.stripeProductId)return reject('PRICE_MISMATCH');
    const end=obj.current_period_end;
    next.tier=ACTIVE_SUBSCRIPTION_STATUSES.has(obj.status)&&Number.isSafeInteger(end)&&end>Math.floor(nowMs/1000)?tier:'FREE';
  }
  return {state:next,decision:'SANDBOX_CANDIDATE_ONLY',authorityGranted:false,publicAccess:false};
}

// Non-activating request planner for the external website only.
// No network call, API key, browser redirect, public route or license mutation.
const caiActOffers=Object.freeze({
 PROFESSIONAL_MONTH:Object.freeze({key:'professionalMonthly',tier:'PROFESSIONAL',interval:'month',amount:1990}),
 PROFESSIONAL_YEAR:Object.freeze({key:'professionalAnnual',tier:'PROFESSIONAL',interval:'year',amount:19900}),
 BUSINESS_MONTH:Object.freeze({key:'businessMonthly',tier:'BUSINESS',interval:'month',amount:3990}),
 BUSINESS_YEAR:Object.freeze({key:'businessAnnual',tier:'BUSINESS',interval:'year',amount:39900})
});
const candidateId=(value,prefix)=>typeof value==='string'&&value.startsWith(prefix)&&/^[A-Za-z0-9_]{8,250}$/.test(value);
export function planCaiActSandboxCheckout(admission,{offer,requestId,channel,prices,providerPrice,customerBinding,nowMs=Date.now()}={}){
 const deny=reason=>Object.freeze({state:'HOLD',reason,providerWrite:false,authorityGranted:false,publicAccess:false});
 const subject=readCommercialSubject(admission,nowMs);
 if(!subject)return deny('IDENTITY');
 if(subject.owner)return deny('OWNER_EXEMPT');
 if(channel!=='EXTERNAL_WEBSITE')return deny('MARKETPLACE_HOLD');
 if(typeof offer!=='string'||!Object.hasOwn(caiActOffers,offer)||typeof requestId!=='string'||!/^([a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(requestId))return deny('REQUEST');
 const selected=caiActOffers[offer];
 const priceId=prices?.[selected.key];
 if(caiActSandboxPriceTier(priceId,prices)!==selected.tier||!candidateId(prices?.stripeProductId,'prod_'))return deny('CATALOG');
 if(providerPrice?.id!==priceId||providerPrice?.object!=='price'||providerPrice?.livemode!==false||providerPrice?.active!==true||providerPrice?.product!==prices.stripeProductId||providerPrice?.currency!=='eur'||providerPrice?.type!=='recurring'||providerPrice?.unit_amount!==selected.amount||providerPrice?.recurring?.interval!==selected.interval||providerPrice?.recurring?.interval_count!==1||providerPrice?.recurring?.usage_type!=='licensed')return deny('PROVIDER_PRICE');
 if(customerBinding?.userId!==subject.userId||customerBinding?.productId!=='CAI_ACT'||customerBinding?.livemode!==false||!candidateId(customerBinding?.customerId,'cus_'))return deny('CUSTOMER_BINDING');
 const idempotencyKey=createHash('sha256').update(JSON.stringify(['CAI_ACT_CHECKOUT_CANDIDATE@1',subject.userId,customerBinding.customerId,priceId,requestId.toLowerCase()])).digest('hex');
 const request=Object.freeze({mode:'subscription',customer:customerBinding.customerId,line_items:Object.freeze([Object.freeze({price:priceId,quantity:1})]),success_url:'https://capital-ai.online/account',cancel_url:'https://capital-ai.online/account',client_reference_id:subject.userId,subscription_data:Object.freeze({metadata:Object.freeze({product_id:'CAI_ACT',user_id:subject.userId})})});
 return Object.freeze({state:'SANDBOX_REQUEST_PLAN_ONLY',request,idempotencyKey,providerWrite:false,authorityGranted:false,publicAccess:false});
}
export function planCaiActSandboxPortal(admission,{channel,customerBinding,nowMs=Date.now()}={}){
 const deny=reason=>Object.freeze({state:'HOLD',reason,providerWrite:false,authorityGranted:false,publicAccess:false});
 const subject=readCommercialSubject(admission,nowMs);
 if(!subject||subject.owner)return deny('IDENTITY_OR_OWNER');
 if(channel!=='EXTERNAL_WEBSITE')return deny('MARKETPLACE_HOLD');
 if(customerBinding?.userId!==subject.userId||customerBinding?.productId!=='CAI_ACT'||customerBinding?.livemode!==false||!candidateId(customerBinding?.customerId,'cus_'))return deny('CUSTOMER_BINDING');
 return Object.freeze({state:'SANDBOX_REQUEST_PLAN_ONLY',request:Object.freeze({customer:customerBinding.customerId,return_url:'https://capital-ai.online/account'}),providerWrite:false,authorityGranted:false,publicAccess:false});
}

// Non-activating, server-only onboarding plan. Preferences are not entitlements.
const onboardingSkillIds = new Set(["PROMPT_INTELLIGENCE","ENTERPRISE_BLUEPRINT","ENTERPRISE_SCORER","ACTION_INTELLIGENCE","ANALYTICS_HUB"]);
export async function planCaiActCustomerOnboarding(admission,{skills=[],now=Date.now}={}) {
 const deny=()=>Object.freeze({state:'HOLD',authorityGranted:false,publicAccess:false,persistence:false});
 if(!Array.isArray(skills)||skills.length>onboardingSkillIds.size||skills.some(x=>typeof x!=='string'||!onboardingSkillIds.has(x))||new Set(skills).size!==skills.length)return deny();
 const subject=readCommercialSubject(admission,now());
 if(!subject)return deny();
 const selected=Object.freeze([...skills]);
 const entitlement=await evaluateCaiActCommercialCandidate(admission,{now});
 const current=readCommercialSubject(admission,now());
 if(!current||current.userId!==subject.userId||entitlement.tier==='NONE')return deny();
 return Object.freeze({state:'ONBOARDING_PLAN_ONLY',tier:entitlement.tier,identityBound:true,skills:selected,analyticsIntroduction:selected.includes('ANALYTICS_HUB'),authorityGranted:false,publicAccess:false,persistence:false});
}
