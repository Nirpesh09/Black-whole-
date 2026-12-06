CREATE OR REPLACE FUNCTION private.is_account_blocked(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id)
    AND EXISTS (
      SELECT 1 FROM public.account_moderation m
      WHERE m.user_id = _user_id
        AND (m.status = 'banned'
             OR (m.status = 'suspended' AND (m.suspended_until IS NULL OR m.suspended_until > now())))
    )
$$;
REVOKE ALL ON FUNCTION private.is_account_blocked(uuid) FROM public, anon;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
     AND NOT private.is_account_blocked(_user_id)
$$;

CREATE OR REPLACE FUNCTION public.staff_role(_user_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN NOT (_user_id = auth.uid() OR coalesce(auth.role(), '') = 'service_role') THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id) THEN 'owner'
    WHEN private.is_account_blocked(_user_id) THEN NULL
    ELSE (SELECT r.role::text FROM public.user_roles r
      WHERE r.user_id = _user_id AND r.role::text IN ('super_admin','admin','moderator')
      ORDER BY CASE r.role::text WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END LIMIT 1)
  END
$$;

CREATE OR REPLACE FUNCTION public.protect_project_owner()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Project owner cannot be changed';
    END IF;
    NEW.vercel_project_id := OLD.vercel_project_id;
    NEW.vercel_deployment_id := OLD.vercel_deployment_id;
    NEW.vercel_url := OLD.vercel_url;
    NEW.vercel_state := OLD.vercel_state;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.bw_claim_room_invite(p_token text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH c AS (
    UPDATE public.agent_room_invites SET used_count = used_count + 1
    WHERE token = p_token AND used_count < max_uses AND expires_at > now()
    RETURNING 1
  ) SELECT EXISTS (SELECT 1 FROM c)
$$;
CREATE OR REPLACE FUNCTION public.bw_release_room_invite(p_token text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE public.agent_room_invites SET used_count = GREATEST(0, used_count - 1) WHERE token = p_token
$$;
REVOKE ALL ON FUNCTION public.bw_claim_room_invite(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_release_room_invite(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_claim_room_invite(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_release_room_invite(text) TO service_role;