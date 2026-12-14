-- Second store, part 3: stock and prices per store.
-- Every stock batch, stock take and online order belongs to a store (existing rows stay with the default store). NULL store = the
-- default store, so older call shapes keep working. Tills sell from their own store; receiving, adjusting, counting and low-stock
-- alerts are per store; online orders reserve from the chosen store. Optional per-store price overrides are used by the till.
ALTER TABLE public.inventory_batches ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id);
UPDATE public.inventory_batches SET store_id = public._default_store_id() WHERE store_id IS NULL;
ALTER TABLE public.inventory_batches ALTER COLUMN store_id SET DEFAULT public._default_store_id();
ALTER TABLE public.inventory_batches ALTER COLUMN store_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS inventory_batches_store_product_idx ON public.inventory_batches (store_id, product_id);

CREATE TABLE IF NOT EXISTS public.product_store_prices (
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  price_rand numeric(10,2) NOT NULL CHECK (price_rand > 0 AND price_rand <= 100000),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, store_id)
);
ALTER TABLE public.product_store_prices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_store_prices FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.product_store_prices TO service_role;

-- Resolves the store a stock action applies to (NULL = the default store) and checks the actor works there.
CREATE OR REPLACE FUNCTION public._stock_store(p_actor uuid, p_store uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v uuid := COALESCE(p_store, public._default_store_id());
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = v) THEN RAISE EXCEPTION 'store_not_found'; END IF;
  PERFORM public._assert_store_access(p_actor, v);
  RETURN v;
END;
$$;

DROP FUNCTION IF EXISTS public._allocate_fefo(uuid, numeric);
DROP FUNCTION IF EXISTS public._product_on_hand(uuid);
DROP FUNCTION IF EXISTS public._product_available(uuid);
DROP FUNCTION IF EXISTS public._stock_move_product(uuid, uuid, numeric, text, text, uuid, text);
DROP FUNCTION IF EXISTS public.stock_quick_adjust(uuid, uuid, numeric, text, text);
DROP FUNCTION IF EXISTS public.receive_stock(uuid, uuid, text, numeric, timestamptz, numeric, text, text);
DROP FUNCTION IF EXISTS public.stock_receive_delivery(uuid, text, text, jsonb, text);

