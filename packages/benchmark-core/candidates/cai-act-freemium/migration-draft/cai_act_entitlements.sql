-- DRAFT ONLY: outside supabase/migrations; no production execution.
-- Requires existing private schema and auth.users. No new role or runtime grant.
BEGIN;
CREATE TABLE private.cai_act_sandbox_prices (
  price_id text PRIMARY KEY CHECK (price_id ~ '^price_[A-Za-z0-9_]{4,200}$'),
  stripe_product_id text NOT NULL CHECK (stripe_product_id ~ '^prod_[A-Za-z0-9_]{4,200}$'),
  tier text NOT NULL CHECK (tier IN ('PROFESSIONAL','BUSINESS')),
  interval_name text NOT NULL CHECK (interval_name IN ('month','year')),
  livemode boolean NOT NULL CHECK (NOT livemode),
  UNIQUE (tier, interval_name)
);
CREATE TABLE private.cai_act_sandbox_entitlements (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id text NOT NULL DEFAULT 'CAI_ACT' CHECK (product_id='CAI_ACT'),
  customer_id text NOT NULL UNIQUE CHECK (customer_id ~ '^cus_[A-Za-z0-9_]{4,200}$'),
  subscription_id text NOT NULL UNIQUE CHECK (subscription_id ~ '^sub_[A-Za-z0-9_]{4,200}$'),
  charge_id text NOT NULL UNIQUE CHECK (charge_id ~ '^ch_[A-Za-z0-9_]{4,200}$'),
  livemode boolean NOT NULL DEFAULT false CHECK (NOT livemode),
  tier text NOT NULL DEFAULT 'FREE' CHECK (tier IN ('FREE','PROFESSIONAL','BUSINESS')),
  period_end timestamptz,
  last_created bigint NOT NULL DEFAULT -1,
  refunded boolean NOT NULL DEFAULT false,
  revoked boolean NOT NULL DEFAULT false,
  CHECK (tier='FREE' OR (period_end IS NOT NULL AND NOT refunded AND NOT revoked))
);
CREATE TABLE private.cai_act_sandbox_events (
  event_id text PRIMARY KEY CHECK (event_id ~ '^evt_[A-Za-z0-9_]{4,200}$'),
  user_id uuid NOT NULL REFERENCES private.cai_act_sandbox_entitlements(user_id) ON DELETE CASCADE,
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  created_epoch bigint NOT NULL CHECK (created_epoch>=0),
  event_type text NOT NULL CHECK (event_type IN ('customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','charge.refunded')),
  received_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.cai_act_sandbox_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_sandbox_prices FORCE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_sandbox_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_sandbox_entitlements FORCE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_sandbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.cai_act_sandbox_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.cai_act_sandbox_prices,private.cai_act_sandbox_entitlements,private.cai_act_sandbox_events FROM PUBLIC,anon,authenticated,service_role;

-- Trusted server must verify raw webhook HMAC and authoritative provider readback
-- before invoking this candidate. No role is granted invocation.
CREATE FUNCTION private.cai_act_apply_sandbox_event(
 p_user uuid,p_customer text,p_subscription text,p_charge text,p_event text,p_digest text,
 p_created bigint,p_type text,p_price text,p_stripe_product text,p_status text,p_end timestamptz,p_livemode boolean
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE
 v_row private.cai_act_sandbox_entitlements%ROWTYPE;
 v_tier text;
 v_inserted integer;
BEGIN
 IF p_livemode IS DISTINCT FROM false OR p_created IS NULL OR p_created<0
 OR p_created>extract(epoch FROM clock_timestamp())+300
 OR p_event IS NULL OR p_event !~ '^evt_[A-Za-z0-9_]{4,200}$'
 OR p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$'
 OR p_type IS NULL OR p_type NOT IN ('customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','charge.refunded') THEN RETURN 'DENIED'; END IF;
 SELECT * INTO v_row FROM private.cai_act_sandbox_entitlements
 WHERE user_id=p_user AND customer_id=p_customer AND subscription_id=p_subscription AND charge_id=p_charge
 AND product_id='CAI_ACT' AND NOT livemode FOR UPDATE;
 IF NOT FOUND THEN RETURN 'BINDING_DENIED'; END IF;
 IF EXISTS(SELECT 1 FROM private.cai_act_sandbox_events WHERE event_id=p_event AND (user_id<>p_user OR payload_sha256<>p_digest)) THEN RETURN 'REPLAY_CONFLICT'; END IF;
 IF p_type IN ('customer.subscription.created','customer.subscription.updated') THEN
   IF v_row.refunded OR v_row.revoked THEN RETURN 'REVOCATION_LATCHED'; END IF;
   IF p_created<=v_row.last_created THEN
     IF EXISTS(SELECT 1 FROM private.cai_act_sandbox_events WHERE event_id=p_event AND user_id=p_user AND payload_sha256=p_digest) THEN RETURN 'DUPLICATE'; END IF;
     RETURN 'STALE_OR_AMBIGUOUS';
   END IF;
   SELECT tier INTO v_tier FROM private.cai_act_sandbox_prices WHERE price_id=p_price AND stripe_product_id=p_stripe_product AND NOT livemode;
   IF NOT FOUND THEN RETURN 'PRICE_DENIED'; END IF;
   IF p_status IS NULL OR p_status NOT IN ('active','trialing') OR p_end IS NULL OR p_end<=clock_timestamp() THEN v_tier:='FREE'; END IF;
 ELSE v_tier:='FREE'; END IF;
 INSERT INTO private.cai_act_sandbox_events(event_id,user_id,payload_sha256,created_epoch,event_type)
 VALUES(p_event,p_user,p_digest,p_created,p_type) ON CONFLICT(event_id) DO NOTHING;
 GET DIAGNOSTICS v_inserted=ROW_COUNT;
 IF v_inserted=0 THEN
   IF EXISTS(SELECT 1 FROM private.cai_act_sandbox_events WHERE event_id=p_event AND user_id=p_user AND payload_sha256=p_digest) THEN RETURN 'DUPLICATE'; END IF;
   RETURN 'REPLAY_CONFLICT';
 END IF;
 UPDATE private.cai_act_sandbox_entitlements SET tier=v_tier,
 period_end=CASE WHEN v_tier='FREE' THEN NULL ELSE p_end END,
 last_created=greatest(last_created,p_created),
 refunded=refunded OR p_type='charge.refunded',
 revoked=revoked OR p_type='customer.subscription.deleted'
 WHERE user_id=p_user;
 RETURN 'SANDBOX_CANDIDATE_ONLY';
END;
$fn$;
REVOKE ALL ON FUNCTION private.cai_act_apply_sandbox_event(uuid,text,text,text,text,text,bigint,text,text,text,text,timestamptz,boolean) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
