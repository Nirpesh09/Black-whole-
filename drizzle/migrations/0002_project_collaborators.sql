CREATE TABLE public.project_collaborators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  email text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  role text NOT NULL DEFAULT 'editor' CHECK (role IN ('viewer','editor','admin')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  UNIQUE (project_id, email)
);

CREATE INDEX idx_project_collaborators_email ON public.project_collaborators (lower(email));
CREATE INDEX idx_project_collaborators_project ON public.project_collaborators (project_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_collaborators TO authenticated;
GRANT ALL ON public.project_collaborators TO service_role;

ALTER TABLE public.project_collaborators ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_project_owner(_project_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _project_id AND p.user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_project_collaborator(_project_id uuid, _user_id uuid, _editor boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_collaborators c
    WHERE c.project_id = _project_id
      AND c.user_id = _user_id
      AND c.status = 'accepted'
      AND (NOT _editor OR c.role IN ('editor','admin'))
  );
$$;

-- Owners fully manage collaborators on their projects
CREATE POLICY "Owners manage project collaborators" ON public.project_collaborators
  FOR ALL TO authenticated
  USING (public.is_project_owner(project_id, auth.uid()))
  WITH CHECK (public.is_project_owner(project_id, auth.uid()));

-- An invitee can see and accept their own invite (matched on their verified email)
CREATE POLICY "Invitees see their own invites" ON public.project_collaborators
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

CREATE POLICY "Invitees accept their own invites" ON public.project_collaborators
  FOR UPDATE TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  WITH CHECK (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Collaborators reach the shared project itself
CREATE POLICY "Collaborators read shared projects" ON public.projects
  FOR SELECT TO authenticated
  USING (public.is_project_collaborator(id, auth.uid()));

CREATE POLICY "Editors update shared projects" ON public.projects
  FOR UPDATE TO authenticated
  USING (public.is_project_collaborator(id, auth.uid(), true))
  WITH CHECK (public.is_project_collaborator(id, auth.uid(), true));

-- Shared chat history so collaboration is real, not read-only screenshots
CREATE POLICY "Collaborators read shared messages" ON public.messages
  FOR SELECT TO authenticated
  USING (public.is_project_collaborator(project_id, auth.uid()));

CREATE POLICY "Editors write shared messages" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_project_collaborator(project_id, auth.uid(), true));

CREATE POLICY "Collaborators read shared checkpoints" ON public.project_checkpoints
  FOR SELECT TO authenticated
  USING (public.is_project_collaborator(project_id, auth.uid()));