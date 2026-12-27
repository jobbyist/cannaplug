#!/usr/bin/env bash
# Rehearses 20261227000500_cart_reminder_no_bonus: apply -> re-apply -> roll back to the exact old rule -> re-apply.
# Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_cart_reminder_no_bonus"
M=20261227000500_cart_reminder_no_bonus
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
rule() { q "select md5(prosrc) from pg_proc where proname='_cart_bonus_applies'"; }
R0="$(rule)"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
R1="$(rule)"; [ "$R1" != "$R0" ] || { echo "FAIL: rule unchanged"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
[ "$(rule)" = "$R1" ] || { echo "FAIL: re-apply changed the rule"; exit 1; }
[ "$(q "select has_function_privilege('authenticated','public._cart_bonus_applies(uuid)','execute')")" = f ] || { echo "FAIL: browser can run it"; exit 1; }
echo "1. applied twice: new reminders carry no bonus"
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(rule)" = "$R0" ] || { echo "FAIL: old rule not restored"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
[ "$(rule)" = "$R1" ] || { echo "FAIL: rule after re-apply"; exit 1; }
echo "2. rolled back exactly, then re-applied"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
