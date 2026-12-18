-- 18 Dec 2026: staff push notifications for the installable admin app.
--   * staff_push_subscriptions: one row per staff device that turned notifications on (Web Push endpoint + keys).
--     No browser grants: staff add or remove their own device through service-role functions (actor argument,
--     idempotency key, audit). Endpoints are secrets of a sort (anyone holding one can push to that device), so
--     nobody reads them from a browser.
--   * team_push_outbox: one row per (notice, device) to send. Filled by a trigger whenever a team notice becomes
--     published or comes back as unread (the same moment the bell shows it as new: insert, re-publish, or a bump of
--     updated_at). Only devices of staff who may see the notice get a row: role at or above min_role, and access
--     to the notice's store. The person who wrote a notice is not pushed their own notice.
--   * push_claim / push_complete: the app's dispatcher claims due rows (SKIP LOCKED, leased), sends, and reports
--     back. A device the push service says is gone (404/410) is switched off; other failures retry with backoff
--     and give up after 5 attempts. A notice archived before its push went out is not sent.
--   * The trigger asks the app to send straight away (scheduler_call_app('push'), once per transaction, never
--     blocking the notice) and a pg_cron job runs the dispatcher every minute as the safety net.
--   * Automatic attention alerts (orders to pack, ID checks, low stock …) now refresh every 2 minutes instead of 10,
--     so a push about a new order arrives within about 2 minutes.
-- Push text is the notice's title and body as staff see them under the bell. Automatic alerts carry counts only.

CREATE TABLE IF NOT EXISTS public.staff_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint ~ '^https://' AND length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (length(p256dh) BETWEEN 20 AND 200),
  auth text NOT NULL CHECK (length(auth) BETWEEN 8 AND 100),
  device_label text CHECK (device_label IS NULL OR length(device_label) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz,
  failure_count integer NOT NULL DEFAULT 0,
  disabled_at timestamptz
);
CREATE INDEX IF NOT EXISTS staff_push_subscriptions_user_idx
  ON public.staff_push_subscriptions (user_id) WHERE disabled_at IS NULL;

