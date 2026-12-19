-- Run only against the throwaway PostgreSQL database created by the existing CI job.
\set ON_ERROR_STOP on
do $$
begin
  if current_database() <> 'outbox_acl_ci' then
    raise exception 'REQUIRES_DISPOSABLE_OUTBOX_FIXTURE';
  end if;
end;
$$;

-- Reproduce the documented default-grant shape only in this isolated test database.
alter default privileges in schema public grant truncate on tables to service_role;
\ir ../supabase/migrations/20260814221830_outbox_jobs.sql
\ir ../supabase/migrations/20260920161056_outbox_worker_recovery.sql
\ir ../supabase/migrations/20260920161445_fix_outbox_worker_recovery_job_id_ambiguity.sql

do $$
begin
  if not has_table_privilege('service_role', 'public.outbox_jobs', 'TRUNCATE')
     or not has_table_privilege('service_role', 'public.outbox_recovery_events', 'TRUNCATE') then
    raise exception 'OUTBOX_FIXTURE_ACL_MISMATCH';
  end if;
end;
$$;

\ir ../supabase/migration-candidates/20261219171500_outbox_truncate_least_privilege.sql
-- Applying the candidate twice must not regrant a privilege or break the workflow.
\ir ../supabase/migration-candidates/20261219171500_outbox_truncate_least_privilege.sql
do $$
declare
  target text;
begin
  foreach target in array array['public.outbox_jobs', 'public.outbox_recovery_events'] loop
    if has_table_privilege('service_role', target, 'TRUNCATE')
       or has_table_privilege('authenticated', target, 'SELECT')
       or has_table_privilege('anon', target, 'SELECT') then
      raise exception 'OUTBOX_TRUST_BOUNDARY_FAILED: %', target;
    end if;
  end loop;
end;
$$;

set role service_role;
do $$
declare
  first_id uuid;
  claimed_id uuid;
  enqueued_again boolean;
begin
  select job_id into strict first_id from public.enqueue_outbox_job(
    'ci-outbox-fixture', '{}'::jsonb, 'outbox-fixture-dedup'
  );
  select enqueued into strict enqueued_again from public.enqueue_outbox_job(
    'ci-outbox-fixture', '{}'::jsonb, 'outbox-fixture-dedup'
  );
  if enqueued_again or (select count(*) from public.outbox_jobs) <> 1 then
    raise exception 'OUTBOX_DEDUP_REGRESSION';
  end if;
  select job_id into strict claimed_id from public.claim_outbox_job_v2('ci-worker', 30);
  if first_id is distinct from claimed_id then
    raise exception 'OUTBOX_CLAIM_REGRESSION';
  end if;
  if not public.heartbeat_outbox_job(claimed_id, 'ci-worker', 30) then
    raise exception 'OUTBOX_HEARTBEAT_REGRESSION';
  end if;
  if not public.quarantine_outbox_job(claimed_id, 'ci-worker', 'synthetic-only') then
    raise exception 'OUTBOX_QUARANTINE_REGRESSION';
  end if;
  if (select count(*) from public.outbox_recovery_events where job_id = claimed_id) <> 1 then
    raise exception 'OUTBOX_RECOVERY_EVIDENCE_REGRESSION';
  end if;
end;
$$;
reset role;
select 'VERIFIED: isolated outbox denies TRUNCATE and retains enqueue, dedup, claim, heartbeat and recovery evidence';
