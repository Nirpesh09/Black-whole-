-- ============================================================
-- Storage for one-click GitHub OAuth connections.
-- Written only by the server (completeGithubOAuth) via the
-- service-role client: the access token must never reach the
-- browser. RLS denies all anon/authenticated access, mirroring
-- the github_oauth_states pattern. IF NOT EXISTS keeps this a
-- no-op where the table was already created by hand.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.github_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  username text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

ALTER TABLE public.github_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No client access to github_connections" ON public.github_connections;
CREATE POLICY "No client access to github_connections"
  ON public.github_connections
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

GRANT ALL ON public.github_connections TO service_role;
