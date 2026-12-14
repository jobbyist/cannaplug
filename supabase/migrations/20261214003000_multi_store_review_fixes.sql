-- Review fixes for multi-store (PR #129): a customer's order count / spend shows only the viewer's stores;
-- no alert rows are generated for inactive stores.
CREATE OR REPLACE FUNCTION public.admin_customers_page(p_actor uuid, p_search text, p_limit integer, p_offset integer, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_q text := NULLIF(btrim(COALESCE(p_search, '')), '');
  v_pat text;
  v_stores uuid[];
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  v_stores := public._resolve_stores(p_actor, p_store);
  IF v_q IS NOT NULL AND length(v_q) > 100 THEN RAISE EXCEPTION 'invalid_input: search is too long'; END IF;
  v_pat := CASE WHEN v_q IS NULL THEN NULL
                ELSE '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%' END;

  RETURN (
    WITH base AS (
      SELECT ur.user_id, ur.created_at AS member_since, p.full_name, p.phone, u.email, p.username,
             p.signup_store_id, st.code AS store_code, st.name AS store_name,
             (p.deletion_requested_at IS NOT NULL) AS requested,
             CASE WHEN p.deletion_requested_at IS NOT NULL THEN 'deletion_requested'
                  WHEN p.deactivated_at IS NOT NULL THEN 'deactivated'
                  ELSE 'active' END AS account_status
      FROM public.user_roles ur
      JOIN auth.users u ON u.id = ur.user_id
      JOIN public.profiles p ON p.id = ur.user_id
      JOIN public.stores st ON st.id = p.signup_store_id
      WHERE ur.role = 'customer'
        AND p.deleted_at IS NULL
        AND p.signup_store_id = ANY (v_stores)
        AND NOT EXISTS (SELECT 1 FROM public.user_roles s
                        WHERE s.user_id = ur.user_id AND s.role IN ('budtender', 'manager', 'admin'))
        AND (v_pat IS NULL OR p.full_name ILIKE v_pat OR p.phone ILIKE v_pat OR u.email ILIKE v_pat OR p.username ILIKE v_pat)
    ), page AS (
      SELECT * FROM base ORDER BY requested DESC, member_since DESC, user_id LIMIT v_limit OFFSET v_offset
    )
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM base),
      'rows', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', g.user_id, 'full_name', g.full_name, 'phone', g.phone, 'email', g.email, 'username', g.username,
          'member_since', g.member_since, 'order_count', COALESCE(o.n, 0), 'spend_rand', COALESCE(o.total, 0),
          'account_status', g.account_status,
          'store_id', g.signup_store_id, 'store_code', g.store_code, 'store_name', g.store_name)
          ORDER BY g.requested DESC, g.member_since DESC, g.user_id)
        FROM page g
        LEFT JOIN LATERAL (
          SELECT count(*) AS n, sum(x.total_rand) AS total FROM public.orders x
          WHERE x.user_id = g.user_id
            AND x.store_id = ANY (v_stores)
            AND x.status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')) o ON true), '[]'::jsonb)));
END;
$function$;

CREATE OR REPLACE FUNCTION public.team_alerts_refresh()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  FOR s IN SELECT id, code, name, is_default FROM public.stores WHERE is_active ORDER BY sort_order LOOP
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
$function$;
