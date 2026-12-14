-- 14 Dec 2026: second store (multi-location). One shared customer database; every member is tagged with the store they
-- signed up at, and each store's staff only see their own store's data.
--   * stores: the branches (code, name, address, hours). Seeded with the existing store ('main') and a second store that
--     stays inactive (not shown to customers) until an admin fills in its details on the new Stores screen.
--   * profiles.signup_store_id: the store a member signed up at. Set from the signup link/picker (auth metadata
--     'signup_store' = a store code) or the default store; never writable by browsers; only an admin can move a member.
--   * staff_store_access: which stores a budtender or manager works at. Admins see every store.
--   * orders.store_id (the collection store; defaults to the member's signup store and can be changed by the member while the
--     order is still awaiting payment), cash_drawers.store_id (a till belongs to one store) and pos_sales.store_id.
--   * staff_store_ids / _assert_store_access: the one place the rules live. Every list below goes through them.
--   * admin_customers_page, admin_overview, admin_search: now limited to the stores the actor may see (optionally one store).
--   * pos_open_session / pos_upsert_drawer: staff can only open, create or edit a drawer (till) at a store they work at.
--   * admin_store_save, admin_staff_store_set, admin_set_customer_store: admin-only, audited, idempotent.
-- Not changed here (still shared by both stores): products, stock and batches, loyalty, ID checks, audit log.
-- Rollback: supabase/rollbacks/20261214001000_multi_store_rollback.sql (restores the previous functions and drops the new
-- tables and columns; every record then belongs to the one original store again).

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Stores
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9-]{2,30}$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 80),
  address text CHECK (address IS NULL OR length(address) <= 200),
  phone text CHECK (phone IS NULL OR length(phone) <= 40),
  hours text CHECK (hours IS NULL OR length(hours) <= 200),
  is_active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS stores_one_default_uq ON public.stores (is_default) WHERE is_default;

INSERT INTO public.stores (code, name, is_active, is_default, sort_order)
VALUES ('main', 'Cannaplug Main Store', true, true, 10),
       ('store-2', 'Cannaplug Store 2', false, false, 20)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stores FROM PUBLIC, anon, authenticated;
-- The signup page and checkout may list the active stores (name, address, hours); nothing else is exposed.
GRANT SELECT (id, code, name, address, hours, sort_order) ON public.stores TO anon, authenticated;
GRANT ALL ON public.stores TO service_role;
DROP POLICY IF EXISTS "active stores are public" ON public.stores;
CREATE POLICY "active stores are public" ON public.stores FOR SELECT TO anon, authenticated USING (is_active);

CREATE OR REPLACE FUNCTION public._default_store_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT id FROM public.stores WHERE is_default LIMIT 1 $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Which store a member signed up at
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS signup_store_id uuid REFERENCES public.stores(id) ON DELETE RESTRICT;
UPDATE public.profiles SET signup_store_id = public._default_store_id() WHERE signup_store_id IS NULL;
ALTER TABLE public.profiles ALTER COLUMN signup_store_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS profiles_signup_store_idx ON public.profiles (signup_store_id, created_at DESC);

-- New profiles pick up the store code the signup page put in the auth metadata ('signup_store'); an unknown, inactive or
-- missing code means the default store. Browsers cannot write this column (no column grant), so it cannot be changed later.
CREATE OR REPLACE FUNCTION public._profiles_set_signup_store() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NEW.signup_store_id IS NULL THEN
    SELECT s.id INTO v_id
    FROM public.stores s
    JOIN auth.users u ON u.id = NEW.id
    WHERE s.is_active AND s.code = lower(btrim(COALESCE(u.raw_user_meta_data ->> 'signup_store', '')));
    NEW.signup_store_id := COALESCE(v_id, public._default_store_id());
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_set_signup_store ON public.profiles;
CREATE TRIGGER profiles_set_signup_store BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public._profiles_set_signup_store();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Which stores a staff member works at
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_store_access (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  PRIMARY KEY (user_id, store_id)
);
CREATE INDEX IF NOT EXISTS staff_store_access_store_idx ON public.staff_store_access (store_id);
ALTER TABLE public.staff_store_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_store_access FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.staff_store_access TO service_role;

