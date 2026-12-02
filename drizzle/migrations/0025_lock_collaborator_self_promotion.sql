-- Close the collaborator self-promotion hole.
--
-- Before: the policy "Invitees accept their own invites" let any authenticated
-- user UPDATE a project_collaborators row whose email matched the *JWT email
-- claim*, with no limit on which columns changed. Two problems followed:
--
--   1. The claim is not proof of mailbox ownership when email/password signups
--      are auto-confirmed, so anyone could register a victim's address.
--   2. Even for a real invitee, nothing stopped the UPDATE from rewriting `role`
--      (viewer -> admin), `status`, `user_id` or `project_id`. The app's server
--      function only ever sets status/user_id/accepted_at, but the table was
--      reachable directly through the public Supabase client, which skips that
--      function entirely.
--
-- After: invitees can no longer UPDATE the table at all. Accepting or declining
-- goes through respondToInvite (src/lib/collaboration.functions.ts), which runs
-- with the service role and checks mailbox confirmation via
-- verifiedMembershipEmail() before touching the row. The read policy is also
-- tightened to the verified user id, so unverified email claims cannot list
-- invites addressed to someone else.

DROP POLICY IF EXISTS "Invitees accept their own invites" ON public.project_collaborators;

DROP POLICY IF EXISTS "Invitees see their own invites" ON public.project_collaborators;
CREATE POLICY "Invitees see their own invites" ON public.project_collaborators
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Owners keep full control of their own project's collaborators.
-- (policy "Owners manage project collaborators" is unchanged.)

-- Defence in depth: even for owners, a row's identity columns are immutable.
-- Role changes by the owner are still allowed; moving a row to another project
-- or re-pointing it at another user is not.
CREATE OR REPLACE FUNCTION public.project_collaborators_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.project_id IS DISTINCT FROM OLD.project_id THEN
    RAISE EXCEPTION 'project_id is immutable';
  END IF;
  -- user_id may only be set once, from NULL, and only by the service role
  -- (the verified accept path). Clients cannot re-point or clear it.
  IF OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'user_id is immutable once set';
  END IF;
  IF OLD.user_id IS NULL AND NEW.user_id IS NOT NULL AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'user_id can only be set by the verified accept flow';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS project_collaborators_guard ON public.project_collaborators;
CREATE TRIGGER project_collaborators_guard
  BEFORE UPDATE ON public.project_collaborators
  FOR EACH ROW EXECUTE FUNCTION public.project_collaborators_guard();
