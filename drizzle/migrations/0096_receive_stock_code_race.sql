-- receive_stock: the cross-store batch-code check now runs after the insert, so two stores using the same new code at the same moment cannot share a batch.
CREATE OR REPLACE FUNCTION public.receive_stock(p_actor uuid, p_product_id uuid, p_batch_code text, p_quantity numeric, p_expires_at timestamp with time zone, p_unit_cost numeric, p_notes text, p_idempotency_key text, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_batch_store uuid;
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
  INSERT INTO public.inventory_batches (product_id, batch_code, expires_at, unit_cost_rand, notes, created_by, store_id)
  VALUES (p_product_id, btrim(p_batch_code), p_expires_at, p_unit_cost, left(p_notes, 500), p_actor, v_store)
  ON CONFLICT (product_id, batch_code) DO NOTHING;
  SELECT id, store_id INTO v_batch_id, v_batch_store FROM public.inventory_batches
  WHERE product_id = p_product_id AND batch_code = btrim(p_batch_code);
  -- Checked after the insert (the unique index decides a race): a code that already belongs to another store is refused.
  IF v_batch_store IS DISTINCT FROM v_store THEN
    RAISE EXCEPTION 'batch_code_taken: that batch code is already used by another store, use a different code';
  END IF;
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

REVOKE ALL ON FUNCTION public.receive_stock(uuid, uuid, text, numeric, timestamp with time zone, numeric, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receive_stock(uuid, uuid, text, numeric, timestamp with time zone, numeric, text, text, uuid) TO service_role;
