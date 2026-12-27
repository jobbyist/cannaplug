#!/usr/bin/env bash
# Rehearses 20261227002000_billing_shopify_licences: apply (R4,800 a year, paid 30 Nov 2026, next 30 Nov 2027), re-apply, roll back, re-apply.
# Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_billing_shopify_licences"
M=20261227002000_billing_shopify_licences
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
row() { q "select a.recur_kind||'|'||a.payment_kind||'|'||public.billing_next_due(a.recur_kind,a.recur_n,a.anchor_date,'2026-12-27')||'|'||(select count(*) from public.billing_payments p where p.account_id=a.id and p.currency='ZAR' and p.amount_cents=480000) from public.billing_accounts a where a.slug='shopify-admin-api'"; }
BEFORE="$(q "select md5((a.*)::text) from (select amount_text,schedule_text,payment_kind,payment_url,recur_kind,recur_n,anchor_date from public.billing_accounts where slug='shopify-admin-api') a")"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
[ "$(row)" = "yearly|none|2027-11-30|1" ] || { echo "FAIL: applied row $(row)"; exit 1; }
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
[ "$(row)" = "yearly|none|2027-11-30|1" ] || { echo "FAIL: re-applied row"; exit 1; }
echo "1. applied twice: one payment, next bill 30 Nov 2027"
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select md5((a.*)::text) from (select amount_text,schedule_text,payment_kind,payment_url,recur_kind,recur_n,anchor_date from public.billing_accounts where slug='shopify-admin-api') a")" = "$BEFORE" ] || { echo "FAIL: account not restored"; exit 1; }
echo "2. rolled back: the old plan is exactly as before"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
[ "$(row)" = "yearly|none|2027-11-30|1" ] || { echo "FAIL: row after rollback"; exit 1; }
echo "3. re-applied after rollback"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
