-- Additive, service-only fulfillment foundation. No migration execution,
-- checkout activation, seed grants or role changes happen from application code.
begin;

-- Dedicated private objects. No anon/authenticated Storage policies are added;
-- the delivery BFF reads exact checksummed objects using the service role.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('compact-bundle-releases', 'compact-bundle-releases', false, 1048576, array['application/pdf'])
on conflict (id) do nothing;
do $$
begin
  if not exists (
    select 1 from storage.buckets
    where id = 'compact-bundle-releases' and public is false
      and file_size_limit = 1048576 and allowed_mime_types = array['application/pdf']
  ) then raise exception 'COMPACT_PRIVATE_BUCKET_REQUIRED'; end if;
end $$;

create table private.compact_commerce_grants (
  checkout_session_id text primary key check (checkout_session_id ~ '^cs_live_[A-Za-z0-9]{12,200}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text not null check (sku in ('A','B','C','D','E')),
  kind text not null check (kind in ('purchase','trial')),
  release_sha256 text not null check (release_sha256 ~ '^[0-9a-f]{64}$'),
  payment_intent_id text unique check (payment_intent_id ~ '^pi_[A-Za-z0-9]{8,200}$'),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  constraint compact_grant_shape check (
    (kind = 'purchase' and payment_intent_id is not null and expires_at is null)
    or (kind = 'trial' and sku = 'A' and payment_intent_id is null
      and expires_at is not null and expires_at - starts_at = interval '168 hours')
  )
);
create unique index compact_trial_once_per_account on private.compact_commerce_grants (user_id) where kind = 'trial';
create index compact_grants_owner_idx on private.compact_commerce_grants (user_id, sku);
alter table private.compact_commerce_grants enable row level security;
revoke all on private.compact_commerce_grants from public, anon, authenticated, service_role;

-- Preserve a revoked payment even when Stripe delivers refund before checkout completion.
create table private.compact_commerce_revocations (
  payment_intent_id text primary key check (payment_intent_id ~ '^pi_[A-Za-z0-9]{8,200}$'),
  revoked_at timestamptz not null default now()
);
alter table private.compact_commerce_revocations enable row level security;
revoke all on private.compact_commerce_revocations from public, anon, authenticated, service_role;

create function public.capital_ai_compact_record_grant(
  _user_id uuid, _sku text, _kind text, _session_id text,
  _release_sha256 text, _payment_intent_id text default null
) returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare
  existing private.compact_commerce_grants%rowtype;
  start_time timestamptz := statement_timestamp();
begin
  if _user_id is null or _sku is null or _kind is null or _session_id is null
    or _release_sha256 is null or _sku not in ('A','B','C','D','E')
    or _kind not in ('purchase','trial') or _session_id !~ '^cs_live_[A-Za-z0-9]{12,200}$'
    or _release_sha256 !~ '^[0-9a-f]{64}$' then return false; end if;
  if _kind = 'purchase' then
    if _payment_intent_id is null or _payment_intent_id !~ '^pi_[A-Za-z0-9]{8,200}$' then return false; end if;
    perform pg_advisory_xact_lock(hashtextextended('compact-pay:' || _payment_intent_id, 0));
    if exists (select 1 from private.compact_commerce_revocations r where r.payment_intent_id = _payment_intent_id)
      then return false; end if;
  elsif _payment_intent_id is not null or _sku <> 'A' then return false;
  end if;

  insert into private.compact_commerce_grants
    (checkout_session_id, user_id, sku, kind, release_sha256, payment_intent_id, starts_at, expires_at)
  values (_session_id, _user_id, _sku, _kind, _release_sha256, _payment_intent_id,
    start_time, case when _kind = 'trial' then start_time + interval '168 hours' end)
  on conflict do nothing;
  select * into existing from private.compact_commerce_grants g where g.checkout_session_id = _session_id;
  return found and existing.user_id = _user_id and existing.sku = _sku
    and existing.kind = _kind and existing.release_sha256 = _release_sha256
    and existing.payment_intent_id is not distinct from _payment_intent_id
    and existing.revoked_at is null and (existing.expires_at is null or existing.expires_at > start_time);
end $$;

create function public.capital_ai_compact_revoke_payment(_payment_intent_id text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
begin
  if _payment_intent_id is null or _payment_intent_id !~ '^pi_[A-Za-z0-9]{8,200}$' then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('compact-pay:' || _payment_intent_id, 0));
  insert into private.compact_commerce_revocations (payment_intent_id) values (_payment_intent_id)
    on conflict do nothing;
  update private.compact_commerce_grants set revoked_at = coalesce(revoked_at, statement_timestamp())
    where payment_intent_id = _payment_intent_id;
  return true;
end $$;

create function public.capital_ai_compact_access(_user_id uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select jsonb_build_object(
    'trialUntil', max(g.expires_at) filter (where g.kind = 'trial'),
    'purchases', coalesce(jsonb_agg(distinct jsonb_build_object('sku', g.sku, 'sha256', g.release_sha256))
      filter (where g.kind = 'purchase'), '[]'::jsonb)
  )
  from private.compact_commerce_grants g
  where g.user_id = _user_id and g.revoked_at is null and g.starts_at <= now()
    and (g.expires_at is null or g.expires_at > now())
$$;

revoke all on function public.capital_ai_compact_record_grant(uuid,text,text,text,text,text),
  public.capital_ai_compact_revoke_payment(text), public.capital_ai_compact_access(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.capital_ai_compact_record_grant(uuid,text,text,text,text,text),
  public.capital_ai_compact_revoke_payment(text), public.capital_ai_compact_access(uuid) to service_role;

-- Preserve the existing Enterprise and purchased rights. Mission 7 adds
-- only the customer-facing Learning Hub rights already enabled by the
-- existing fully entitled learning trial, not account roles, billing tiers or IAM.
create or replace function public.capital_ai_get_vocabulary_access(_user_id uuid)
returns jsonb language sql security definer set search_path = pg_catalog stable as $$
  with rights as (
    select exists(select 1 from public.profiles p where p.id = _user_id and p.iam_role = 'owner') as owner,
      exists(select 1 from private.vocabulary_access a where a.user_id = _user_id and a.entitled_at is not null) as learning,
      (exists(select 1 from private.enterprise_learning_trials t where t.user_id=_user_id and t.activated_at is not null and t.ends_at>now())
       or (public.capital_ai_compact_access(_user_id)->>'trialUntil') is not null) as trial,
      exists(select 1 from public.subscriptions s where s.user_id = _user_id
        and s.tier in ('Starter','Pro','Enterprise') and s.status in ('active','trialing')
        and s.current_period_end > now()) as starter,
      exists(select 1 from public.subscriptions s where s.user_id = _user_id
        and s.tier in ('Pro','Enterprise') and s.status in ('active','trialing')
        and s.current_period_end > now()) as pro
  )
  select jsonb_build_object(
    'quizUsed', coalesce((v.quiz_consumed_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date,false),
    'quizConsumedAt',v.quiz_consumed_at,'quantProEntitled',r.owner or r.learning or r.trial,
    'learningEntitled',r.owner or r.learning or r.trial,'owner',r.owner,
    'atlasEntitled',r.owner or r.trial or (r.learning and r.starter),'chartQuizEntitled',r.owner or r.trial or (r.learning and r.pro),
    'trialActive',r.trial,'entitledAt',v.entitled_at,'entitlementSource',v.entitlement_source
  ) from rights r left join private.vocabulary_access v on v.user_id = _user_id
$$;
revoke all on function public.capital_ai_get_vocabulary_access(uuid) from public, anon, authenticated;
grant execute on function public.capital_ai_get_vocabulary_access(uuid) to service_role;
commit;