CREATE OR REPLACE FUNCTION public._allocate_fefo(p_product_id uuid, p_quantity numeric, p_store uuid DEFAULT NULL::uuid)
 RETURNS TABLE(o_batch_id uuid, o_quantity numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_remaining numeric := p_quantity;
  v_avail numeric;
  v_take numeric;
  r record;
BEGIN
  FOR r IN
    SELECT b.id
    FROM public.inventory_batches b
    WHERE b.product_id = p_product_id
      AND b.store_id = COALESCE(p_store, public._default_store_id())
      AND (b.expires_at IS NULL OR b.expires_at > now())
    ORDER BY b.expires_at NULLS LAST, b.received_at, b.id
    FOR UPDATE
  LOOP
    -- Re-read under the lock: never trust values captured before the lock was granted.
    SELECT b.qty_on_hand - b.qty_held INTO v_avail FROM public.inventory_batches b WHERE b.id = r.id;
    v_take := LEAST(v_remaining, GREATEST(v_avail, 0));
    IF v_take > 0 THEN
      o_batch_id := r.id;
      o_quantity := v_take;
      RETURN NEXT;
      v_remaining := v_remaining - v_take;
    END IF;
  END LOOP;
  IF v_remaining > 0 THEN
    RAISE EXCEPTION 'insufficient_stock: product % requested % available %',
      p_product_id, p_quantity, p_quantity - v_remaining;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public._product_on_hand(p_product_id uuid, p_store uuid DEFAULT NULL::uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(sum(b.qty_on_hand), 0) FROM public.inventory_batches b WHERE b.product_id = p_product_id AND b.store_id = COALESCE(p_store, public._default_store_id());
$function$;

CREATE OR REPLACE FUNCTION public._product_available(p_product_id uuid, p_store uuid DEFAULT NULL::uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(SUM(b.qty_on_hand - b.qty_held), 0)
  FROM public.inventory_batches b
  WHERE b.product_id = p_product_id AND b.store_id = COALESCE(p_store, public._default_store_id()) AND (b.expires_at IS NULL OR b.expires_at > now());
$function$;

CREATE OR REPLACE FUNCTION public._reserve_order_items(p_order_id uuid, p_ttl_minutes integer)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_item record;
  v_needed numeric;
  v_alloc record;
  v_added numeric := 0;
BEGIN
  FOR v_item IN
    SELECT oi.id, oi.product_id, oi.quantity
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id AND oi.product_id IS NOT NULL
    ORDER BY oi.product_id, oi.id
  LOOP
    PERFORM public._expire_holds(v_item.product_id);
    SELECT v_item.quantity - COALESCE(SUM(r.quantity), 0) INTO v_needed
    FROM public.stock_reservations r
    WHERE r.order_item_id = v_item.id AND r.status IN ('held', 'consumed');
    IF v_needed > 0 THEN
      FOR v_alloc IN SELECT * FROM public._allocate_fefo(v_item.product_id, v_needed, (SELECT o.store_id FROM public.orders o WHERE o.id = p_order_id)) LOOP
        INSERT INTO public.stock_reservations
          (order_id, order_item_id, product_id, batch_id, quantity, expires_at)
        VALUES
          (p_order_id, v_item.id, v_item.product_id, v_alloc.o_batch_id, v_alloc.o_quantity,
           now() + make_interval(mins => p_ttl_minutes));
        v_added := v_added + v_alloc.o_quantity;
      END LOOP;
    END IF;
  END LOOP;
  RETURN v_added;
END;
$function$;

CREATE OR REPLACE FUNCTION public._stock_move_product(p_actor uuid, p_product_id uuid, p_delta numeric, p_reason text, p_reference_type text, p_reference_id uuid, p_new_batch_prefix text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_ids uuid[];
  v_before numeric;
  v_remaining numeric;
  v_avail numeric;
  v_take numeric;
  v_batch uuid;
  v_name text;
  v_code text;
  v_store uuid;
  r record;
BEGIN
  SELECT p.name INTO v_name FROM public.products p WHERE p.id = p_product_id;
  IF v_name IS NULL THEN RAISE EXCEPTION 'product_unavailable: %', p_product_id; END IF;
  PERFORM public._assert_stock_qty(p_product_id, p_delta);
  v_store := public._stock_store(p_actor, p_store);
  SELECT array_agg(b.id) INTO v_ids FROM public.inventory_batches b WHERE b.product_id = p_product_id AND b.store_id = v_store;
  PERFORM public._lock_batches(v_ids);
  v_before := public._product_on_hand(p_product_id, v_store);
  IF p_delta = 0 THEN
    RETURN jsonb_build_object('before', v_before, 'after', v_before);
  END IF;

  IF p_delta < 0 THEN
    v_remaining := -p_delta;
    FOR r IN
      SELECT b.id FROM public.inventory_batches b
      WHERE b.product_id = p_product_id AND b.store_id = v_store
      ORDER BY b.expires_at NULLS LAST, b.received_at, b.id
    LOOP
      SELECT b.qty_on_hand - b.qty_held INTO v_avail FROM public.inventory_batches b WHERE b.id = r.id;
      v_take := LEAST(v_remaining, GREATEST(v_avail, 0));
      IF v_take > 0 THEN
        INSERT INTO public.inventory_ledger
          (batch_id, product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id, movement_type)
        VALUES (r.id, p_product_id, -v_take, p_reason, p_reference_type, p_reference_id, p_actor, 'adjustment');
        v_remaining := v_remaining - v_take;
      END IF;
      EXIT WHEN v_remaining = 0;
    END LOOP;
    IF v_remaining > 0 THEN
      RAISE EXCEPTION 'insufficient_stock: % has only % that is not held for online orders (asked to remove %)',
        v_name, -p_delta - v_remaining, -p_delta;
    END IF;
  ELSE
    SELECT b.id INTO v_batch FROM public.inventory_batches b
    WHERE b.product_id = p_product_id AND b.store_id = v_store
    ORDER BY b.received_at DESC, b.id DESC LIMIT 1;
    IF v_batch IS NULL THEN
      v_code := p_new_batch_prefix || '-' || to_char(now() AT TIME ZONE 'Africa/Johannesburg', 'YYYYMMDD')
        || CASE WHEN v_store = public._default_store_id() THEN '' ELSE '-' || (SELECT st.code FROM public.stores st WHERE st.id = v_store) END;
      INSERT INTO public.inventory_batches (product_id, batch_code, notes, created_by, store_id)
      VALUES (p_product_id, v_code, 'Created by ' || lower(p_reason), p_actor, v_store)
      ON CONFLICT (product_id, batch_code) DO NOTHING;
      SELECT b.id INTO v_batch FROM public.inventory_batches b
      WHERE b.product_id = p_product_id AND b.batch_code = v_code;
      IF v_batch IS NULL THEN
        RAISE EXCEPTION 'batch_unavailable: could not set up a batch for %, please try again', v_name;
      END IF;
      PERFORM public._lock_batches(ARRAY[v_batch]);
    END IF;
    INSERT INTO public.inventory_ledger
      (batch_id, product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id, movement_type)
    VALUES (v_batch, p_product_id, p_delta, p_reason, p_reference_type, p_reference_id, p_actor, 'adjustment');
  END IF;

  RETURN jsonb_build_object('before', v_before, 'after', public._product_on_hand(p_product_id, v_store));
END;
$function$;

CREATE OR REPLACE FUNCTION public.stock_quick_adjust(p_actor uuid, p_product_id uuid, p_delta numeric, p_reason text, p_idempotency_key text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_result jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('stock_quick_adjust', p_actor, p_idempotency_key,
    jsonb_strip_nulls(jsonb_build_object('p', p_product_id, 'd', p_delta, 'r', p_reason, 'st', p_store)));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  IF p_delta IS NULL OR p_delta = 0 OR abs(p_delta) > 100000 THEN RAISE EXCEPTION 'invalid_quantity'; END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'reason_required: a reason of 3-300 characters is mandatory';
  END IF;

  v_result := public._stock_move_product(p_actor, p_product_id, p_delta, btrim(p_reason), NULL, NULL, 'ADJ', p_store);
  PERFORM public._audit(p_actor, 'stock_quick_adjusted', 'product', p_product_id,
    jsonb_build_object('delta', p_delta, 'reason', btrim(p_reason), 'store_id', public._stock_store(p_actor, p_store)) || v_result);
  RETURN public._idem_finish('stock_quick_adjust', p_actor, p_idempotency_key,
    v_result || jsonb_build_object('product_id', p_product_id));
END;
$function$;

CREATE OR REPLACE FUNCTION public.receive_stock(p_actor uuid, p_product_id uuid, p_batch_code text, p_quantity numeric, p_expires_at timestamp with time zone, p_unit_cost numeric, p_notes text, p_idempotency_key text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_batch_id uuid;
  v_store uuid;
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('receive_stock', p_actor, p_idempotency_key,
    jsonb_build_object('p', p_product_id, 'c', p_batch_code, 'q', p_quantity, 'e', p_expires_at, 'u', p_unit_cost, 'st', p_store));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;

  IF p_quantity IS NULL OR p_quantity NOT BETWEEN 0.1 AND 100000 THEN RAISE EXCEPTION 'invalid_quantity'; END IF;
  IF p_batch_code IS NULL OR length(btrim(p_batch_code)) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'invalid_batch_code'; END IF;
  IF p_unit_cost IS NOT NULL AND (p_unit_cost < 0 OR p_unit_cost <> round(p_unit_cost, 2)) THEN RAISE EXCEPTION 'invalid_unit_cost'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id) THEN RAISE EXCEPTION 'product_unavailable: %', p_product_id; END IF;
  PERFORM public._assert_stock_qty(p_product_id, p_quantity);
  v_store := public._stock_store(p_actor, p_store);
  IF EXISTS (SELECT 1 FROM public.inventory_batches b WHERE b.product_id = p_product_id AND b.batch_code = btrim(p_batch_code) AND b.store_id <> v_store) THEN
    RAISE EXCEPTION 'batch_code_taken: that batch code is already used by another store, use a different code';
  END IF;

  INSERT INTO public.inventory_batches (product_id, batch_code, expires_at, unit_cost_rand, notes, created_by, store_id)
  VALUES (p_product_id, btrim(p_batch_code), p_expires_at, p_unit_cost, left(p_notes, 500), p_actor, v_store)
  ON CONFLICT (product_id, batch_code) DO NOTHING;
  SELECT id INTO v_batch_id FROM public.inventory_batches
  WHERE product_id = p_product_id AND batch_code = btrim(p_batch_code);
  PERFORM public._lock_batches(ARRAY[v_batch_id]);

  INSERT INTO public.inventory_ledger
    (batch_id, product_id, quantity_delta, reason, actor_user_id, movement_type)
  VALUES (v_batch_id, p_product_id, p_quantity, 'Stock received', p_actor, 'receipt');

  PERFORM public._audit(p_actor, 'stock_received', 'inventory_batch', v_batch_id,
    jsonb_build_object('product_id', p_product_id, 'batch_code', btrim(p_batch_code), 'quantity', p_quantity, 'store_id', v_store));
  v_response := jsonb_build_object('batch_id', v_batch_id, 'quantity', p_quantity);
  RETURN public._idem_finish('receive_stock', p_actor, p_idempotency_key, v_response);
END;
$function$;

CREATE OR REPLACE FUNCTION public.stock_receive_delivery(p_actor uuid, p_supplier text, p_reference text, p_lines jsonb, p_idempotency_key text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_delivery uuid := gen_random_uuid();
  v_supplier text := NULLIF(btrim(COALESCE(p_supplier, '')), '');
  v_ref text := NULLIF(upper(regexp_replace(btrim(COALESCE(p_reference, '')), '[^A-Za-z0-9-]+', '-', 'g')), '');
  v_code text;
  v_line jsonb;
  v_product uuid;
  v_qty numeric;
  v_cost numeric;
  v_expires timestamptz;
  v_batch uuid;
  v_seen uuid[] := ARRAY[]::uuid[];
  v_units numeric := 0;
  v_n integer := 0;
  v_store uuid;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('stock_receive_delivery', p_actor, p_idempotency_key,
    jsonb_strip_nulls(jsonb_build_object('s', p_supplier, 'r', p_reference, 'l', p_lines, 'st', p_store)));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;

  v_store := public._stock_store(p_actor, p_store);
  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'invalid_lines: add between 1 and 200 products';
  END IF;
  IF v_supplier IS NOT NULL AND length(v_supplier) > 120 THEN RAISE EXCEPTION 'invalid_supplier'; END IF;
  IF v_ref IS NOT NULL AND length(v_ref) > 40 THEN RAISE EXCEPTION 'invalid_reference'; END IF;
  v_code := 'DEL-' || to_char(now() AT TIME ZONE 'Africa/Johannesburg', 'YYYYMMDD')
            || '-' || COALESCE(v_ref, upper(left(replace(v_delivery::text, '-', ''), 6)))
            || CASE WHEN v_store = public._default_store_id() THEN '' ELSE '-' || (SELECT st.code FROM public.stores st WHERE st.id = v_store) END;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    BEGIN
      v_product := (v_line ->> 'product_id')::uuid;
      v_qty := (v_line ->> 'quantity')::numeric;
      v_cost := NULLIF(v_line ->> 'unit_cost', '')::numeric;
      v_expires := NULLIF(v_line ->> 'expires_at', '')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'invalid_lines: a line has a value that is not a number or a date';
    END;
    IF v_product IS NULL THEN RAISE EXCEPTION 'invalid_lines: a line has no product'; END IF;
    IF v_product = ANY (v_seen) THEN RAISE EXCEPTION 'duplicate_product: each product can appear once per delivery'; END IF;
    v_seen := v_seen || v_product;
    IF v_qty IS NULL OR v_qty NOT BETWEEN 0.1 AND 100000 THEN RAISE EXCEPTION 'invalid_quantity'; END IF;
    IF v_cost IS NOT NULL AND (v_cost < 0 OR v_cost <> round(v_cost, 2)) THEN RAISE EXCEPTION 'invalid_unit_cost'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = v_product) THEN
      RAISE EXCEPTION 'product_unavailable: %', v_product;
    END IF;
    PERFORM public._assert_stock_qty(v_product, v_qty);

    -- The same invoice entered twice on one day would add the stock twice: refuse it. A genuine second delivery on the
    -- same invoice gets its own reference (e.g. INV-0042-2).
    IF v_ref IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.inventory_batches b WHERE b.product_id = v_product AND b.batch_code = v_code
    ) THEN
      RAISE EXCEPTION 'delivery_already_received: % was already received today with reference %',
        (SELECT p.name FROM public.products p WHERE p.id = v_product), v_ref;
    END IF;
    INSERT INTO public.inventory_batches (product_id, batch_code, expires_at, unit_cost_rand, notes, created_by, store_id)
    VALUES (v_product, v_code, v_expires, v_cost,
            left(concat_ws(' · ', 'Delivery', 'Supplier: ' || v_supplier, 'Ref: ' || v_ref), 500), p_actor, v_store)
    ON CONFLICT (product_id, batch_code) DO NOTHING;
    SELECT b.id INTO v_batch FROM public.inventory_batches b WHERE b.product_id = v_product AND b.batch_code = v_code;
    PERFORM public._lock_batches(ARRAY[v_batch]);
    INSERT INTO public.inventory_ledger
      (batch_id, product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id, movement_type)
    VALUES (v_batch, v_product, v_qty, 'Delivery received', 'delivery', v_delivery, p_actor, 'receipt');
    v_units := v_units + v_qty;
    v_n := v_n + 1;
  END LOOP;

  PERFORM public._audit(p_actor, 'delivery_received', 'delivery', v_delivery,
    jsonb_build_object('supplier', v_supplier, 'reference', v_ref, 'batch_code', v_code,
                       'lines', v_n, 'units', v_units, 'store_id', v_store));
  RETURN public._idem_finish('stock_receive_delivery', p_actor, p_idempotency_key,
    jsonb_build_object('delivery_id', v_delivery, 'batch_code', v_code, 'lines', v_n, 'units', v_units));
END;
$function$;

CREATE OR REPLACE FUNCTION public.adjust_stock(p_actor uuid, p_batch_id uuid, p_delta numeric, p_reason text, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_batch public.inventory_batches;
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('adjust_stock', p_actor, p_idempotency_key,
    jsonb_build_object('b', p_batch_id, 'd', p_delta, 'r', p_reason));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;

  IF p_delta IS NULL OR p_delta = 0 OR abs(p_delta) > 100000 THEN RAISE EXCEPTION 'invalid_quantity'; END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'reason_required: a reason of 3-300 characters is mandatory';
  END IF;

  PERFORM public._lock_batches(ARRAY[p_batch_id]);
  SELECT * INTO v_batch FROM public.inventory_batches WHERE id = p_batch_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'batch_not_found'; END IF;
  PERFORM public._assert_store_access(p_actor, v_batch.store_id);
  PERFORM public._assert_stock_qty(v_batch.product_id, p_delta);
  IF p_delta < 0 AND v_batch.qty_on_hand + p_delta < v_batch.qty_held THEN
    RAISE EXCEPTION 'insufficient_stock: cannot reduce batch below held quantity (on hand %, held %, delta %)',
      v_batch.qty_on_hand, v_batch.qty_held, p_delta;
  END IF;

  INSERT INTO public.inventory_ledger
    (batch_id, product_id, quantity_delta, reason, actor_user_id, movement_type)
  VALUES (p_batch_id, v_batch.product_id, p_delta, btrim(p_reason), p_actor, 'adjustment');

  PERFORM public._audit(p_actor, 'stock_adjusted', 'inventory_batch', p_batch_id,
    jsonb_build_object('store_id', v_batch.store_id, 'product_id', v_batch.product_id, 'delta', p_delta, 'reason', btrim(p_reason),
                       'before', v_batch.qty_on_hand, 'after', v_batch.qty_on_hand + p_delta));
  v_response := jsonb_build_object('batch_id', p_batch_id, 'before', v_batch.qty_on_hand, 'after', v_batch.qty_on_hand + p_delta);
  RETURN public._idem_finish('adjust_stock', p_actor, p_idempotency_key, v_response);
END;
$function$;

CREATE OR REPLACE FUNCTION public.pos_complete_sale(p_actor uuid, p_session_id uuid, p_items jsonb, p_tenders jsonb, p_customer_id uuid, p_idempotency_key text, p_order_discount jsonb DEFAULT NULL::jsonb, p_discount_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_role public.app_role;
  v_session public.pos_sessions;
  v_store uuid;
  v_line record;
  v_tender record;
  v_priced jsonb := '[]'::jsonb;
  v_name text;
  v_price numeric(10,2);
  v_total numeric(10,2) := 0;
  v_gross_c bigint := 0;
  v_line_disc_c bigint := 0;
  v_net_c bigint := 0;
  v_order_disc_c bigint := 0;
  v_oalloc jsonb;
  v_discounts jsonb;
  v_unit_c bigint;
  v_gross_line_c bigint;
  v_ld_c bigint;
  v_reason text := NULLIF(btrim(COALESCE(p_discount_reason, '')), '');
  v_tender_sum numeric(10,2) := 0;
  v_sale_id uuid := gen_random_uuid();
  v_receipt text;
  v_item_id uuid;
  v_alloc record;
  v_response jsonb;
  v_staff boolean := false;
  v_manual_c bigint := 0;
  v_staff_c bigint := 0;
  v_reward_c bigint := 0;
  v_reward_pts integer := 0;
  v_rw_cost integer;
  v_rw_name text;
  v_manual_line_c bigint := 0;
  v_custom record;
  v_custom_count integer := 0;
BEGIN
  PERFORM public._require_read_committed();
  v_role := public._assert_staff(p_actor, 'budtender');
  v_cached := public._idem_begin('pos_sale', p_actor, p_idempotency_key,
    jsonb_build_object('session', p_session_id, 'items', p_items, 'tenders', p_tenders, 'customer', p_customer_id,
                       'od', p_order_discount, 'dr', p_discount_reason));
  IF v_cached IS NOT NULL THEN
    RETURN v_cached || jsonb_build_object('replayed', true);
  END IF;

  -- Structural validation. For catalogue lines only product_id + quantity are read: client prices are ignored.
  -- A custom line (8 Nov 2026) is the one exception: it has no product, so the cashier types its name and price,
  -- which are validated here, stored on the sale line only and audited. It never touches stock or the catalogue.
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 100
     OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(p_items) e
       WHERE jsonb_typeof(e) <> 'object'
          OR (e->>'quantity') !~ '^(0\.[1-9]|[1-9][0-9]{0,3}(\.[0-9])?)$'
          OR ((e ? 'custom') AND (e->>'quantity') !~ '^[1-9][0-9]{0,3}$')
          OR ((e ? 'reward') AND (e->>'reward') !~ '^[a-z_]{3,40}$')
          OR (NOT (e ? 'custom')
              AND (e->>'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
          OR ((e ? 'custom') AND (
                (e ? 'product_id') OR (e ? 'reward') OR jsonb_typeof(e->'custom') <> 'object'
                OR length(btrim(COALESCE(e->'custom'->>'name', ''))) NOT BETWEEN 2 AND 80
                OR (e->'custom'->>'name') ~ '[[:cntrl:]]'
                OR COALESCE(e->'custom'->>'price', '') !~ '^[0-9]{1,6}(\.[0-9]{1,2})?$'
                OR (e->'custom'->>'price')::numeric <= 0
                OR (e->'custom'->>'price')::numeric > 100000))) THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;
  IF p_tenders IS NULL OR jsonb_typeof(p_tenders) <> 'array' OR jsonb_array_length(p_tenders) NOT BETWEEN 0 AND 8
     OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(p_tenders) t
       WHERE jsonb_typeof(t) <> 'object'
          OR (t->>'method') NOT IN ('cash', 'card', 'eft', 'paypal')
          OR (t->>'amount') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$'
          OR (t->>'amount')::numeric <= 0
          OR ((t->>'method') = 'cash' AND (t->>'reference') IS NOT NULL)
          OR ((t->>'method') <> 'cash' AND length(COALESCE(t->>'reference', '')) NOT BETWEEN 4 AND 100)) THEN
    RAISE EXCEPTION 'invalid_tenders: method cash|card|eft|paypal, amount > 0 (max 2 decimals), non-cash needs a 4-100 char reference';
  END IF;

  -- Session: shared lock so a concurrent till close waits for this sale (and vice versa).
  SELECT * INTO v_session FROM public.pos_sessions WHERE id = p_session_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found'; END IF;
  IF v_session.status <> 'open' THEN RAISE EXCEPTION 'session_closed'; END IF;
  IF v_session.opened_by <> p_actor AND public.role_level(v_role) < public.role_level('manager') THEN
    RAISE EXCEPTION 'session_not_yours';
  END IF;
  SELECT d.store_id INTO v_store FROM public.cash_drawers d WHERE d.id = v_session.drawer_id;
  PERFORM public._assert_store_access(p_actor, v_store);
  IF p_customer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_customer_id) THEN
    RAISE EXCEPTION 'customer_not_found';
  END IF;
  -- Who may be attached as a staff customer (and so get the staff rate): see _pos_can_attach_staff.
  IF p_customer_id IS NOT NULL AND public._is_staff(p_customer_id)
     AND NOT public._pos_can_attach_staff(p_actor, p_customer_id) THEN
    RAISE EXCEPTION 'staff_attach_not_allowed: managers and admins can attach any staff member; a budtender can attach other budtenders, but not themselves';
  END IF;

  -- Price every line from the database. FOR SHARE pins the price for the life of this transaction.
  FOR v_line IN
    SELECT (e->>'product_id')::uuid AS product_id, SUM((e->>'quantity')::numeric) AS quantity,
           COALESCE(jsonb_agg(DISTINCT e->'discount') FILTER (WHERE jsonb_typeof(e->'discount') = 'object'), '[]'::jsonb) AS discounts,
           max(e->>'reward') AS reward
    FROM jsonb_array_elements(p_items) e
    WHERE NOT (e ? 'custom')
    GROUP BY 1
    ORDER BY 1
  LOOP
    -- An online-only sale is not offered at the till: the till charges the regular price.
    SELECT p.name,
           COALESCE((SELECT sp.price_rand FROM public.product_store_prices sp WHERE sp.product_id = p.id AND sp.store_id = v_store),
                    CASE WHEN p.sale_online_only AND p.regular_price_rand IS NOT NULL THEN p.regular_price_rand ELSE p.price_rand END)
    INTO v_name, v_price
    FROM public.products p WHERE p.id = v_line.product_id AND p.is_active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'product_unavailable: %', v_line.product_id; END IF;
    IF jsonb_array_length(v_line.discounts) > 1 THEN
      RAISE EXCEPTION 'invalid_discount: one product cannot carry two different discounts';
    END IF;
    v_unit_c := round(v_price * 100)::bigint;
    v_gross_line_c := round(v_unit_c * v_line.quantity)::bigint;
    v_ld_c := public._pos_discount_cents(v_line.discounts->0, v_gross_line_c);
    -- Loyalty reward: one unit of an eligible product is free, paid for in points (deducted below, in this sale).
    IF v_line.reward IS NOT NULL THEN
      IF p_customer_id IS NULL THEN
        RAISE EXCEPTION 'reward_needs_member: attach the member to use a reward';
      END IF;
      IF jsonb_array_length(v_line.discounts) > 0 THEN
        RAISE EXCEPTION 'invalid_discount: a free reward item cannot also carry a discount';
      END IF;
      SELECT r.points_cost, r.name INTO v_rw_cost, v_rw_name
      FROM public.loyalty_rewards r WHERE r.code = v_line.reward AND r.is_active;
      IF NOT FOUND THEN RAISE EXCEPTION 'reward_unavailable: that reward is not available'; END IF;
      IF NOT public._reward_eligible(v_line.reward, v_line.product_id) THEN
        RAISE EXCEPTION 'reward_not_eligible: % is not covered by that reward', v_name;
      END IF;
      v_ld_c := v_unit_c;
      v_reward_c := v_reward_c + v_ld_c;
      v_reward_pts := v_reward_pts + v_rw_cost;
    END IF;
    v_gross_c := v_gross_c + v_gross_line_c;
    v_line_disc_c := v_line_disc_c + v_ld_c;
    v_priced := v_priced || jsonb_build_array(jsonb_build_object(
      'product_id', v_line.product_id, 'name', v_name, 'unit_price', v_price,
      'quantity', v_line.quantity, 'item_id', gen_random_uuid(),
      'line_discount_c', v_ld_c, 'net_c', v_gross_line_c - v_ld_c, 'is_custom', false));
  END LOOP;

  -- Custom lines: one line each (never merged), priced as typed, on the hidden placeholder product.
  FOR v_custom IN
    SELECT btrim(e->'custom'->>'name') AS name, (e->'custom'->>'price')::numeric(10,2) AS price,
           (e->>'quantity')::integer AS quantity,
           CASE WHEN jsonb_typeof(e->'discount') = 'object' THEN e->'discount' END AS discount
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(e, n)
    WHERE e ? 'custom'
    ORDER BY n
  LOOP
    v_custom_count := v_custom_count + 1;
    v_unit_c := round(v_custom.price * 100)::bigint;
    v_gross_line_c := v_unit_c * v_custom.quantity;
    v_ld_c := public._pos_discount_cents(v_custom.discount, v_gross_line_c);
    v_gross_c := v_gross_c + v_gross_line_c;
    v_line_disc_c := v_line_disc_c + v_ld_c;
    v_priced := v_priced || jsonb_build_array(jsonb_build_object(
      'product_id', public.pos_custom_item_product_id(), 'name', v_custom.name, 'unit_price', v_custom.price,
      'quantity', v_custom.quantity, 'item_id', gen_random_uuid(),
      'line_discount_c', v_ld_c, 'net_c', v_gross_line_c - v_ld_c, 'is_custom', true));
  END LOOP;

  -- Order discount: taken off what is left after the line discounts, then shared across the lines
  -- (largest remainder, to the cent) so that every line still knows what was really paid for it.
  v_net_c := v_gross_c - v_line_disc_c;
  v_manual_line_c := v_line_disc_c - v_reward_c;
  v_order_disc_c := public._pos_discount_cents(p_order_discount, v_net_c);
  v_manual_c := v_order_disc_c;
  -- Staff rate: when the customer on the sale is a staff member (budtender, manager or admin), the staff percentage
  -- comes off automatically, worked out here from the database. It is not added to a manual order discount: the
  -- larger of the two applies. Nothing about it comes from the browser except which customer was attached.
  v_staff := p_customer_id IS NOT NULL AND public._is_staff(p_customer_id);
  IF v_staff THEN
    v_staff_c := round(v_net_c * public.staff_purchase_percent() / 100)::bigint;
    v_order_disc_c := GREATEST(v_manual_c, v_staff_c);
  END IF;
  -- A reward and the staff rate need no typed reason; anything typed still does.
  IF v_reason IS NULL AND v_manual_line_c = 0 AND v_manual_c = 0 AND (v_reward_c > 0 OR v_staff_c > 0) THEN
    v_reason := concat_ws(' · ',
      CASE WHEN v_reward_c > 0 THEN 'Loyalty reward' END,
      CASE WHEN v_staff_c > 0 THEN 'Staff purchase (' || regexp_replace(public.staff_purchase_percent()::text, '\.0+$', '') || '% off)' END);
  END IF;
  IF v_line_disc_c + v_order_disc_c > 0 THEN
    IF v_reason IS NULL OR length(v_reason) NOT BETWEEN 3 AND 200 THEN
      RAISE EXCEPTION 'discount_reason_required: give a reason of 3-200 characters for the discount';
    END IF;
    -- Any role may discount by any percentage up to 100% (owner decision, 28 Oct 2026), with no approval. Every
    -- discount still needs a reason and is audited. A 100% discount makes a R0 sale: it has no tenders.
  END IF;
  SELECT COALESCE(jsonb_object_agg(r.item_id::text, r.alloc), '{}'::jsonb) INTO v_oalloc
  FROM (
    SELECT q.item_id,
           q.floor_c + CASE WHEN q.rn <= (v_order_disc_c - SUM(q.floor_c) OVER ()) THEN 1 ELSE 0 END AS alloc
    FROM (
      SELECT x.product_id, x.item_id,
             COALESCE(floor(v_order_disc_c * x.net_c::numeric / NULLIF(v_net_c, 0)), 0)::bigint AS floor_c,
             row_number() OVER (ORDER BY COALESCE((v_order_disc_c * x.net_c::numeric / NULLIF(v_net_c, 0))
                                         - floor(v_order_disc_c * x.net_c::numeric / NULLIF(v_net_c, 0)), 0) DESC, x.product_id, x.item_id) AS rn
      FROM jsonb_to_recordset(v_priced) AS x(product_id uuid, item_id uuid, net_c bigint)
    ) q
  ) r;
  v_total := (v_net_c - v_order_disc_c)::numeric / 100;

  -- Server-side tender validation: sum(tenders) must equal the server-computed total exactly.
  SELECT COALESCE(SUM((t->>'amount')::numeric), 0) INTO v_tender_sum FROM jsonb_array_elements(p_tenders) t;
  IF v_tender_sum <> v_total THEN
    RAISE EXCEPTION 'tender_mismatch: tendered % but sale total is %', v_tender_sum, v_total;
  END IF;

  -- Serialise use of external payment references (also against webhook-confirmed orders).
  FOR v_tender IN
    SELECT DISTINCT (t->>'method') AS method, (t->>'reference') AS reference
    FROM jsonb_array_elements(p_tenders) t WHERE (t->>'reference') IS NOT NULL
    ORDER BY 2, 1
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('payref:' || v_tender.method || ':' || v_tender.reference, 0));
    PERFORM pg_advisory_xact_lock(hashtextextended('payref:' || v_tender.reference, 1));
    IF EXISTS (SELECT 1 FROM public.pos_tenders x WHERE x.method = v_tender.method AND x.reference = v_tender.reference)
       OR EXISTS (SELECT 1 FROM public.payment_events pe WHERE pe.provider = v_tender.method AND pe.provider_event_id = v_tender.reference) THEN
      RAISE EXCEPTION 'payment_reference_in_use: % reference % was already recorded', v_tender.method, v_tender.reference;
    END IF;
  END LOOP;

  v_receipt := 'POS-' || to_char(now(), 'YYMMDD') || '-' || lpad(nextval('public.pos_receipt_seq')::text, 6, '0');
  INSERT INTO public.pos_sales (id, receipt_number, session_id, cashier_id, customer_id, subtotal, discount_rand,
                                discount_reason, total, idempotency_key, staff_purchase, staff_discount_rand)
  VALUES (v_sale_id, v_receipt, p_session_id, p_actor, p_customer_id, v_gross_c::numeric / 100,
          (v_line_disc_c + v_order_disc_c)::numeric / 100,
          CASE WHEN v_line_disc_c + v_order_disc_c > 0 THEN v_reason END, v_total,
          p_actor::text || ':' || p_idempotency_key, v_staff, v_staff_c::numeric / 100);

  FOR v_tender IN SELECT (t->>'method') AS method, (t->>'amount')::numeric(10,2) AS amount, (t->>'reference') AS reference
                  FROM jsonb_array_elements(p_tenders) t LOOP
    INSERT INTO public.pos_tenders (sale_id, method, amount, reference)
    VALUES (v_sale_id, v_tender.method, v_tender.amount, v_tender.reference);
  END LOOP;

  FOR v_line IN
    SELECT x.product_id, x.name, x.unit_price, x.quantity, x.item_id, x.line_discount_c, x.is_custom,
           COALESCE((v_oalloc->>(x.item_id::text))::bigint, 0) AS order_discount_c
    FROM jsonb_to_recordset(v_priced) AS x(product_id uuid, name text, unit_price numeric, quantity numeric, item_id uuid,
                                           line_discount_c bigint, is_custom boolean)
    ORDER BY x.product_id, x.item_id
  LOOP
    INSERT INTO public.pos_sale_items (id, sale_id, product_id, product_name, unit_price_rand, quantity,
                                       line_discount_rand, order_discount_rand, line_total, is_custom)
    VALUES (v_line.item_id, v_sale_id, v_line.product_id, v_line.name, v_line.unit_price, v_line.quantity,
            v_line.line_discount_c::numeric / 100, v_line.order_discount_c::numeric / 100,
            round(v_line.unit_price * v_line.quantity, 2) - (v_line.line_discount_c + v_line.order_discount_c)::numeric / 100,
            v_line.is_custom);

    -- A custom line has no stock: nothing is allocated, so a void or refund has nothing to put back either.
    CONTINUE WHEN v_line.is_custom;
    PERFORM public._expire_holds(v_line.product_id);
    FOR v_alloc IN SELECT * FROM public._allocate_fefo(v_line.product_id, v_line.quantity, v_store) LOOP
      INSERT INTO public.inventory_ledger
        (batch_id, product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id, movement_type)
      VALUES
        (v_alloc.o_batch_id, v_line.product_id, -v_alloc.o_quantity, 'POS sale ' || v_receipt,
         'pos_sale_item', v_line.item_id, p_actor, 'pos_sale');
    END LOOP;
  END LOOP;

  IF v_custom_count > 0 THEN
    PERFORM public._audit(p_actor, 'pos_custom_item_sold', 'pos_sale', v_sale_id, jsonb_build_object(
      'receipt_number', v_receipt,
      'items', (SELECT jsonb_agg(jsonb_build_object('name', i.product_name, 'unit_price', i.unit_price_rand,
                  'quantity', i.quantity, 'line_total', i.line_total) ORDER BY i.product_name)
                FROM public.pos_sale_items i WHERE i.sale_id = v_sale_id AND i.is_custom)));
  END IF;

  IF v_reward_pts > 0 THEN
    -- Points spent on the reward(s): refused (insufficient_points) if the member does not have enough.
    INSERT INTO public.loyalty_transactions (user_id, txn_type, source_type, source_id, pos_sale_id, points, balance_after)
    VALUES (p_customer_id, 'redeem', 'pos_reward', v_sale_id, v_sale_id, -v_reward_pts, 0);
  END IF;

  IF v_line_disc_c + v_order_disc_c > 0 THEN
    PERFORM public._audit(p_actor, 'pos_sale_discount', 'pos_sale', v_sale_id, jsonb_build_object(
      'receipt_number', v_receipt, 'gross', v_gross_c::numeric / 100, 'line_discounts', v_line_disc_c::numeric / 100,
      'order_discount', v_order_disc_c::numeric / 100, 'total', v_total, 'reason', v_reason,
      'staff_purchase', v_staff, 'staff_discount', v_staff_c::numeric / 100,
      'reward_points', v_reward_pts, 'reward_value', v_reward_c::numeric / 100));
  END IF;

  v_response := jsonb_build_object(
    'sale_id', v_sale_id, 'receipt_number', v_receipt, 'total', v_total, 'session_id', p_session_id,
    'subtotal', v_gross_c::numeric / 100, 'discount', (v_line_disc_c + v_order_disc_c)::numeric / 100,
    'customer_id', p_customer_id, 'staff_purchase', v_staff, 'staff_discount', v_staff_c::numeric / 100,
    'reward_points', v_reward_pts,
    'items', (SELECT jsonb_agg(jsonb_build_object('product_id', i.product_id, 'name', i.product_name,
                'quantity', i.quantity, 'unit_price', i.unit_price_rand, 'line_discount', i.line_discount_rand,
                'order_discount', i.order_discount_rand, 'line_total', i.line_total, 'is_custom', i.is_custom)
                ORDER BY i.product_name)
              FROM public.pos_sale_items i WHERE i.sale_id = v_sale_id),
    'tenders', COALESCE((SELECT jsonb_agg(jsonb_build_object('method', t.method, 'amount', t.amount, 'reference', t.reference) ORDER BY t.created_at, t.id)
                         FROM public.pos_tenders t WHERE t.sale_id = v_sale_id), '[]'::jsonb));
  RETURN public._idem_finish('pos_sale', p_actor, p_idempotency_key, v_response);
END;
$function$;

CREATE OR REPLACE FUNCTION public._attention_counts_for(p_stores uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'orders_to_pack', (SELECT count(*) FROM public.orders
                       WHERE status = 'confirmed' AND archived_at IS NULL AND store_id = ANY (p_stores)),
    'id_checks', (SELECT count(*) FROM public.customer_verification WHERE status = 'pending'),
    'variances', (SELECT count(*) FROM public.pos_sessions ps JOIN public.cash_drawers d ON d.id = ps.drawer_id
                  WHERE ps.approval_status = 'pending' AND d.store_id = ANY (p_stores)),
    'low_stock', (SELECT count(*) FROM public.products p
                  JOIN LATERAL (SELECT count(*) AS n,
                                       COALESCE(sum(b.qty_on_hand - b.qty_held) FILTER (WHERE b.expires_at IS NULL OR b.expires_at > now()), 0) AS av
                                FROM public.inventory_batches b
                                WHERE b.product_id = p.id AND b.store_id = ANY (p_stores)) x ON true
                  WHERE p.is_active AND p.track_stock AND x.n > 0 AND x.av <= p.low_stock_threshold),
    'eft_waiting', (SELECT count(*) FROM public.orders
                    WHERE status = 'awaiting_payment' AND payment_method = 'eft' AND archived_at IS NULL
                      AND store_id = ANY (p_stores)));
$function$;


-- Stock takes per store: one open count per store.
ALTER TABLE public.stock_takes ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id);
UPDATE public.stock_takes SET store_id = public._default_store_id() WHERE store_id IS NULL;
ALTER TABLE public.stock_takes ALTER COLUMN store_id SET DEFAULT public._default_store_id();
ALTER TABLE public.stock_takes ALTER COLUMN store_id SET NOT NULL;
DROP INDEX IF EXISTS public.stock_takes_one_open_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS stock_takes_one_open_per_store_uidx ON public.stock_takes (store_id) WHERE status = 'open';
DROP FUNCTION IF EXISTS public.stock_take_start(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.create_online_order(uuid, jsonb, text, text, text, text, integer);
DROP FUNCTION IF EXISTS public.checkout_quote(jsonb, text);

CREATE OR REPLACE FUNCTION public.stock_take_start(p_actor uuid, p_note text, p_category text, p_idempotency_key text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_id uuid;
  v_store uuid;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('stock_take_start', p_actor, p_idempotency_key,
    jsonb_strip_nulls(jsonb_build_object('n', p_note, 'c', p_category, 'st', p_store)));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  v_store := public._stock_store(p_actor, p_store);
  IF EXISTS (SELECT 1 FROM public.stock_takes t WHERE t.status = 'open' AND t.store_id = v_store) THEN
    RAISE EXCEPTION 'stock_take_open: finish or cancel the count that is already open';
  END IF;
  INSERT INTO public.stock_takes (note, category, started_by, store_id)
  VALUES (NULLIF(left(btrim(COALESCE(p_note, '')), 300), ''), NULLIF(btrim(COALESCE(p_category, '')), ''), p_actor, v_store)
  RETURNING id INTO v_id;
  PERFORM public._audit(p_actor, 'stock_take_started', 'stock_take', v_id,
    jsonb_build_object('category', NULLIF(btrim(COALESCE(p_category, '')), ''), 'store_id', v_store));
  RETURN public._idem_finish('stock_take_start', p_actor, p_idempotency_key, jsonb_build_object('stock_take_id', v_id));
END;
$function$;

CREATE OR REPLACE FUNCTION public.stock_take_record_count(p_actor uuid, p_stock_take_id uuid, p_product_id uuid, p_counted numeric, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_take public.stock_takes;
  v_category text;
  v_ids uuid[];
  v_expected numeric;
  v_response jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'budtender');
  v_cached := public._idem_begin('stock_take_count', p_actor, p_idempotency_key,
    jsonb_build_object('t', p_stock_take_id, 'p', p_product_id, 'c', p_counted));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  IF p_counted IS NULL OR p_counted NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'invalid_quantity'; END IF;

  -- A shared lock: counts can be saved side by side, but not while the count is being posted or cancelled.
  SELECT * INTO v_take FROM public.stock_takes t WHERE t.id = p_stock_take_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'stock_take_not_found'; END IF;
  PERFORM public._assert_store_access(p_actor, v_take.store_id);
  IF v_take.status <> 'open' THEN RAISE EXCEPTION 'stock_take_closed: this count has already been posted or cancelled'; END IF;
  SELECT p.category INTO v_category FROM public.products p WHERE p.id = p_product_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'product_unavailable: %', p_product_id; END IF;
  PERFORM public._assert_stock_qty(p_product_id, p_counted);
  IF v_take.category IS NOT NULL AND v_category IS DISTINCT FROM v_take.category THEN
    RAISE EXCEPTION 'wrong_category: this count is only for %', v_take.category;
  END IF;

  -- The snapshot is taken under the product's batch locks, so it is exactly what the shelf should hold now.
  SELECT array_agg(b.id) INTO v_ids FROM public.inventory_batches b WHERE b.product_id = p_product_id AND b.store_id = v_take.store_id;
  PERFORM public._lock_batches(v_ids);
  v_expected := public._product_on_hand(p_product_id, v_take.store_id);

  INSERT INTO public.stock_take_lines (stock_take_id, product_id, expected_at_count, counted_qty, counted_by, counted_at)
  VALUES (p_stock_take_id, p_product_id, v_expected, p_counted, p_actor, now())
  ON CONFLICT (stock_take_id, product_id) DO UPDATE
    SET expected_at_count = EXCLUDED.expected_at_count, counted_qty = EXCLUDED.counted_qty,
        counted_by = EXCLUDED.counted_by, counted_at = EXCLUDED.counted_at;

  PERFORM public._audit(p_actor, 'stock_counted', 'stock_take', p_stock_take_id,
    jsonb_build_object('product_id', p_product_id, 'expected', v_expected, 'counted', p_counted));
  v_response := jsonb_build_object('product_id', p_product_id, 'expected', v_expected, 'counted', p_counted,
                                   'difference', p_counted - v_expected);
  RETURN public._idem_finish('stock_take_count', p_actor, p_idempotency_key, v_response);
END;
$function$;

CREATE OR REPLACE FUNCTION public.stock_take_post(p_actor uuid, p_stock_take_id uuid, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_take public.stock_takes;
  v_delta numeric;
  v_lines integer := 0;
  v_changed integer := 0;
  v_over numeric := 0;
  v_under numeric := 0;
  r record;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('stock_take_post', p_actor, p_idempotency_key, jsonb_build_object('t', p_stock_take_id));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;

  SELECT * INTO v_take FROM public.stock_takes t WHERE t.id = p_stock_take_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'stock_take_not_found'; END IF;
  PERFORM public._assert_store_access(p_actor, v_take.store_id);
  IF v_take.status <> 'open' THEN RAISE EXCEPTION 'stock_take_closed: this count has already been posted or cancelled'; END IF;

  -- Products in a fixed order, so two transactions can never lock batches in opposite orders.
  FOR r IN
    SELECT l.product_id, l.expected_at_count, l.counted_qty FROM public.stock_take_lines l
    WHERE l.stock_take_id = p_stock_take_id ORDER BY l.product_id
  LOOP
    v_lines := v_lines + 1;
    -- Relative to what the system showed when this product was counted: later sales stay counted.
    v_delta := r.counted_qty - r.expected_at_count;
    IF v_delta <> 0 THEN
      PERFORM public._stock_move_product(p_actor, r.product_id, v_delta, 'Stock take count', 'stock_take',
                                         p_stock_take_id, 'COUNT', v_take.store_id);
      v_changed := v_changed + 1;
      IF v_delta > 0 THEN v_over := v_over + v_delta; ELSE v_under := v_under - v_delta; END IF;
    END IF;
    UPDATE public.stock_take_lines SET posted_delta = v_delta
    WHERE stock_take_id = p_stock_take_id AND product_id = r.product_id;
  END LOOP;

  UPDATE public.stock_takes SET status = 'posted', closed_by = p_actor, closed_at = now() WHERE id = p_stock_take_id;
  PERFORM public._audit(p_actor, 'stock_take_posted', 'stock_take', p_stock_take_id,
    jsonb_build_object('lines', v_lines, 'changed', v_changed, 'units_added', v_over, 'units_removed', v_under));
  RETURN public._idem_finish('stock_take_post', p_actor, p_idempotency_key,
    jsonb_build_object('stock_take_id', p_stock_take_id, 'lines', v_lines, 'changed', v_changed,
                       'units_added', v_over, 'units_removed', v_under));
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_online_order(p_user_id uuid, p_items jsonb, p_contact_name text, p_contact_phone text, p_notes text, p_idempotency_key text, p_hold_minutes integer DEFAULT 30, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_line record;
  v_order public.orders;
  v_total numeric(10,2) := 0;
  v_ttl integer := LEAST(GREATEST(COALESCE(p_hold_minutes, 30), 5), 1440);
  v_item_id uuid;
  v_response jsonb;
  v_store uuid := COALESCE(p_store, (SELECT pr.signup_store_id FROM public.profiles pr WHERE pr.id = p_user_id), public._default_store_id());
BEGIN
  PERFORM public._require_read_committed();
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'customer_not_found';
  END IF;
  -- Inventory-denial guard: one customer cannot park unlimited stock behind unpaid holds.
  IF (SELECT COUNT(DISTINCT r.order_id)
      FROM public.stock_reservations r JOIN public.orders o ON o.id = r.order_id
      WHERE o.user_id = p_user_id AND r.status = 'held' AND r.expires_at > now()) >= 5 THEN
    RAISE EXCEPTION 'too_many_open_orders: pay for or cancel an existing order before placing another';
  END IF;
  v_cached := public._idem_begin('online_order', p_user_id, p_idempotency_key,
    jsonb_strip_nulls(jsonb_build_object('items', p_items, 'name', p_contact_name, 'phone', p_contact_phone, 'notes', p_notes, 'store', p_store)));
  IF v_cached IS NOT NULL THEN
    RETURN v_cached || jsonb_build_object('replayed', true);
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 100
     OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(p_items) e
       WHERE jsonb_typeof(e) <> 'object'
          OR (e->>'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          OR (e->>'quantity') !~ '^(0\.[1-9]|[1-9][0-9]{0,2}(\.[0-9])?)$') THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.stores st WHERE st.id = v_store AND st.is_active) THEN
    RAISE EXCEPTION 'store_unavailable: that store is not taking orders';
  END IF;
  INSERT INTO public.orders (user_id, contact_name, contact_phone, notes, total_rand, store_id)
  VALUES (p_user_id, left(p_contact_name, 160), left(p_contact_phone, 40), left(p_notes, 1000), 0, v_store)
  RETURNING * INTO v_order;

  FOR v_line IN
    SELECT (e->>'product_id')::uuid AS product_id, SUM((e->>'quantity')::numeric) AS quantity
    FROM jsonb_array_elements(p_items) e
    GROUP BY 1
    ORDER BY 1
  LOOP
    INSERT INTO public.order_items (order_id, product_id, product_name, quantity, unit_price_rand)
    SELECT v_order.id, p.id, p.name, v_line.quantity, p.price_rand
    FROM public.products p
    WHERE p.id = v_line.product_id AND p.is_active
    RETURNING id INTO v_item_id;
    IF v_item_id IS NULL THEN
      RAISE EXCEPTION 'product_unavailable: %', v_line.product_id;
    END IF;
    v_item_id := NULL;
  END LOOP;

  SELECT SUM(round(oi.unit_price_rand * oi.quantity, 2))::numeric(10,2) INTO v_total
  FROM public.order_items oi WHERE oi.order_id = v_order.id;
  UPDATE public.orders SET total_rand = v_total WHERE id = v_order.id RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, actor_user_id, note)
  VALUES (v_order.id, NULL, 'awaiting_payment', p_user_id, 'Order placed');

  PERFORM public._reserve_order_items(v_order.id, v_ttl);

  v_response := jsonb_build_object(
    'order_id', v_order.id, 'order_number', v_order.order_number, 'total', v_order.total_rand,
    'status', v_order.status, 'hold_minutes', v_ttl);
  RETURN public._idem_finish('online_order', p_user_id, p_idempotency_key, v_response);
END;
$function$;

CREATE OR REPLACE FUNCTION public.checkout_quote(p_items jsonb, p_delivery_method text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_opt public.delivery_options;
  v_lines jsonb;
  v_subtotal numeric(10,2);
  v_orderable boolean;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 100
     OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(p_items) e
       WHERE jsonb_typeof(e) <> 'object'
          OR (e->>'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          OR (e->>'quantity') !~ '^(0\.[1-9]|[1-9][0-9]{0,2}(\.[0-9])?)$') THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;
  SELECT * INTO v_opt FROM public.delivery_options WHERE code = p_delivery_method AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_delivery_method';
  END IF;

  WITH grouped AS (
    SELECT (e->>'product_id')::uuid AS product_id, SUM((e->>'quantity')::numeric) AS quantity
    FROM jsonb_array_elements(p_items) e GROUP BY 1
  ), checked AS (
    SELECT g.product_id, g.quantity, p.name, p.price_rand,
           (p.id IS NOT NULL AND p.is_active) AS is_active,
           CASE WHEN p.id IS NULL OR NOT p.is_active THEN 0 ELSE public._product_available(p.id, p_store) END AS available
    FROM grouped g LEFT JOIN public.products p ON p.id = g.product_id
  )
  SELECT
    jsonb_agg(jsonb_build_object(
      'product_id', c.product_id, 'name', COALESCE(c.name, 'Unavailable product'), 'quantity', c.quantity,
      'unit_price', c.price_rand, 'line_total', round(c.price_rand * c.quantity, 2), 'available', c.available,
      'status', CASE WHEN NOT c.is_active THEN 'unavailable'
                     WHEN c.available < c.quantity THEN 'insufficient_stock'
                     ELSE 'ok' END) ORDER BY c.name),
    bool_and(c.is_active AND c.available >= c.quantity),
    SUM(round(c.price_rand * c.quantity, 2)) FILTER (WHERE c.is_active)
  INTO v_lines, v_orderable, v_subtotal
  FROM checked c;

  RETURN jsonb_build_object(
    'lines', COALESCE(v_lines, '[]'::jsonb),
    'orderable', COALESCE(v_orderable, false),
    'subtotal', COALESCE(v_subtotal, 0),
    'delivery_method', v_opt.code, 'delivery_label', v_opt.label, 'delivery_fee', v_opt.fee_rand,
    'total', CASE WHEN COALESCE(v_orderable, false) THEN v_subtotal + v_opt.fee_rand ELSE NULL END);
END;
$function$;

CREATE OR REPLACE FUNCTION public.order_set_collection_store(p_user uuid, p_order uuid, p_store uuid, p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  IF v_order.store_id IS DISTINCT FROM p_store THEN
    RAISE EXCEPTION 'invalid_state: the collection store is chosen when the order is placed (its stock is already held at %)', v_order.store_id;
  END IF;
  PERFORM public._audit(p_user, 'order_collection_store_set', 'order', p_order, jsonb_build_object('store_id', p_store));
  v_response := jsonb_build_object('order_id', p_order, 'store_id', p_store);
  RETURN public._idem_finish('order_set_collection_store', p_user, p_key, v_response);
END;
$function$;

CREATE OR REPLACE FUNCTION public.stock_take_cancel(p_actor uuid, p_stock_take_id uuid, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_status text;
  v_store uuid;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('stock_take_cancel', p_actor, p_idempotency_key, jsonb_build_object('t', p_stock_take_id));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  SELECT t.status, t.store_id INTO v_status, v_store FROM public.stock_takes t WHERE t.id = p_stock_take_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'stock_take_not_found'; END IF;
  PERFORM public._assert_store_access(p_actor, v_store);
  IF v_status <> 'open' THEN RAISE EXCEPTION 'stock_take_closed: this count has already been posted or cancelled'; END IF;
  UPDATE public.stock_takes SET status = 'cancelled', closed_by = p_actor, closed_at = now() WHERE id = p_stock_take_id;
  PERFORM public._audit(p_actor, 'stock_take_cancelled', 'stock_take', p_stock_take_id, '{}'::jsonb);
  RETURN public._idem_finish('stock_take_cancel', p_actor, p_idempotency_key,
    jsonb_build_object('stock_take_id', p_stock_take_id, 'status', 'cancelled'));
END;
$function$;


GRANT SELECT (store_id) ON public.inventory_batches TO authenticated;
GRANT SELECT (is_default) ON public.stores TO anon, authenticated;

-- The storefront and online orders read the default store only until a collection-store picker exists.
CREATE OR REPLACE VIEW public.inventory_availability WITH (security_invoker = on) AS
 SELECT p.id AS product_id,
    COALESCE(sum(b.qty_on_hand) FILTER (WHERE ((b.expires_at IS NULL) OR (b.expires_at > now()))), (0)::numeric) AS on_hand,
    COALESCE(sum(b.qty_held) FILTER (WHERE ((b.expires_at IS NULL) OR (b.expires_at > now()))), (0)::numeric) AS held,
    COALESCE(sum((b.qty_on_hand - b.qty_held)) FILTER (WHERE ((b.expires_at IS NULL) OR (b.expires_at > now()))), (0)::numeric) AS available,
    COALESCE(sum(b.qty_on_hand) FILTER (WHERE ((b.expires_at IS NOT NULL) AND (b.expires_at <= now()))), (0)::numeric) AS expired,
    COALESCE(( SELECT (- sum(l.quantity_delta))
           FROM public.inventory_ledger l JOIN public.inventory_batches lb ON lb.id = l.batch_id
          WHERE ((l.product_id = p.id) AND lb.store_id = (SELECT s.id FROM public.stores s WHERE s.is_default)
            AND (l.movement_type = ANY (ARRAY['online_sale'::text, 'pos_sale'::text, 'online_cancel_restock'::text, 'pos_void_restock'::text, 'pos_refund_restock'::text])))), (0)::numeric) AS consumed,
    (count(b.id))::integer AS batches
   FROM (public.products p
     LEFT JOIN public.inventory_batches b ON ((b.product_id = p.id) AND b.store_id = (SELECT s.id FROM public.stores s WHERE s.is_default)))
  GROUP BY p.id;

-- The same figures for any set of stores (admin and till screens).
CREATE OR REPLACE FUNCTION public.inventory_availability_for(p_stores uuid[])
RETURNS TABLE (product_id uuid, on_hand numeric, held numeric, available numeric, expired numeric, consumed numeric, batches integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT p.id,
    COALESCE(sum(b.qty_on_hand) FILTER (WHERE b.expires_at IS NULL OR b.expires_at > now()), 0),
    COALESCE(sum(b.qty_held) FILTER (WHERE b.expires_at IS NULL OR b.expires_at > now()), 0),
    COALESCE(sum(b.qty_on_hand - b.qty_held) FILTER (WHERE b.expires_at IS NULL OR b.expires_at > now()), 0),
    COALESCE(sum(b.qty_on_hand) FILTER (WHERE b.expires_at IS NOT NULL AND b.expires_at <= now()), 0),
    COALESCE((SELECT - sum(l.quantity_delta) FROM public.inventory_ledger l JOIN public.inventory_batches lb ON lb.id = l.batch_id
              WHERE l.product_id = p.id AND lb.store_id = ANY (p_stores)
                AND l.movement_type IN ('online_sale', 'pos_sale', 'online_cancel_restock', 'pos_void_restock', 'pos_refund_restock')), 0),
    (count(b.id))::integer
 FROM public.products p
 LEFT JOIN public.inventory_batches b ON b.product_id = p.id AND b.store_id = ANY (p_stores)
 GROUP BY p.id;
$$;

-- Low-stock alerts are per store now (the main store keeps the original key).
DO $bf$
BEGIN
  PERFORM set_config('cannaplug.alert_sync', 'on', true);
  UPDATE public.team_notifications SET store_id = public._default_store_id()
  WHERE source_key = 'alert:low-stock' AND store_id IS NULL;
END
$bf$;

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
    n := (v->>'low_stock')::integer;
    IF public._team_alert_sync('alert:low-stock' || v_k, n, 'alert', 'budtender', 'Low stock' || v_suffix,
         public._plural(n, 'product is', 'products are') || ' at or below the low-stock level.', s.id) THEN
      v_changed := v_changed + 1;
    END IF;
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


CREATE OR REPLACE FUNCTION public.admin_store_price_set(p_actor uuid, p_product uuid, p_store uuid, p_price numeric, p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_cached jsonb; v_old numeric;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'manager');
  PERFORM public._assert_store_access(p_actor, p_store);
  v_cached := public._idem_begin('admin_store_price_set', p_actor, p_idempotency_key,
    jsonb_strip_nulls(jsonb_build_object('p', p_product, 's', p_store, 'v', p_price)));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product) THEN RAISE EXCEPTION 'product_unavailable: %', p_product; END IF;
  IF p_price IS NOT NULL AND (p_price <= 0 OR p_price > 100000 OR p_price <> round(p_price, 2)) THEN
    RAISE EXCEPTION 'invalid_price: use a rand amount above 0 with at most 2 decimals';
  END IF;
  SELECT price_rand INTO v_old FROM public.product_store_prices WHERE product_id = p_product AND store_id = p_store;
  IF p_price IS NULL THEN
    DELETE FROM public.product_store_prices WHERE product_id = p_product AND store_id = p_store;
  ELSE
    INSERT INTO public.product_store_prices (product_id, store_id, price_rand, updated_by)
    VALUES (p_product, p_store, p_price, p_actor)
    ON CONFLICT (product_id, store_id) DO UPDATE SET price_rand = EXCLUDED.price_rand, updated_by = EXCLUDED.updated_by, updated_at = now();
  END IF;
  PERFORM public._audit(p_actor, 'store_price_set', 'product', p_product,
    jsonb_build_object('store_id', p_store, 'before', v_old, 'after', p_price));
  RETURN public._idem_finish('admin_store_price_set', p_actor, p_idempotency_key,
    jsonb_build_object('product_id', p_product, 'store_id', p_store, 'price', p_price));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_store_prices_list(p_actor uuid, p_store uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public._assert_staff(p_actor, 'budtender');
  PERFORM public._assert_store_access(p_actor, p_store);
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('product_id', product_id, 'price', price_rand)) FROM public.product_store_prices WHERE store_id = p_store), '[]'::jsonb);
END;
$$;

DO $g$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace
             AND p.proname IN ('_stock_store', '_allocate_fefo', '_product_on_hand', '_product_available', '_stock_move_product',
                               'stock_quick_adjust', 'receive_stock', 'stock_receive_delivery', 'adjust_stock', 'pos_complete_sale',
                               '_reserve_order_items', '_attention_counts_for', 'team_alerts_refresh', 'inventory_availability_for',
                               'admin_store_price_set', 'admin_store_prices_list', 'stock_take_start', 'stock_take_record_count', 'stock_take_post', 'stock_take_cancel', 'create_online_order', 'checkout_quote')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END
$g$;
