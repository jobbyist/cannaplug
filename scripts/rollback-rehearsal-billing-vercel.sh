#!/usr/bin/env bash
# Rehearses 20261223001000_billing_vercel: apply (one account, one payment, one audit row, next bill 18 Dec 2027),
# re-apply changes nothing, the rollback is refused while a later Vercel payment exists, then works, and it re-applies.
# Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_billing_vercel"
M=20261223001000_billing_vercel
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
check() {
  [ "$(q "select a.amount_text||'|'||a.recur_kind||'|'||public.billing_next_due(a.recur_kind,a.recur_n,a.anchor_date,'2026-12-23')||'|'||count(p.id)||'|'||sum(p.amount_cents) from public.billing_accounts a join public.billing_payments p on p.account_id=a.id where a.slug='vercel-hosting' group by a.id")" = '$176.00 per year|yearly|2027-12-18|1|17600' ] || { echo "FAIL: Vercel row ($1)"; exit 1; }
}
OTHERS="$(q "select md5(string_agg(a::text, ',' order by slug)) from public.billing_accounts a where slug <> 'vercel-hosting'")"
echo "0. database before the migration is ready"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
check applied
[ "$(q "select count(*) from public.audit_log where action='billing_payment_recorded_manual' and metadata->>'slug'='vercel-hosting'")" = 1 ] || { echo "FAIL: audit"; exit 1; }
echo "1. applied: paid 18 Dec 2026, next bill 18 Dec 2027"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
check re-applied
[ "$(q "select count(*) from public.audit_log where metadata->>'slug'='vercel-hosting'")" = 1 ] || { echo "FAIL: audit twice"; exit 1; }
[ "$(q "select md5(string_agg(a::text, ',' order by slug)) from public.billing_accounts a where slug <> 'vercel-hosting'")" = "$OTHERS" ] || { echo "FAIL: other accounts changed"; exit 1; }
echo "2. re-applied: nothing changed, other accounts untouched"
q "insert into public.billing_payments (account_id, provider, provider_payment_id, status) select id,'manual','later','COMPLETE' from public.billing_accounts where slug='vercel-hosting'" >/dev/null
if apply "$ROOT/supabase/rollbacks/${M}_rollback.sql"; then echo "FAIL: rollback must be refused with later payments"; exit 1; fi
q "delete from public.billing_payments where provider_payment_id='later'" >/dev/null
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select count(*) from public.billing_accounts where slug='vercel-hosting'")" = 0 ] || { echo "FAIL: account remains"; exit 1; }
echo "3. rollback refused with later payments, then rolled back"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
check again
echo "4. re-applied after rollback"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