-- Everyone who is budtender or manager today works at the original store. Admins need no rows: they see every store.
INSERT INTO public.staff_store_access (user_id, store_id)
SELECT DISTINCT ur.user_id, public._default_store_id()
FROM public.user_roles ur
WHERE ur.role IN ('budtender', 'manager')
ON CONFLICT DO NOTHING;

-- A newly made budtender or manager starts at the default store, so they are never left with an empty dashboard; an admin then
-- sets their real stores on the Stores screen (admin_staff_store_set replaces the list).
CREATE OR REPLACE FUNCTION public._staff_default_store_access() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.role IN ('budtender', 'manager') AND NOT EXISTS (SELECT 1 FROM public.staff_store_access a WHERE a.user_id = NEW.user_id) THEN
    INSERT INTO public.staff_store_access (user_id, store_id) VALUES (NEW.user_id, public._default_store_id())
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS user_roles_default_store_access ON public.user_roles;
CREATE TRIGGER user_roles_default_store_access AFTER INSERT ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public._staff_default_store_access();

-- The stores this staff member may see: every store for an admin, the assigned ones for a budtender or manager, none for anyone else.
CREATE OR REPLACE FUNCTION public.staff_store_ids(p_actor uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_role public.app_role;
BEGIN
  IF p_actor IS NULL THEN RETURN ARRAY[]::uuid[]; END IF;
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = p_actor
  ORDER BY public.role_level(ur.role) DESC LIMIT 1;
  IF v_role IS NULL OR public.role_level(v_role) < public.role_level('budtender') THEN
    RETURN ARRAY[]::uuid[];
  END IF;
  IF v_role = 'admin' THEN
    RETURN COALESCE((SELECT array_agg(s.id ORDER BY s.sort_order, s.name) FROM public.stores s), ARRAY[]::uuid[]);
  END IF;
  RETURN COALESCE((SELECT array_agg(a.store_id ORDER BY s.sort_order, s.name)
                   FROM public.staff_store_access a JOIN public.stores s ON s.id = a.store_id
                   WHERE a.user_id = p_actor), ARRAY[]::uuid[]);
END;
$$;

CREATE OR REPLACE FUNCTION public._assert_store_access(p_actor uuid, p_store uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_store IS NULL OR NOT (p_store = ANY (public.staff_store_ids(p_actor))) THEN
    RAISE EXCEPTION 'forbidden: no access to this store' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- One store the actor asked for (must be one they may see) or, when none is named, all the stores they may see.
CREATE OR REPLACE FUNCTION public._resolve_stores(p_actor uuid, p_store uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_all uuid[] := public.staff_store_ids(p_actor);
BEGIN
  IF cardinality(v_all) = 0 THEN
    RAISE EXCEPTION 'forbidden: no store access' USING ERRCODE = '42501';
  END IF;
  IF p_store IS NULL THEN RETURN v_all; END IF;
  IF NOT (p_store = ANY (v_all)) THEN
    RAISE EXCEPTION 'forbidden: no access to this store' USING ERRCODE = '42501';
  END IF;
  RETURN ARRAY[p_store];
END;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Orders, tills and till sales belong to a store
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE RESTRICT;
UPDATE public.orders o SET store_id = COALESCE((SELECT p.signup_store_id FROM public.profiles p WHERE p.id = o.user_id),
                                               public._default_store_id())
WHERE o.store_id IS NULL;
ALTER TABLE public.orders ALTER COLUMN store_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS orders_store_created_idx ON public.orders (store_id, created_at DESC);

CREATE OR REPLACE FUNCTION public._orders_set_store() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.store_id IS NULL THEN
    NEW.store_id := COALESCE((SELECT p.signup_store_id FROM public.profiles p WHERE p.id = NEW.user_id),
                             public._default_store_id());
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS orders_set_store ON public.orders;
CREATE TRIGGER orders_set_store BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public._orders_set_store();

ALTER TABLE public.cash_drawers ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE RESTRICT;
UPDATE public.cash_drawers SET store_id = public._default_store_id() WHERE store_id IS NULL;
ALTER TABLE public.cash_drawers ALTER COLUMN store_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS cash_drawers_store_idx ON public.cash_drawers (store_id);

CREATE OR REPLACE FUNCTION public._cash_drawers_set_store() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.store_id IS NULL THEN NEW.store_id := public._default_store_id(); END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS cash_drawers_set_store ON public.cash_drawers;
CREATE TRIGGER cash_drawers_set_store BEFORE INSERT ON public.cash_drawers
  FOR EACH ROW EXECUTE FUNCTION public._cash_drawers_set_store();

ALTER TABLE public.pos_sales ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE RESTRICT;
UPDATE public.pos_sales s SET store_id = COALESCE(
  (SELECT d.store_id FROM public.pos_sessions ps JOIN public.cash_drawers d ON d.id = ps.drawer_id WHERE ps.id = s.session_id),
  public._default_store_id())
WHERE s.store_id IS NULL;
ALTER TABLE public.pos_sales ALTER COLUMN store_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS pos_sales_store_created_idx ON public.pos_sales (store_id, created_at DESC);

CREATE OR REPLACE FUNCTION public._pos_sales_set_store() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.store_id IS NULL THEN
    NEW.store_id := COALESCE(
      (SELECT d.store_id FROM public.pos_sessions ps JOIN public.cash_drawers d ON d.id = ps.drawer_id WHERE ps.id = NEW.session_id),
      public._default_store_id());
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS pos_sales_set_store ON public.pos_sales;
CREATE TRIGGER pos_sales_set_store BEFORE INSERT ON public.pos_sales
  FOR EACH ROW EXECUTE FUNCTION public._pos_sales_set_store();

-- Staff only open a till that belongs to a store they work at (otherwise unchanged from 20260929010000).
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
  PERFORM public._assert_store_access(p_actor, v_drawer.store_id);

  BEGIN
    INSERT INTO public.pos_sessions (drawer_id, opened_by, opening_float)
    VALUES (p_drawer_id, p_actor, p_opening_float) RETURNING * INTO v_session;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'drawer_already_open: close the current session on this drawer first';
  END;

  PERFORM public._audit(p_actor, 'pos_session_opened', 'pos_session', v_session.id,
    jsonb_build_object('drawer_id', p_drawer_id, 'opening_float', p_opening_float, 'store_id', v_drawer.store_id));
  v_response := jsonb_build_object('session_id', v_session.id, 'drawer_id', p_drawer_id,
                                   'opening_float', v_session.opening_float, 'opened_at', v_session.opened_at);
  RETURN public._idem_finish('pos_open_session', p_actor, p_idempotency_key, v_response);
END;
$$;

-- Managers create and edit tills for the stores they work at. A new till goes to the named store, or to the manager's only store;
-- a manager at several stores (or an admin) must name the store. Editing a till needs access to the till's store.
DROP FUNCTION IF EXISTS public.pos_upsert_drawer(uuid, uuid, text, text, boolean);
CREATE OR REPLACE FUNCTION public.pos_upsert_drawer(
  p_actor uuid, p_drawer_id uuid, p_name text, p_location text, p_is_active boolean, p_store uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_store uuid := p_store;
  v_mine uuid[];
  v_current uuid;
BEGIN
  PERFORM public._assert_staff(p_actor, 'manager');
  IF p_drawer_id IS NULL THEN
    v_mine := public.staff_store_ids(p_actor);
    IF v_store IS NULL THEN
      IF cardinality(v_mine) = 1 THEN v_store := v_mine[1];
      ELSE RAISE EXCEPTION 'invalid_input: choose which store this till belongs to'; END IF;
    END IF;
    PERFORM public._assert_store_access(p_actor, v_store);
    INSERT INTO public.cash_drawers (name, location, is_active, store_id)
    VALUES (btrim(p_name), left(p_location, 120), COALESCE(p_is_active, true), v_store) RETURNING id INTO v_id;
  ELSE
    SELECT store_id INTO v_current FROM public.cash_drawers WHERE id = p_drawer_id;
    IF v_current IS NULL THEN RAISE EXCEPTION 'drawer_not_found'; END IF;
    PERFORM public._assert_store_access(p_actor, v_current);
    UPDATE public.cash_drawers SET name = btrim(p_name), location = left(p_location, 120),
      is_active = COALESCE(p_is_active, is_active)
    WHERE id = p_drawer_id RETURNING id INTO v_id;
  END IF;
  RETURN jsonb_build_object('drawer_id', v_id);
END;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Store-limited admin reads
-- ---------------------------------------------------------------------------------------------------------------------
-- Revenue for a window limited to some stores (the original _revenue_window stays for callers that need every store).
CREATE OR REPLACE FUNCTION public._revenue_window(p_start timestamptz, p_end timestamptz, p_stores uuid[])
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'pos',
      COALESCE((SELECT sum(total) FROM public.pos_sales
                WHERE status <> 'voided' AND created_at >= p_start AND created_at < p_end AND store_id = ANY (p_stores)), 0)
      - COALESCE((SELECT sum(r.amount) FROM public.pos_refunds r JOIN public.pos_sales s ON s.id = r.sale_id
                  WHERE r.created_at >= p_start AND r.created_at < p_end AND s.store_id = ANY (p_stores)), 0),
    'online',
      COALESCE((SELECT sum(total_rand) FROM public.orders
                WHERE status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')
                  AND created_at >= p_start AND created_at < p_end AND store_id = ANY (p_stores)), 0));
$$;

-- Members of the stores the actor may see (or one named store), with the store each signed up at.
DROP FUNCTION IF EXISTS public.admin_customers_page(uuid, text, integer, integer);
CREATE OR REPLACE FUNCTION public.admin_customers_page(
  p_actor uuid, p_search text, p_limit integer, p_offset integer, p_store uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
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
            AND x.status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')) o ON true), '[]'::jsonb)));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_overview(uuid);
CREATE OR REPLACE FUNCTION public.admin_overview(p_actor uuid, p_store uuid DEFAULT NULL) RETURNS jsonb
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
  v_stores uuid[];
  v_daily jsonb;
  v_top jsonb;
  v_counts jsonb;
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  v_stores := public._resolve_stores(p_actor, p_store);
  SELECT COALESCE(jsonb_agg(jsonb_build_object('day', g::date, 'pos', (r->>'pos')::numeric,
                                               'online', (r->>'online')::numeric) ORDER BY g), '[]'::jsonb)
  INTO v_daily
  FROM generate_series(v_today - 6, v_today, interval '1 day') g,
       LATERAL (SELECT public._revenue_window((g::date::timestamp AT TIME ZONE c_tz),
                                              ((g::date + 1)::timestamp AT TIME ZONE c_tz), v_stores)) w(r);
  WITH lines AS (
    SELECT i.product_name, (i.quantity - i.refunded_quantity) AS qty,
           round(i.line_total * (i.quantity - i.refunded_quantity) / i.quantity, 2) AS revenue
    FROM public.pos_sale_items i JOIN public.pos_sales s ON s.id = i.sale_id
    WHERE s.status <> 'voided' AND s.created_at >= v_top_start AND s.created_at < v_tomorrow
      AND s.store_id = ANY (v_stores)
    UNION ALL
    SELECT i.product_name, i.quantity, round(i.unit_price_rand * i.quantity, 2)
    FROM public.order_items i JOIN public.orders o ON o.id = i.order_id
    WHERE o.status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')
      AND o.created_at >= v_top_start AND o.created_at < v_tomorrow
      AND o.store_id = ANY (v_stores)
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', t.name, 'qty', t.qty, 'revenue', t.revenue)
                            ORDER BY t.qty DESC, t.revenue DESC, t.name), '[]'::jsonb)
  INTO v_top
  FROM (SELECT product_name AS name, sum(qty) AS qty, sum(revenue) AS revenue
        FROM lines WHERE qty > 0 GROUP BY product_name
        ORDER BY sum(qty) DESC, sum(revenue) DESC, product_name LIMIT 5) t;
  v_counts := jsonb_build_object(
    'online_orders', (SELECT count(*) FROM public.orders WHERE archived_at IS NULL AND store_id = ANY (v_stores)),
    'paid_online', (SELECT count(*) FROM public.orders
                    WHERE status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')
                      AND store_id = ANY (v_stores)),
    'till_sales', (SELECT count(*) FROM public.pos_sales WHERE status <> 'voided' AND store_id = ANY (v_stores)),
    'customers', (SELECT count(*) FROM public.user_roles ur
                  JOIN public.profiles p ON p.id = ur.user_id
                  WHERE ur.role = 'customer' AND p.signup_store_id = ANY (v_stores)
                    AND NOT EXISTS (SELECT 1 FROM public.user_roles s
                                    WHERE s.user_id = ur.user_id AND s.role IN ('budtender', 'manager', 'admin'))));
  RETURN jsonb_build_object(
    'today', public._revenue_window(v_today_start, v_tomorrow, v_stores),
    'week', public._revenue_window(v_week_start, v_tomorrow, v_stores),
    'month', public._revenue_window(v_month_start, v_tomorrow, v_stores),
    'all_time', public._revenue_window('-infinity'::timestamptz, 'infinity'::timestamptz, v_stores),
    'daily', v_daily,
    'top_products', v_top,
    'counts', v_counts);
END;
$$;

-- The admin search box: orders, members and till receipts are limited to the actor's stores (products stay shared).
CREATE OR REPLACE FUNCTION public.admin_search(p_actor uuid, p_query text, p_limit integer DEFAULT 6) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_q text := btrim(COALESCE(p_query, ''));
  v_like text;
  v_digits text;
  v_n integer := LEAST(GREATEST(COALESCE(p_limit, 6), 1), 20);
  v_stores uuid[];
  v_orders jsonb;
  v_customers jsonb;
  v_products jsonb;
  v_sales jsonb;
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  v_stores := public._resolve_stores(p_actor, NULL);
  IF length(v_q) < 2 OR length(v_q) > 100 THEN
    RETURN jsonb_build_object('orders', '[]'::jsonb, 'customers', '[]'::jsonb, 'products', '[]'::jsonb,
                              'sales', '[]'::jsonb);
  END IF;
  -- LIKE wildcards in the query are matched literally.
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  -- Phone numbers match with or without the 0 / +27 prefix and spacing: compare the national digits.
  v_digits := regexp_replace(regexp_replace(v_q, '[^0-9]', '', 'g'), '^(27|0)', '');

  SELECT COALESCE(jsonb_agg(r), '[]'::jsonb) INTO v_orders FROM (
    SELECT o.id, o.order_number, o.contact_name, o.status, o.total_rand, o.delivery_method, o.created_at
    FROM public.orders o
    LEFT JOIN auth.users u ON u.id = o.user_id
    WHERE o.store_id = ANY (v_stores)
      AND (o.order_number ILIKE v_like OR o.contact_name ILIKE v_like OR u.email ILIKE v_like
       OR (length(v_digits) >= 4 AND regexp_replace(COALESCE(o.contact_phone, ''), '[^0-9]', '', 'g') LIKE '%' || v_digits || '%'))
    ORDER BY (o.order_number ILIKE v_q) DESC, o.created_at DESC
    LIMIT v_n) r;

  SELECT COALESCE(jsonb_agg(r), '[]'::jsonb) INTO v_customers FROM (
    SELECT p.id, p.full_name, p.phone, u.email, p.created_at,
           (SELECT count(*) FROM public.orders o WHERE o.user_id = p.id AND o.store_id = ANY (v_stores)) AS order_count
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.signup_store_id = ANY (v_stores)
      AND (p.full_name ILIKE v_like OR u.email ILIKE v_like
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
    WHERE s.receipt_number ILIKE v_like AND s.store_id = ANY (v_stores)
    ORDER BY s.created_at DESC
    LIMIT v_n) r;

  RETURN jsonb_build_object('orders', v_orders, 'customers', v_customers, 'products', v_products,
                            'sales', v_sales);
END;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Store management (admin only), a member's collection store, and moving a member between stores
-- ---------------------------------------------------------------------------------------------------------------------
-- The stores this staff member may see, for the store switcher.
CREATE OR REPLACE FUNCTION public.staff_my_stores(p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name, 'address', s.address, 'phone', s.phone,
                                        'hours', s.hours, 'is_active', s.is_active, 'is_default', s.is_default)
                     ORDER BY s.sort_order, s.name)
    FROM public.stores s WHERE s.id = ANY (public.staff_store_ids(p_actor))), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_store_save(
  p_actor uuid, p_id uuid, p_code text, p_name text, p_address text, p_phone text, p_hours text,
  p_is_active boolean, p_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_cached jsonb;
  v_store public.stores;
  v_code text := lower(btrim(COALESCE(p_code, '')));
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'admin');
  v_cached := public._idem_begin('admin_store_save', p_actor, p_key,
    jsonb_build_object('id', p_id, 'code', v_code, 'name', p_name, 'address', p_address, 'phone', p_phone,
                       'hours', p_hours, 'active', p_is_active));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  IF v_code !~ '^[a-z0-9-]{2,30}$' THEN RAISE EXCEPTION 'invalid_input: store code is 2-30 letters, digits or hyphens'; END IF;
  IF length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'invalid_input: store name is 2-80 characters'; END IF;

  IF p_id IS NULL THEN
    BEGIN
      INSERT INTO public.stores (code, name, address, phone, hours, is_active, sort_order, updated_by)
      VALUES (v_code, btrim(p_name), NULLIF(btrim(p_address), ''), NULLIF(btrim(p_phone), ''), NULLIF(btrim(p_hours), ''),
              COALESCE(p_is_active, true),
              COALESCE((SELECT max(sort_order) + 10 FROM public.stores), 10), p_actor)
      RETURNING * INTO v_store;
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'store_code_taken: that store code is already used';
    END;
  ELSE
    SELECT * INTO v_store FROM public.stores WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'store_not_found'; END IF;
    IF v_store.is_default AND NOT COALESCE(p_is_active, true) THEN
      RAISE EXCEPTION 'invalid_input: the default store cannot be deactivated';
    END IF;
    BEGIN
      UPDATE public.stores SET code = v_code, name = btrim(p_name), address = NULLIF(btrim(p_address), ''),
             phone = NULLIF(btrim(p_phone), ''), hours = NULLIF(btrim(p_hours), ''),
             is_active = COALESCE(p_is_active, is_active), updated_at = now(), updated_by = p_actor
      WHERE id = p_id RETURNING * INTO v_store;
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'store_code_taken: that store code is already used';
    END;
  END IF;
  PERFORM public._audit(p_actor, 'store_saved', 'store', v_store.id,
    jsonb_build_object('code', v_store.code, 'name', v_store.name, 'is_active', v_store.is_active, 'created', p_id IS NULL));
  v_response := jsonb_build_object('id', v_store.id, 'code', v_store.code, 'name', v_store.name, 'is_active', v_store.is_active);
  RETURN public._idem_finish('admin_store_save', p_actor, p_key, v_response);
END;
$$;

-- Sets exactly which stores a budtender or manager works at (admins always see every store).
CREATE OR REPLACE FUNCTION public.admin_staff_store_set(p_actor uuid, p_user uuid, p_store_ids uuid[], p_key text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_cached jsonb;
  v_role public.app_role;
  v_ids uuid[] := COALESCE((SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(p_store_ids) x), ARRAY[]::uuid[]);
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'admin');
  v_cached := public._idem_begin('admin_staff_store_set', p_actor, p_key,
    jsonb_build_object('user', p_user, 'stores', v_ids));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = p_user
  ORDER BY public.role_level(ur.role) DESC LIMIT 1;
  IF v_role IS NULL OR v_role NOT IN ('budtender', 'manager') THEN
    RAISE EXCEPTION 'invalid_input: store access is set for budtenders and managers (admins see every store)';
  END IF;
  IF cardinality(v_ids) = 0 THEN RAISE EXCEPTION 'invalid_input: choose at least one store'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = x)) THEN
    RAISE EXCEPTION 'store_not_found';
  END IF;
  DELETE FROM public.staff_store_access WHERE user_id = p_user AND NOT (store_id = ANY (v_ids));
  INSERT INTO public.staff_store_access (user_id, store_id, created_by)
  SELECT p_user, x, p_actor FROM unnest(v_ids) x ON CONFLICT DO NOTHING;
  PERFORM public._audit(p_actor, 'staff_store_access_set', 'user', p_user,
    jsonb_build_object('store_ids', to_jsonb(v_ids)));
  v_response := jsonb_build_object('user_id', p_user, 'store_ids', to_jsonb(v_ids));
  RETURN public._idem_finish('admin_staff_store_set', p_actor, p_key, v_response);
