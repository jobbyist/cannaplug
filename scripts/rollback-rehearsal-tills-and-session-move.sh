#!/usr/bin/env bash
# Rehearses 20261227003000_tills_and_session_move: apply -> re-apply -> roll back to the exact old functions, with two
# stores sharing a till name -> re-apply. Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_tills_and_session_move"
M=20261227003000_tills_and_session_move
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
sig() { q "select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.proname)) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('pos_upsert_drawer','pos_refund_sale','pos_move_session','_pos_sale_update_guard','_pos_session_update_guard')"; }
F0="$(sig)"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
F1="$(sig)"
[ "$F1" != "$F0" ] || { echo "FAIL: nothing changed"; exit 1; }
[ "$(q "select has_function_privilege('authenticated','public.pos_move_session(uuid,uuid,uuid,text,text)','execute')")" = f ] || { echo "FAIL: browser can move sessions"; exit 1; }
[ "$(q "select has_function_privilege('service_role','public.pos_move_session(uuid,uuid,uuid,text,text)','execute')")" = t ] || { echo "FAIL: server cannot move sessions"; exit 1; }
echo "1. applied"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
[ "$(sig)" = "$F1" ] || { echo "FAIL: re-apply changed functions"; exit 1; }
echo "2. re-applied: nothing changed"
q "insert into public.stores (code, name) values ('rehearse-2', 'Rehearse 2')" >/dev/null
q "insert into public.cash_drawers (name, store_id) select 'Same name', id from public.stores" >/dev/null
N="$(q "select count(*) from public.cash_drawers")"
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(sig)" = "$F0" ] || { echo "FAIL: functions not restored"; exit 1; }
[ "$(q "select count(distinct name) from public.cash_drawers")" = "$N" ] || { echo "FAIL: till names"; exit 1; }
[ "$(q "select count(*) from pg_constraint where conname='cash_drawers_name_key'")" = 1 ] || { echo "FAIL: name rule not restored"; exit 1; }
echo "3. rolled back: functions and till name rule exactly as before"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
[ "$(sig)" = "$F1" ] || { echo "FAIL: functions after re-apply"; exit 1; }
echo "4. re-applied after rollback"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
