-- 14 Dec 2026 (second store, part 2): the audit log and the team notifications are kept per store.
--   * audit_log.store_id: set on insert from the event's store (metadata.store_id, the order or sale it is about, or the actor's
--     only store). NULL = a shop-wide event (and every event written before stores existed, which belong to the main store).
--   * team_notifications.store_id: NULL = shown at every store (announcements); a store id = only that store's staff.
--     RLS limits what a staff member's browser can read to their own stores' notices.
--   * Automatic alerts (orders to pack, EFT awaiting payment, till variances) are worked out per store. The main store keeps its
--     existing alert keys; other stores get '<key>:<store code>'. Low stock and ID checks stay shop-wide until stock is per store.
--   * admin_attention_counts takes an optional store.
-- Rollback: supabase/rollbacks/20261214002000_multi_store_alerts_audit_rollback.sql.

-- 1. Audit log --------------------------------------------------------------------------------------------------------
ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS audit_log_store_idx ON public.audit_log (store_id, id DESC);

CREATE OR REPLACE FUNCTION public._audit_log_set_store() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_store uuid;
  v_text text := NEW.metadata ->> 'store_id';
BEGIN
  IF NEW.store_id IS NOT NULL THEN RETURN NEW; END IF;
  IF v_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT s.id INTO v_store FROM public.stores s WHERE s.id = v_text::uuid;
  END IF;
  IF v_store IS NULL AND NEW.entity_id IS NOT NULL THEN
    IF NEW.entity_type = 'order' THEN
      SELECT o.store_id INTO v_store FROM public.orders o WHERE o.id = NEW.entity_id;
    ELSIF NEW.entity_type IN ('pos_sale', 'sale') THEN
      SELECT s.store_id INTO v_store FROM public.pos_sales s WHERE s.id = NEW.entity_id;
    ELSIF NEW.entity_type = 'pos_session' THEN
      SELECT d.store_id INTO v_store FROM public.pos_sessions ps
      JOIN public.cash_drawers d ON d.id = ps.drawer_id WHERE ps.id = NEW.entity_id;
    END IF;
  END IF;
  IF v_store IS NULL AND NEW.actor_user_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = NEW.actor_user_id AND r.role = 'admin') THEN
    SELECT min(a.store_id::text)::uuid INTO v_store FROM public.staff_store_access a
    WHERE a.user_id = NEW.actor_user_id
    HAVING count(*) = 1;
  END IF;
  NEW.store_id := v_store;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS audit_log_set_store ON public.audit_log;
CREATE TRIGGER audit_log_set_store BEFORE INSERT ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public._audit_log_set_store();

-- 2. Notifications ----------------------------------------------------------------------------------------------------
ALTER TABLE public.team_notifications ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS team_notifications_store_idx ON public.team_notifications (store_id);
-- Alerts that existed before stores belong to the main store, except the shop-wide ones.
-- (Automatic alerts are normally read-only; this one-off backfill uses the same transaction-local switch the refresher uses.)
DO $bf$
BEGIN
  PERFORM set_config('cannaplug.alert_sync', 'on', true);
  UPDATE public.team_notifications SET store_id = public._default_store_id()
  WHERE store_id IS NULL AND source_key IN ('alert:variances', 'alert:orders-to-pack', 'alert:eft-waiting');
END
$bf$;

-- The signed-in staff member's own stores (browsers may ask only about themselves).
CREATE OR REPLACE FUNCTION public._my_store_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT public.staff_store_ids((SELECT auth.uid())) $$;
REVOKE ALL ON FUNCTION public._my_store_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._my_store_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS "staff read team notifications" ON public.team_notifications;
CREATE POLICY "staff read team notifications" ON public.team_notifications FOR SELECT TO authenticated
USING (
  (
    (status = 'published' AND (SELECT public.has_at_least_role(min_role::public.app_role)))
    OR (min_role <> 'admin' AND (SELECT public.has_at_least_role('manager'::public.app_role)))
    OR (SELECT public.has_at_least_role('admin'::public.app_role))
  )
  AND (store_id IS NULL OR store_id = ANY ((SELECT public._my_store_ids())::uuid[]))
);

