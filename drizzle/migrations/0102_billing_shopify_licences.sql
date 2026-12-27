-- 27 Dec 2026 (owner): Shopify is now 2 licences at R2,400 each, billed once a year. Paid on 30 November 2026, renews on
-- 30 November 2027. This replaces the $28.75 every 30 days, so the old pay link (which charges that amount) is no longer offered.
-- The two earlier dollar payments stay in the history. The payment row has a fixed id, so running this again never doubles it.

UPDATE public.billing_accounts
   SET amount_text = 'R4,800.00 per year (2 licences at R2,400.00 each)',
       schedule_text = 'Billed once a year. Renews on 30 November 2027.',
       payment_kind = 'none', recur_kind = 'yearly', recur_n = NULL, anchor_date = DATE '2027-11-30', updated_at = now()
 WHERE slug = 'shopify-admin-api'
   AND NOT EXISTS (SELECT 1 FROM public.billing_payments p WHERE p.provider_payment_id = 'manual-shopify-licences-2026-11-30');

WITH paid AS (
  INSERT INTO public.billing_payments
    (account_id, provider, provider_payment_id, status, amount_cents, currency, item_name, created_at)
  SELECT id, 'manual', 'manual-shopify-licences-2026-11-30', 'COMPLETE', 480000, 'ZAR',
         'Manual payment: 2 Shopify licences, 12 months', TIMESTAMPTZ '2026-11-30 12:00:00+02'
    FROM public.billing_accounts WHERE slug = 'shopify-admin-api'
  ON CONFLICT (provider, provider_payment_id, status) DO NOTHING
  RETURNING id, account_id
)
SELECT public._audit(NULL, 'billing_payment_recorded_manual', 'billing_account', paid.account_id,
  jsonb_build_object('slug', 'shopify-admin-api', 'amount_cents', 480000, 'currency', 'ZAR', 'paid_on', '2026-11-30',
                     'note', 'Recorded by migration at the owner''s request', 'billing_payment_id', paid.id))
  FROM paid;
