-- Rolls back 20261227003000_tills_and_session_move. Sessions already moved stay moved (move them back first with
-- pos_move_session if needed). Two stores using one till name get the store code added, so names are unique again.
DROP FUNCTION IF EXISTS public.pos_move_session(uuid, uuid, uuid, text, text);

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
$function$;

CREATE OR REPLACE FUNCTION public._pos_sale_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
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
     OR NEW.drawer_id IS DISTINCT FROM OLD.drawer_id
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

DO $refund$
DECLARE v_def text := pg_get_functiondef('public.pos_refund_sale(uuid,uuid,uuid,jsonb,jsonb,text,boolean,text)'::regprocedure);
BEGIN
  EXECUTE replace(v_def, $new$l.reference_id = v_line.sale_item_id AND l.movement_type = 'pos_sale' /* store_batches */ AND EXISTS (SELECT 1 FROM public.inventory_batches sb WHERE sb.id = l.batch_id AND sb.store_id = v_sale.store_id)$new$,
    $old$l.reference_id = v_line.sale_item_id AND l.movement_type = 'pos_sale'$old$);
END
$refund$;

UPDATE public.cash_drawers d SET name = left(d.name, 60) || ' (' || s.code || ')'
FROM public.stores s
WHERE s.id = d.store_id AND EXISTS (
  SELECT 1 FROM public.cash_drawers o WHERE o.name = d.name AND o.id <> d.id AND (o.created_at, o.id) < (d.created_at, d.id));
DROP INDEX IF EXISTS public.cash_drawers_store_name_uidx;
ALTER TABLE public.cash_drawers DROP CONSTRAINT IF EXISTS cash_drawers_name_key;
ALTER TABLE public.cash_drawers ADD CONSTRAINT cash_drawers_name_key UNIQUE (name);
