-- Rollback for 20261223001000_billing_vercel: removes the Vercel account and the payment that migration recorded.
-- Refused once any other Vercel payment is recorded, since that history would be lost. The audit row stays.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.billing_payments p JOIN public.billing_accounts a ON a.id = p.account_id
     WHERE a.slug = 'vercel-hosting' AND p.provider_payment_id <> 'manual-vercel-2026-12-18') THEN
    RAISE EXCEPTION 'rollback_blocked: later Vercel payments are recorded; keep this migration or export them first';
  END IF;
END $$;
DELETE FROM public.billing_payments WHERE provider = 'manual' AND provider_payment_id = 'manual-vercel-2026-12-18';
DELETE FROM public.billing_accounts WHERE slug = 'vercel-hosting';
