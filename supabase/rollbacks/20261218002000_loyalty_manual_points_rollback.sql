-- Rollback of 20261218002000_loyalty_manual_points: removes the "Add points" tool (loyalty_add_points and
-- loyalty_manual_grants_recent) and puts _loyalty_apply_txn back as 20261029006000 left it. Points already added by hand
-- stay with the members: their ledger rows, the loyalty_manual_grants records and the widened CHECK constraints are
-- kept, because removing them would take points away from members.
DROP FUNCTION IF EXISTS public.loyalty_add_points(uuid, uuid, integer, text, text);
DROP FUNCTION IF EXISTS public.loyalty_manual_grants_recent(uuid, uuid);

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
    + CASE WHEN NEW.source_type IN ('order', 'order_cancel', 'pos_sale', 'pos_sale_void', 'pos_refund', 'referral')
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
