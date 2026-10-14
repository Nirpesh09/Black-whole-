ALTER TABLE public.games ADD COLUMN IF NOT EXISTS plan jsonb, ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft', ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS description text;
GRANT SELECT ON public.games TO anon, authenticated;
DROP POLICY IF EXISTS "published games are public" ON public.games;
CREATE POLICY "published games are public" ON public.games FOR SELECT TO anon, authenticated USING (published = true);
DROP POLICY IF EXISTS "own games readable" ON public.games;
CREATE POLICY "own games readable" ON public.games FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE OR REPLACE FUNCTION public.increment_game_plays(game_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$ UPDATE public.games SET plays = plays + 1, updated_at = now() WHERE id = game_id AND published = true; $$;