-- 23 Dec 2026: Vercel joins /admin -> Billing. $176.00 per year, paid on 18 December 2026, so the next bill is
-- 18 December 2027 (yearly rule, same as the domain). Data only: one account row, its first payment and an audit row.
-- The payment row uses a fixed provider_payment_id, so running this again never records it twice.
-- Nothing is deleted and no existing account changes.

INSERT INTO public.billing_accounts
  (slug, position, name, provider, beneficiary, amount_text, schedule_text, status, payment_kind, payment_url, payment_note,
   recur_kind, recur_n, anchor_date)
VALUES
  ('vercel-hosting', 9, 'Website infrastructure hosting provider', 'Vercel', 'Vercel', '$176.00 per year',
   'Billed once a year. Renews on 18 December 2027.', 'active', 'none', NULL, '', 'yearly', NULL, DATE '2027-12-18')
ON CONFLICT (slug) DO NOTHING;

WITH paid AS (
  INSERT INTO public.billing_payments
    (account_id, provider, provider_payment_id, status, amount_cents, currency, item_name, created_at)
  SELECT id, 'manual', 'manual-vercel-2026-12-18', 'COMPLETE', 17600, 'USD',
         'Manual payment: Vercel hosting, 12 months', TIMESTAMPTZ '2026-12-18 12:00:00+02'
    FROM public.billing_accounts WHERE slug = 'vercel-hosting'
  ON CONFLICT (provider, provider_payment_id, status) DO NOTHING
  RETURNING id, account_id
)
SELECT public._audit(NULL, 'billing_payment_recorded_manual', 'billing_account', paid.account_id,
  jsonb_build_object('slug', 'vercel-hosting', 'amount_cents', 17600, 'currency', 'USD', 'paid_on', '2026-12-18',
                     'note', 'Recorded by migration at the owner''s request', 'billing_payment_id', paid.id))
  FROM paid;