END;
$$;

-- Staff list for the Stores screen: each budtender/manager/admin with the stores they work at.
CREATE OR REPLACE FUNCTION public.admin_staff_stores_list(p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public._assert_staff(p_actor, 'admin');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'user_id', t.user_id, 'email', u.email, 'full_name', p.full_name, 'role', t.role,
      'store_ids', CASE WHEN t.role = 'admin'
                        THEN (SELECT COALESCE(jsonb_agg(s.id), '[]'::jsonb) FROM public.stores s)
                        ELSE (SELECT COALESCE(jsonb_agg(a.store_id), '[]'::jsonb)
                              FROM public.staff_store_access a WHERE a.user_id = t.user_id) END)
      ORDER BY public.role_level(t.role) DESC, u.email)
    FROM (SELECT DISTINCT ON (ur.user_id) ur.user_id, ur.role FROM public.user_roles ur
          WHERE ur.role IN ('budtender', 'manager', 'admin')
          ORDER BY ur.user_id, public.role_level(ur.role) DESC) t
    JOIN auth.users u ON u.id = t.user_id
    LEFT JOIN public.profiles p ON p.id = t.user_id), '[]'::jsonb);
END;
$$;

-- A member chooses which store to collect an online order from, while it is still awaiting payment.
CREATE OR REPLACE FUNCTION public.order_set_collection_store(p_user uuid, p_order uuid, p_store uuid, p_key text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_cached jsonb;
  v_order public.orders;
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  v_cached := public._idem_begin('order_set_collection_store', p_user, p_key,
    jsonb_build_object('order', p_order, 'store', p_store));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order_not_found'; END IF;
  IF v_order.status <> 'awaiting_payment' THEN
    RAISE EXCEPTION 'invalid_state: the collection store can only be changed before the order is paid';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = p_store AND s.is_active) THEN
    RAISE EXCEPTION 'store_unavailable';
  END IF;
  UPDATE public.orders SET store_id = p_store WHERE id = p_order;
  PERFORM public._audit(p_user, 'order_collection_store_set', 'order', p_order, jsonb_build_object('store_id', p_store));
  v_response := jsonb_build_object('order_id', p_order, 'store_id', p_store);
  RETURN public._idem_finish('order_set_collection_store', p_user, p_key, v_response);
