-- Rollback for 20261214002000_multi_store_alerts_audit: back to shop-wide alerts, audit log and notifications.
DROP POLICY IF EXISTS "staff read team notifications" ON public.team_notifications;
CREATE POLICY "staff read team notifications" ON public.team_notifications FOR SELECT TO authenticated
USING (
  (status = 'published' AND (SELECT public.has_at_least_role(min_role::public.app_role)))
  OR (min_role <> 'admin' AND (SELECT public.has_at_least_role('manager'::public.app_role)))
  OR (SELECT public.has_at_least_role('admin'::public.app_role))
);

DROP TRIGGER IF EXISTS audit_log_set_store ON public.audit_log;
DROP FUNCTION IF EXISTS public._audit_log_set_store();
DROP FUNCTION IF EXISTS public.team_alerts_refresh();
DROP FUNCTION IF EXISTS public._team_alert_sync(text, integer, text, text, text, text, uuid);
DROP FUNCTION IF EXISTS public.admin_attention_counts(uuid, uuid);
DROP FUNCTION IF EXISTS public._attention_counts_for(uuid[]);
DROP FUNCTION IF EXISTS public._my_store_ids();
CREATE OR REPLACE FUNCTION public._team_alert_sync(
  p_key text, p_count integer, p_kind text, p_min_role text, p_title text, p_body text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_row public.team_notifications;
BEGIN
  PERFORM set_config('cannaplug.alert_sync', 'on', true);
  SELECT * INTO v_row FROM public.team_notifications WHERE source_key = p_key FOR UPDATE;
  IF p_count > 0 THEN
    IF NOT FOUND THEN
      INSERT INTO public.team_notifications
        (title, body, kind, min_role, status, pinned, published_at, source_key, alert_count)
      VALUES (p_title, p_body, p_kind, p_min_role, 'published', false, now(), p_key, p_count);
      RETURN true;
    ELSIF v_row.status <> 'published' OR v_row.title IS DISTINCT FROM p_title
          OR v_row.body IS DISTINCT FROM p_body THEN
      -- Shown as unread again only when it grows or comes back; a shrinking count updates quietly.
      UPDATE public.team_notifications SET
        title = p_title, body = p_body, kind = p_kind, min_role = p_min_role, status = 'published',
        published_at = CASE WHEN v_row.status <> 'published' THEN now() ELSE v_row.published_at END,
        alert_count = p_count,
        updated_at = CASE WHEN v_row.status <> 'published' OR p_count > COALESCE(v_row.alert_count, 0)
                          THEN now() ELSE v_row.updated_at END
      WHERE id = v_row.id;
      RETURN true;
    END IF;
  ELSIF FOUND AND v_row.status = 'published' THEN
    UPDATE public.team_notifications SET status = 'archived', alert_count = 0, updated_at = now()
    WHERE id = v_row.id;
    RETURN true;
  END IF;
  RETURN false;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.admin_attention_counts(p_actor uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  RETURN public._attention_counts();
END;
$fn$;

CREATE OR REPLACE FUNCTION public.team_alerts_refresh()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v jsonb := public._attention_counts();
  n integer;
  v_changed integer := 0;
BEGIN
  n := (v->>'variances')::integer;
  IF public._team_alert_sync('alert:variances', n, 'alert', 'manager', 'Till variance awaiting approval',
       public._plural(n, 'till cash-up has', 'till cash-ups have') || ' a variance that needs a manager''s approval.') THEN
    v_changed := v_changed + 1;
  END IF;
  n := (v->>'low_stock')::integer;
  IF public._team_alert_sync('alert:low-stock', n, 'alert', 'budtender', 'Low stock',
       public._plural(n, 'product is', 'products are') || ' at or below the low-stock level.') THEN
    v_changed := v_changed + 1;
  END IF;
  n := (v->>'id_checks')::integer;
  IF public._team_alert_sync('alert:id-checks', n, 'reminder', 'budtender', 'ID checks waiting',
       public._plural(n, 'ID submission is', 'ID submissions are') || ' waiting for review.') THEN
    v_changed := v_changed + 1;
  END IF;
  n := (v->>'orders_to_pack')::integer;
  IF public._team_alert_sync('alert:orders-to-pack', n, 'reminder', 'budtender', 'Orders to pack',
       public._plural(n, 'paid order is', 'paid orders are') || ' waiting to be packed.') THEN
    v_changed := v_changed + 1;
  END IF;
  n := (v->>'eft_waiting')::integer;
  IF public._team_alert_sync('alert:eft-waiting', n, 'reminder', 'manager', 'EFT orders awaiting payment',
       public._plural(n, 'EFT order is', 'EFT orders are') || ' still awaiting payment.') THEN
    v_changed := v_changed + 1;
  END IF;
  IF v_changed > 0 THEN
    PERFORM public._audit(NULL, 'team_alerts_refreshed', 'team_notification', NULL,
                          jsonb_build_object('changed', v_changed));
  END IF;
  RETURN v_changed;
END;
$fn$;

DO $g$
DECLARE v_sig text;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY['public._team_alert_sync(text, integer, text, text, text, text)',
    'public.admin_attention_counts(uuid)', 'public.team_alerts_refresh()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_sig);
  END LOOP;
END
$g$;
-- Alerts made for other stores have no meaning without stores; archive them.
DO $rb$
BEGIN
  PERFORM set_config('cannaplug.alert_sync', 'on', true);
  UPDATE public.team_notifications SET status = 'archived' WHERE source_key LIKE 'alert:%:%';
END
$rb$;
DROP INDEX IF EXISTS public.team_notifications_store_idx;
ALTER TABLE public.team_notifications DROP COLUMN IF EXISTS store_id;
DROP INDEX IF EXISTS public.audit_log_store_idx;
ALTER TABLE public.audit_log DROP COLUMN IF EXISTS store_id;
