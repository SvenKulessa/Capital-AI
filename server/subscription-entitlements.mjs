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
export async function evaluateCaiActCommercialCandidate(admission,{readSubscription,now=Date.now}={}) {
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
    return result(tier==='pro'?'PROFESSIONAL':tier==='enterprise'?'BUSINESS':'FREE','SANDBOX_CANDIDATE_ONLY');
  }catch{return deny();}finally{clearTimeout(timer);}
}
