ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS tagline text,
  ADD COLUMN IF NOT EXISTS banner_url text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS website_url text,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key ON public.profiles (lower(username)) WHERE username IS NOT NULL;
CREATE INDEX IF NOT EXISTS profiles_public_idx ON public.profiles (is_public) WHERE is_public;

GRANT SELECT ON public.profiles TO anon;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone"
  ON public.profiles FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

DROP POLICY IF EXISTS "Earned badges are publicly viewable" ON public.user_badges;
CREATE POLICY "Earned badges are publicly viewable"
  ON public.user_badges FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_badges.user_id AND p.is_public = true
    )
  );

GRANT SELECT ON public.user_badges TO anon;
GRANT SELECT ON public.badges TO anon;

INSERT INTO public.badges (key, name, description, icon_asset, tier, requirement_type, requirement_value, sort_order)
VALUES
  ('warp_owner', 'Warp Owner', 'The founder and owner of Warp AI.', 'owner', 'owner', 'owner', 1, -100),
  ('verified_creator', 'Verified Creator', 'A creator with a complete public profile and a published site.', 'verified', 'diamond', 'verified', 1, -50)
ON CONFLICT (key) DO NOTHING;