END;
$$;

-- An admin moves a member to another store (for example a member who signed up at the wrong branch).
CREATE OR REPLACE FUNCTION public.admin_set_customer_store(p_actor uuid, p_user uuid, p_store uuid, p_reason text, p_key text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_cached jsonb;
  v_prev uuid;
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'admin');
  v_cached := public._idem_begin('admin_set_customer_store', p_actor, p_key,
    jsonb_build_object('user', p_user, 'store', p_store, 'reason', p_reason));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  IF length(btrim(COALESCE(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'invalid_input: give a reason'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = p_store) THEN RAISE EXCEPTION 'store_not_found'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles s WHERE s.user_id = p_user AND s.role IN ('budtender', 'manager', 'admin')) THEN
    RAISE EXCEPTION 'invalid_input: staff accounts have no signup store';
  END IF;
  SELECT signup_store_id INTO v_prev FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'customer_not_found'; END IF;
  UPDATE public.profiles SET signup_store_id = p_store, updated_at = now() WHERE id = p_user;
  PERFORM public._audit(p_actor, 'customer_store_changed', 'user', p_user,
    jsonb_build_object('from', v_prev, 'to', p_store, 'reason', left(btrim(p_reason), 200)));
  v_response := jsonb_build_object('user_id', p_user, 'store_id', p_store, 'previous', v_prev);
  RETURN public._idem_finish('admin_set_customer_store', p_actor, p_key, v_response);
END;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Grants: the server (service role) calls these; browsers cannot
-- ---------------------------------------------------------------------------------------------------------------------
DO $grants$
DECLARE
  v_sig text;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY[
    'public._default_store_id()',
    'public._profiles_set_signup_store()',
    'public._orders_set_store()',
    'public._pos_sales_set_store()',
    'public._cash_drawers_set_store()',
    'public.pos_upsert_drawer(uuid, uuid, text, text, boolean, uuid)',
    'public._staff_default_store_access()',
    'public.staff_store_ids(uuid)',
    'public._assert_store_access(uuid, uuid)',
    'public._resolve_stores(uuid, uuid)',
    'public.pos_open_session(uuid, uuid, numeric, text)',
    'public._revenue_window(timestamptz, timestamptz, uuid[])',
    'public.admin_customers_page(uuid, text, integer, integer, uuid)',
    'public.admin_overview(uuid, uuid)',
    'public.admin_search(uuid, text, integer)',
    'public.staff_my_stores(uuid)',
    'public.admin_store_save(uuid, uuid, text, text, text, text, text, boolean, text)',
    'public.admin_staff_store_set(uuid, uuid, uuid[], text)',
    'public.admin_staff_stores_list(uuid)',
    'public.order_set_collection_store(uuid, uuid, uuid, text)',
    'public.admin_set_customer_store(uuid, uuid, uuid, text, text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_sig);
  END LOOP;
END
$grants$;
