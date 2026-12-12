import { createHmac, timingSafeEqual } from 'node:crypto';
import { createEnterpriseTrial } from './enterprise-trial.mjs';
import { readFile } from 'node:fs/promises';
import { handleVocabularyGame } from './vocabulary-game.mjs';
import { boundedJson, readJson, secureUrl } from './http-security.mjs';

const DEFAULT_VOCABULARY_PRODUCT_ID = 'prod_VNTsrtlf2ZL8ja';
const DEFAULT_LEGACY_PRICE_ID = 'price_1UMiuIPKr4joNbEclpn8AwFW';
const SKU = 'learning-portal';
const LEGACY_SKU = 'market-vocabulary';
const VOCABULARY_BADGE_PATH = new URL('../CAPITAL-AI-PRODUCT/badge.svg', import.meta.url);
const VOCABULARY_BADGE_LICENSE_PATH = new URL('../docs/licenses/CAPITAL-AI-VOCABULARY-BADGE-CUSTOMER-LICENSE-1.0.md', import.meta.url);

function adminConfig(env) {
  try {
    const url = secureUrl(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
    const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (url.href !== url.origin + '/' || key.length < 32) return null;
    return { url: url.origin, key };
  } catch {
    return null;
  }
}

function rpcHeaders(key) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    apikey: key,
  };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  return headers;
}

// Non-2xx provider errors are intentionally rejected by boundedJson(). Decode
// only the one expected, nonsecret legacy-write lock within a strict byte cap.
async function boundedRpcErrorJson(response, maxBytes = 4096) {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) return null;
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function rpc(fetchImpl, config, name, body) {
  const response = await fetchImpl(new URL(`/rest/v1/rpc/${name}`, config.url), {
    method: 'POST',
    headers: rpcHeaders(config.key),
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  });
  const legacyLockCandidate = response.status === 400 &&
    name === 'capital_ai_private_notes' && body?._action === 'PUT';
  let payload = null;
  if (legacyLockCandidate) {
    payload = await boundedRpcErrorJson(response);
  } else if (response.status !== 204) {
    try {
      payload = await boundedJson(response, name === 'capital_ai_vocabulary_game' ? 262144 : undefined);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const error = new Error(`SUPABASE_RPC_${response.status}`);
    // Do not leak provider messages or interpret unrelated RPC failures as
    // a notes write lock; all unrecognized errors retain generic HTTP 503.
    if (legacyLockCandidate && payload && typeof payload === 'object' &&
        !Array.isArray(payload) && payload.code === 'P0001' &&
        payload.message === 'notes_revision_required') {
      error.notesLegacyWriteLocked = true;
    }
    throw error;
  }
  return payload;
}


const MAX_NOTES_REVISION = 9223372036854775807n;
function validNotesRevision(value, forWrite = false) {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(value)) return false;
  const revision = BigInt(value);
  return revision >= 0n && (forWrite ? revision < MAX_NOTES_REVISION : revision <= MAX_NOTES_REVISION);
}
function notesRpcPayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      !['ok','saved','conflict'].includes(value.status) ||
      typeof value.notes !== 'string' || !validNotesRevision(value.revision)) {
    throw new Error('INVALID_NOTES_RPC_RESPONSE');
  }
  return value;
}

function stripeId(value, prefix) {
  return typeof value === 'string' && value.startsWith(prefix) && value.length <= 255 ? value : '';
}

/** Validate Stripe's server-read line items, not caller/session metadata alone.
 * One purchased one-time SKU must have exactly one matching quantity-one price.
 * Live and test identities are supplied by separate server environments.
 */
