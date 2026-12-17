-- Black Whole security hardening (17 Dec 2026)
-- Run once in your Supabase project: SQL Editor -> New query -> paste -> Run.
-- Safe to run again. Adds rules only; deletes no data.

CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;

-- Helpers ------------------------------------------------------------------

-- True when a published site is behind a password.
CREATE OR REPLACE FUNCTION private.bw_site_locked(_project_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_configs c
    WHERE c.project_id = _project_id
      AND c.key = 'ACCESS'
      AND lower(c.value) = 'password'
  )
$$;

-- True when the user is an accepted collaborator (false where the app has no
-- collaborators table).
DO $do$
BEGIN
  IF to_regclass('public.project_collaborators') IS NOT NULL THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION private.bw_project_collaborator(_project_id uuid, _user_id uuid)
      RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path = ''
      AS $body$
        SELECT _user_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.project_collaborators pc
          WHERE pc.project_id = _project_id
            AND pc.user_id = _user_id
            AND pc.status = 'accepted'
        )
      $body$
    $fn$;
  ELSE
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION private.bw_project_collaborator(_project_id uuid, _user_id uuid)
      RETURNS boolean
      LANGUAGE sql STABLE
      SET search_path = ''
      AS $body$ SELECT false $body$
    $fn$;
  END IF;
END
$do$;

-- True when the user owns the project or is an accepted collaborator.
CREATE OR REPLACE FUNCTION private.bw_project_member(_project_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT _user_id IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _project_id AND p.user_id = _user_id)
    OR private.bw_project_collaborator(_project_id, _user_id)
  )
$$;

REVOKE ALL ON FUNCTION private.bw_site_locked(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.bw_project_collaborator(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.bw_project_member(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.bw_site_locked(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.bw_project_collaborator(uuid, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.bw_project_member(uuid, uuid) TO anon, authenticated, service_role;

-- 1. Password-protected sites are not readable straight from the database --
-- Visitors never need the stored page: the app serves it itself after the
-- password check. Owners and collaborators keep full access.
REVOKE SELECT (published_html) ON public.projects FROM anon;

DROP POLICY IF EXISTS "Locked sites stay with their team" ON public.projects;
CREATE POLICY "Locked sites stay with their team" ON public.projects
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR NOT private.bw_site_locked(id)
    OR private.bw_project_collaborator(id, (SELECT auth.uid()))
  );

-- 2. Only people currently on a project can add messages to it ------------
DROP POLICY IF EXISTS "Only project members add messages" ON public.messages;
CREATE POLICY "Only project members add messages" ON public.messages
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (private.bw_project_member(project_id, (SELECT auth.uid())));

-- 3. Nobody can change their own suspension -------------------------------
DROP POLICY IF EXISTS "No self moderation insert" ON public.account_moderation;
DROP POLICY IF EXISTS "No self moderation update" ON public.account_moderation;
DROP POLICY IF EXISTS "No self moderation delete" ON public.account_moderation;
CREATE POLICY "No self moderation insert" ON public.account_moderation
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (user_id <> (SELECT auth.uid()));
CREATE POLICY "No self moderation update" ON public.account_moderation
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (user_id <> (SELECT auth.uid()))
  WITH CHECK (user_id <> (SELECT auth.uid()));
CREATE POLICY "No self moderation delete" ON public.account_moderation
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (user_id <> (SELECT auth.uid()));

-- 4. Activity streaks are written by the server only ----------------------
-- A browser session that tries to change them is ignored, so normal profile
-- edits keep working.
CREATE OR REPLACE FUNCTION public.bw_protect_profile_streak()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.activity_streak := 0;
      NEW.last_active_on := NULL;
    ELSE
      NEW.activity_streak := OLD.activity_streak;
      NEW.last_active_on := OLD.last_active_on;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.bw_protect_profile_streak() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bw_protect_profile_streak ON public.profiles;
CREATE TRIGGER bw_protect_profile_streak
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.bw_protect_profile_streak();

-- 5. Publishing badges count real publishes -------------------------------
-- Written by the server when a publish succeeds; people can read their own
-- rows and change none.
CREATE TABLE IF NOT EXISTS public.site_publish_log (
  project_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_publish_log_user_idx ON public.site_publish_log (user_id);
REVOKE ALL ON public.site_publish_log FROM anon, authenticated;
GRANT SELECT ON public.site_publish_log TO authenticated;
GRANT ALL ON public.site_publish_log TO service_role;
ALTER TABLE public.site_publish_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "People read their own publish record" ON public.site_publish_log;
CREATE POLICY "People read their own publish record" ON public.site_publish_log
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Sites that are already live keep counting.
INSERT INTO public.site_publish_log (project_id, user_id)
SELECT p.id, p.user_id FROM public.projects p WHERE p.published = true
ON CONFLICT (project_id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
