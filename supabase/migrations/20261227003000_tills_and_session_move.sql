-- 27 Dec 2026: budtenders add tills at their own store, till names are unique per store (not across all stores),
-- and an admin can move a closed till session, with its sales and stock, to the store it was really worked at.

ALTER TABLE public.cash_drawers DROP CONSTRAINT IF EXISTS cash_drawers_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS cash_drawers_store_name_uidx ON public.cash_drawers (store_id, name);

CREATE OR REPLACE FUNCTION public.pos_upsert_drawer(p_actor uuid, p_drawer_id uuid, p_name text, p_location text, p_is_active boolean, p_store uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
  v_store uuid := p_store;
  v_mine uuid[];
  v_current uuid;
BEGIN
  -- Anyone who sells can add a till at a store they work at; renaming or switching one off stays with managers.
  PERFORM public._assert_staff(p_actor,
    (CASE WHEN p_drawer_id IS NULL THEN 'budtender' ELSE 'manager' END)::public.app_role);
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'invalid_input: give the till a name of 1 to 80 characters';
  END IF;
  IF p_drawer_id IS NULL THEN
    v_mine := public.staff_store_ids(p_actor);
    IF v_store IS NULL THEN
      IF cardinality(v_mine) = 1 THEN v_store := v_mine[1];
      ELSE RAISE EXCEPTION 'invalid_input: choose which store this till belongs to'; END IF;
    END IF;
    PERFORM public._assert_store_access(p_actor, v_store);
    INSERT INTO public.cash_drawers (name, location, is_active, store_id)
    VALUES (btrim(p_name), left(p_location, 120), COALESCE(p_is_active, true), v_store) RETURNING id INTO v_id;
    PERFORM public._audit(p_actor, 'cash_drawer_added', 'cash_drawer', v_id,
      jsonb_build_object('name', btrim(p_name), 'store_id', v_store));
  ELSE
    SELECT store_id INTO v_current FROM public.cash_drawers WHERE id = p_drawer_id;
    IF v_current IS NULL THEN RAISE EXCEPTION 'drawer_not_found'; END IF;
    PERFORM public._assert_store_access(p_actor, v_current);
    UPDATE public.cash_drawers SET name = btrim(p_name), location = left(p_location, 120),
      is_active = COALESCE(p_is_active, is_active)
    WHERE id = p_drawer_id RETURNING id INTO v_id;
  END IF;
  RETURN jsonb_build_object('drawer_id', v_id);
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'drawer_name_taken: this store already has a till called %', btrim(p_name);
END;
$function$;

CREATE OR REPLACE FUNCTION public._pos_sale_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  -- A sale's store follows its till session; only pos_move_session may change it.
  IF NEW.store_id IS DISTINCT FROM OLD.store_id
     AND current_setting('cannaplug.moving_session', true) IS DISTINCT FROM OLD.session_id::text THEN
    RAISE EXCEPTION 'pos_sales store is immutable';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.receipt_number IS DISTINCT FROM OLD.receipt_number
     OR NEW.session_id IS DISTINCT FROM OLD.session_id
     OR NEW.cashier_id IS DISTINCT FROM OLD.cashier_id
     OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
     OR NEW.total IS DISTINCT FROM OLD.total
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'pos_sales financial columns are immutable';
  END IF;
  IF NOT (
    (OLD.status = 'completed' AND NEW.status IN ('voided', 'partially_refunded', 'refunded'))
    OR (OLD.status = 'partially_refunded' AND NEW.status IN ('partially_refunded', 'refunded'))
    OR OLD.status = NEW.status
  ) THEN
    RAISE EXCEPTION 'invalid pos_sales status transition % -> %', OLD.status, NEW.status;
  END IF;
  -- Void metadata (who / when / why) is audit evidence: written exactly once, on the
  -- completed -> voided transition, and never altered afterwards (nor set on a non-voided sale).
  IF NOT (OLD.status = 'completed' AND NEW.status = 'voided')
     AND (NEW.voided_at IS DISTINCT FROM OLD.voided_at
          OR NEW.voided_by IS DISTINCT FROM OLD.voided_by
          OR NEW.void_reason IS DISTINCT FROM OLD.void_reason) THEN
    RAISE EXCEPTION 'pos_sales void metadata is immutable';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public._pos_session_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR (NEW.drawer_id IS DISTINCT FROM OLD.drawer_id
         AND current_setting('cannaplug.moving_session', true) IS DISTINCT FROM OLD.id::text)
     OR NEW.opened_by IS DISTINCT FROM OLD.opened_by
     OR NEW.opened_at IS DISTINCT FROM OLD.opened_at
     OR NEW.opening_float IS DISTINCT FROM OLD.opening_float THEN
    RAISE EXCEPTION 'pos_sessions identity/opening columns are immutable';
  END IF;
  IF OLD.status = 'closed' AND (
       NEW.status <> 'closed'
       OR NEW.closed_by IS DISTINCT FROM OLD.closed_by
       OR NEW.closed_at IS DISTINCT FROM OLD.closed_at
       OR NEW.expected_cash IS DISTINCT FROM OLD.expected_cash
       OR NEW.actual_cash IS DISTINCT FROM OLD.actual_cash
       OR NEW.variance IS DISTINCT FROM OLD.variance
       OR NEW.tender_totals IS DISTINCT FROM OLD.tender_totals
       OR NEW.sales_count IS DISTINCT FROM OLD.sales_count
       OR NEW.close_note IS DISTINCT FROM OLD.close_note
       OR NEW.cash_sales IS DISTINCT FROM OLD.cash_sales
       OR NEW.cash_refunds IS DISTINCT FROM OLD.cash_refunds
       OR NEW.expenses_total IS DISTINCT FROM OLD.expenses_total
       OR NEW.discounts_total IS DISTINCT FROM OLD.discounts_total
       OR NEW.cash_deposited IS DISTINCT FROM OLD.cash_deposited
       OR NEW.float_carried IS DISTINCT FROM OLD.float_carried) THEN
    RAISE EXCEPTION 'a closed pos_session count is immutable';
  END IF;
  IF OLD.approval_status IN ('approved', 'rejected') AND NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    RAISE EXCEPTION 'session approval decision is final';
  END IF;
  RETURN NEW;
END;
$function$;

-- A refund that puts stock back returns it to the store the sale belongs to (matters only for a moved sale).
DO $refund$
DECLARE
  v_def text := pg_get_functiondef('public.pos_refund_sale(uuid,uuid,uuid,jsonb,jsonb,text,boolean,text)'::regprocedure);
  c_old constant text := $old$l.reference_id = v_line.sale_item_id AND l.movement_type = 'pos_sale'$old$;
BEGIN
  IF position('/* store_batches */' IN v_def) > 0 THEN RETURN; END IF;
  IF position(c_old IN v_def) = 0 THEN RAISE EXCEPTION 'tills_and_session_move: refund restock point not found'; END IF;
  EXECUTE replace(v_def, c_old, c_old || ' /* store_batches */ AND EXISTS (SELECT 1 FROM public.inventory_batches sb WHERE sb.id = l.batch_id AND sb.store_id = v_sale.store_id)');
END
$refund$;

/*
 * Moves one closed till session to a till at another store: the session, its sales, and the stock those sales used.
 *  - Nothing about the money changes: amounts, tenders, receipt numbers, the cash count and its variance stay as they were.
 *  - The first store gets back exactly what each sale took; the other store gives it up instead.
 *  - If the other store never counted enough of a product in, the missing quantity is first added there with a reason,
 *    because it was physically on that shelf when it was sold. So stock never goes negative and nothing is lost.
 *  - Moving a session back reverses it, batch for batch.
 */
CREATE OR REPLACE FUNCTION public.pos_move_session(p_actor uuid, p_session_id uuid, p_drawer_id uuid, p_reason text, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cached jsonb;
  v_session public.pos_sessions;
  v_from uuid;
  v_to uuid;
  v_active boolean;
  v_move uuid := gen_random_uuid();
  v_why text;
  v_item record;
  v_b record;
  v_left numeric;
  v_take numeric;
  v_batch uuid;
  v_code text;
  v_sales integer;
  v_total numeric(10,2);
  v_moved numeric := 0;
  v_added numeric := 0;
  v_short jsonb := '{}'::jsonb;
  v_meta jsonb;
BEGIN
  PERFORM public._require_read_committed();
  PERFORM public._assert_staff(p_actor, 'admin');
  v_cached := public._idem_begin('pos_move_session', p_actor, p_idempotency_key,
    jsonb_build_object('s', p_session_id, 'd', p_drawer_id, 'r', p_reason));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'reason_required: a reason of 3-300 characters is mandatory';
  END IF;

  SELECT * INTO v_session FROM public.pos_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found'; END IF;
  IF v_session.status <> 'closed' THEN
    RAISE EXCEPTION 'session_open: cash up this till before moving it to another store';
  END IF;
  SELECT d.store_id INTO v_from FROM public.cash_drawers d WHERE d.id = v_session.drawer_id;
  SELECT d.store_id, d.is_active INTO v_to, v_active FROM public.cash_drawers d WHERE d.id = p_drawer_id FOR SHARE;
  IF v_to IS NULL OR NOT v_active THEN RAISE EXCEPTION 'drawer_unavailable'; END IF;
  IF v_to = v_from THEN RAISE EXCEPTION 'invalid_input: this session is already at that store'; END IF;
  PERFORM public._assert_store_access(p_actor, v_from);
  PERFORM public._assert_store_access(p_actor, v_to);

  PERFORM 1 FROM public.pos_sales s WHERE s.session_id = p_session_id ORDER BY s.id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.pos_refunds r WHERE r.session_id = p_session_id)
     OR EXISTS (SELECT 1 FROM public.pos_refunds r JOIN public.pos_sales s ON s.id = r.sale_id WHERE s.session_id = p_session_id) THEN
    RAISE EXCEPTION 'has_refunds: a session with refunds cannot be moved';
  END IF;

  -- Every batch of every product sold, both stores, in the usual lock order.
  PERFORM public._lock_batches((
    SELECT array_agg(b.id) FROM public.inventory_batches b
    WHERE b.store_id IN (v_from, v_to) AND b.product_id IN (
      SELECT i.product_id FROM public.pos_sale_items i JOIN public.pos_sales s ON s.id = i.sale_id
      WHERE s.session_id = p_session_id)));

  PERFORM set_config('cannaplug.moving_session', p_session_id::text, true);
  UPDATE public.pos_sessions SET drawer_id = p_drawer_id WHERE id = p_session_id;
  UPDATE public.pos_sales SET store_id = v_to WHERE session_id = p_session_id;
  GET DIAGNOSTICS v_sales = ROW_COUNT;
  PERFORM set_config('cannaplug.moving_session', '', true);
  SELECT COALESCE(sum(total), 0) INTO v_total FROM public.pos_sales WHERE session_id = p_session_id AND status <> 'voided';

  v_why := 'Sale moved to its own store';
  -- A voided sale already gave its stock back, so only completed sales move stock.
  FOR v_item IN
    SELECT i.id, i.product_id, i.product_name, s.receipt_number, s.created_at,
           sum(-l.quantity_delta) AS qty
    FROM public.pos_sales s
    JOIN public.pos_sale_items i ON i.sale_id = s.id
    JOIN public.inventory_ledger l ON l.reference_type = 'pos_sale_item' AND l.reference_id = i.id AND l.movement_type = 'pos_sale'
    JOIN public.inventory_batches b ON b.id = l.batch_id AND b.store_id = v_from
    WHERE s.session_id = p_session_id AND s.status = 'completed'
    GROUP BY i.id, i.product_id, i.product_name, s.receipt_number, s.created_at
    ORDER BY s.created_at, i.id
  LOOP
    v_moved := v_moved + v_item.qty;
    -- 1. give back to the first store exactly what was taken
    INSERT INTO public.inventory_ledger
      (batch_id, product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id, movement_type)
    SELECT l.batch_id, l.product_id, -l.quantity_delta, v_why || ' ' || v_item.receipt_number, NULL, NULL, p_actor, 'adjustment'
    FROM public.inventory_ledger l JOIN public.inventory_batches b ON b.id = l.batch_id AND b.store_id = v_from
    WHERE l.reference_type = 'pos_sale_item' AND l.reference_id = v_item.id AND l.movement_type = 'pos_sale'
    ORDER BY l.batch_id;

    -- 2a. moved back to where it was first recorded: take from the very same batches again
    IF EXISTS (SELECT 1 FROM public.inventory_ledger l JOIN public.inventory_batches b ON b.id = l.batch_id AND b.store_id = v_to
               WHERE l.reference_type = 'pos_sale_item' AND l.reference_id = v_item.id AND l.movement_type = 'pos_sale') THEN
      INSERT INTO public.inventory_ledger
        (batch_id, product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id, movement_type)
      SELECT l.batch_id, l.product_id, l.quantity_delta, v_why || ' ' || v_item.receipt_number, NULL, NULL, p_actor, 'adjustment'
      FROM public.inventory_ledger l JOIN public.inventory_batches b ON b.id = l.batch_id AND b.store_id = v_to
      WHERE l.reference_type = 'pos_sale_item' AND l.reference_id = v_item.id AND l.movement_type = 'pos_sale'
      ORDER BY l.batch_id;
      CONTINUE;
    END IF;

    -- 2b. first top up what the other store never counted in (stock held for online orders, or expired when this was
    -- sold, is not touched)
    SELECT GREATEST(v_item.qty - COALESCE(sum(GREATEST(b.qty_on_hand - b.qty_held, 0)), 0), 0) INTO v_left
    FROM public.inventory_batches b WHERE b.product_id = v_item.product_id AND b.store_id = v_to
      AND (b.expires_at IS NULL OR b.expires_at > v_item.created_at);
    IF v_left > 0 THEN
      SELECT b.id INTO v_batch FROM public.inventory_batches b
      WHERE b.product_id = v_item.product_id AND b.store_id = v_to
        AND (b.expires_at IS NULL OR b.expires_at > v_item.created_at)
      ORDER BY b.received_at DESC, b.id DESC LIMIT 1;
      IF v_batch IS NULL THEN
        SELECT 'MOVED-' || s.code INTO v_code FROM public.stores s WHERE s.id = v_to;
        INSERT INTO public.inventory_batches (product_id, batch_code, notes, created_by, store_id)
        VALUES (v_item.product_id, v_code, 'Sold here before this store counted it in', p_actor, v_to)
        RETURNING id INTO v_batch;
      END IF;
      INSERT INTO public.inventory_ledger (batch_id, product_id, quantity_delta, reason, actor_user_id, movement_type)
      VALUES (v_batch, v_item.product_id, v_left, 'Sold before it was counted in ' || v_item.receipt_number, p_actor, 'adjustment');
      v_added := v_added + v_left;
      v_short := v_short || jsonb_build_object(v_item.product_name, COALESCE((v_short ->> v_item.product_name)::numeric, 0) + v_left);
    END IF;

    -- 2c. then the sale takes its stock here, oldest first
    v_left := v_item.qty;
    FOR v_b IN SELECT b.id, b.qty_on_hand - b.qty_held AS free FROM public.inventory_batches b
      WHERE b.product_id = v_item.product_id AND b.store_id = v_to AND b.qty_on_hand > b.qty_held
        AND (b.expires_at IS NULL OR b.expires_at > v_item.created_at)
      ORDER BY b.expires_at NULLS LAST, b.received_at, b.id
    LOOP
      EXIT WHEN v_left = 0;
      v_take := LEAST(v_left, v_b.free);
      INSERT INTO public.inventory_ledger
        (batch_id, product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id, movement_type)
      VALUES (v_b.id, v_item.product_id, -v_take, 'POS sale ' || v_item.receipt_number, 'pos_sale_item', v_item.id, p_actor, 'pos_sale');
      v_left := v_left - v_take;
    END LOOP;
    IF v_left <> 0 THEN RAISE EXCEPTION 'insufficient_stock: %', v_item.product_name; END IF;
  END LOOP;

  v_meta := jsonb_build_object('move_id', v_move, 'from_store', v_from, 'to_store', v_to, 'from_drawer', v_session.drawer_id,
    'to_drawer', p_drawer_id, 'sales', v_sales, 'total', v_total, 'units', v_moved, 'units_not_counted_in', v_added,
    'not_counted_in', v_short, 'reason', btrim(p_reason));
  -- One entry in each store's own log.
  PERFORM public._audit(p_actor, 'pos_session_moved', 'pos_session', p_session_id, v_meta || jsonb_build_object('store_id', v_from));
  PERFORM public._audit(p_actor, 'pos_session_moved', 'pos_session', p_session_id, v_meta || jsonb_build_object('store_id', v_to));
  RETURN public._idem_finish('pos_move_session', p_actor, p_idempotency_key,
    jsonb_build_object('session_id', p_session_id, 'store_id', v_to, 'sales', v_sales, 'total', v_total, 'units', v_moved,
      'units_not_counted_in', v_added, 'not_counted_in', v_short));
END;
$function$;

REVOKE ALL ON FUNCTION public.pos_move_session(uuid, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pos_move_session(uuid, uuid, uuid, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.pos_upsert_drawer(uuid, uuid, text, text, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pos_upsert_drawer(uuid, uuid, text, text, boolean, uuid) TO service_role;
