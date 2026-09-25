ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'moderator';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'super_admin';

CREATE OR REPLACE FUNCTION public.staff_role(_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id) THEN 'owner'
    ELSE (
      SELECT r.role::text FROM public.user_roles r
      WHERE r.user_id = _user_id AND r.role::text IN ('super_admin','admin','moderator')
      ORDER BY CASE r.role::text WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END
      LIMIT 1
    )
  END
$$;

REVOKE ALL ON FUNCTION public.staff_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_role(uuid) TO authenticated, service_role;