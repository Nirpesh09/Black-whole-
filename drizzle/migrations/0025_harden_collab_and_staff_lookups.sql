CREATE OR REPLACE FUNCTION public.is_project_collaborator(_project_id uuid, _user_id uuid, _editor boolean DEFAULT false)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT (_user_id = auth.uid() OR coalesce(auth.role(), '') = 'service_role')
    AND EXISTS (
      SELECT 1 FROM public.project_collaborators c
      WHERE c.project_id = _project_id AND c.user_id = _user_id AND c.status = 'accepted'
        AND (NOT _editor OR c.role IN ('editor','admin')));
$$;
REVOKE EXECUTE ON FUNCTION public.is_project_collaborator(uuid, uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_project_collaborator(uuid, uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.staff_role(_user_id uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN NOT (_user_id = auth.uid() OR coalesce(auth.role(), '') = 'service_role') THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id) THEN 'owner'
    ELSE (SELECT r.role::text FROM public.user_roles r
      WHERE r.user_id = _user_id AND r.role::text IN ('super_admin','admin','moderator')
      ORDER BY CASE r.role::text WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END LIMIT 1)
  END
$$;
REVOKE EXECUTE ON FUNCTION public.staff_role(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.staff_role(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.protect_project_owner()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Project owner cannot be changed';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_project_owner ON public.projects;
CREATE TRIGGER protect_project_owner BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.protect_project_owner();