#!/usr/bin/env bash
# Rehearses 20261218002000_loyalty_manual_points: apply, a manager adds points to a member (balance, lifetime, ledger
# 'manual', audit), roll back (the tool goes, the member keeps the points, earning still works) and apply again.
# Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_loyalty_manual_points"
M=20261218002000_loyalty_manual_points
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
MGR=00000000-0000-0000-0000-0000000000d1
MEM=00000000-0000-0000-0000-0000000000d2
for u in $MGR $MEM; do q "insert into auth.users(id,email) values ('$u','$u@t.l')" >/dev/null; done
q "insert into public.user_roles(user_id,role) values ('$MGR','manager'),('$MEM','customer') on conflict do nothing" >/dev/null
q "insert into public.profiles(id,full_name) values ('$MEM','Member One') on conflict (id) do nothing" >/dev/null
echo "0. data in place"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
q "select public.loyalty_add_points('$MGR','$MEM',4,'Goodwill at owner request','rehearse-lmp-1')" >/dev/null
[ "$(q "select points_balance||'/'||lifetime_points from public.loyalty_accounts where user_id='$MEM'")" = "4/4" ] || { echo "FAIL: balance"; exit 1; }
[ "$(q "select count(*) from public.loyalty_transactions where user_id='$MEM' and source_type='manual' and txn_type='earn'")" = 1 ] || { echo "FAIL: ledger"; exit 1; }
[ "$(q "select count(*) from public.audit_log where action='loyalty_points_added' and entity_id='$MEM'")" = 1 ] || { echo "FAIL: audit"; exit 1; }
echo "1. applied: manager added 4 points (ledger 'manual', lifetime, audit)"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
[ "$(q "select points_balance from public.loyalty_accounts where user_id='$MEM'")" = 4 ] || { echo "FAIL: re-apply changed data"; exit 1; }
echo "2. re-applied: nothing changed"
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select count(*) from pg_proc where proname='loyalty_add_points'")" = 0 ] || { echo "FAIL: tool remains"; exit 1; }
[ "$(q "select points_balance from public.loyalty_accounts where user_id='$MEM'")" = 4 ] || { echo "FAIL: points lost"; exit 1; }
q "insert into public.loyalty_transactions(user_id,txn_type,source_type,source_id,points,balance_after) values ('$MEM','earn','referral',gen_random_uuid(),1,0)" >/dev/null
[ "$(q "select points_balance from public.loyalty_accounts where user_id='$MEM'")" = 5 ] || { echo "FAIL: earning broken after rollback"; exit 1; }
echo "3. rolled back: tool gone, member keeps the points, earning still works"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
echo "4. re-applied after rollback"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
