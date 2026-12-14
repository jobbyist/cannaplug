#!/usr/bin/env bash
# Rehearses 20261214005000_multi_store_checkout on top of the earlier multi-store migrations: apply, re-apply, rollback, re-apply;
# the checkout functions keep their service-role-only grants throughout.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_multi_store_checkout"
M=20261214005000_multi_store_checkout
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
[ "$(q "select count(*) from pg_proc where proname='checkout_quote_for' and pronargs=4")" = 1 ] || { echo "FAIL: new checkout_quote_for missing"; exit 1; }
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select count(*) from pg_proc where proname='checkout_quote_for' and pronargs=3")" = 1 ] || { echo "FAIL: old checkout_quote_for not restored"; exit 1; }
[ "$(q "select count(*) from pg_proc where proname='checkout_place_order' and pronargs=10")" = 1 ] || { echo "FAIL: old checkout_place_order not restored"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
for fn in checkout_quote_for checkout_place_order create_reorder reorder_check; do
  [ "$(q "select bool_or(has_function_privilege('authenticated', p.oid, 'EXECUTE')) from pg_proc p where proname='$fn'")" = f ] || { echo "FAIL: $fn open to browsers"; exit 1; }
done
echo "3. rollback restores the old functions, re-apply works, grants service-role only"
echo PASS
