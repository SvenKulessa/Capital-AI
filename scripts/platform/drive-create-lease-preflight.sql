-- Read-only catalog preflight for the staged Drive create lease.
-- No RPC calls, lock rows, credentials, private targets or mutation.
-- CATALOG_MATCH_ONLY is not an operational lease, source attestation or grant.
with objects as (
  select pg_catalog.to_regnamespace('capital_ai_drive_lock')::oid as schema_oid,
    pg_catalog.to_regclass('capital_ai_drive_lock.exclusive_create')::oid as table_oid,
    pg_catalog.to_regrole('anon')::oid as anon_oid,
    pg_catalog.to_regrole('authenticated')::oid as authenticated_oid,
    pg_catalog.to_regrole('service_role')::oid as service_oid
), expected(signature) as (
  values ('public.capital_ai_drive_lock_acquire(uuid)'),
    ('public.capital_ai_drive_lock_mark_write(uuid,text,text,text)'),
    ('public.capital_ai_drive_lock_release(uuid)')
), rpc as (
  select pg_catalog.count(p.oid) as found,
    pg_catalog.count(*) filter (where p.oid is not null
      and not p.prosecdef and not p.proretset
      and p.prorettype = 'pg_catalog.bool'::regtype
      and p.provolatile = 'v'
      and l.lanname = 'sql'
      and p.proconfig @> array['search_path=""']::text[]
      and pg_catalog.has_function_privilege(o.service_oid,p.oid,'EXECUTE')
      and not pg_catalog.has_function_privilege(o.anon_oid,p.oid,'EXECUTE')
      and not pg_catalog.has_function_privilege(o.authenticated_oid,p.oid,'EXECUTE')
      and not exists (
        select 1 from pg_catalog.aclexplode(
          coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
        where a.grantee = 0 and a.privilege_type = 'EXECUTE'
      )) as conforming
  from expected e cross join objects o
  left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(e.signature)::oid
  left join pg_catalog.pg_language l on l.oid=p.prolang
), named_rpc as (
  select pg_catalog.count(*) as found
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in (
    'capital_ai_drive_lock_acquire','capital_ai_drive_lock_mark_write',
    'capital_ai_drive_lock_release')
), checks as (
  select o.schema_oid is not null as schema_present,
    o.table_oid is not null as table_present,
    r.found as exact_rpc_count, n.found as named_rpc_count,
    r.conforming as conforming_rpc_count,
    coalesce(
      o.anon_oid is not null and o.authenticated_oid is not null and o.service_oid is not null
      and pg_catalog.has_schema_privilege(o.service_oid,o.schema_oid,'USAGE')
      and not pg_catalog.has_schema_privilege(o.anon_oid,o.schema_oid,'USAGE,CREATE')
      and not pg_catalog.has_schema_privilege(o.authenticated_oid,o.schema_oid,'USAGE,CREATE')
      and c.relkind='r' and c.relnamespace=o.schema_oid and c.relrowsecurity
      and s.rolbypassrls
      and pg_catalog.has_table_privilege(o.service_oid,o.table_oid,'SELECT')
      and pg_catalog.has_table_privilege(o.service_oid,o.table_oid,'INSERT')
      and pg_catalog.has_table_privilege(o.service_oid,o.table_oid,'UPDATE')
      and pg_catalog.has_table_privilege(o.service_oid,o.table_oid,'DELETE')
      and not pg_catalog.has_table_privilege(o.anon_oid,o.table_oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      and not pg_catalog.has_table_privilege(o.authenticated_oid,o.table_oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      and not pg_catalog.has_any_column_privilege(o.anon_oid,o.table_oid,'SELECT,INSERT,UPDATE,REFERENCES')
      and not pg_catalog.has_any_column_privilege(o.authenticated_oid,o.table_oid,'SELECT,INSERT,UPDATE,REFERENCES'),
      false) as private_table_boundary_matches
  from objects o cross join rpc r cross join named_rpc n
  left join pg_catalog.pg_class c on c.oid=o.table_oid
  left join pg_catalog.pg_roles s on s.oid=o.service_oid
)
select case
    when not schema_present and not table_present and named_rpc_count=0 then 'CATALOG_ABSENT'
    when schema_present and table_present and exact_rpc_count=3 and named_rpc_count=3
      and conforming_rpc_count=3 and private_table_boundary_matches then 'CATALOG_MATCH_ONLY'
    else 'CATALOG_DRIFT'
  end as status,
  schema_present,table_present,exact_rpc_count,named_rpc_count,
  conforming_rpc_count,private_table_boundary_matches
from checks;
