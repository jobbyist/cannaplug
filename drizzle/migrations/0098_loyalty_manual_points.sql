-- 18 Dec 2026: managers and admins add loyalty points to a member by hand (Loyalty tab, "Add points").
--   * loyalty_manual_grants: one row per manual addition (who, how many, why). RLS on, no browser grants.
--   * loyalty_transactions.source_type gains 'manual' (an 'earn' row whose source_id is the grant). Like a referral, a
--     manual addition counts toward lifetime points (and so the tier), because it is points the member has been given.
--   * loyalty_add_points: manager or admin only, 1 to 500 points at a time, a reason of 3 to 200 characters, never to
--     the staff member's own account; idempotency key and an audit row ('loyalty_points_added'). Adding only: there is
--     no manual deduction (points are spent through rewards at the till).
--   * loyalty_manual_grants_recent: the last 10 manual additions for a member, for the Loyalty tab.
-- This file replaces two CHECK constraints (DROP CONSTRAINT + ADD), so the connector may ask for confirmation.
-- Nothing is deleted.

CREATE TABLE IF NOT EXISTS public.loyalty_manual_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  points integer NOT NULL CHECK (points BETWEEN 1 AND 500),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 200),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS loyalty_manual_grants_user_idx ON public.loyalty_manual_grants (user_id, created_at DESC);
ALTER TABLE public.loyalty_manual_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.loyalty_manual_grants FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.loyalty_manual_grants TO service_role;

ALTER TABLE public.loyalty_transactions DROP CONSTRAINT IF EXISTS loyalty_transactions_source_type_check;
ALTER TABLE public.loyalty_transactions ADD CONSTRAINT loyalty_transactions_source_type_check CHECK (source_type IN (
  'order', 'order_cancel', 'order_redeem', 'order_redeem_release',
  'pos_sale', 'pos_sale_void', 'pos_refund',
  'pos_reward', 'pos_reward_void', 'referral', 'points_conversion', 'manual'));

ALTER TABLE public.loyalty_transactions DROP CONSTRAINT IF EXISTS loyalty_transactions_source_link_chk;
ALTER TABLE public.loyalty_transactions ADD CONSTRAINT loyalty_transactions_source_link_chk CHECK (
  (source_type LIKE 'order%' AND order_id = source_id)
  OR (source_type LIKE 'pos\_%' AND pos_sale_id IS NOT NULL)
  OR source_type IN ('referral', 'points_conversion', 'manual'));

-- Same as 20261029006000, with 'manual' counting toward lifetime points.
CREATE OR REPLACE FUNCTION public._loyalty_apply_txn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_account public.loyalty_accounts;
  v_balance integer;
  v_lifetime integer;
  v_tier uuid;
BEGIN
  PERFORM set_config('cannaplug.loyalty_write', 'on', true);
  INSERT INTO public.loyalty_accounts (user_id) VALUES (NEW.user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO v_account FROM public.loyalty_accounts WHERE user_id = NEW.user_id FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.loyalty_transactions t
             WHERE t.source_type = NEW.source_type AND t.source_id = NEW.source_id) THEN
    PERFORM set_config('cannaplug.loyalty_write', 'off', true);
    RETURN NULL;
  END IF;

  IF NEW.txn_type = 'redeem' AND v_account.points_balance + NEW.points < 0 THEN
    RAISE EXCEPTION 'insufficient_points: balance is % points', v_account.points_balance;
  END IF;

  v_balance := v_account.points_balance + NEW.points;
  -- Lifetime points (which decide the tier) follow earning and its reversals, never spending.
  v_lifetime := GREATEST(v_account.lifetime_points
    + CASE WHEN NEW.source_type IN ('order', 'order_cancel', 'pos_sale', 'pos_sale_void', 'pos_refund', 'referral',
                                    'manual')
           THEN NEW.points ELSE 0 END, 0);
  SELECT t.id INTO v_tier FROM public.loyalty_tiers t
  WHERE t.is_active AND t.min_lifetime_points <= v_lifetime
  ORDER BY t.min_lifetime_points DESC LIMIT 1;

  UPDATE public.loyalty_accounts
  SET points_balance = v_balance, lifetime_points = v_lifetime, tier_id = v_tier, updated_at = now()
  WHERE user_id = NEW.user_id;
  PERFORM set_config('cannaplug.loyalty_write', 'off', true);

  NEW.balance_after := v_balance;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_add_points(
  p_actor uuid, p_customer uuid, p_points integer, p_reason text, p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_cached jsonb;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_grant uuid;
  v_balance integer;
  v_response jsonb;
BEGIN
  PERFORM public._assert_staff(p_actor, 'manager');
  v_cached := public._idem_begin('loyalty_add_points', p_actor, p_idempotency_key,
    jsonb_build_object('c', p_customer, 'p', p_points, 'r', v_reason));
  IF v_cached IS NOT NULL THEN RETURN v_cached || jsonb_build_object('replayed', true); END IF;

  IF p_points IS NULL OR p_points < 1 OR p_points > 500 THEN
    RAISE EXCEPTION 'invalid_input: add between 1 and 500 points at a time';
  END IF;
  IF length(v_reason) < 3 OR length(v_reason) > 200 THEN
    RAISE EXCEPTION 'invalid_input: give a reason (3 to 200 characters)';
  END IF;
  IF p_customer IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_customer) THEN
    RAISE EXCEPTION 'member_not_found';
  END IF;
  IF p_customer = p_actor THEN
    RAISE EXCEPTION 'forbidden: you cannot add points to your own account' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.loyalty_manual_grants (user_id, points, reason, granted_by)
  VALUES (p_customer, p_points, v_reason, p_actor)
  RETURNING id INTO v_grant;
  INSERT INTO public.loyalty_transactions (user_id, txn_type, source_type, source_id, points, balance_after)
  VALUES (p_customer, 'earn', 'manual', v_grant, p_points, 0);
  SELECT points_balance INTO v_balance FROM public.loyalty_accounts WHERE user_id = p_customer;

  PERFORM public._audit(p_actor, 'loyalty_points_added', 'user', p_customer,
    jsonb_build_object('points', p_points, 'reason', v_reason, 'grant_id', v_grant, 'balance_after', v_balance));
  v_response := jsonb_build_object('grant_id', v_grant, 'points', p_points, 'balance', v_balance);
  RETURN public._idem_finish('loyalty_add_points', p_actor, p_idempotency_key, v_response);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.loyalty_manual_grants_recent(p_actor uuid, p_customer uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  PERFORM public._assert_staff(p_actor, 'manager');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
             'points', g.points, 'reason', g.reason, 'at', g.created_at,
             'by', COALESCE(NULLIF(btrim(p.full_name), ''), 'Staff')) ORDER BY g.created_at DESC)
    FROM (SELECT * FROM public.loyalty_manual_grants WHERE user_id = p_customer
          ORDER BY created_at DESC LIMIT 10) g
    LEFT JOIN public.profiles p ON p.id = g.granted_by
  ), '[]'::jsonb);
END;
$fn$;

REVOKE ALL ON FUNCTION public.loyalty_add_points(uuid, uuid, integer, text, text),
                       public.loyalty_manual_grants_recent(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_add_points(uuid, uuid, integer, text, text),
                          public.loyalty_manual_grants_recent(uuid, uuid)
  TO service_role;
