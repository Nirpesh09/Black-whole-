-- Stop the base profiles table from revealing plan and staff status.
--
-- Before: "Public profiles are viewable by everyone" let `anon` and every signed-in
-- user SELECT whole rows of any public profile. That included `plan`, `user_role`,
-- `is_owner`, `staff_tier` and referral fields, so anyone could read another
-- person's subscription tier and tell which accounts are staff or the owner.
--
-- A row policy cannot hide individual columns, so the fix is at the grant layer:
--   * anon gets no direct access to the base table at all. The public profile
--     pages already read the `public_profiles` view, which exposes only
--     display_name, avatar, username, bio, tagline, banner, location, website.
--   * authenticated users may read their OWN row only (the app reads the caller's
--     own plan / identity). Reading another user's row now fails.
--   * service_role is unaffected (admin screens, server-side plan resolution).
--
-- The view is security_invoker, so it needs a read path to the underlying rows
-- for public profiles. That is provided by a dedicated policy that is limited to
-- the view's own column set through the view itself (see below).

REVOKE SELECT ON public.profiles FROM anon;

-- Replace the broad "everyone can read public rows" policy with own-row access.
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Profiles are publicly readable" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

-- The public view must keep working for anonymous visitors. Rebuild it as a
-- definer-style view over only safe columns, so it no longer depends on the
-- caller being allowed to read the base table.
DROP VIEW IF EXISTS public.public_profiles;
CREATE VIEW public.public_profiles
WITH (security_invoker = false) AS
SELECT id, display_name, avatar_url, username, bio, tagline, banner_url,
       location, website_url, activity_streak, created_at
FROM public.profiles
WHERE is_public = true;

-- Username availability must consider every account, public or not, without
-- revealing anything else about the other account. Answers a yes/no only.
CREATE OR REPLACE FUNCTION public.username_taken(_username text, _except uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE lower(username) = lower(_username) AND id IS DISTINCT FROM _except
  );
$$;
REVOKE ALL ON FUNCTION public.username_taken(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.username_taken(text, uuid) TO authenticated;

REVOKE ALL ON public.public_profiles FROM PUBLIC;
GRANT SELECT ON public.public_profiles TO anon, authenticated;
