-- Prepared for separately authorized deployment; never run by the Node server.
-- Uses existing Auth rows only. Creates no table, queue, scheduler or role grant.
begin;

create function public.capital_ai_read_oauth_binding(
  p_client_id uuid, p_user_id uuid, p_session_id uuid
) returns jsonb
language sql stable security definer set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'clientId', c.id, 'userId', s.user_id, 'sessionId', s.id,
    'clientActive', true, 'sessionActive', true, 'consentActive', true,
    'sessionScopes', coalesce(s.scopes, ''), 'consentScopes', x.scopes
  )
  from auth.oauth_clients c
  join auth.sessions s on s.oauth_client_id = c.id
  join auth.users u on u.id = s.user_id
  join auth.oauth_consents x on x.client_id = c.id and x.user_id = s.user_id
  where auth.role() = 'service_role'
    and c.id = p_client_id and s.user_id = p_user_id and s.id = p_session_id
    and c.deleted_at is null and x.revoked_at is null
    and (s.not_after is null or s.not_after > now())
    and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now());
$$;
revoke all on function public.capital_ai_read_oauth_binding(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.capital_ai_read_oauth_binding(uuid, uuid, uuid) to service_role;

-- Do not attach this hook blindly or replace an existing hook. Client-specific
-- resource audience; all other clients and normal website logins remain intact.
create function public.capital_ai_cai_act_access_token_hook(event jsonb)
returns jsonb language plpgsql stable set search_path = pg_catalog
as $$
declare claims jsonb := event->'claims';
begin
  if jsonb_typeof(claims) is distinct from 'object' then
    raise exception 'invalid_hook_claims';
  end if;
  if claims->>'client_id' = '81cbe7d8-b834-4ce4-8723-c91f1039612d' then
    claims := jsonb_set(claims, '{aud}', to_jsonb('https://capital-ai-uvsl.onrender.com/api/cai-act/mcp'::text));
  end if;
  return jsonb_build_object('claims', claims);
end;
$$;
revoke all on function public.capital_ai_cai_act_access_token_hook(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.capital_ai_cai_act_access_token_hook(jsonb) to supabase_auth_admin;

commit;
