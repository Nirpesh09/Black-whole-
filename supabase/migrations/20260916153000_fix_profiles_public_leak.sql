-- ============================================================
-- FIX: profiles table readable by anyone (anon included)
-- Root cause: the base schema created a policy named
--   "Profiles are publicly readable"  (FOR SELECT USING (true))
-- The 2026-08-13 hardening migration tried to drop a policy with
-- a DIFFERENT name ("Public profiles are viewable by everyone"),
-- so the unrestricted policy was never removed. Postgres policies
-- are additive: with both present, USING (true) wins for everyone.
-- This migration drops the old unrestricted policy for real and
-- keeps only the restricted one (is_public = true).
-- ============================================================

-- 1. Remove the unrestricted read policy (the actual leak)
DROP POLICY IF EXISTS "Profiles are publicly readable" ON public.profiles;

-- 2. Recreate the restricted public-read policy (idempotent)
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

-- 3. Keep self-management for signed-in users
DROP POLICY IF EXISTS "Users manage own profile" ON public.profiles;
CREATE POLICY "Users manage own profile"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 4. Defense in depth: same pattern check for user_badges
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

-- 5. Remove test/seed rows from the public database
DELETE FROM public.profiles WHERE display_name LIKE 'owner_test%';
