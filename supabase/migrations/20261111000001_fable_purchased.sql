-- Purchased Fable credit balance.
--
-- Buying Fable credit adds to the user's Fable allowance on top of the $2
-- monthly base (see src/lib/fable-limit.server.ts). The balance is
-- persistent: it never expires and never resets at the month boundary.
-- Each month the effective allowance is $2 base + remaining purchased
-- balance; Fable spend above the $2 base draws the balance down, spend
-- within the base does not touch it.
--
-- RUN THIS MIGRATION IN THE SUPABASE DASHBOARD BEFORE PUBLISH (with
-- 20261111000000_fable_spend.sql if that has not run yet): Lovable Publish
-- deploys code only. Until it runs, Fable purchases fail open at
-- fulfilment (the grant is refused and logged) and the allowance stays
-- at the $2 base — nobody is charged for credit they did not receive.
ALTER TABLE public.credits ADD COLUMN IF NOT EXISTS fable_purchased_usd_microcents BIGINT NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.credits.fable_purchased_usd_microcents IS 'Remaining purchased Fable credit in micro-dollars. Never expires; drawn down only by Fable spend above the $2 monthly base.';
