-- Rollback for 20261227002000_billing_shopify_licences: back to $28.75 every 30 days with its pay link. The audit row stays.
DELETE FROM public.billing_payments WHERE provider = 'manual' AND provider_payment_id = 'manual-shopify-licences-2026-11-30';
UPDATE public.billing_accounts
   SET amount_text = '$28.75 incl. 15% sales tax ($25.00 excl.), approx. R470.00',
       schedule_text = 'Oct 30, Nov 29, Dec 29, Jan 28, Feb 27, Mar 29',
       payment_kind = 'link', recur_kind = 'every_days', recur_n = 30, anchor_date = DATE '2026-10-30', updated_at = now()
 WHERE slug = 'shopify-admin-api';
