-- Rollback for 20261214001000_multi_store: restores admin_customers_page, admin_overview, admin_search and pos_open_session as they
-- were, drops the store functions, triggers, columns and tables. Every record then belongs to the one original store again.
-- Data in the dropped columns/tables (signup store, staff store access, store tags) is lost; orders, sales and members are kept.

DROP FUNCTION IF EXISTS public.admin_set_customer_store(uuid, uuid, uuid, text, text);
DROP FUNCTION IF EXISTS public.order_set_collection_store(uuid, uuid, uuid, text);
DROP FUNCTION IF EXISTS public.admin_staff_stores_list(uuid);
DROP FUNCTION IF EXISTS public.admin_staff_store_set(uuid, uuid, uuid[], text);
DROP FUNCTION IF EXISTS public.admin_store_save(uuid, uuid, text, text, text, text, text, boolean, text);
DROP FUNCTION IF EXISTS public.staff_my_stores(uuid);

DROP FUNCTION IF EXISTS public.admin_overview(uuid, uuid);
DROP FUNCTION IF EXISTS public.admin_customers_page(uuid, text, integer, integer, uuid);
DROP FUNCTION IF EXISTS public._revenue_window(timestamptz, timestamptz, uuid[]);

CREATE OR REPLACE FUNCTION public.admin_customers_page(p_actor uuid, p_search text, p_limit integer, p_offset integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_q text := NULLIF(btrim(COALESCE(p_search, '')), '');
  v_pat text;
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  IF v_q IS NOT NULL AND length(v_q) > 100 THEN RAISE EXCEPTION 'invalid_input: search is too long'; END IF;
  v_pat := CASE WHEN v_q IS NULL THEN NULL
                ELSE '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%' END;

  RETURN (
    WITH base AS (
      SELECT ur.user_id, ur.created_at AS member_since, p.full_name, p.phone, u.email, p.username,
             (p.deletion_requested_at IS NOT NULL) AS requested,
             CASE WHEN p.deletion_requested_at IS NOT NULL THEN 'deletion_requested'
                  WHEN p.deactivated_at IS NOT NULL THEN 'deactivated'
                  ELSE 'active' END AS account_status
      FROM public.user_roles ur
      JOIN auth.users u ON u.id = ur.user_id
      LEFT JOIN public.profiles p ON p.id = ur.user_id
      WHERE ur.role = 'customer'
        AND (p.id IS NULL OR p.deleted_at IS NULL)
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
          'account_status', g.account_status)
          ORDER BY g.requested DESC, g.member_since DESC, g.user_id)
        FROM page g
        LEFT JOIN LATERAL (
          SELECT count(*) AS n, sum(x.total_rand) AS total FROM public.orders x
          WHERE x.user_id = g.user_id
            AND x.status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')) o ON true), '[]'::jsonb)));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_overview(p_actor uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_tz constant text := 'Africa/Johannesburg';
  v_today date := (now() AT TIME ZONE c_tz)::date;
  v_tomorrow timestamptz := ((v_today + 1)::timestamp AT TIME ZONE c_tz);
  v_today_start timestamptz := (v_today::timestamp AT TIME ZONE c_tz);
  v_week_start timestamptz := ((v_today - 6)::timestamp AT TIME ZONE c_tz);
  v_month_start timestamptz := (date_trunc('month', v_today::timestamp) AT TIME ZONE c_tz);
  v_top_start timestamptz := ((v_today - 29)::timestamp AT TIME ZONE c_tz);
  v_daily jsonb;
  v_top jsonb;
  v_counts jsonb;
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  SELECT COALESCE(jsonb_agg(jsonb_build_object('day', g::date, 'pos', (r->>'pos')::numeric,
                                               'online', (r->>'online')::numeric) ORDER BY g), '[]'::jsonb)
  INTO v_daily
  FROM generate_series(v_today - 6, v_today, interval '1 day') g,
       LATERAL (SELECT public._revenue_window((g::date::timestamp AT TIME ZONE c_tz),
                                              ((g::date + 1)::timestamp AT TIME ZONE c_tz))) w(r);
  WITH lines AS (
    SELECT i.product_name, (i.quantity - i.refunded_quantity) AS qty,
           round(i.line_total * (i.quantity - i.refunded_quantity) / i.quantity, 2) AS revenue
    FROM public.pos_sale_items i JOIN public.pos_sales s ON s.id = i.sale_id
    WHERE s.status <> 'voided' AND s.created_at >= v_top_start AND s.created_at < v_tomorrow
    UNION ALL
    SELECT i.product_name, i.quantity, round(i.unit_price_rand * i.quantity, 2)
    FROM public.order_items i JOIN public.orders o ON o.id = i.order_id
    WHERE o.status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')
      AND o.created_at >= v_top_start AND o.created_at < v_tomorrow
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', t.name, 'qty', t.qty, 'revenue', t.revenue)
                            ORDER BY t.qty DESC, t.revenue DESC, t.name), '[]'::jsonb)
  INTO v_top
  FROM (SELECT product_name AS name, sum(qty) AS qty, sum(revenue) AS revenue
        FROM lines WHERE qty > 0 GROUP BY product_name
        ORDER BY sum(qty) DESC, sum(revenue) DESC, product_name LIMIT 5) t;
  v_counts := jsonb_build_object(
    'online_orders', (SELECT count(*) FROM public.orders WHERE archived_at IS NULL),
    'paid_online', (SELECT count(*) FROM public.orders
                    WHERE status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')),
    'till_sales', (SELECT count(*) FROM public.pos_sales WHERE status <> 'voided'),
    'customers', (SELECT count(*) FROM public.user_roles ur
                  WHERE ur.role = 'customer'
                    AND NOT EXISTS (SELECT 1 FROM public.user_roles s
                                    WHERE s.user_id = ur.user_id AND s.role IN ('budtender', 'manager', 'admin'))));
  RETURN jsonb_build_object(
    'today', public._revenue_window(v_today_start, v_tomorrow),
    'week', public._revenue_window(v_week_start, v_tomorrow),
    'month', public._revenue_window(v_month_start, v_tomorrow),
    'all_time', public._revenue_window('-infinity'::timestamptz, 'infinity'::timestamptz),
    'daily', v_daily,
    'top_products', v_top,
    'counts', v_counts);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_customers_page(uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customers_page(uuid, text, integer, integer) TO service_role;
REVOKE ALL ON FUNCTION public.admin_overview(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_overview(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_search(p_actor uuid, p_query text, p_limit integer DEFAULT 6)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_q text := btrim(COALESCE(p_query, ''));
  v_like text;
  v_digits text;
  v_n integer := LEAST(GREATEST(COALESCE(p_limit, 6), 1), 20);
  v_orders jsonb;
  v_customers jsonb;
  v_products jsonb;
  v_sales jsonb;
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  IF length(v_q) < 2 OR length(v_q) > 100 THEN
    RETURN jsonb_build_object('orders', '[]'::jsonb, 'customers', '[]'::jsonb, 'products', '[]'::jsonb,
                              'sales', '[]'::jsonb);
  END IF;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_digits := regexp_replace(regexp_replace(v_q, '[^0-9]', '', 'g'), '^(27|0)', '');

  SELECT COALESCE(jsonb_agg(r), '[]'::jsonb) INTO v_orders FROM (
    SELECT o.id, o.order_number, o.contact_name, o.status, o.total_rand, o.delivery_method, o.created_at
    FROM public.orders o
    LEFT JOIN auth.users u ON u.id = o.user_id
    WHERE o.order_number ILIKE v_like OR o.contact_name ILIKE v_like OR u.email ILIKE v_like
       OR (length(v_digits) >= 4 AND regexp_replace(COALESCE(o.contact_phone, ''), '[^0-9]', '', 'g') LIKE '%' || v_digits || '%')
    ORDER BY (o.order_number ILIKE v_q) DESC, o.created_at DESC
    LIMIT v_n) r;

  SELECT COALESCE(jsonb_agg(r), '[]'::jsonb) INTO v_customers FROM (
    SELECT p.id, p.full_name, p.phone, u.email, p.created_at,
           (SELECT count(*) FROM public.orders o WHERE o.user_id = p.id) AS order_count
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE (p.full_name ILIKE v_like OR u.email ILIKE v_like
           OR (length(v_digits) >= 4 AND regexp_replace(COALESCE(p.phone, ''), '[^0-9]', '', 'g') LIKE '%' || v_digits || '%'))
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.id
                      AND ur.role IN ('budtender', 'manager', 'admin'))
    ORDER BY (p.full_name ILIKE v_q) DESC, p.full_name
    LIMIT v_n) r;

  SELECT COALESCE(jsonb_agg(r), '[]'::jsonb) INTO v_products FROM (
    SELECT p.id, p.name, p.category, p.sku, p.brand, p.price_rand, p.is_active,
           public._product_available(p.id) AS available
    FROM public.products p
    WHERE p.name ILIKE v_like OR p.sku ILIKE v_like OR p.barcode ILIKE v_like OR p.brand ILIKE v_like
    ORDER BY p.is_active DESC, (p.sku ILIKE v_q OR p.barcode ILIKE v_q) DESC, (p.name ILIKE v_q) DESC, p.name
    LIMIT v_n) r;

  SELECT COALESCE(jsonb_agg(r), '[]'::jsonb) INTO v_sales FROM (
    SELECT s.id, s.receipt_number, s.status, s.total, s.created_at
    FROM public.pos_sales s
    WHERE s.receipt_number ILIKE v_like
    ORDER BY s.created_at DESC
    LIMIT v_n) r;

  RETURN jsonb_build_object('orders', v_orders, 'customers', v_customers, 'products', v_products,
                            'sales', v_sales);
END;
$$;

CREATE OR REPLACE FUNCTION public.pos_open_session(p_actor uuid, p_drawer_id uuid, p_opening_float numeric, p_idempotency_key text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_cached jsonb;
  v_drawer public.cash_drawers;
  v_session public.pos_sessions;
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'budtender');
  v_cached := public._idem_begin('pos_open_session', p_actor, p_idempotency_key,
    jsonb_build_object('d', p_drawer_id, 'f', p_opening_float));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;

  IF p_opening_float IS NULL OR p_opening_float < 0 OR p_opening_float > 100000
     OR p_opening_float <> round(p_opening_float, 2) THEN
    RAISE EXCEPTION 'invalid_amount: opening float must be 0-100000 with at most 2 decimals';
  END IF;
  SELECT * INTO v_drawer FROM public.cash_drawers WHERE id = p_drawer_id FOR SHARE;
  IF NOT FOUND OR NOT v_drawer.is_active THEN RAISE EXCEPTION 'drawer_unavailable'; END IF;

  BEGIN
    INSERT INTO public.pos_sessions (drawer_id, opened_by, opening_float)
    VALUES (p_drawer_id, p_actor, p_opening_float) RETURNING * INTO v_session;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'drawer_already_open: close the current session on this drawer first';
  END;

  PERFORM public._audit(p_actor, 'pos_session_opened', 'pos_session', v_session.id,
    jsonb_build_object('drawer_id', p_drawer_id, 'opening_float', p_opening_float));
  v_response := jsonb_build_object('session_id', v_session.id, 'drawer_id', p_drawer_id,
                                   'opening_float', v_session.opening_float, 'opened_at', v_session.opened_at);
  RETURN public._idem_finish('pos_open_session', p_actor, p_idempotency_key, v_response);
END;
$$;

DROP FUNCTION IF EXISTS public.pos_upsert_drawer(uuid, uuid, text, text, boolean, uuid);
CREATE OR REPLACE FUNCTION public.pos_upsert_drawer(p_actor uuid, p_drawer_id uuid, p_name text, p_location text, p_is_active boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM public._assert_staff(p_actor, 'manager');
  IF p_drawer_id IS NULL THEN
    INSERT INTO public.cash_drawers (name, location, is_active)
    VALUES (btrim(p_name), left(p_location, 120), COALESCE(p_is_active, true)) RETURNING id INTO v_id;
  ELSE
    UPDATE public.cash_drawers SET name = btrim(p_name), location = left(p_location, 120),
      is_active = COALESCE(p_is_active, is_active)
    WHERE id = p_drawer_id RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'drawer_not_found'; END IF;
  END IF;
  RETURN jsonb_build_object('drawer_id', v_id);
END;
$$;
REVOKE ALL ON FUNCTION public.pos_upsert_drawer(uuid, uuid, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pos_upsert_drawer(uuid, uuid, text, text, boolean) TO service_role;
DROP TRIGGER IF EXISTS cash_drawers_set_store ON public.cash_drawers;
DROP FUNCTION IF EXISTS public._cash_drawers_set_store();

DROP TRIGGER IF EXISTS user_roles_default_store_access ON public.user_roles;
DROP FUNCTION IF EXISTS public._staff_default_store_access();
DROP TRIGGER IF EXISTS pos_sales_set_store ON public.pos_sales;
DROP TRIGGER IF EXISTS orders_set_store ON public.orders;
DROP TRIGGER IF EXISTS profiles_set_signup_store ON public.profiles;
DROP FUNCTION IF EXISTS public._pos_sales_set_store();
DROP FUNCTION IF EXISTS public._orders_set_store();
DROP FUNCTION IF EXISTS public._profiles_set_signup_store();
DROP FUNCTION IF EXISTS public._resolve_stores(uuid, uuid);
DROP FUNCTION IF EXISTS public._assert_store_access(uuid, uuid);
DROP FUNCTION IF EXISTS public.staff_store_ids(uuid);

ALTER TABLE public.pos_sales DROP COLUMN IF EXISTS store_id;
ALTER TABLE public.cash_drawers DROP COLUMN IF EXISTS store_id;
ALTER TABLE public.orders DROP COLUMN IF EXISTS store_id;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS signup_store_id;
DROP TABLE IF EXISTS public.staff_store_access;
DROP FUNCTION IF EXISTS public._default_store_id();
DROP TABLE IF EXISTS public.stores;
