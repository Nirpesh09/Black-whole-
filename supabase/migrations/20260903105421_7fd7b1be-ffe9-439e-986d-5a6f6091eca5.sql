CREATE POLICY "No client access to Vercel OAuth states"
  ON public.vercel_oauth_states FOR ALL TO authenticated, anon
  USING (false) WITH CHECK (false);