-- ============================================================
-- SECURITY HARDENING — fixes all 4 Supabase linter warnings
-- ============================================================

-- ── 1. webhook_events ────────────────────────────────────────────
-- Table has RLS enabled but zero policies.  It is strictly a backend
-- (service_role) table — no authenticated or anon user should ever
-- touch it.  Adding a RESTRICTIVE deny-all policy makes the intent
-- explicit and silences the linter.
DROP POLICY IF EXISTS "No client access to webhook events" ON public.webhook_events;
CREATE POLICY "No client access to webhook events"
  ON public.webhook_events
  AS RESTRICTIVE
  FOR ALL
  TO authenticated, anon
  USING (false)
  WITH CHECK (false);


-- ── 2. user_roles — lock down write paths ────────────────────────
-- The existing SELECT policy is correct (users read their own role).
-- Only service_role (which bypasses RLS) may insert / update / delete
-- roles.  Adding RESTRICTIVE deny policies for every write operation
-- prevents any direct client promotion/demotion attempt.
DROP POLICY IF EXISTS "Deny user_roles insert"  ON public.user_roles;
CREATE POLICY "Deny user_roles insert"
  ON public.user_roles
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "Deny user_roles update" ON public.user_roles;
CREATE POLICY "Deny user_roles update"
  ON public.user_roles
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (false);

DROP POLICY IF EXISTS "Deny user_roles delete" ON public.user_roles;
CREATE POLICY "Deny user_roles delete"
  ON public.user_roles
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (false);


-- ── 3 & 4. SECURITY DEFINER function hardening ───────────────────
--
-- has_role(): every call site is has_role(auth.uid(), <role>), meaning
-- the function always queries the *caller's own* user_roles row.
-- SECURITY INVOKER is safe here because:
--   • the caller already has a SELECT policy for their own row
--   • switching removes the elevated-privilege window entirely
--
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- update_updated_at_column() is a trigger function — the DB engine
-- invokes it automatically; end-users have no business calling it
-- directly.  Revoke the broad PUBLIC grant.
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public;

-- Strip the implicit PUBLIC (covers anon) execute grant from both
-- functions so neither appears in the linter findings.
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column()             FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role)        FROM PUBLIC;

-- Re-grant exactly what is needed:
--   • has_role: authenticated (used in RLS policies) + service_role
--   • update_updated_at_column: service_role only (triggers run via
--     the engine, not through user execute grants)
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_updated_at_column()      TO service_role;
