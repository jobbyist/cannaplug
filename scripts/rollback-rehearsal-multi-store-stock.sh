#!/usr/bin/env bash
# Rehearses 20261214004000_multi_store_stock_prices on top of the two multi-store migrations: apply, re-apply, rollback, re-apply;
# the functions keep their service-role-only grants throughout.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_multi_store_stock"
M=20261214004000_multi_store_stock_prices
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
q "insert into auth.users (id,email) values ('00000000-0000-0000-0000-0000000000f1','f1@test.local')" >/dev/null
q "insert into products (id,name,slug,price_rand,category) values ('00000000-0000-0000-0000-0000000000f2','P','p-f2',10,'Flower')" >/dev/null 2>&1 || true
[ "$(q "select count(*) from information_schema.columns where table_name='inventory_batches' and column_name='store_id'")" = 1 ] || { echo "FAIL: store_id missing"; exit 1; }
[ "$(q "select count(*) from inventory_batches where store_id is null")" = 0 ] || { echo "FAIL: batch without store"; exit 1; }
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select count(*) from information_schema.columns where table_name='inventory_batches' and column_name='store_id'")" = 0 ] || { echo "FAIL: store_id remains"; exit 1; }
[ "$(q "select count(*) from pg_proc where proname='_allocate_fefo' and pronargs=2")" = 1 ] || { echo "FAIL: old _allocate_fefo not restored"; exit 1; }
[ "$(q "select count(*) from pg_class where relname='product_store_prices'")" = 0 ] || { echo "FAIL: price table remains"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
for fn in receive_stock stock_quick_adjust _allocate_fefo admin_store_price_set inventory_availability_for; do
  [ "$(q "select bool_or(has_function_privilege('authenticated', p.oid, 'EXECUTE')) from pg_proc p where proname='$fn'")" = f ] || { echo "FAIL: $fn open to browsers"; exit 1; }
done
echo "3. rollback restores the old functions, re-apply works, grants service-role only"
echo PASS
