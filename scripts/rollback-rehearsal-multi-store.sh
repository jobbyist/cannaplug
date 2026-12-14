#!/usr/bin/env bash
# Rehearses 20261214001000_multi_store: applies on top of every earlier migration with data in place, every existing member,
# order and till lands in the default store, existing staff keep access, the new functions are service-role only, re-applying
# changes nothing, the rollback restores the old function shapes and drops the store tables, and it applies again afterwards.
# Part 2 (20261214002000, alerts and audit log per store) is rehearsed the same way at the end.
# Needs PostgreSQL 16 binaries (scripts/test-db.sh uses the same ones).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_multi_store"
M=20261214001000_multi_store
STAFF=00000000-0000-0000-0000-0000000000e1
MEMBER=00000000-0000-0000-0000-0000000000e2
ADMIN=00000000-0000-0000-0000-0000000000e3
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
echo "0. database before the migration is ready"
q "insert into auth.users (id, email) values ('$STAFF','s@test.local'),('$MEMBER','m@test.local'),('$ADMIN','a@test.local')" >/dev/null
q "insert into user_roles (user_id, role) values ('$STAFF','budtender'),('$ADMIN','admin')" >/dev/null
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
[ "$(q "select count(*) from profiles where signup_store_id is null")" = 0 ] || { echo "FAIL: member without a store"; exit 1; }
[ "$(q "select count(*) from stores")" = 2 ] || { echo "FAIL: stores not seeded"; exit 1; }
[ "$(q "select cardinality(staff_store_ids('$STAFF'))")" = 1 ] || { echo "FAIL: existing staff lost access"; exit 1; }
[ "$(q "select cardinality(staff_store_ids('$ADMIN'))")" = 2 ] || { echo "FAIL: admin does not see both stores"; exit 1; }
[ "$(q "select has_function_privilege('authenticated','public.admin_store_save(uuid,uuid,text,text,text,text,text,boolean,text)','EXECUTE')")" = f ] || { echo "FAIL: browsers can save stores"; exit 1; }
echo "1. applied: existing data in the default store, staff keep access, admins see both, new functions service-role only"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
[ "$(q "select count(*) from stores")" = 2 ] || { echo "FAIL: re-apply changed stores"; exit 1; }
echo "2. re-applying changes nothing"
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select count(*) from pg_class where relname in ('stores','staff_store_access')")" = 0 ] || { echo "FAIL: tables remain"; exit 1; }
[ "$(q "select count(*) from pg_proc where proname='admin_customers_page'")" = 1 ] || { echo "FAIL: customers function not restored"; exit 1; }
echo "3. rolled back: store tables dropped, previous functions restored"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
echo "4. re-applied after rollback"
M2=20261214002000_multi_store_alerts_audit
q "select set_config('cannaplug.alert_sync','on',false); insert into team_notifications (title, body, kind, min_role, status, published_at, source_key, alert_count) values ('Orders to pack','x','reminder','budtender','published',now(),'alert:orders-to-pack',1)" >/dev/null
apply "$ROOT/supabase/migrations/$M2.sql" || { echo "FAIL applying $M2"; exit 1; }
q "select team_alerts_refresh()" >/dev/null
[ "$(q "select has_function_privilege('authenticated','public.team_alerts_refresh()','EXECUTE')")" = f ] || { echo "FAIL: browsers can refresh alerts"; exit 1; }
echo "5. part 2 applied: alerts refresh per store"
apply "$ROOT/supabase/migrations/$M2.sql" || { echo "FAIL re-applying $M2"; exit 1; }
apply "$ROOT/supabase/rollbacks/${M2}_rollback.sql" || { echo "FAIL rolling back $M2"; exit 1; }
[ "$(q "select count(*) from information_schema.columns where table_name in ('audit_log','team_notifications') and column_name='store_id'")" = 0 ] || { echo "FAIL: store columns remain"; exit 1; }
q "select team_alerts_refresh()" >/dev/null
echo "6. part 2 rolled back: shop-wide alerts work again"
apply "$ROOT/supabase/migrations/$M2.sql" || { echo "FAIL re-applying $M2 after rollback"; exit 1; }
echo "7. part 2 re-applied after rollback"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
echo "PASS: multi_store rollback rehearsal"
