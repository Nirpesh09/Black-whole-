CREATE TABLE IF NOT EXISTS public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  project_id uuid,
  creator text NOT NULL DEFAULT 'blackwhole',
  title text NOT NULL,
  genre text NOT NULL,
  emoji text NOT NULL DEFAULT '🎮',
  gradient text NOT NULL DEFAULT 'from-violet-500 to-fuchsia-500',
  prompt text,
  plays integer NOT NULL DEFAULT 0,
  featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.games TO service_role;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "service role only" ON public.games;
CREATE POLICY "service role only" ON public.games FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP TRIGGER IF EXISTS games_updated_at ON public.games;
CREATE TRIGGER games_updated_at BEFORE UPDATE ON public.games FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();