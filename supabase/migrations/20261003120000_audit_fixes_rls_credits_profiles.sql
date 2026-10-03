-- ============================================================
-- SECURITY FIXES: applied via Supabase SQL editor (Oct 3, 2026)
-- Closes the findings from the Sep 27 security audit that live in
-- the DATABASE (the app-side fixes shipped in the same repo push).
--
-- This file is the canonical record. It is fully idempotent — safe
-- to re-run. Sections:
--   1. profiles: drop the unrestricted anon-read policy (RLS leak)
--   2. user_badges: gate public reads on profile.is_public
--   3. projects: hide the prompt column from the anon API role
--   4. credits: dedupe + reconcile balances against the ledger
--   5. auth.users trigger: guarantee a profiles row at signup
-- ============================================================

-- ── 1. profiles ──────────────────────────────────────────────
-- Root cause: the base schema created "Profiles are publicly
-- readable" (FOR SELECT USING (true)). The Aug-13 hardening tried
-- to drop a DIFFERENTLY-NAMED policy, so the unrestricted one was
-- never removed. Postgres policies are additive: USING (true)
-- wins for everyone. (Audit finding #1.)

DROP POLICY IF EXISTS "Profiles are publicly readable" ON public.profiles;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

DROP POLICY IF EXISTS "Users manage own profile" ON public.profiles;
CREATE POLICY "Users manage own profile"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ── 2. user_badges ───────────────────────────────────────────
-- Badges were readable by anyone regardless of the profile owner's
-- privacy setting. Gate on is_public like profiles. (Audit finding #1.)

DROP POLICY IF EXISTS "Earned badges are publicly viewable" ON public.user_badges;
CREATE POLICY "Earned badges are publicly viewable"
  ON public.user_badges
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_badges.user_id AND p.is_public = true
    )
  );

-- ── 3. projects: column-level grants ─────────────────────────
-- "Published projects are public" must stay (the /p/<slug> renderer
-- and the showcase read published rows via the anon key), but the
-- full AI build prompt is not public API data. Remove it from the
-- anon grant set; the showcase server fn now fetches prompts via
-- the service role instead. (Audit finding #1, projects half.)

-- Note: projects has no `description` column; verified set below.
REVOKE SELECT ON public.projects FROM anon;
GRANT SELECT (id, user_id, name, slug, status, published, published_html, created_at, updated_at)
  ON public.projects TO anon;

-- ── 4. credits: dedupe + reconcile ────────────────────────────
-- The pre-fix check-then-insert race could leave duplicate rows
-- for one user and inflated ledger entries (audit finding #4).
-- Unique index first (also enforces idempotency for the app-side
-- ON CONFLICT DO NOTHING welcome grant).

CREATE UNIQUE INDEX IF NOT EXISTS credits_user_id_key
  ON public.credits (user_id);

-- Keep the newest row per user, discard duplicates. (credits has no id
-- column; created_at is the tiebreaker.)
DELETE FROM public.credits a
USING public.credits b
WHERE a.user_id = b.user_id
  AND (a.updated_at, a.created_at) < (b.updated_at, b.created_at);

-- Bring balances up to what the ledger actually granted (only ever
-- inflates, never reduces; webhook-managed ultra_balance untouched).
UPDATE public.credits c
SET balance = sub.earned::numeric
FROM (
  SELECT user_id, SUM(delta)::numeric AS earned
  FROM public.credit_ledger
  GROUP BY user_id
) sub
WHERE c.user_id = sub.user_id
  AND sub.earned > c.balance;

-- ── 5. guarantee a profiles row at signup ────────────────────
-- Auth accounts without a profiles row broke get-me and the billing
-- page (audit findings #3, #6). The app-side ensureUserSetup creates
-- the row lazily, but a DB trigger makes it impossible to miss.

CREATE OR REPLACE FUNCTION public.ensure_profile_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, plan)
  VALUES (NEW.id, split_part(coalesce(NEW.email, NEW.id::text), '@', 1), 'free')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.ensure_profile_row();

-- Backfill: accounts that already exist without a profile row.
INSERT INTO public.profiles (id, display_name, plan)
SELECT u.id, split_part(coalesce(u.email, u.id::text), '@', 1), 'free'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;
