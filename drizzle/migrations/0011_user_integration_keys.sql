CREATE TABLE IF NOT EXISTS public.user_integration_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider text NOT NULL,
  label text,
  key_encrypted text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);
GRANT ALL ON public.user_integration_keys TO service_role;
ALTER TABLE public.user_integration_keys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "service role only" ON public.user_integration_keys;
CREATE POLICY "service role only" ON public.user_integration_keys FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP TRIGGER IF EXISTS user_integration_keys_updated_at ON public.user_integration_keys;
CREATE TRIGGER user_integration_keys_updated_at BEFORE UPDATE ON public.user_integration_keys FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();