export function verifyLearningPurchasedLineItems(items, {
  sku, learningPriceId = '', learningProductId = '',
  legacyPriceId = DEFAULT_LEGACY_PRICE_ID,
  legacyProductId = DEFAULT_VOCABULARY_PRODUCT_ID,
} = {}) {
  const expected = sku === SKU ? 2500 : sku === LEGACY_SKU ? 1900 : null;
  if (expected === null || items?.has_more !== false || !Array.isArray(items.data) || items.data.length !== 1) return false;
  const line = items.data[0];
  const price = line?.price;
  if (line?.quantity !== 1 || line?.amount_subtotal !== expected || !price
    || typeof price.id !== 'string' || !price.id.startsWith('price_')
    || price.currency !== 'eur' || price.unit_amount !== expected || price.recurring != null) return false;
  const expectedPriceId = sku === SKU ? learningPriceId : legacyPriceId;
  if (expectedPriceId && price.id !== expectedPriceId) return false;
  // Legacy entitlement must always match its historical, explicit price identity.
  if (sku === LEGACY_SKU && !expectedPriceId) return false;
  const expectedProductId = sku === SKU ? learningProductId : legacyProductId;
  if (expectedProductId && price.product !== expectedProductId) return false;
  return true;
}

// Verify the current provider charge, not only the original paid session.
export function verifyLearningUnreversedPayment(session) {
  const total = session.amount_total;
  if (total === 0) return (session.payment_status === 'no_payment_required' || session.payment_status === 'paid') &&
    session.amount_subtotal === 2500 && session.total_details?.amount_discount === 2500 &&
    session.payment_intent == null;
  const intent = session.payment_intent;
  const charge = intent?.latest_charge;
  return Number.isSafeInteger(total) && total > 0 && session.payment_status === 'paid' &&
    typeof session.livemode === 'boolean' &&
    /^pi_[A-Za-z0-9_]{1,250}$/.test(intent?.id || '') && intent.status === 'succeeded' &&
    intent.livemode === session.livemode && intent.currency === 'eur' && intent.amount_received === total &&
    /^ch_[A-Za-z0-9_]{1,250}$/.test(charge?.id || '') &&
    charge.payment_intent === intent.id && charge.livemode === session.livemode &&
    charge.currency === 'eur' && charge.amount === total && charge.amount_captured === total &&
    charge.paid === true && charge.captured === true &&
    charge.refunded === false && charge.amount_refunded === 0 && charge.disputed === false;
}

