-- Rollback for 20261227000500_cart_reminder_no_bonus: the second basket reminder earns double points again.
CREATE OR REPLACE FUNCTION public._cart_bonus_applies(p_order_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o JOIN public.member_carts c ON c.user_id = o.user_id
    WHERE o.id = p_order_id AND c.reminder_2_at IS NOT NULL
      AND o.created_at >= c.reminder_2_at AND o.created_at < c.reminder_2_at + interval '48 hours');
$$;
REVOKE ALL ON FUNCTION public._cart_bonus_applies(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._cart_bonus_applies(uuid) TO service_role;
