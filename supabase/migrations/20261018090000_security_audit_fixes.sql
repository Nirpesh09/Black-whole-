-- Security hardening: fix RLS policies, function grants, and data exposure issues
-- Found in 2026-10-18 full codebase audit

-- 1. HIGH: watcher_bans was publicly readable (exposed banned users' emails)
DROP POLICY IF EXISTS "watcher_public_read_bans" ON public.watcher_bans;

-- 2. MEDIUM: increment_game_plays - add published check, revoke public, set search_path
CREATE OR REPLACE FUNCTION public.increment_game_plays(game_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ UPDATE public.games SET plays = plays + 1, updated_at = now()
     WHERE id = game_id AND published = true; $$;
REVOKE ALL ON FUNCTION public.increment_game_plays(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_game_plays(uuid) TO anon, authenticated;

-- 3. MEDIUM: games_public view with safe columns only (no prompt/plan exposure)
CREATE OR REPLACE VIEW public.games_public WITH (security_invoker = true) AS
SELECT id, title, genre, emoji, gradient, description, thumbnail_url,
       plays, featured, creator, created_at
FROM public.games WHERE published = true;
GRANT SELECT ON public.games_public TO anon, authenticated;

-- 4. MEDIUM: webhook_events - make restrictive policy admin-aware so admin policy works
DROP POLICY IF EXISTS "No client access to webhook events" ON public.webhook_events;
CREATE POLICY "No client access to webhook events" ON public.webhook_events
  AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));

-- 5. LOW: Add missing indexes on FK columns
CREATE INDEX IF NOT EXISTS idx_agents_user_id ON public.agents(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_automations_agent_id ON public.agent_automations(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_automations_user_id ON public.agent_automations(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_agent_id ON public.agent_runs(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_user_id ON public.agent_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_memory_agent_id ON public.agent_memory(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_memory_user_id ON public.agent_memory(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_threads_agent_id ON public.agent_threads(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_threads_user_id ON public.agent_threads(user_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON public.referrals(referrer_id);

-- 6. LOW: github_connections FK to auth.users (cascade on delete)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'github_connections_user_id_fkey') THEN
    ALTER TABLE public.github_connections
      ADD CONSTRAINT github_connections_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 7. LOW: games status constraint (prevent contradictory states)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'games_status_check') THEN
    ALTER TABLE public.games ADD CONSTRAINT games_status_check
      CHECK (status IN ('draft','planning','plan_ready','building','built','published'));
  END IF;
END $$;

-- 8. LOW: public_profiles view with safe columns only
CREATE OR REPLACE VIEW public.public_profiles WITH (security_invoker = true) AS
SELECT id, display_name, avatar_url, username, bio, tagline, banner_url, location, website_url, created_at
FROM public.profiles WHERE is_public = true;
GRANT SELECT ON public.public_profiles TO anon, authenticated;
