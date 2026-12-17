-- CANDIDATE ONLY. Do not apply automatically; separate recovery and owner approval.
-- One permanent row per checkout, including revoke-before-grant tombstones.
create table private.learning_purchase_ledger (
  session_id text primary key check (session_id ~ '^cs_[A-Za-z0-9_]{1,250}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_intent_id text unique check (payment_intent_id ~ '^pi_[A-Za-z0-9_]{1,250}$'),
  customer_id text,
  granted_at timestamptz,
  revoked_at timestamptz,
  reason text check (reason in ('refunded','disputed')),
  check ((revoked_at is null) = (reason is null)),
  check (granted_at is not null or revoked_at is not null)
);
alter table private.learning_purchase_ledger enable row level security;
revoke all on private.learning_purchase_ledger from public,anon,authenticated,service_role;
create index learning_purchase_ledger_user_idx on private.learning_purchase_ledger(user_id);
-- Abort on conflicting historic payment identities rather than silently dropping them.
insert into private.learning_purchase_ledger(session_id,user_id,payment_intent_id,customer_id,granted_at)
select stripe_checkout_session_id,user_id,nullif(stripe_payment_intent_id,''),stripe_customer_id,entitled_at
from private.vocabulary_access where entitled_at is not null;

-- Keep existing access RPCs, quiz state and independent owner/trial rights intact.
create function private.learning_project_access(_user uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
declare p private.learning_purchase_ledger%rowtype;
begin
  select * into p from private.learning_purchase_ledger
    where user_id=_user and granted_at is not null and revoked_at is null
    order by granted_at,session_id limit 1;
  if found then
    insert into private.vocabulary_access(user_id,entitled_at,entitlement_source,stripe_checkout_session_id,stripe_customer_id,stripe_payment_intent_id,updated_at)
      values(_user,p.granted_at,'stripe_checkout',p.session_id,p.customer_id,p.payment_intent_id,now())
    on conflict(user_id) do update set entitled_at=excluded.entitled_at,entitlement_source=excluded.entitlement_source,
      stripe_checkout_session_id=excluded.stripe_checkout_session_id,stripe_customer_id=excluded.stripe_customer_id,
      stripe_payment_intent_id=excluded.stripe_payment_intent_id,updated_at=now();
  else
    update private.vocabulary_access set entitled_at=null,entitlement_source=null,stripe_checkout_session_id=null,
      stripe_customer_id=null,stripe_payment_intent_id=null,updated_at=now() where user_id=_user;
  end if;
end $$;
revoke all on function private.learning_project_access(uuid) from public,anon,authenticated,service_role;

-- Shared transaction lock serializes all Learning commerce writes, including absent rows.
-- Low-volume, no external call while locked; no lock held across Stripe HTTP.
create or replace function public.capital_ai_grant_vocabulary_entitlement(
  _user_id uuid,_stripe_checkout_session_id text,_stripe_customer_id text default null,
  _stripe_payment_intent_id text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare p private.learning_purchase_ledger%rowtype;
begin
  if _user_id is null or not exists(select 1 from auth.users where id=_user_id) then raise exception 'INVALID_USER'; end if;
  if _stripe_checkout_session_id is null or _stripe_checkout_session_id !~ '^cs_[A-Za-z0-9_]{1,250}$'
    or (_stripe_payment_intent_id is not null and _stripe_payment_intent_id !~ '^pi_[A-Za-z0-9_]{1,250}$')
  then raise exception 'INVALID_PAYMENT_IDENTITY'; end if;
  perform pg_advisory_xact_lock(1279607118,1);
  select * into p from private.learning_purchase_ledger where session_id=_stripe_checkout_session_id;
  if found then
    if p.user_id<>_user_id or (p.payment_intent_id is not null and p.payment_intent_id is distinct from _stripe_payment_intent_id)
      then raise exception 'PAYMENT_IDENTITY_CONFLICT'; end if;
    if p.revoked_at is not null then
      return jsonb_build_object('lifecycleVersion',1,'granted',false,'revoked',true);
    end if;
    -- Only bind missing historical intent when the server has verified this exact session.
    update private.learning_purchase_ledger set payment_intent_id=coalesce(payment_intent_id,_stripe_payment_intent_id)
      where session_id=_stripe_checkout_session_id;
  else
    insert into private.learning_purchase_ledger(session_id,user_id,payment_intent_id,customer_id,granted_at)
      values(_stripe_checkout_session_id,_user_id,_stripe_payment_intent_id,_stripe_customer_id,now());
  end if;
  perform private.learning_project_access(_user_id);
  return jsonb_build_object('lifecycleVersion',1,'granted',true,'revoked',false,'quantProEntitled',true,
    'entitlementSource','stripe_checkout','entitledAt',(select entitled_at from private.vocabulary_access where user_id=_user_id));
end $$;

create function public.capital_ai_revoke_learning_entitlement(
  _user_id uuid,_session_id text,_payment_intent_id text,_reason text
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare p private.learning_purchase_ledger%rowtype;
begin
  if _user_id is null or not exists(select 1 from auth.users where id=_user_id) then raise exception 'INVALID_USER'; end if;
  if _session_id is null or _session_id !~ '^cs_[A-Za-z0-9_]{1,250}$'
    or _payment_intent_id is null or _payment_intent_id !~ '^pi_[A-Za-z0-9_]{1,250}$'
    or _reason is null or _reason not in ('refunded','disputed') then raise exception 'INVALID_REVOCATION'; end if;
  perform pg_advisory_xact_lock(1279607118,1);
  select * into p from private.learning_purchase_ledger where session_id=_session_id;
  if found then
    if p.user_id<>_user_id or (p.payment_intent_id is not null and p.payment_intent_id<>_payment_intent_id)
      then raise exception 'PAYMENT_IDENTITY_CONFLICT'; end if;
    update private.learning_purchase_ledger set payment_intent_id=coalesce(payment_intent_id,_payment_intent_id),
      revoked_at=coalesce(revoked_at,now()),reason=coalesce(reason,_reason) where session_id=_session_id;
  else
    insert into private.learning_purchase_ledger(session_id,user_id,payment_intent_id,revoked_at,reason)
      values(_session_id,_user_id,_payment_intent_id,now(),_reason);
  end if;
  perform private.learning_project_access(_user_id);
  return jsonb_build_object('lifecycleVersion',1,'revoked',true);
end $$;
revoke all on function public.capital_ai_grant_vocabulary_entitlement(uuid,text,text,text),
  public.capital_ai_revoke_learning_entitlement(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.capital_ai_grant_vocabulary_entitlement(uuid,text,text,text),
  public.capital_ai_revoke_learning_entitlement(uuid,text,text,text) to service_role;
