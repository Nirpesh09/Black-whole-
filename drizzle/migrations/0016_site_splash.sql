-- One-time site splash: banner image + headline + description shown to every
-- visitor (signed-in or not) exactly once per splash. Managed from the admin
-- console. Writes go through the service role (admin server functions only);
-- everyone can read the currently active splash.
CREATE TABLE IF NOT EXISTS public.site_splash (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url text NOT NULL,
  title text NOT NULL,
  description text,
  duration_seconds int NOT NULL DEFAULT 8 CHECK (duration_seconds BETWEEN 3 AND 60),
  active boolean NOT NULL DEFAULT false,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.site_splash TO anon, authenticated;
GRANT ALL ON public.site_splash TO service_role;

ALTER TABLE public.site_splash ENABLE ROW LEVEL SECURITY;

CREATE POLICY "site_splash_public_read" ON public.site_splash
  FOR SELECT TO anon, authenticated
  USING (active = true);
-- No INSERT/UPDATE/DELETE policies: only the service role (admin server
-- functions) can modify the splash.

-- Seed an empty inactive row so typed code can always find one record shape.
INSERT INTO public.site_splash (image_url, title, description, duration_seconds, active)
SELECT '', 'Splash', NULL, 8, false
WHERE NOT EXISTS (SELECT 1 FROM public.site_splash);