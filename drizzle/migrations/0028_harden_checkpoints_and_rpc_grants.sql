DROP POLICY IF EXISTS "Users manage own checkpoints" ON public.project_checkpoints;
CREATE POLICY "Members read own checkpoints" ON public.project_checkpoints FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND (public.is_project_owner(project_id, auth.uid()) OR public.is_project_collaborator(project_id, auth.uid())));
CREATE POLICY "Members insert own checkpoints" ON public.project_checkpoints FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND (public.is_project_owner(project_id, auth.uid()) OR public.is_project_collaborator(project_id, auth.uid(), true)));
CREATE POLICY "Members update own checkpoints" ON public.project_checkpoints FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND (public.is_project_owner(project_id, auth.uid()) OR public.is_project_collaborator(project_id, auth.uid(), true)))
  WITH CHECK (auth.uid() = user_id AND (public.is_project_owner(project_id, auth.uid()) OR public.is_project_collaborator(project_id, auth.uid(), true)));
CREATE POLICY "Members delete own checkpoints" ON public.project_checkpoints FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND (public.is_project_owner(project_id, auth.uid()) OR public.is_project_collaborator(project_id, auth.uid(), true)));

CREATE OR REPLACE FUNCTION public.is_owner(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT (auth.role() = 'service_role' OR _user_id = auth.uid() OR auth.uid() IS NULL AND current_user IN ('postgres','service_role'))
     AND EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id)
$$;
CREATE OR REPLACE FUNCTION public.is_project_owner(_project_id uuid, _user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT (auth.role() = 'service_role' OR _user_id = auth.uid() OR auth.uid() IS NULL AND current_user IN ('postgres','service_role'))
     AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _project_id AND p.user_id = _user_id)
$$;
REVOKE EXECUTE ON FUNCTION public.is_owner(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_project_owner(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_owner(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_project_owner(uuid, uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.bw_settle_superagent_credits(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.bw_refund_superagent_credits(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_settle_superagent_credits(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_refund_superagent_credits(uuid, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.increment_game_plays(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_game_plays(uuid) TO service_role;