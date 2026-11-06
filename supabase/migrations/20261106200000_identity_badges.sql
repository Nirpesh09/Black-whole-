-- Identity: provider profile sync + verification tiers.
--
-- Ticks are staff tiers, resolved from columns the service role controls:
--   owner        -> gold  (the platform owner)
--   super_admin  -> blue  (trusted staff, Telegram-style blue check)
--   admin        -> green (moderator)
-- Sign-in providers (google / github / email) are recorded so a profile can
-- show where it came from and keep the provider's avatar even if the user
-- never uploads one.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS auth_provider TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS staff_tier TEXT
    CHECK (staff_tier IS NULL OR staff_tier IN ('owner', 'super_admin', 'admin')),
  ADD COLUMN IF NOT EXISTS provider_synced_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS profiles_staff_tier_idx
  ON public.profiles (staff_tier)
  WHERE staff_tier IS NOT NULL;

-- Public-safe identity card: the fields every surface needs to render a name,
-- an avatar, a plan and a tick. No email, no credits, no settings.
CREATE OR REPLACE FUNCTION public.bw_identity(p_user_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH p AS (
    SELECT display_name, username, avatar_url, plan, auth_provider,
           is_owner, staff_tier, created_date
    FROM public.profiles
    WHERE id = p_user_id
  )
  SELECT jsonb_build_object(
    'display_name', COALESCE(
      NULLIF((SELECT display_name FROM p), ''),
      NULLIF((SELECT username FROM p), ''),
      'Builder'
    ),
    'avatar_url', (SELECT avatar_url FROM p),
    'plan', COALESCE((SELECT plan FROM p), 'free'),
    'provider', (SELECT auth_provider FROM p),
    'member_since', (SELECT created_date FROM p),
    'tick', CASE
      WHEN public.staff_role(p_user_id) = 'owner'
        OR (SELECT is_owner FROM p)
        OR (SELECT staff_tier FROM p) = 'owner' THEN 'owner'
      WHEN public.staff_role(p_user_id) = 'super_admin'
        OR (SELECT staff_tier FROM p) = 'super_admin' THEN 'super_admin'
      WHEN public.staff_role(p_user_id) IN ('admin', 'moderator')
        OR (SELECT staff_tier FROM p) = 'admin'
        OR EXISTS (SELECT 1 FROM public.user_roles r
                   WHERE r.user_id = p_user_id AND r.role = 'admin')
        THEN 'admin'
      ELSE NULL
    END
  );
$$;

GRANT EXECUTE ON FUNCTION public.bw_identity(UUID) TO authenticated;
