-- Game Builder end-to-end pipeline (tesana-style):
-- plan -> review -> build -> play -> publish. Adds plan storage, status
-- tracking, publish flag and public read access for published games.

ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS plan jsonb,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS description text;

-- Status values: draft | planning | plan_ready | building | built | published

-- Published games are publicly playable; owners can always read their own.
DROP POLICY IF EXISTS "published games are public" ON public.games;
CREATE POLICY "published games are public" ON public.games
  FOR SELECT TO anon, authenticated
  USING (published = true);

DROP POLICY IF EXISTS "own games readable" ON public.games;
CREATE POLICY "own games readable" ON public.games
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Play counter RPC (atomic increment).
CREATE OR REPLACE FUNCTION public.increment_game_plays(game_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
AS $$
  UPDATE public.games SET plays = plays + 1, updated_at = now()
  WHERE id = game_id;
$$;
