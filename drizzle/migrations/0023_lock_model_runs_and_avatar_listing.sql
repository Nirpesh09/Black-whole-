REVOKE SELECT ON public.model_runs FROM anon, authenticated;
DROP POLICY IF EXISTS "model runs are readable" ON public.model_runs;
GRANT ALL ON public.model_runs TO service_role;
DROP POLICY IF EXISTS "Avatars are public to view" ON storage.objects;