CREATE TABLE IF NOT EXISTS public.team_push_outbox (
  id bigserial PRIMARY KEY,
  notification_id uuid NOT NULL REFERENCES public.team_notifications(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.staff_push_subscriptions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz,
  gave_up_at timestamptz,
  last_error text
);
CREATE INDEX IF NOT EXISTS team_push_outbox_due_idx
  ON public.team_push_outbox (next_attempt_at) WHERE sent_at IS NULL AND gave_up_at IS NULL;

ALTER TABLE public.staff_push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_push_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_push_subscriptions, public.team_push_outbox FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.team_push_outbox_id_seq FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.staff_push_subscriptions, public.team_push_outbox TO service_role;
GRANT USAGE ON SEQUENCE public.team_push_outbox_id_seq TO service_role;

-- Staff: add / remove this device ------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.staff_push_subscribe(
  p_actor uuid, p_endpoint text, p_p256dh text, p_auth text, p_device_label text, p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_cached jsonb;
  v_id uuid;
  v_response jsonb;
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  v_cached := public._idem_begin('staff_push_subscribe', p_actor, p_idempotency_key,
    jsonb_build_object('e', p_endpoint));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  IF p_endpoint IS NULL OR p_endpoint !~ '^https://' OR length(p_endpoint) > 1000
     OR p_p256dh IS NULL OR length(p_p256dh) NOT BETWEEN 20 AND 200
     OR p_auth IS NULL OR length(p_auth) NOT BETWEEN 8 AND 100 THEN
    RAISE EXCEPTION 'invalid_input: this browser gave an unusable push subscription';
  END IF;
  -- One row per endpoint. A shared till device that another staff member signs in on moves to them.
  INSERT INTO public.staff_push_subscriptions (user_id, endpoint, p256dh, auth, device_label)
  VALUES (p_actor, p_endpoint, p_p256dh, p_auth, NULLIF(left(btrim(COALESCE(p_device_label, '')), 120), ''))
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
    device_label = EXCLUDED.device_label, last_seen_at = now(), failure_count = 0, disabled_at = NULL
  RETURNING id INTO v_id;
  PERFORM public._audit(p_actor, 'staff_push_subscribed', 'push_subscription', v_id,
    jsonb_build_object('device', NULLIF(left(btrim(COALESCE(p_device_label, '')), 120), '')));
  v_response := jsonb_build_object('id', v_id, 'devices',
    (SELECT count(*) FROM public.staff_push_subscriptions WHERE user_id = p_actor AND disabled_at IS NULL));
  RETURN public._idem_finish('staff_push_subscribe', p_actor, p_idempotency_key, v_response);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.staff_push_unsubscribe(p_actor uuid, p_endpoint text, p_idempotency_key text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_cached jsonb;
  v_id uuid;
  v_response jsonb;
BEGIN
  -- Anyone who was staff may switch off their own device, even after losing the role.
  IF p_actor IS NULL THEN RAISE EXCEPTION 'forbidden: actor required' USING ERRCODE = '42501'; END IF;
  v_cached := public._idem_begin('staff_push_unsubscribe', p_actor, p_idempotency_key,
    jsonb_build_object('e', p_endpoint));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  DELETE FROM public.staff_push_subscriptions WHERE endpoint = p_endpoint AND user_id = p_actor
  RETURNING id INTO v_id;
  IF v_id IS NOT NULL THEN
    PERFORM public._audit(p_actor, 'staff_push_unsubscribed', 'push_subscription', v_id, '{}'::jsonb);
  END IF;
  v_response := jsonb_build_object('removed', v_id IS NOT NULL);
  RETURN public._idem_finish('staff_push_unsubscribe', p_actor, p_idempotency_key, v_response);
END;
$fn$;

-- Is this endpoint switched on for me, and how many of my devices are?
CREATE OR REPLACE FUNCTION public.staff_push_status(p_actor uuid, p_endpoint text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  RETURN jsonb_build_object(
    'this_device', EXISTS (SELECT 1 FROM public.staff_push_subscriptions
                           WHERE user_id = p_actor AND endpoint = p_endpoint AND disabled_at IS NULL),
    'devices', (SELECT count(*) FROM public.staff_push_subscriptions
                WHERE user_id = p_actor AND disabled_at IS NULL));
END;
$fn$;

-- Ask the app to send now. Never raises: a notice is never held up by push.
CREATE OR REPLACE FUNCTION public._push_kick() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  IF current_setting('cannaplug.push_kicked', true) = 'on' THEN RETURN; END IF;
  PERFORM set_config('cannaplug.push_kicked', 'on', true);
  BEGIN
    PERFORM public.scheduler_call_app('push');
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'push kick skipped: %', SQLERRM;
  END;
END;
$fn$;

-- Queue a push for every device allowed to see a notice that just became new.
CREATE OR REPLACE FUNCTION public._team_notification_push() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_n integer := 0;
BEGIN
  IF NEW.status <> 'published' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'published' AND NEW.updated_at <= OLD.updated_at THEN RETURN NEW; END IF;
  BEGIN
    INSERT INTO public.team_push_outbox (notification_id, subscription_id)
    SELECT NEW.id, s.id
    FROM public.staff_push_subscriptions s
    WHERE s.disabled_at IS NULL
      AND s.user_id IS DISTINCT FROM COALESCE(NEW.updated_by, NEW.created_by)
      AND public.role_level((SELECT ur.role FROM public.user_roles ur WHERE ur.user_id = s.user_id
                             ORDER BY public.role_level(ur.role) DESC LIMIT 1))
          >= public.role_level(NEW.min_role::public.app_role)
      AND (NEW.store_id IS NULL OR NEW.store_id = ANY (public.staff_store_ids(s.user_id)))
      AND NOT EXISTS (SELECT 1 FROM public.team_push_outbox o
                      WHERE o.notification_id = NEW.id AND o.subscription_id = s.id
                        AND o.sent_at IS NULL AND o.gave_up_at IS NULL);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n > 0 THEN PERFORM public._push_kick(); END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'team notice push not queued: %', SQLERRM;
  END;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS team_notifications_push ON public.team_notifications;
CREATE TRIGGER team_notifications_push
  AFTER INSERT OR UPDATE ON public.team_notifications
  FOR EACH ROW EXECUTE FUNCTION public._team_notification_push();

-- Dispatcher ---------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.push_claim(p_limit integer, p_lease_seconds integer)
RETURNS TABLE (id bigint, endpoint text, p256dh text, auth text, title text, body text, kind text,
               notification_id uuid, attempts integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  -- Housekeeping: a notice archived (or a device switched off) before sending is dropped, old rows are purged.
  UPDATE public.team_push_outbox o SET gave_up_at = now(), last_error = 'no_longer_needed'
  WHERE o.sent_at IS NULL AND o.gave_up_at IS NULL
    AND (EXISTS (SELECT 1 FROM public.team_notifications n WHERE n.id = o.notification_id AND n.status <> 'published')
         OR EXISTS (SELECT 1 FROM public.staff_push_subscriptions s
                    WHERE s.id = o.subscription_id AND s.disabled_at IS NOT NULL));
  DELETE FROM public.team_push_outbox WHERE created_at < now() - interval '14 days';

  RETURN QUERY
  WITH due AS (
    SELECT o.id FROM public.team_push_outbox o
    WHERE o.sent_at IS NULL AND o.gave_up_at IS NULL AND o.next_attempt_at <= now()
      AND (o.lease_until IS NULL OR o.lease_until < now())
    ORDER BY o.next_attempt_at
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200))
    FOR UPDATE SKIP LOCKED
  ), leased AS (
    UPDATE public.team_push_outbox o
    SET lease_until = now() + make_interval(secs => GREATEST(10, LEAST(COALESCE(p_lease_seconds, 60), 600))),
        attempts = o.attempts + 1
    FROM due WHERE o.id = due.id
    RETURNING o.id, o.subscription_id, o.notification_id, o.attempts
  )
  SELECT l.id, s.endpoint, s.p256dh, s.auth, n.title, n.body, n.kind, n.id, l.attempts
  FROM leased l
  JOIN public.staff_push_subscriptions s ON s.id = l.subscription_id
  JOIN public.team_notifications n ON n.id = l.notification_id;
END;
$fn$;

-- p_gone: the push service says the device no longer exists (404/410) → switch it off for good.
CREATE OR REPLACE FUNCTION public.push_complete(p_id bigint, p_ok boolean, p_error text, p_gone boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_row public.team_push_outbox;
BEGIN
  SELECT * INTO v_row FROM public.team_push_outbox WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF p_ok THEN
    UPDATE public.team_push_outbox SET sent_at = now(), lease_until = NULL, last_error = NULL WHERE id = p_id;
    UPDATE public.staff_push_subscriptions SET last_success_at = now(), failure_count = 0
    WHERE id = v_row.subscription_id;
  ELSIF p_gone THEN
    UPDATE public.team_push_outbox SET gave_up_at = now(), lease_until = NULL, last_error = left(p_error, 200)
    WHERE id = p_id;
    UPDATE public.staff_push_subscriptions SET disabled_at = now() WHERE id = v_row.subscription_id;
  ELSE
    UPDATE public.team_push_outbox SET
      lease_until = NULL, last_error = left(p_error, 200),
      next_attempt_at = now() + make_interval(secs => 30 * power(2, LEAST(v_row.attempts, 6))::integer),
      gave_up_at = CASE WHEN v_row.attempts >= 5 THEN now() END
    WHERE id = p_id;
    UPDATE public.staff_push_subscriptions SET failure_count = failure_count + 1
    WHERE id = v_row.subscription_id;
  END IF;
END;
$fn$;

-- The scheduler learns the push job (same function as 20261025003000, plus 'push').
CREATE OR REPLACE FUNCTION public.scheduler_call_app(p_job text)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_path text;
  v_body jsonb;
  v_url text;
  v_secret text;
  v_request bigint;
BEGIN
  v_path := CASE p_job
    WHEN 'dispatch' THEN '/api/public/notifications/dispatch'
    WHEN 'maintenance' THEN '/api/public/inventory/maintenance'
    WHEN 'newsroom-daily' THEN '/api/public/newsroom/run'
    WHEN 'push' THEN '/api/public/push/dispatch'
  END;
  IF v_path IS NULL THEN RAISE EXCEPTION 'invalid_input: unknown job'; END IF;
  v_body := CASE p_job WHEN 'newsroom-daily' THEN '{"mode":"daily"}'::jsonb ELSE '{}'::jsonb END;
  IF to_regnamespace('vault') IS NULL OR to_regnamespace('net') IS NULL THEN RETURN NULL; END IF;
  EXECUTE $q$SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cannaplug_app_url'$q$ INTO v_url;
  EXECUTE $q$SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cannaplug_scheduler_secret'$q$
    INTO v_secret;
  IF v_url IS NULL OR v_secret IS NULL OR v_url !~ '^https://[a-z0-9.-]+$' THEN
    RAISE NOTICE 'scheduler not configured: add cannaplug_app_url and cannaplug_scheduler_secret to Vault';
    RETURN NULL;
  END IF;
  EXECUTE $q$SELECT net.http_post(url := $1, body := $2,
                                   headers := jsonb_build_object('authorization', 'Bearer ' || $3,
                                                                 'content-type', 'application/json'),
                                   timeout_milliseconds := 120000)$q$
    INTO v_request USING v_url || v_path, v_body, v_secret;
  RETURN v_request;
END;
$$;

REVOKE ALL ON FUNCTION public.staff_push_subscribe(uuid, text, text, text, text, text),
                       public.staff_push_unsubscribe(uuid, text, text),
                       public.staff_push_status(uuid, text),
                       public._push_kick(),
                       public._team_notification_push(),
                       public.push_claim(integer, integer),
                       public.push_complete(bigint, boolean, text, boolean),
                       public.scheduler_call_app(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_push_subscribe(uuid, text, text, text, text, text),
                          public.staff_push_unsubscribe(uuid, text, text),
                          public.staff_push_status(uuid, text),
                          public.push_claim(integer, integer),
                          public.push_complete(bigint, boolean, text, boolean),
                          public.scheduler_call_app(text)
  TO service_role;

DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('cannaplug-push', 'team-alerts-refresh');
    -- Calls the app only when something is due, so an idle minute costs one indexed lookup.
    PERFORM cron.schedule('cannaplug-push', '* * * * *',
      $c$SELECT public.scheduler_call_app('push') WHERE EXISTS (
           SELECT 1 FROM public.team_push_outbox
           WHERE sent_at IS NULL AND gave_up_at IS NULL AND next_attempt_at <= now())$c$);
    PERFORM cron.schedule('team-alerts-refresh', '*/2 * * * *', 'SELECT public.team_alerts_refresh()');
  END IF;
END;
$$;
