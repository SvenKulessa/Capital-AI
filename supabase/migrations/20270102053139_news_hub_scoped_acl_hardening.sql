-- Scope: NEWS tables only, server-side API access. No data operations.
DO $guard$
DECLARE n integer;
BEGIN
 SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace
 WHERE s.nspname='public' AND pg_get_userbyid(c.relowner)='postgres' AND
 ((c.relname IN ('news_hub_items','news_hub_polls','news_hub_poll_votes') AND c.relkind='r' AND c.relrowsecurity AND c.relacl::text='{postgres=arwdDxtm/postgres,anon=Dxtm/postgres,authenticated=Dxtm/postgres,service_role=Dxtm/postgres}')
 OR (c.relname IN ('news_hub_items_id_seq','news_hub_poll_votes_id_seq') AND c.relkind='S' AND c.relacl::text='{postgres=rwU/postgres,anon=w/postgres,authenticated=w/postgres,service_role=w/postgres}'));
 IF n <> 5 THEN RAISE EXCEPTION 'news_hub_acl_baseline_changed'; END IF;
END $guard$;
REVOKE ALL PRIVILEGES ON TABLE public.news_hub_items, public.news_hub_polls, public.news_hub_poll_votes FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL PRIVILEGES ON SEQUENCE public.news_hub_items_id_seq, public.news_hub_poll_votes_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.news_hub_items, public.news_hub_polls, public.news_hub_poll_votes TO service_role;
GRANT USAGE ON SEQUENCE public.news_hub_items_id_seq, public.news_hub_poll_votes_id_seq TO service_role;
DO $verify$
DECLARE t text; r text; p text;
BEGIN
 FOREACH t IN ARRAY ARRAY['news_hub_items','news_hub_polls','news_hub_poll_votes'] LOOP
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   FOREACH p IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] LOOP
    IF has_table_privilege(r,'public.'||t,p) THEN RAISE EXCEPTION 'news_hub_client_privilege_remaining'; END IF;
   END LOOP;
  END LOOP;
  IF NOT has_table_privilege('service_role','public.'||t,'SELECT') OR NOT has_table_privilege('service_role','public.'||t,'INSERT') THEN RAISE EXCEPTION 'news_hub_server_acl_missing'; END IF;
  FOREACH p IN ARRAY ARRAY['UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] LOOP
   IF has_table_privilege('service_role','public.'||t,p) THEN RAISE EXCEPTION 'news_hub_server_excess_privilege'; END IF;
  END LOOP;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['news_hub_items_id_seq','news_hub_poll_votes_id_seq'] LOOP
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   FOREACH p IN ARRAY ARRAY['USAGE','SELECT','UPDATE'] LOOP
    IF has_sequence_privilege(r,'public.'||t,p) THEN RAISE EXCEPTION 'news_hub_client_sequence_privilege_remaining'; END IF;
   END LOOP;
  END LOOP;
  IF NOT has_sequence_privilege('service_role','public.'||t,'USAGE') OR has_sequence_privilege('service_role','public.'||t,'UPDATE') OR has_sequence_privilege('service_role','public.'||t,'SELECT') THEN RAISE EXCEPTION 'news_hub_server_sequence_acl_invalid'; END IF;
 END LOOP;
END $verify$;