-- Candidate only. Requires Supabase Vault. No grant to any browser role.
begin;
create schema if not exists vocabulary_private;
revoke all on schema vocabulary_private from public, anon, authenticated;
create table vocabulary_private.account (
  uid uuid primary key references auth.users on delete cascade,
  sale text unique, license_id uuid, provider_id uuid,
  valid_until timestamptz, window_start timestamptz, attempts int default 0,
  day date, calls int default 0
);
create table vocabulary_private.token (
  digest text primary key, uid uuid not null references vocabulary_private.account on delete cascade,
  scope text not null check(scope in ('device','gpt')), expires timestamptz not null
);
create table vocabulary_private.card (
  id uuid primary key default gen_random_uuid(), uid uuid not null references vocabulary_private.account on delete cascade,
  deck text not null check(length(deck) between 1 and 60), front text not null check(length(front) between 1 and 180),
  back text not null check(length(back) between 1 and 1600), box int not null default 1 check(box between 1 and 5),
  due bigint not null default 0 check(due >= 0), rev int not null default 0,
  unique(uid,deck,front)
);
create index on vocabulary_private.card(uid,id);
alter table vocabulary_private.account enable row level security;
alter table vocabulary_private.token enable row level security;
alter table vocabulary_private.card enable row level security;

create function vocabulary_private.cleanup() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from vault.secrets where id in (old.license_id,old.provider_id);
  return old;
end $$;
create trigger cleanup after delete on vocabulary_private.account for each row execute function vocabulary_private.cleanup();

-- Service-only dispatcher. Never expose a decrypted field in an HTTP response.
create function public.vocabulary_companion(op text, actor uuid, arg jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  a vocabulary_private.account;
  c vocabulary_private.card;
  secret_id uuid;
  today date := (now() at time zone 'UTC')::date;
  email_address text;
begin
  if op='identity' then
    return (select jsonb_build_object('uid',t.uid,'scope',t.scope)
      from vocabulary_private.token t join auth.users u on u.id=t.uid
      where t.digest=arg->>'digest' and t.expires>now() and u.email_confirmed_at is not null
        and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()));
  end if;
  select lower(email) into email_address from auth.users where id=actor and email_confirmed_at is not null
    and deleted_at is null and (banned_until is null or banned_until<=now());
  if email_address is null then return null; end if;
  if op='check' then
    insert into vocabulary_private.account(uid) values(actor) on conflict do nothing;
  end if;
  select * into a from vocabulary_private.account where uid=actor for update;
  if not found then return null; end if;
  if op='revoke' then
    delete from vocabulary_private.token where uid=actor;
    return 'true';
  elsif op='forget' then
    delete from vault.secrets where id=a.provider_id;
    update vocabulary_private.account set provider_id=null where uid=actor;
    return 'true';
  elsif op='check' then
    if a.window_start is null or a.window_start <= now()-interval '10 minutes' then
      a.window_start:=now(); a.attempts:=0;
    end if;
    if a.attempts>=6 then return null; end if;
    update vocabulary_private.account set attempts=a.attempts+1,window_start=a.window_start where uid=actor;
    return jsonb_build_object('email',email_address,'sale',a.sale,'license',
      (select decrypted_secret from vault.decrypted_secrets where id=a.license_id));
  elsif op='grant' then
    if lower(arg->>'email') is distinct from email_address or coalesce(arg->>'sale','')=''
      or (a.sale is not null and a.sale<>arg->>'sale') then return null; end if;
    secret_id:=a.license_id;
    if secret_id is null then secret_id:=vault.create_secret(arg->>'license'); end if;
    update vocabulary_private.account set license_id=secret_id,sale=arg->>'sale',
      valid_until=now()+interval '15 minutes' where uid=actor;
    return 'true';
  end if;
  if a.valid_until is null or a.valid_until<=now() then return null; end if;
  case op
    when 'active' then return 'true';
    when 'issue' then
      delete from vocabulary_private.token where uid=actor and
        ((scope='gpt' and arg->>'scope'='gpt') or expires<=now());
      if arg->>'scope'='device' and
        (select count(*) from vocabulary_private.token where uid=actor and scope='device')>=10 then
        return null;
      end if;
      insert into vocabulary_private.token values(arg->>'digest',actor,arg->>'scope',now()+interval '30 days');
      return 'true';
    when 'connect' then
      if a.provider_id is null then
        secret_id:=vault.create_secret(arg->>'key');
        update vocabulary_private.account set provider_id=secret_id where uid=actor;
      else perform vault.update_secret(a.provider_id,arg->>'key'); end if;
      return 'true';
    when 'infer' then
      if a.provider_id is null or (a.day=today and a.calls>=12) then return null; end if;
      update vocabulary_private.account set day=today,calls=case when a.day=today then a.calls+1 else 1 end where uid=actor;
      return (select to_jsonb(decrypted_secret) from vault.decrypted_secrets where id=a.provider_id);
    when 'list' then
      return coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from
        (select id,deck,front,back,box,due as "nextReviewAt",rev from vocabulary_private.card
          where uid=actor and id>coalesce((arg->>'after')::uuid,'00000000-0000-0000-0000-000000000000')
          order by id limit 50) x),'[]'::jsonb);
    when 'add' then
      insert into vocabulary_private.card(uid,deck,front,back)
        values(actor,arg->>'deck',arg->>'front',arg->>'back') on conflict(uid,deck,front) do nothing;
      select * into c from vocabulary_private.card where uid=actor and deck=arg->>'deck' and front=arg->>'front' and back=arg->>'back';
    when 'get' then
      select * into c from vocabulary_private.card where uid=actor and id=(arg->>'id')::uuid;
    when 'review' then
      update vocabulary_private.card set box=(arg->>'box')::int,due=(arg->>'nextReviewAt')::bigint,rev=rev+1
        where uid=actor and id=(arg->>'id')::uuid and rev=(arg->>'rev')::int returning * into c;
    else return null;
  end case;
  if c.id is null then return null; end if;
  return jsonb_build_object('id',c.id,'deck',c.deck,'front',c.front,'back',c.back,
    'box',c.box,'nextReviewAt',c.due,'rev',c.rev);
end $$;
revoke all on function public.vocabulary_companion(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.vocabulary_companion(text,uuid,jsonb) to service_role;
commit;
