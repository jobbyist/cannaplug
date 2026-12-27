-- 27 Dec 2026: the Customers tab counted online orders only, so members who buy at the till showed 0 orders and R0.
-- The count and spend now include till purchases, for the stores the viewer can see.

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
          'member_since', g.member_since, 'order_count', COALESCE(o.n, 0) + COALESCE(t.n, 0),
          'spend_rand', COALESCE(o.total, 0) + COALESCE(t.total, 0),
          'account_status', g.account_status,
          'store_id', g.signup_store_id, 'store_code', g.store_code, 'store_name', g.store_name)
          ORDER BY g.requested DESC, g.member_since DESC, g.user_id)
        FROM page g
        LEFT JOIN LATERAL (
          SELECT count(*) AS n, sum(x.total_rand) AS total FROM public.orders x
          WHERE x.user_id = g.user_id
            AND x.store_id = ANY (v_stores)
            AND x.status IN ('confirmed', 'packing', 'ready', 'out_for_delivery', 'completed')) o ON true
        -- Till purchases in the member's name, after refunds. Voided and fully refunded sales do not count.
        LEFT JOIN LATERAL (
          SELECT count(*) AS n,
                 sum(s.total - COALESCE((SELECT sum(r.amount) FROM public.pos_refunds r WHERE r.sale_id = s.id), 0)) AS total
          FROM public.pos_sales s
          WHERE s.customer_id = g.user_id
            AND s.store_id = ANY (v_stores)
            AND s.status IN ('completed', 'partially_refunded')) t ON true), '[]'::jsonb)));
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_customers_page(uuid, text, integer, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customers_page(uuid, text, integer, integer, uuid) TO service_role;
