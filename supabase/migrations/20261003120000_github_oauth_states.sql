-- ============================================================
-- GitHub one-click OAuth connect: CSRF state store.
-- beginGithubOAuth() inserts a random state for the signed-in
-- user; completeGithubOAuth() verifies and consumes it before
-- exchanging the authorization code for an access token.
-- Only ever read/written via the service-role client, so RLS
-- denies all access to anon/authenticated.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.github_oauth_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  state text not null,
  created_at timestamptz not null default now()
);

ALTER TABLE public.github_oauth_states ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No client access to github_oauth_states" ON public.github_oauth_states;
CREATE POLICY "No client access to github_oauth_states"
  ON public.github_oauth_states
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

GRANT ALL ON public.github_oauth_states TO service_role;
