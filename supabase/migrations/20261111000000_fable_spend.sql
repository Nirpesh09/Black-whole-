-- Fable (Ultra) monthly spend tracking.
--
-- Each Ultra user (Premium plan, plus the owner) gets $2 of Fable use per
-- calendar month (see src/lib/fable-limit.server.ts). Spend is tracked on
-- the credits row, following the ultra_balance / ultra_period pattern:
-- fable_period holds the YYYY-MM the spend belongs to, and a new month
-- starts from zero. The dollar figure is an estimate from Coarena token
-- usage, not Coarena's own billing.
--
-- RUN THIS MIGRATION IN THE SUPABASE DASHBOARD BEFORE PUBLISH: Lovable
-- Publish deploys code only. Until it runs, the Fable limit code fails
-- open (the picker still works, the $2 cap is not enforced).
ALTER TABLE public.credits ADD COLUMN IF NOT EXISTS fable_usd_microcents BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.credits ADD COLUMN IF NOT EXISTS fable_period TEXT;
COMMENT ON COLUMN public.credits.fable_usd_microcents IS 'Estimated Coarena/Fable spend in micro-dollars for fable_period (YYYY-MM).';
COMMENT ON COLUMN public.credits.fable_period IS 'Calendar month (YYYY-MM) the Fable spend belongs to.';