export function createVocabularyCheckout({ env = process.env, fetchImpl = fetch, auth } = {}) {
  const trialCampaign=createEnterpriseTrial({env,fetchImpl});
  const secret = env.STRIPE_SECRET_KEY || '';
  const supabase = adminConfig(env);
  // Only exact server-side 'true' activates OCC v2. Never infer activation from SQL or requests.
  const privateNotesOccV2Enabled = env.CAPITAL_AI_PRIVATE_NOTES_OCC_V2_ENABLED === 'true';
  const priceId = env.STRIPE_LEARNING_PORTAL_PRICE_ID || '';
  const learningProductId = env.STRIPE_LEARNING_PORTAL_PRODUCT_ID || '';
  const productId = env.STRIPE_VOCABULARY_PRODUCT_ID || DEFAULT_VOCABULARY_PRODUCT_ID;
  const legacyPriceId = env.STRIPE_VOCABULARY_PRICE_ID || DEFAULT_LEGACY_PRICE_ID;
  const webhookSecret=env.STRIPE_LEARNING_WEBHOOK_SECRET || '';
  const revocationEnabled=env.CAPITAL_AI_LEARNING_REVOCATION_ENABLED === 'true';
  const baseUrl = (env.PUBLIC_BASE_URL || 'https://capital-ai.online').replace(/\/$/, '');

  async function stripe(path, body) {
    const response = await fetchImpl(`https://api.stripe.com/v1${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${secret}`,
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    });
    const payload = await boundedJson(response);
    if (!response.ok) {
      const error = new Error('stripe_rejected');
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  async function requireUser(req, res, json) {
    const user = await auth?.verify?.(req, res);
    if (!user?.userId) {
      json(res, 401, { error: 'authentication_required' });
      return null;
    }
    return user;
  }

  async function access(userId) {
    if (!supabase) throw new Error('VOCABULARY_ACCESS_NOT_CONFIGURED');
    return rpc(fetchImpl, supabase, 'capital_ai_get_vocabulary_access', { _user_id: userId });
  }

  async function validateAndGrant(userId, sessionId) {
    if (!secret || !supabase || !sessionId.startsWith('cs_')) return null;
    const session = await stripe(`/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=payment_intent.latest_charge`);
    const total = session.amount_total;
    const discount = session.total_details?.amount_discount ?? 0;
    const learningPaid = session.metadata?.sku === SKU && session.mode === 'payment' && session.status === 'complete' &&
      session.amount_subtotal === 2500 && Number.isInteger(total) && Number.isInteger(discount) &&
      discount >= 0 && discount <= 2500 && total === 2500 - discount &&
      (session.payment_status === 'paid' || (total === 0 && session.payment_status === 'no_payment_required'));
    const legacyPaid = session.metadata?.sku === LEGACY_SKU && session.mode === 'payment' &&
      session.status === 'complete' && session.payment_status === 'paid' &&
      session.amount_subtotal === 1900 && session.amount_total === 1900;
    const valid =
      (learningPaid || legacyPaid) &&
      session.client_reference_id === userId &&
      session.metadata?.user_id === userId &&
      session.currency === 'eur' && session.mode !== 'subscription';

    if (!valid || session.id !== sessionId) return null;

    // A valid production Learning purchase must bind both persistent catalog IDs.
    // Throw for retryable configuration failure; historical Legacy stays independent.
    if (env.NODE_ENV === 'production' && learningPaid && (!priceId || !learningProductId)) {
      throw new Error('LEARNING_PRICE_NOT_CONFIGURED');
    }

    // Checkout session metadata and totals do not prove the purchased Stripe Price.
    // The provider's own line-item readback also rejects duplicates and extra SKUs.
    const lineItems = await stripe(`/checkout/sessions/${encodeURIComponent(sessionId)}/line_items?limit=2`);
    if (!verifyLearningPurchasedLineItems(lineItems, {
      sku: session.metadata?.sku, learningPriceId: priceId, learningProductId,
      legacyPriceId, legacyProductId: productId,
    })) return null;

    // Partial refunds also block a new grant pending a separate license policy.
    // This check does not revoke an entitlement already recorded in the database.
    if (!verifyLearningUnreversedPayment(session)) return null;

    const grant = await rpc(fetchImpl, supabase, 'capital_ai_grant_vocabulary_entitlement', {
      _user_id: userId,
      _stripe_checkout_session_id: session.id,
      _stripe_customer_id: stripeId(session.customer, 'cus_') || null,
      _stripe_payment_intent_id: stripeId(session.payment_intent?.id, 'pi_') || null,
    });
    if (grant?.revoked === true) return null;
    if (revocationEnabled && (grant?.lifecycleVersion !== 1 || grant.granted !== true)) throw Error('LEARNING_GRANT_UNCONFIRMED');
    return { sessionId: session.id, purchase: learningPaid && session.livemode === true ? {
      transactionId: createHmac('sha256', secret).update('learning-analytics:' + session.id).digest('hex'),
      value: total / 100, currency: 'EUR',
    } : null };
  }

  async function revokeFromEvent(event) {
    if (!revocationEnabled || !supabase || !secret) throw Error('LEARNING_REVOCATION_NOT_CONFIGURED');
    const object = event.data?.object;
    const refund = event.type === 'charge.refunded';
    const chargeId = refund ? object?.id : object?.charge;
    const live = /^(sk|rk)_live_/.test(secret);
    if (!/^(sk|rk)_(test|live)_/.test(secret) || event.livemode !== live ||
        !/^ch_[A-Za-z0-9_]{1,250}$/.test(chargeId || '')) throw Error('INVALID_REVERSAL_EVENT');
    const charge = await stripe('/charges/' + encodeURIComponent(chargeId));
    const pid = charge?.payment_intent;
    if (charge?.id !== chargeId || charge.livemode !== live ||
        !/^pi_[A-Za-z0-9_]{1,250}$/.test(pid || '') ||
        charge.currency !== 'eur' || charge.paid !== true || charge.captured !== true ||
        !Number.isSafeInteger(charge.amount) || charge.amount <= 0 ||
        !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 ||
        charge.amount_refunded > charge.amount) throw Error('INVALID_REVERSAL_CHARGE');
    // Partial refund does not revoke existing rights; a new grant is already blocked.
    if (refund && (charge.refunded !== true || charge.amount_refunded !== charge.amount)) return;
    // A signed dispute-created event stays terminal even if a later provider read
    // shows a closed dispute. Reinstatement is a separate explicit decision.
    const sessions = await stripe('/checkout/sessions?payment_intent=' + encodeURIComponent(pid) + '&limit=2');
    if (sessions?.has_more !== false || !Array.isArray(sessions.data) || sessions.data.length > 1) throw Error('AMBIGUOUS_REVERSAL_SESSION');
    if (sessions.data.length === 0) return;
    const session = sessions.data[0];
    const sku = session?.metadata?.sku;
    if (![SKU,LEGACY_SKU].includes(sku)) return;
    const uid = session.client_reference_id;
    if (!/^cs_[A-Za-z0-9_]{1,250}$/.test(session.id || '') || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(uid || '') ||
        uid !== session.metadata.user_id || session.payment_intent !== pid ||
        session.livemode !== live || session.mode !== 'payment' || session.status !== 'complete' ||
        session.currency !== 'eur' || session.amount_total !== charge.amount) throw Error('INVALID_REVERSAL_SESSION');
    if (sku === SKU && env.NODE_ENV === 'production' && (!priceId || !learningProductId)) throw Error('LEARNING_PRICE_NOT_CONFIGURED');
    const items = await stripe('/checkout/sessions/' + encodeURIComponent(session.id) + '/line_items?limit=2');
    if (!verifyLearningPurchasedLineItems(items,{sku,learningPriceId:priceId,learningProductId,legacyPriceId,legacyProductId:productId})) throw Error('INVALID_REVERSAL_CATALOG');
    const receipt = await rpc(fetchImpl,supabase,'capital_ai_revoke_learning_entitlement',{
      _user_id:uid,_session_id:session.id,_payment_intent_id:pid,_reason:refund?'refunded':'disputed',
    });
    if (receipt?.lifecycleVersion !== 1 || receipt.revoked !== true) throw Error('LEARNING_REVOCATION_UNCONFIRMED');
  }

  return {
    async handle(req, res, url, json) {
      if(url.pathname==='/api/billing/learning/webhook' && req.method==='POST') {
        if(webhookSecret.length<16) return json(res,503,{error:'learning_webhook_not_configured'}),true;
        let raw,event;
        try {raw=await readBody(req,65536);if(!verifyLearningWebhookSignature(raw,req.headers['stripe-signature'],webhookSecret)) return json(res,400,{error:'invalid_webhook_signature'}),true;event=JSON.parse(raw);}
        catch {return json(res,400,{error:'invalid_webhook_payload'}),true;}
        // Disabled candidate retains the pre-existing ignored-event response.
        if (revocationEnabled && ['charge.refunded','charge.dispute.created'].includes(event?.type)) {
          try { await revokeFromEvent(event); json(res,200,{received:true}); }
          catch { json(res,503,{error:'learning_revocation_unavailable'}); }
          return true;
        }
        if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event?.type)) return json(res,200,{received:true,ignored:true}),true;
        const session=event.data?.object;
        if(!session || !/^[a-f0-9-]{36}$/i.test(session.client_reference_id||'')) return json(res,200,{received:true,ignored:true}),true;
        try {
          if(session.metadata?.campaign==='enterprise-learning-3-days') await trialCampaign.activate(session.client_reference_id,session.id);
          else if([SKU,LEGACY_SKU].includes(session.metadata?.sku)) await validateAndGrant(session.client_reference_id,session.id);
          json(res,200,{received:true});
        } catch {json(res,503,{error:'learning_fulfillment_unavailable'});}
        return true;
      }

      if(url.pathname==='/api/billing/enterprise/trial' && req.method==='POST') {
        if(!auth?.sameOrigin?.(req)) return json(res,403,{error:'forbidden_origin'}),true;
        const user=await requireUser(req,res,json);if(!user) return true;
        try {const activated=await trialCampaign.activate(user.userId,url.searchParams.get('session_id'));json(res,activated?200:403,{activated});}
        catch {json(res,503,{error:'trial_activation_unavailable'});}
        return true;
      }

      if (url.pathname === '/api/billing/vocabulary/offer' && req.method === 'GET') {
        json(res, 200, {
          sku: SKU,
          productId: learningProductId || null,
          priceId: priceId || null,
          amountCents: 2500,
          currency: 'eur',
          taxBehavior: 'inclusive',
          quantProServerGated: true,
          freeQuizQuestionsPerDay: 1,
          name: 'Learning Portal',
        });
        return true;
      }

      if (url.pathname === '/api/billing/vocabulary/access' && req.method === 'GET') {
        const user = await requireUser(req, res, json);
        if (!user) return true;
        try {
          const state = await access(user.userId);
          json(res, 200, { authenticated: true, ...state });
        } catch {
          json(res, 503, { error: 'vocabulary_access_unavailable' });
        }
        return true;
      }

      if (url.pathname === '/api/billing/vocabulary/badge' && req.method === 'GET') {
        const user = await requireUser(req, res, json);
        if (!user) return true;
        try {
          const state = await access(user.userId);
          if (!state?.quantProEntitled) {
            json(res, 403, { error: 'vocabulary_entitlement_required' });
            return true;
          }
          const badge = await readFile(VOCABULARY_BADGE_PATH);
          res.writeHead(200, {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Content-Disposition': 'attachment; filename="capital-ai-market-vocabulary-badge.svg"',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(badge);
        } catch {
          json(res, 503, { error: 'vocabulary_badge_unavailable' });
        }
        return true;
      }

      if (url.pathname === '/api/billing/vocabulary/badge-license' && req.method === 'GET') {
        const user = await requireUser(req, res, json);
        if (!user) return true;
        try {
          const state = await access(user.userId);
          if (!state?.quantProEntitled) {
            json(res, 403, { error: 'vocabulary_entitlement_required' });
            return true;
          }
          const license = await readFile(VOCABULARY_BADGE_LICENSE_PATH);
          res.writeHead(200, {
            'Content-Type': 'text/markdown; charset=utf-8',
            'Content-Disposition': 'attachment; filename="CAPITAL-AI-VOCABULARY-BADGE-LICENSE.md"',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(license);
        } catch {
          json(res, 503, { error: 'vocabulary_badge_license_unavailable' });
        }
        return true;
      }

      if (url.pathname === '/api/learning/vocabulary/quiz/consume' && req.method === 'POST') {
        if (!auth?.sameOrigin?.(req)) return json(res, 403, { error: 'forbidden_origin' }), true;
        const user = await requireUser(req, res, json);
        if (!user) return true;
        if (!supabase) return json(res, 503, { error: 'vocabulary_access_unavailable' }), true;
        try {
          const state = await access(user.userId);
          if (state?.quantProEntitled) {
            json(res, 200, { allowed: true, entitled: true, quizUsed: Boolean(state.quizUsed) });
            return true;
          }
          const consumed = await rpc(fetchImpl, supabase, 'capital_ai_consume_vocabulary_quiz', {
            _user_id: user.userId,
          });
          if (!consumed?.consumed) {
            json(res, 409, { error: 'quiz_already_used', allowed: false, quizUsed: true });
            return true;
          }
          json(res, 200, { allowed: true, entitled: false, quizUsed: true, quizConsumedAt: consumed.quizConsumedAt });
        } catch {
          json(res, 503, { error: 'quiz_access_unavailable' });
        }
        return true;
      }

      if (url.pathname === '/api/learning/vocabulary/preview' && req.method === 'GET') {
        if (!supabase) return json(res, 503, { error: 'learning_unavailable' }), true;
        try {
          const terms = await rpc(fetchImpl, supabase, 'capital_ai_get_quant_pro_vocabulary', { _user_id: null });
          json(res, 200, { terms: Array.isArray(terms) ? terms.slice(0, 7) : [] });
        } catch { json(res, 503, { error: 'learning_unavailable' }); }
        return true;
      }

      if (url.pathname === '/api/profile/notes') {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (!['GET','PUT'].includes(req.method)) return json(res,405,{error:'method_not_allowed'}),true;
        if (req.method === 'PUT' && !auth?.sameOrigin?.(req)) return json(res,403,{error:'forbidden_origin'}),true;
        const user = await requireUser(req,res,json);
        if (!user) return true;
        if (!supabase) return json(res,503,{error:'notes_unavailable'}),true;

        let notes = null;
        let expectedRevision = null;
        if (req.method === 'PUT') {
          let body;
          try { body = JSON.parse(await readBody(req,65536)); }
          catch { return json(res,400,{error:'invalid_notes'}),true; }
          if (!body || typeof body !== 'object' || Array.isArray(body) ||
              typeof body.notes !== 'string' || body.notes.length > 10000) {
            return json(res,400,{error:'invalid_notes'}),true;
          }
          if (body.expectedUserId !== user.userId) return json(res,409,{error:'session_changed'}),true;
          if (privateNotesOccV2Enabled) {
            if (!Object.hasOwn(body,'expectedRevision')) return json(res,428,{error:'revision_required'}),true;
            if (!validNotesRevision(body.expectedRevision,true)) return json(res,400,{error:'invalid_revision'}),true;
            expectedRevision = body.expectedRevision;
          } else if (Object.hasOwn(body,'expectedRevision')) {
            // A mid-session feature toggle must not downgrade an OCC write to legacy.
            return json(res,409,{error:'notes_contract_changed'}),true;
          }
          notes = body.notes;
        }
        if (!privateNotesOccV2Enabled) {
          // Existing production schema has no revision column / v2 RPC.
          try {
            const result = await rpc(fetchImpl,supabase,'capital_ai_private_notes',{
              _user_id:user.userId, _notes:notes, _action:req.method,
            });
            if (typeof result !== 'string' || (req.method === 'PUT' && result !== notes)) {
              throw new Error('INVALID_LEGACY_NOTES_RESPONSE');
            }
            json(res,200,{notes:result,userId:user.userId});
          } catch (reason) {
            if (req.method === 'PUT' && reason?.notesLegacyWriteLocked === true) {
              json(res,409,{error:'notes_write_locked'});
            } else {
              json(res,503,{error:'notes_unavailable'});
            }
          }
          return true;
        }
        try {
          const result = notesRpcPayload(await rpc(fetchImpl,supabase,'capital_ai_private_notes_v2',{
            _user_id:user.userId, _action:req.method, _notes:notes, _expected_revision:expectedRevision,
          }));
          if (req.method === 'PUT' && result.status === 'conflict') {
            json(res,409,{error:'notes_revision_conflict',userId:user.userId,
              currentNotes:result.notes,currentRevision:result.revision});
            return true;
          }
          if (result.status !== (req.method === 'PUT' ? 'saved' : 'ok')) {
            throw new Error('UNEXPECTED_NOTES_RPC_STATUS');
          }
          if (req.method === 'PUT' &&
              (result.notes !== notes ||
               result.revision !== (BigInt(expectedRevision)+1n).toString())) {
            throw new Error('UNCONFIRMED_NOTES_WRITE');
          }
          json(res,200,{notes:result.notes,userId:user.userId,revision:result.revision});
        } catch {
          json(res,503,{error:'notes_unavailable'});
        }
        return true;
      }

      if (/^\/api\/learning\/word-game(?:\/[a-z]+)?$/.test(url.pathname)) {
        if (req.method !== 'GET' && !auth?.sameOrigin?.(req)) return json(res, 403, { error: 'forbidden_origin' }), true;
        const user = await requireUser(req, res, json);
        if (!user) return true;
        if (!supabase) return json(res, 503, { error: 'learning_unavailable' }), true;
        try {
          await handleVocabularyGame({ req, res, url, json, userId: user.userId, readJson,
            store: body => rpc(fetchImpl, supabase, 'capital_ai_vocabulary_game', body) });
        } catch { json(res, 503, { error: 'game_progress_unavailable' }); }
        return true;
      }

      if (url.pathname === '/api/learning/favorites' && ['GET', 'POST', 'DELETE'].includes(req.method)) {
        if (req.method !== 'GET' && !auth?.sameOrigin?.(req)) return json(res, 403, { error: 'forbidden_origin' }), true;
        const user = await requireUser(req, res, json);
        if (!user) return true;
        // Account-bound dashboard clients supply the previously verified subject.
        // Existing public glossary clients retain their current session-only contract.
        const expected = req.headers?.['x-capital-ai-expected-user'];
        if (expected !== undefined && expected !== user.userId) return json(res, 409, { error: 'session_changed' }), true;
        if (!supabase) return json(res, 503, { error: 'learning_unavailable' }), true;
        try {
          const id = url.searchParams.get('id');
          if (req.method !== 'GET' && (!id || !/^[a-z0-9_-]{1,120}$/.test(id))) return json(res, 400, { error: 'invalid_term' }), true;
          const favorites = await rpc(fetchImpl, supabase, 'capital_ai_learning_favorites', { _user_id: user.userId, _term_id: id, _action: req.method });
          json(res, 200, { favorites, userId: user.userId });
        } catch { json(res, 503, { error: 'favorites_unavailable' }); }
        return true;
      }

      if (url.pathname === '/api/learning/vocabulary/quant-pro' && req.method === 'GET') {
        const user = await requireUser(req, res, json);
        if (!user) return true;
        try {
          const state = await access(user.userId);
          if (!state?.quantProEntitled) {
            json(res, 403, { error: 'vocabulary_entitlement_required' });
            return true;
          }
          const terms = await rpc(fetchImpl, supabase, 'capital_ai_get_quant_pro_vocabulary', {
            _user_id: user.userId,
          });
          if (!Array.isArray(terms)) {
            json(res, 403, { error: 'vocabulary_entitlement_required' });
            return true;
          }
          json(res, 200, {
            schema: 'CAPITAL_AI_QUANT_PRO_VOCABULARY@1',
            count: terms.length,
            terms,
          });
        } catch {
          json(res, 503, { error: 'vocabulary_access_unavailable' });
        }
        return true;
      }

      if (url.pathname === '/api/billing/vocabulary/checkout' && req.method === 'POST') {
        if (!secret || !auth || !supabase) return json(res, 503, { error: 'checkout_unavailable' }), true;
        if (!auth.sameOrigin(req)) return json(res, 403, { error: 'forbidden_origin' }), true;
        const user = await requireUser(req, res, json);
        if (!user) return true;
        let withdrawalWaived = false;
        try {
          const raw = await readBody(req);
          withdrawalWaived = JSON.parse(raw || '{}').withdrawalWaived === true;
        } catch {
          return json(res, 400, { error: 'bad_request' }), true;
        }
        try {
          const existing = await access(user.userId);
          if(existing?.quantProEntitled && (!existing?.trialActive || existing?.entitlementSource === 'stripe_checkout')) return json(res,409,{error:'learning_already_entitled'}),true;
        } catch {return json(res,503,{error:'learning_access_unavailable'}),true;}
        if (!withdrawalWaived) return json(res, 400, { error: 'withdrawal_waiver_required' }), true;
        const form = new URLSearchParams({
          mode: 'payment',
          allow_promotion_codes: 'true',
          'line_items[0][quantity]': '1',
          success_url: `${baseUrl}/checkout/confirmation?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${baseUrl}/learning?vocabulary=cancelled`,
          client_reference_id: user.userId,
          'metadata[sku]': SKU,
          'metadata[user_id]': user.userId,
          'metadata[withdrawal_waived]': 'true',
          'payment_intent_data[statement_descriptor]': 'CAPITAL-AI LEARN',
        });
        // Production must use the verified persistent Live Stripe Price/Product pair;
        // never mint an untracked inline price if either server setting is missing.
        if (env.NODE_ENV === 'production' && (!priceId || !learningProductId)) {
          return json(res, 503, { error: 'learning_price_not_configured' }), true;
        }
        if (priceId) {
          try {
            const price = await stripe(`/prices/${encodeURIComponent(priceId)}`);
            if (!price.active || price.currency !== 'eur' || price.unit_amount !== 2500 || price.recurring || !learningProductId || price.product !== learningProductId) throw new Error('price_mismatch');
          } catch { return json(res, 503, { error: 'learning_price_mismatch' }), true; }
          form.set('line_items[0][price]', priceId);
        } else {
          form.set('line_items[0][price_data][currency]', 'eur');
          form.set('line_items[0][price_data][unit_amount]', '2500');
          form.set('line_items[0][price_data][tax_behavior]', 'inclusive');
          form.set('line_items[0][price_data][product_data][name]', 'Learning Portal');
        }
        try {
          const session = await stripe('/checkout/sessions', form);
          const target = new URL(session.url);
          if (!/^cs_[A-Za-z0-9_]{4,240}$/.test(session.id || '') || target.protocol !== 'https:' || target.hostname !== 'checkout.stripe.com' || target.username || target.password || target.port) throw new Error('invalid_checkout_session');
          json(res, 200, { url: session.url, sessionId: session.id });
        } catch {
          json(res, 502, { error: 'checkout_rejected' });
        }
        return true;
      }

      if (url.pathname === '/api/billing/vocabulary/entitlement' && req.method === 'GET') {
        const user = await requireUser(req, res, json);
        if (!user) return true;
        const sessionId = url.searchParams.get('session_id') || '';
        try {
          let grantedSessionId = null;
          if (sessionId) grantedSessionId = await validateAndGrant(user.userId, sessionId);
          const state = await access(user.userId);
          json(res, 200, {
            entitled: Boolean(state?.quantProEntitled),
            quizUsed: Boolean(state?.quizUsed),
            sessionId: grantedSessionId?.sessionId ?? null,
            purchase: grantedSessionId?.purchase ?? null,
            entitlementSource: state?.entitlementSource || null,
          });
        } catch {
          json(res, 503, { error: 'vocabulary_entitlement_unavailable' });
        }
        return true;
      }

      return false;
    },
  };
}

function readBody(req, limit=4096) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('body_too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function verifyLearningWebhookSignature(raw,header,secret,now=Date.now()) {
  if(typeof header!=='string'||typeof raw!=='string') return false;
  const parts=header.split(',').map(part=>part.split('='));
  const timestamp=Number(parts.find(([key])=>key==='t')?.[1]);
  if(!Number.isSafeInteger(timestamp)||Math.abs(now/1000-timestamp)>300) return false;
  const expected=createHmac('sha256',secret).update(`${timestamp}.${raw}`).digest();
  return parts.some(([key,value])=>key==='v1'&&/^[a-f0-9]{64}$/i.test(value||'')&&timingSafeEqual(expected,Buffer.from(value,'hex')));
}
