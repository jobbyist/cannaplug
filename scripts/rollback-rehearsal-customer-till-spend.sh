#!/usr/bin/env bash
# Rehearses 20261227004000_customer_till_spend: apply -> re-apply -> roll back to the exact old function -> re-apply. Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_customer_till_spend"
M=20261227004000_customer_till_spend
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
sig() { q "select md5(pg_get_functiondef('public.admin_customers_page(uuid,text,integer,integer,uuid)'::regprocedure))"; }
F0="$(sig)"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying"; exit 1; }
F1="$(sig)"; [ "$F1" != "$F0" ] || { echo "FAIL: nothing changed"; exit 1; }
[ "$(q "select has_function_privilege('authenticated','public.admin_customers_page(uuid,text,integer,integer,uuid)','execute')")" = f ] || { echo "FAIL: browser can call it"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" && [ "$(sig)" = "$F1" ] || { echo "FAIL re-applying"; exit 1; }
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" && [ "$(sig)" = "$F0" ] || { echo "FAIL rolling back"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" && [ "$(sig)" = "$F1" ] || { echo "FAIL re-applying after rollback"; exit 1; }
echo "applied, re-applied, rolled back to the exact old function, re-applied"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
