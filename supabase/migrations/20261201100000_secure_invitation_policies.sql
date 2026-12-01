-- Pending invitations are handled by server-side verified identity checks.
DROP POLICY IF EXISTS "Invitees see their own invites" ON public.project_collaborators;
DROP POLICY IF EXISTS "Invitees accept their own invites" ON public.project_collaborators;
CREATE POLICY "Collaborators see accepted memberships" ON public.project_collaborators
  FOR SELECT TO authenticated USING (user_id = auth.uid() AND status = 'accepted');
