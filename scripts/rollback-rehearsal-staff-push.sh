#!/usr/bin/env bash
# Rehearses 20261218001000_staff_push: apply, a budtender turns on push for a device, a published notice queues a
# push for that device (not for its manager author), the dispatcher claims and completes it, then roll back (devices,
# queue and trigger go; the notice stays; the scheduler forgets 'push') and apply again. Needs scripts/test-db.sh start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${TEST_PGPORT:-54329}"
DB="rollback_rehearsal_staff_push"
M=20261218001000_staff_push
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
P="$PG_BIN/psql -X -q -h 127.0.0.1 -p $PORT -U postgres"
q() { run "$P -At -d $DB -c \"$1\""; }
apply() { run "$P -d $DB -v ON_ERROR_STOP=1 -f $1" >/dev/null 2>&1; }
run "$P -d postgres -c 'DROP DATABASE IF EXISTS $DB WITH (FORCE)' -c 'CREATE DATABASE $DB'" 2>/dev/null
run "$P -d $DB -v ON_ERROR_STOP=1 -f $ROOT/supabase/tests/local/bootstrap.sql" >/dev/null 2>&1
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort | awk -v m="$M" '{ n=$0; sub(/.*\//, "", n); if (n < m ".sql") print }'); do
  apply "$f" || { echo "FAIL applying $f"; exit 1; }
done
MGR=00000000-0000-0000-0000-0000000000c1
BUD=00000000-0000-0000-0000-0000000000c2
for u in $MGR $BUD; do q "insert into auth.users(id,email) values ('$u','$u@t.l')" >/dev/null; done
q "insert into public.user_roles(user_id,role) values ('$MGR','manager'),('$BUD','budtender') on conflict do nothing" >/dev/null
echo "0. staff in place"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL applying $M"; exit 1; }
EP_B=https://push.example.test/bud-device
EP_M=https://push.example.test/mgr-device
K=BKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKey
q "select public.staff_push_subscribe('$BUD','$EP_B','$K','authauth01','Till tablet','rehearse-1')" >/dev/null
q "select public.staff_push_subscribe('$MGR','$EP_M','$K','authauth02','Office PC','rehearse-2')" >/dev/null
q "select public.team_notification_save('$MGR',null,'Stock count tonight','Please stay 15 minutes after close.','reminder','budtender','published',false,null,null,null,'rehearse-n1')" >/dev/null
[ "$(q "select count(*) from public.team_push_outbox o join public.staff_push_subscriptions s on s.id=o.subscription_id where s.user_id='$BUD'")" = 1 ] || { echo "FAIL: budtender not queued"; exit 1; }
[ "$(q "select count(*) from public.team_push_outbox o join public.staff_push_subscriptions s on s.id=o.subscription_id where s.user_id='$MGR'")" = 0 ] || { echo "FAIL: author pushed own notice"; exit 1; }
ID=$(q "select id from public.push_claim(10,60) limit 1")
q "select public.push_complete($ID,true,null,false)" >/dev/null
[ "$(q "select count(*) from public.team_push_outbox where sent_at is not null")" = 1 ] || { echo "FAIL: not completed"; exit 1; }
[ "$(q "select count(*) from public.audit_log where action='staff_push_subscribed'")" = 2 ] || { echo "FAIL: audit"; exit 1; }
echo "1. applied: device on (audited), notice queued for the budtender only, claimed and sent"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying"; exit 1; }
[ "$(q "select count(*) from public.staff_push_subscriptions")" = 2 ] || { echo "FAIL: re-apply changed data"; exit 1; }
echo "2. re-applied: nothing changed"
apply "$ROOT/supabase/rollbacks/${M}_rollback.sql" || { echo "FAIL rolling back"; exit 1; }
[ "$(q "select count(*) from pg_class where relname in ('staff_push_subscriptions','team_push_outbox')")" = 0 ] || { echo "FAIL: tables remain"; exit 1; }
[ "$(q "select count(*) from pg_trigger where tgname='team_notifications_push'")" = 0 ] || { echo "FAIL: trigger remains"; exit 1; }
[ "$(q "select count(*) from public.team_notifications where title='Stock count tonight'")" = 1 ] || { echo "FAIL: notice lost"; exit 1; }
q "select public.team_notification_save('$MGR',null,'After rollback','Notices still publish.','update','budtender','published',false,null,null,null,'rehearse-n2')" >/dev/null
[ "$(q "select prosrc like '%push/dispatch%' from pg_proc where proname='scheduler_call_app'")" = f ] || { echo "FAIL: scheduler still knows push"; exit 1; }
echo "3. rolled back: devices, queue and trigger gone, notices kept and still publish"
apply "$ROOT/supabase/migrations/$M.sql" || { echo "FAIL re-applying after rollback"; exit 1; }
echo "4. re-applied after rollback"
run "$P -d postgres -c 'DROP DATABASE $DB WITH (FORCE)'" 2>/dev/null
