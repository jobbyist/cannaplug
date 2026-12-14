#!/usr/bin/env bash
# Rehearses 20261214006000_receive_stock_code_race on top of the earlier multi-store migrations: apply, re-apply, rollback, re-apply;
# the checkout functions keep their service-role-only grants throughout.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_receive_stock_code_race"
M=20261214006000_receive_stock_code_race
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n <= m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
echo "1. applied on top of the earlier migrations"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
echo "2. re-applying works"
[ "$(q "select position('b.store_id <> v_store' in pg_get_functiondef('public.receive_stock(uuid,uuid,text,numeric,timestamp with time zone,numeric,text,text,uuid)'::regprocedure))")" = 0 ] || { echo "FAIL: new function not applied"; exit 1; }
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select position('b.store_id <> v_store' in pg_get_functiondef('public.receive_stock(uuid,uuid,text,numeric,timestamp with time zone,numeric,text,text,uuid)'::regprocedure)) > 0")" = t ] || { echo "FAIL: old function not restored"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
[ "$(q "select has_function_privilege('authenticated','public.receive_stock(uuid,uuid,text,numeric,timestamp with time zone,numeric,text,text,uuid)'::regprocedure,'EXECUTE')")" = f ] || { echo "FAIL: receive_stock open to browsers"; exit 1; }
echo "3. rollback restores the old function, re-apply works, grants service-role only"
echo PASS
