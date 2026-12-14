-- Second store, part 4: checkout follows the chosen store.
-- checkout_quote_for / checkout_place_order take an optional store (NULL = the customer's own store, as create_online_order does),
-- so the quote and the stock hold come from the same store. A reorder is placed at the store of the original order.
DROP FUNCTION IF EXISTS public.checkout_quote_for(uuid, jsonb, text);
DROP FUNCTION IF EXISTS public.checkout_place_order(uuid, jsonb, text, text, text, uuid, text, numeric, text, text);

CREATE OR REPLACE FUNCTION public.checkout_quote_for(p_user_id uuid, p_items jsonb, p_delivery_method text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_q jsonb;
  v_staff boolean := public._is_staff(p_user_id);
  v_disc numeric(10,2) := 0;
BEGIN
  v_q := public.checkout_quote(p_items, p_delivery_method,
    COALESCE(p_store, (SELECT pr.signup_store_id FROM public.profiles pr WHERE pr.id = p_user_id), public._default_store_id()));
  IF v_staff THEN
    v_disc := round((v_q->>'subtotal')::numeric * public.staff_purchase_percent() / 100, 2);
  END IF;
  RETURN v_q || jsonb_build_object(
    'staff_purchase', v_staff,
    'staff_percent', CASE WHEN v_staff THEN public.staff_purchase_percent() ELSE 0 END,
    'staff_discount', v_disc,
    'total', CASE WHEN (v_q->>'total') IS NULL THEN NULL ELSE (v_q->>'total')::numeric - v_disc END);
END;
$function$;

CREATE OR REPLACE FUNCTION public.checkout_place_order(p_user_id uuid, p_items jsonb, p_contact_name text, p_contact_phone text, p_delivery_method text, p_address_id uuid, p_payment_method text, p_expected_total numeric, p_notes text, p_idempotency_key text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_quote jsonb;
  v_address public.addresses;
  v_option public.delivery_options;
  v_snapshot jsonb;
  v_bad text;
  v_result jsonb;
  v_order public.orders;
  v_staff_disc numeric(10,2) := 0;
  c_hold integer := CASE WHEN p_payment_method = 'cash' THEN 1440 ELSE 120 END;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._require_verified_member(p_user_id);
  IF p_expected_total IS NULL THEN
    RAISE EXCEPTION 'expected_total_required: confirm the current total before placing the order';
  END IF;
  IF p_payment_method IS NULL OR p_payment_method NOT IN ('eft', 'card', 'paypal', 'cash') THEN
    RAISE EXCEPTION 'payment_method_unsupported: choose EFT, card, PayPal or pay in store';
  END IF;
  IF length(btrim(COALESCE(p_contact_name, ''))) NOT BETWEEN 2 AND 160
     OR COALESCE(p_contact_phone, '') !~ '^[0-9+() -]{7,40}$' THEN
    RAISE EXCEPTION 'invalid_contact: a name and a valid phone number are required';
  END IF;

  v_cached := public._idem_begin('checkout', p_user_id, p_idempotency_key,
    jsonb_build_object('items', p_items, 'name', p_contact_name, 'phone', p_contact_phone,
                       'method', p_delivery_method, 'address', p_address_id, 'pay', p_payment_method,
                       'total', p_expected_total, 'notes', p_notes));
  IF v_cached IS NOT NULL THEN
    RETURN v_cached || jsonb_build_object('replayed', true);
  END IF;

  SELECT * INTO v_option FROM public.delivery_options WHERE code = p_delivery_method AND is_active;
  -- Pay in store (20261127004000_pay_in_store): collection orders only, and at most two unpaid ones per member.
  IF p_payment_method = 'cash' THEN
    IF NOT (FOUND AND v_option.is_pickup) THEN
      RAISE EXCEPTION 'pay_in_store_pickup_only: pay in store is only available for orders collected in store';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('pay_in_store:' || p_user_id::text)); -- pis_lock
    IF (SELECT count(*) FROM public.orders o
        WHERE o.user_id = p_user_id AND o.payment_method = 'cash' AND o.status = 'awaiting_payment') >= 2 THEN
      RAISE EXCEPTION 'pay_in_store_limit: you already have two orders waiting to be paid in store';
    END IF;
  END IF;
  IF FOUND AND v_option.is_pickup THEN
    -- Collected in store: the shop is the "address"; no saved address is needed or used.
    v_snapshot := jsonb_build_object('label', 'In-store pickup', 'pickup', true,
      'recipient_name', btrim(p_contact_name), 'phone', btrim(p_contact_phone),
      'line1', v_option.pickup_address, 'city', 'Pretoria', 'country', 'ZA');
  ELSE
    SELECT * INTO v_address FROM public.addresses WHERE id = p_address_id AND user_id = p_user_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'address_not_found';
    END IF;
    IF COALESCE(btrim(v_address.city), '') = '' AND COALESCE(btrim(v_address.suburb), '') = '' THEN
      RAISE EXCEPTION 'address_incomplete: add a suburb or city to this address';
    END IF;
    v_snapshot := jsonb_build_object(
      'label', v_address.label, 'recipient_name', v_address.recipient_name, 'phone', v_address.phone,
      'line1', v_address.line1, 'line2', v_address.line2, 'suburb', v_address.suburb, 'city', v_address.city,
      'province', v_address.province, 'postal_code', v_address.postal_code, 'country', v_address.country,
      'delivery_notes', v_address.delivery_notes);
  END IF;

  v_quote := public.checkout_quote_for(p_user_id, p_items, p_delivery_method, p_store);
  IF NOT (v_quote->>'orderable')::boolean THEN
    SELECT string_agg(l->>'name', ', ') INTO v_bad
    FROM jsonb_array_elements(v_quote->'lines') l WHERE l->>'status' <> 'ok';
    RAISE EXCEPTION 'checkout_unavailable: %', COALESCE(v_bad, 'no items');
  END IF;
  IF (v_quote->>'total')::numeric IS DISTINCT FROM p_expected_total THEN
    RAISE EXCEPTION 'price_changed: the current total is R%', (v_quote->>'total');
  END IF;

  v_result := public.create_online_order(
    p_user_id,
    (SELECT jsonb_agg(jsonb_build_object('product_id', l->>'product_id', 'quantity', (l->>'quantity')::numeric))
     FROM jsonb_array_elements(v_quote->'lines') l),
    btrim(p_contact_name), btrim(p_contact_phone), p_notes,
    'co-' || md5(p_idempotency_key), c_hold, p_store);

  -- Staff rate: every staff member (budtender, manager, admin) gets staff_purchase_percent() off the goods, worked out
  -- here from the order's own lines (never from the browser). The delivery fee is added after, and is not discounted.
  IF public._is_staff(p_user_id) THEN
    UPDATE public.orders
    SET staff_purchase = true,
        staff_discount_rand = round(total_rand * public.staff_purchase_percent() / 100, 2),
        total_rand = total_rand - round(total_rand * public.staff_purchase_percent() / 100, 2)
    WHERE id = (v_result->>'order_id')::uuid AND status = 'awaiting_payment'
    RETURNING staff_discount_rand INTO v_staff_disc;
  END IF;
  PERFORM public._checkout_apply_delivery((v_result->>'order_id')::uuid, p_delivery_method, v_snapshot, p_payment_method);
  SELECT * INTO v_order FROM public.orders WHERE id = (v_result->>'order_id')::uuid;

  PERFORM public._audit(p_user_id, 'checkout_order_placed', 'order', v_order.id,
    jsonb_build_object('order_number', v_order.order_number, 'total', v_order.total_rand,
                       'delivery', p_delivery_method, 'payment', p_payment_method,
                       'staff_purchase', v_order.staff_purchase, 'staff_discount', v_order.staff_discount_rand));
  v_result := jsonb_build_object(
    'order_id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status,
    'subtotal', (v_quote->>'subtotal')::numeric, 'delivery_fee', v_order.delivery_fee_rand,
    'total', v_order.total_rand, 'payment_method', v_order.payment_method, 'hold_minutes', c_hold,
    'staff_purchase', v_order.staff_purchase, 'staff_discount', v_order.staff_discount_rand);
  RETURN public._idem_finish('checkout', p_user_id, p_idempotency_key, v_result);
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_reorder(p_user_id uuid, p_source_order_id uuid, p_expected_total numeric, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_check jsonb;
  v_source public.orders;
  v_items jsonb;
  v_result jsonb;
  v_bad text;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._require_verified_member(p_user_id);
  IF p_expected_total IS NULL THEN
    RAISE EXCEPTION 'expected_total_required: confirm the current total before reordering';
  END IF;
  v_cached := public._idem_begin('reorder', p_user_id, p_idempotency_key,
    jsonb_build_object('order', p_source_order_id, 'total', p_expected_total));
  IF v_cached IS NOT NULL THEN
    RETURN v_cached || jsonb_build_object('replayed', true);
  END IF;

  v_check := public.reorder_check(p_user_id, p_source_order_id);
  IF NOT (v_check->>'orderable')::boolean THEN
    SELECT string_agg(l->>'name', ', ') INTO v_bad
    FROM jsonb_array_elements(v_check->'lines') l WHERE l->>'status' IN ('unavailable', 'insufficient_stock');
    RAISE EXCEPTION 'reorder_unavailable: %', COALESCE(v_bad, 'no items');
  END IF;
  IF (v_check->>'current_total')::numeric IS DISTINCT FROM p_expected_total THEN
    RAISE EXCEPTION 'price_changed: the current total is R%', (v_check->>'current_total');
  END IF;

  SELECT * INTO v_source FROM public.orders WHERE id = p_source_order_id AND user_id = p_user_id;
  SELECT jsonb_agg(jsonb_build_object('product_id', l->>'product_id', 'quantity', (l->>'quantity')::numeric))
  INTO v_items FROM jsonb_array_elements(v_check->'lines') l;

  v_result := public.create_online_order(
    p_user_id, v_items, v_source.contact_name, v_source.contact_phone,
    'Reorder of ' || v_source.order_number, 'ro-' || md5(p_idempotency_key), 120, v_source.store_id);
  -- Carry the delivery method, address snapshot and payment method over (fee re-priced today).
  IF v_source.delivery_method IS NOT NULL THEN
    PERFORM public._checkout_apply_delivery((v_result->>'order_id')::uuid, v_source.delivery_method,
      v_source.delivery_address, COALESCE(v_source.payment_method, 'eft'));
    v_result := v_result || jsonb_build_object('total',
      (SELECT o.total_rand FROM public.orders o WHERE o.id = (v_result->>'order_id')::uuid));
  END IF;
  v_result := v_result || jsonb_build_object('source_order_id', p_source_order_id);
  RETURN public._idem_finish('reorder', p_user_id, p_idempotency_key, v_result);
END;
$function$;

CREATE OR REPLACE FUNCTION public.reorder_check(p_user_id uuid, p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_order public.orders;
  v_lines jsonb;
  v_total numeric(10,2);
  v_orderable boolean;
  v_fee numeric(10,2) := 0;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found';
  END IF;
  -- Delivery is re-priced at today's fee; a retired option blocks the reorder.
  IF v_order.delivery_method IS NOT NULL THEN
    SELECT d.fee_rand INTO v_fee FROM public.delivery_options d
    WHERE d.code = v_order.delivery_method AND d.is_active;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'delivery_unavailable: the delivery option on that order is no longer offered';
    END IF;
  END IF;

  WITH grouped AS (
    SELECT oi.product_id, SUM(oi.quantity) AS quantity,
           (array_agg(oi.product_name ORDER BY oi.id))[1] AS product_name,
           (array_agg(oi.unit_price_rand ORDER BY oi.id))[1] AS previous_price
    FROM public.order_items oi WHERE oi.order_id = p_order_id
    GROUP BY oi.product_id
  ), checked AS (
    SELECT g.product_id, g.quantity, COALESCE(p.name, g.product_name) AS name, g.previous_price,
           p.price_rand AS current_price,
           CASE WHEN p.id IS NULL OR NOT p.is_active THEN 0 ELSE public._product_available(p.id, v_order.store_id) END AS available,
           (p.id IS NOT NULL AND p.is_active) AS is_active
    FROM grouped g LEFT JOIN public.products p ON p.id = g.product_id
  )
  SELECT
    jsonb_agg(jsonb_build_object(
      'product_id', c.product_id, 'name', c.name, 'quantity', c.quantity,
      'previous_price', c.previous_price, 'current_price', c.current_price,
      'available', c.available,
      'status', CASE WHEN NOT c.is_active THEN 'unavailable'
                     WHEN c.available < c.quantity THEN 'insufficient_stock'
                     WHEN c.current_price <> c.previous_price THEN 'price_changed'
                     ELSE 'ok' END) ORDER BY c.name),
    bool_and(c.is_active AND c.available >= c.quantity),
    SUM(round(c.current_price * c.quantity, 2)) FILTER (WHERE c.is_active)
  INTO v_lines, v_orderable, v_total
  FROM checked c;

  RETURN jsonb_build_object(
    'order_id', v_order.id, 'order_number', v_order.order_number,
    'lines', COALESCE(v_lines, '[]'::jsonb),
    'orderable', COALESCE(v_orderable, false),
    'delivery_fee', v_fee,
    'current_total', CASE WHEN COALESCE(v_orderable, false) THEN v_total + v_fee ELSE NULL END);
END;
$function$;

DO $g$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace
             AND p.proname IN ('checkout_quote_for', 'checkout_place_order', 'create_reorder', 'reorder_check')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END
$g$;
