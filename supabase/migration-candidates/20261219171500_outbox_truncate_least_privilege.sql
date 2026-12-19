-- DB-M02b: review candidate only. Do not apply to a live database without separate
-- authorization and read-back of its ACLs and recovery path.
begin;

-- Keep the existing worker operations. Row-level policies do not cover TRUNCATE.
revoke truncate on table public.outbox_jobs, public.outbox_recovery_events from service_role;

do $$
begin
  if has_table_privilege('service_role', 'public.outbox_jobs', 'TRUNCATE')
     or has_table_privilege('service_role', 'public.outbox_recovery_events', 'TRUNCATE') then
    raise exception 'OUTBOX_TRUNCATE_STILL_GRANTED';
  end if;
end;
$$;

commit;
