-- Rollback of 20261218001000_staff_push: removes staff push (devices, queue, trigger, dispatcher functions and the
-- every-minute job), puts scheduler_call_app back as 20261025003000 left it and the alert refresh back to every 10
-- minutes. Team notices themselves are untouched. Browsers keep their push subscription until they next open the app,
-- where the app finds push unavailable and shows notifications as off.
DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('cannaplug-push', 'team-alerts-refresh');
    PERFORM cron.schedule('team-alerts-refresh', '*/10 * * * *', 'SELECT public.team_alerts_refresh()');
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS team_notifications_push ON public.team_notifications;
DROP FUNCTION IF EXISTS public._team_notification_push();
DROP FUNCTION IF EXISTS public._push_kick();
DROP FUNCTION IF EXISTS public.push_claim(integer, integer);
DROP FUNCTION IF EXISTS public.push_complete(bigint, boolean, text, boolean);
DROP FUNCTION IF EXISTS public.staff_push_status(uuid, text);
DROP FUNCTION IF EXISTS public.staff_push_unsubscribe(uuid, text, text);
DROP FUNCTION IF EXISTS public.staff_push_subscribe(uuid, text, text, text, text, text);
DROP TABLE IF EXISTS public.team_push_outbox;
DROP TABLE IF EXISTS public.staff_push_subscriptions;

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
REVOKE ALL ON FUNCTION public.scheduler_call_app(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scheduler_call_app(text) TO service_role;
