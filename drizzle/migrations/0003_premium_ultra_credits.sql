ALTER TABLE public.credits
  ADD COLUMN IF NOT EXISTS ultra_balance integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ultra_period text;