-- 3. Alerts per store -------------------------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public._team_alert_sync(text, integer, text, text, text, text);
CREATE OR REPLACE FUNCTION public._team_alert_sync(
  p_key text, p_count integer, p_kind text, p_min_role text, p_title text, p_body text, p_store uuid DEFAULT NULL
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
        (title, body, kind, min_role, status, pinned, published_at, source_key, alert_count, store_id)
      VALUES (p_title, p_body, p_kind, p_min_role, 'published', false, now(), p_key, p_count, p_store);
      RETURN true;
    ELSIF v_row.status <> 'published' OR v_row.title IS DISTINCT FROM p_title
          OR v_row.body IS DISTINCT FROM p_body THEN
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

-- Counts for some stores: the per-store ones are limited to those stores; ID checks and low stock are shop-wide for now.
CREATE OR REPLACE FUNCTION public._attention_counts_for(p_stores uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'orders_to_pack', (SELECT count(*) FROM public.orders
                       WHERE status = 'confirmed' AND archived_at IS NULL AND store_id = ANY (p_stores)),
    'id_checks', (SELECT count(*) FROM public.customer_verification WHERE status = 'pending'),
    'variances', (SELECT count(*) FROM public.pos_sessions ps JOIN public.cash_drawers d ON d.id = ps.drawer_id
                  WHERE ps.approval_status = 'pending' AND d.store_id = ANY (p_stores)),
    'low_stock', (SELECT count(*) FROM public.inventory_availability v
                  JOIN public.products p ON p.id = v.product_id
                  WHERE p.is_active AND p.track_stock AND v.batches > 0 AND v.available <= p.low_stock_threshold),
    'eft_waiting', (SELECT count(*) FROM public.orders
                    WHERE status = 'awaiting_payment' AND payment_method = 'eft' AND archived_at IS NULL
                      AND store_id = ANY (p_stores)));
$$;

DROP FUNCTION IF EXISTS public.admin_attention_counts(uuid);
CREATE OR REPLACE FUNCTION public.admin_attention_counts(p_actor uuid, p_store uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  RETURN public._attention_counts_for(public._resolve_stores(p_actor, p_store));
END;
$$;

CREATE OR REPLACE FUNCTION public.team_alerts_refresh() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v jsonb;
  n integer;
  v_changed integer := 0;
  s record;
  v_multi boolean := (SELECT count(*) > 1 FROM public.stores WHERE is_active);
  v_suffix text;
  v_k text;
BEGIN
  -- Shop-wide alerts.
  v := public._attention_counts();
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

  -- Per-store alerts: the main store keeps its original keys, the others get '<key>:<store code>'.
  FOR s IN SELECT id, code, name, is_default FROM public.stores ORDER BY sort_order LOOP
    v := public._attention_counts_for(ARRAY[s.id]);
    v_suffix := CASE WHEN v_multi THEN ' · ' || s.name ELSE '' END;
    v_k := CASE WHEN s.is_default THEN '' ELSE ':' || s.code END;
    n := (v->>'variances')::integer;
    IF public._team_alert_sync('alert:variances' || v_k, n, 'alert', 'manager', 'Till variance awaiting approval' || v_suffix,
         public._plural(n, 'till cash-up has', 'till cash-ups have') || ' a variance that needs a manager''s approval.', s.id) THEN
      v_changed := v_changed + 1;
    END IF;
    n := (v->>'orders_to_pack')::integer;
    IF public._team_alert_sync('alert:orders-to-pack' || v_k, n, 'reminder', 'budtender', 'Orders to pack' || v_suffix,
         public._plural(n, 'paid order is', 'paid orders are') || ' waiting to be packed.', s.id) THEN
      v_changed := v_changed + 1;
    END IF;
    n := (v->>'eft_waiting')::integer;
    IF public._team_alert_sync('alert:eft-waiting' || v_k, n, 'reminder', 'manager', 'EFT orders awaiting payment' || v_suffix,
         public._plural(n, 'EFT order is', 'EFT orders are') || ' still awaiting payment.', s.id) THEN
      v_changed := v_changed + 1;
    END IF;
  END LOOP;
  IF v_changed > 0 THEN
    PERFORM public._audit(NULL, 'team_alerts_refreshed', 'team_notification', NULL,
                          jsonb_build_object('changed', v_changed));
  END IF;
  RETURN v_changed;
END;
$fn$;

DO $grants$
DECLARE v_sig text;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY[
    'public._audit_log_set_store()',
    'public._team_alert_sync(text, integer, text, text, text, text, uuid)',
    'public._attention_counts_for(uuid[])',
    'public.admin_attention_counts(uuid, uuid)',
    'public.team_alerts_refresh()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_sig);
  END LOOP;
END
$grants$;
