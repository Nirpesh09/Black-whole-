-- Restrict durable workspace access for banned accounts, including valid older JWTs.
-- This is an additive transaction. Does not delete or edit any user data.
BEGIN;
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE OR REPLACE FUNCTION private.bw_current_account_active()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.account_moderation a
    WHERE a.user_id = auth.uid()
      AND (a.status = 'banned' OR (
        a.status = 'suspended' AND (a.suspended_until IS NULL OR a.suspended_until > now())
      ))
  );
$$;
REVOKE ALL ON FUNCTION private.bw_current_account_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.bw_current_account_active() TO authenticated;
DO $body$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY[
    'projects', 'project_configs', 'messages', 'profiles',
    'agent_runs', 'agent_threads', 'agent_memory'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = name AND c.relrowsecurity
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS "BW active account required" ON public.%I', name);
      EXECUTE format('CREATE POLICY "BW active account required" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.bw_current_account_active())) WITH CHECK ((SELECT private.bw_current_account_active()))', name);
    END IF;
  END LOOP;
END
$body$;
COMMIT;
