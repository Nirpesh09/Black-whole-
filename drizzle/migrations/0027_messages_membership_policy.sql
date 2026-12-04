-- The content of this migration cannot be applied: its message policies already exist in the database (applied earlier).

-- -- 0027: former collaborators lose read access to project messages.
-- --
-- -- Before: policy "Users manage own messages" let any authenticated user
-- -- read/update/delete every message they authored, forever — including
-- -- after they were removed from the project. Messages carry the
-- -- project's prompts and the agent's replies, so a removed collaborator
-- -- kept a permanent window into private project content.
-- --
-- -- After: SELECT / UPDATE / DELETE additionally require the reader to
-- -- still belong to the project (owner, or accepted collaborator).
-- -- INSERT keeps the author check only (a message is created by its
-- -- author; membership is enforced by the server functions that create
-- -- messages for a project). Idempotent: safe to re-run.
-- DROP POLICY IF EXISTS "Users manage own messages" ON public.messages;

-- CREATE POLICY "Members read own messages" ON public.messages
--   FOR SELECT TO authenticated
--   USING (
--     auth.uid() = user_id AND (
--       EXISTS (SELECT 1 FROM public.projects WHERE id = messages.project_id AND user_id = auth.uid())
--       OR EXISTS (SELECT 1 FROM public.project_collaborators WHERE project_id = messages.project_id AND user_id = auth.uid() AND status = 'accepted')
--     )
--   );

-- CREATE POLICY "Members update own messages" ON public.messages
--   FOR UPDATE TO authenticated
--   USING (
--     auth.uid() = user_id AND (
--       EXISTS (SELECT 1 FROM public.projects WHERE id = messages.project_id AND user_id = auth.uid())
--       OR EXISTS (SELECT 1 FROM public.project_collaborators WHERE project_id = messages.project_id AND user_id = auth.uid() AND status = 'accepted')
--     )
--   )
--   WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "Members delete own messages" ON public.messages
--   FOR DELETE TO authenticated
--   USING (
--     auth.uid() = user_id AND (
--       EXISTS (SELECT 1 FROM public.projects WHERE id = messages.project_id AND user_id = auth.uid())
--       OR EXISTS (SELECT 1 FROM public.project_collaborators WHERE project_id = messages.project_id AND user_id = auth.uid() AND status = 'accepted')
--     )
--   );

-- CREATE POLICY "Authors insert own messages" ON public.messages
--   FOR INSERT TO authenticated
--   WITH CHECK (auth.uid() = user_id);
