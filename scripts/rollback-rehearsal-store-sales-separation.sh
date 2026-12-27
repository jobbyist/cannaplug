#!/usr/bin/env bash
# Rehearses 20261227001000_store_sales_separation: apply -> store-only reports, guards and read rules -> re-apply -> roll back to the exact old functions -> re-apply.
# Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_store_sales_separation"
M=20261227001000_store_sales_separation
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
sig() { q "select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.proname)) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('_sales_report','_sales_report_staff','_sales_report_email_data','sales_report','sales_report_email','sales_daily_report_enqueue','pos_void_sale','pos_refund_sale','order_take_in_store_payment','eft_approve','eft_reject')"; }
pol() { q "select md5(string_agg(tablename||policyname||qual, '' order by tablename, policyname)) from pg_policies where schemaname='public' and qual is not null and tablename in ('orders','order_items','cash_drawers','pos_sessions','pos_sales','pos_sale_items','pos_tenders','pos_refunds','pos_session_expenses','pos_refund_items','pos_refund_payouts','payment_events','order_status_history','stock_reservations')"; }
F0="$(sig)"; P0="$(pol)"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
[ "$(q "select count(*) from pg_proc where proname='sales_report'")" = 1 ] || { echo "FAIL: two sales_report versions"; exit 1; }
[ "$(q "select count(*) from pg_proc where pronamespace='public'::regnamespace and prosrc like '%store_guard%'")" = 5 ] || { echo "FAIL: guards"; exit 1; }
[ "$(q "select has_function_privilege('authenticated','public.sales_report(uuid,date,date,uuid)','execute')")" = f ] || { echo "FAIL: browser can run it"; exit 1; }
F1="$(sig)"; P1="$(pol)"
[ "$P1" != "$P0" ] || { echo "FAIL: read rules unchanged"; exit 1; }
echo "1. applied: one store-aware report, five guards, store read rules"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
[ "$(sig)" = "$F1" ] || { echo "FAIL: re-apply changed functions"; exit 1; }
echo "2. re-applied: nothing changed"
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(sig)" = "$F0" ] || { echo "FAIL: functions not restored"; exit 1; }
[ "$(pol)" = "$P0" ] || { echo "FAIL: read rules not restored"; exit 1; }
echo "3. rolled back: functions and read rules exactly as before"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
[ "$(sig)" = "$F1" ] || { echo "FAIL: functions after re-apply"; exit 1; }
echo "4. re-applied after rollback"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
