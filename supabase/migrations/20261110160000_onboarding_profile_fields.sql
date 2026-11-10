-- Onboarding fields (2026-11-10): new users give name, age, address and
-- city before reaching the dashboard. Run in the Supabase dashboard SQL
-- editor (Lovable deploys code only — it never runs migrations).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS age integer,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS city text;
