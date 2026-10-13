-- Games built with the Black Whole Game Builder. Community games and the
-- user's own builds appear in the gallery. Service-role managed through
-- games.functions.ts.
CREATE TABLE IF NOT EXISTS public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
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

ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service role only" ON public.games;
CREATE POLICY "service role only" ON public.games
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP TRIGGER IF EXISTS games_updated_at ON public.games;
CREATE TRIGGER games_updated_at
  BEFORE UPDATE ON public.games
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Starter gallery so the Game Builder ships with a lived-in feel.
INSERT INTO public.games (creator, title, genre, emoji, gradient, plays, featured) VALUES
  ('blackwhole', 'Vortex Runner', 'Arcade', '🌀', 'from-violet-500 to-fuchsia-500', 0, true),
  ('blackwhole', 'Crystal Caverns', 'Adventure', '💎', 'from-teal-500 to-cyan-500', 0, true),
  ('blackwhole', 'Shadow Protocol', 'Shooter', '🎯', 'from-rose-500 to-red-700', 0, true),
  ('blackwhole', 'Neon Highway', 'Racing', '🏎️', 'from-fuchsia-500 to-pink-600', 0, true),
  ('blackwhole', 'Pixel Farm', 'Cozy', '🌻', 'from-lime-500 to-green-600', 0, false),
  ('blackwhole', 'Deep Siege', 'Strategy', '♟️', 'from-sky-500 to-blue-700', 0, false),
  ('blackwhole', 'Rogue Light', 'Roguelike', '🕯️', 'from-amber-500 to-orange-600', 0, false),
  ('blackwhole', 'Star Salvage', 'Survival', '🚀', 'from-indigo-500 to-violet-700', 0, false),
  ('blackwhole', 'Orbit Kicker', 'Sports', '⚽', 'from-emerald-500 to-teal-600', 0, false),
  ('blackwhole', 'Dungeon of Echoes', 'RPG', '⚔️', 'from-purple-500 to-indigo-700', 0, false)
ON CONFLICT DO NOTHING;
