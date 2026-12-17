#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
image='postgres:17.12-alpine@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73'
tmp="$(mktemp -d)"
container=''
cleanup(){ if [ -n "$container" ]; then docker rm -f "$container" >/dev/null 2>&1 || true; fi; rm -rf "$tmp"; }
trap cleanup EXIT
container="$(docker run --detach --rm --network none -e POSTGRES_HOST_AUTH_METHOD=trust "$image")"
[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$container")" = none ]
ready=0
for _ in $(seq 1 150); do
 if docker logs "$container" 2>&1 | grep 'PostgreSQL init process complete; ready for start up' >/dev/null && docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then ready=1; break; fi
 sleep .3
done
[ "$ready" = 1 ]
pg(){ docker exec -i "$container" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
q(){ pg -c "$1"; }
expect(){ local actual; actual="$(q "$1")"; [ "$actual" = "$2" ] || { printf 'FAIL expected=%s actual=%s\n' "$2" "$actual" >&2; exit 1; }; }
case "$(q 'SHOW server_version')" in 17.*) ;; *) exit 1;; esac
pg <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
SQL
pg < packages/benchmark-core/candidates/cai-act-freemium/migration-draft/cai_act_entitlements.sql
echo PG01=PASS
pg <<'SQL'
INSERT INTO private.cai_act_sandbox_prices VALUES ('price_fixturePro','prod_fixture','PROFESSIONAL','month',false);
INSERT INTO private.cai_act_sandbox_entitlements(user_id,customer_id,subscription_id,charge_id) VALUES
 ('00000000-0000-4000-8000-000000000001','cus_fixture1','sub_fixture1','ch_fixture1'),
 ('00000000-0000-4000-8000-000000000002','cus_fixture2','sub_fixture2','ch_fixture2');
SQL
expect "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='private' AND c.relrowsecurity AND c.relforcerowsecurity" 3
for role in anon authenticated service_role; do
 expect "SELECT NOT has_table_privilege('$role','private.cai_act_sandbox_entitlements','SELECT') AND NOT has_table_privilege('$role','private.cai_act_sandbox_events','INSERT') AND NOT has_function_privilege('$role','private.cai_act_apply_sandbox_event(uuid,text,text,text,text,text,bigint,text,text,text,text,timestamptz,boolean)','EXECUTE')" t
done
echo PG10=PASS
ts="$(date +%s)"
uid='00000000-0000-4000-8000-000000000001'
uid2='00000000-0000-4000-8000-000000000002'
digest="$(printf 'a%.0s' {1..64})"
call(){ local user="$1" suffix="$2" evt="$3" kind="$4" epoch="$5" hash="$6" price="${7:-price_fixturePro}"; printf "SELECT private.cai_act_apply_sandbox_event('%s','cus_fixture%s','sub_fixture%s','ch_fixture%s','%s','%s',%s,'%s','%s','prod_fixture','active',clock_timestamp()+interval '1 hour',false);" "$user" "$suffix" "$suffix" "$suffix" "$evt" "$hash" "$epoch" "$kind" "$price"; }
first="$(call "$uid" 1 evt_fixture0001 customer.subscription.updated "$ts" "$digest")"
expect "$(call "$uid2" 1 evt_fixture0002 customer.subscription.updated "$ts" "$digest")" BINDING_DENIED
echo PG06=PASS
expect "$(call "$uid" 1 evt_fixture0003 customer.subscription.updated "$ts" "$digest" price_unknown)" PRICE_DENIED
echo PG07=PASS
printf 'BEGIN;\n%s\nROLLBACK;\n' "$first" | pg >/dev/null
expect "SELECT count(*) FROM private.cai_act_sandbox_events" 0
expect "SELECT tier FROM private.cai_act_sandbox_entitlements WHERE user_id='$uid'" FREE
echo PG02=PASS
{ printf "BEGIN;\nSELECT 'A_PID='||pg_backend_pid();\n%s\nSELECT pg_sleep(6);\nCOMMIT;\n" "$first" | pg; } > "$tmp/a" 2>&1 &
a=$!
locked=0
for _ in $(seq 1 100); do
 if [ "$(q "SELECT count(*) FROM pg_stat_activity WHERE wait_event='PgSleep' AND datname=current_database()")" -ge 1 ]; then locked=1; break; fi
 sleep .05
done
[ "$locked" = 1 ]
{ printf "SELECT 'B_PID='||pg_backend_pid();\n%s\n" "$first" | pg; } > "$tmp/b" 2>&1 &
b=$!
waited=0
for _ in $(seq 1 100); do
 if [ "$(q "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND datname=current_database()")" -ge 1 ]; then waited=1; break; fi
 sleep .05
done
[ "$waited" = 1 ]
wait "$a"; wait "$b"
grep -qx SANDBOX_CANDIDATE_ONLY "$tmp/a"
grep -qx DUPLICATE "$tmp/b"
a_pid="$(sed -n 's/^A_PID=//p' "$tmp/a")"; b_pid="$(sed -n 's/^B_PID=//p' "$tmp/b")"
[ -n "$a_pid" ] && [ -n "$b_pid" ] && [ "$a_pid" != "$b_pid" ]
echo PG03=PASS
echo PG04=PASS
expect "SELECT count(*) FROM private.cai_act_sandbox_events" 1
expect "SELECT tier FROM private.cai_act_sandbox_entitlements WHERE user_id='$uid'" PROFESSIONAL
expect "$(call "$uid2" 2 evt_fixture0001 customer.subscription.updated "$ts" "$digest")" REPLAY_CONFLICT
echo PG05=PASS
expect "$(call "$uid" 1 evt_fixture0004 customer.subscription.updated "$((ts-1))" "$digest")" STALE_OR_AMBIGUOUS
echo PG11=PASS
expect "$(call "$uid" 1 evt_fixture0005 charge.refunded "$((ts-1))" "$digest")" SANDBOX_CANDIDATE_ONLY
expect "$(call "$uid" 1 evt_fixture0006 customer.subscription.updated "$((ts+1))" "$digest")" REVOCATION_LATCHED
expect "SELECT tier||':'||refunded FROM private.cai_act_sandbox_entitlements WHERE user_id='$uid'" FREE:true
echo PG08=PASS
expect "$(call "$uid2" 2 evt_fixture0007 customer.subscription.deleted "$ts" "$digest")" SANDBOX_CANDIDATE_ONLY
expect "$(call "$uid2" 2 evt_fixture0008 customer.subscription.updated "$((ts+1))" "$digest")" REVOCATION_LATCHED
expect "SELECT tier||':'||revoked FROM private.cai_act_sandbox_entitlements WHERE user_id='$uid2'" FREE:true
echo PG09=PASS
docker rm -f "$container" >/dev/null
if docker inspect "$container" >/dev/null 2>&1; then exit 1; fi
container=''
echo PG12=PASS
echo 'CAI_ACT_PG=PASS isolated_network=none cleanup_verified=true'
