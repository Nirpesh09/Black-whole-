-- Pre-launch audit fix round (Step 3), DATA + PRIVACY cluster (4.5, 4.3).
--
-- Apply by hand in the Supabase SQL editor on the LIVE project
-- (jmzinowvcsffqcqycsuw), then Publish. Repo migrations are not
-- auto-applied. Verify afterwards:
--   select * from pg_views where viewname = 'issue_reports_public';
--   (security_invoker must be true)
--   select grantee from information_schema.role_table_grants
--     where table_name = 'issue_reports_public';  -- anon must be absent
--   select proname, proacl from pg_proc where proname = 'increment_game_plays';
--     -- anon must be absent from the ACL
--
-- NOTE (2026-12-03): the watcher policy drops in section 2 are guarded by
-- DO blocks that check information_schema.tables first. The live DB has no
-- visitor_sessions table, so a bare DROP POLICY errors with 42P01
-- (relation does not exist) and aborts the whole migration — DROP POLICY
-- IF EXISTS only guards a missing policy, not a missing table. The guards
-- make this migration genuinely idempotent; re-running it is safe.
-- Also (2026-12-03): the storage policies compare owner to
-- auth.uid()::text, but on the live DB storage.objects.owner is a uuid
-- column, so uuid = text errors with 42883 — owner is now compared to
-- auth.uid() directly. And storage.foldername(name) returns text[], so
-- the avatars policy now compares it to ARRAY[auth.uid()::text].
--
-- 1. issue_reports_public (4.5, Medium): the view was security_invoker =
--    false with SELECT granted to anon, so any unauthenticated visitor
--    could read every issue report. Recreate it invoker-side (the
--    underlying issue_reports table has no public policies, so anon now
--    sees nothing) and revoke the anon grant. The backup monitor that
--    used the anon grant must switch to the service role (or a dedicated
--    monitor role) — it sees zero rows over anon from here on.
-- 2. Watcher anon INSERTs (4.5, Low): visitor_sessions / watcher_errors
--    accepted unauthenticated inserts with WITH CHECK (true). All writes
--    already go through the service-role server functions (watcherDb()),
--    which are shared-rate-limited per IP at the function entry
--    (trackVisitor 60/min, reportWatcherError 20/min), so dropping the
--    anon INSERT policies closes the direct-REST write path without
--    touching the app. Admin policies are unchanged.
-- 3. increment_game_plays (4.5, Low): revoke the anon EXECUTE grant.
--    The only caller is the incrementGamePlays server fn, which invokes
--    the RPC through the service role, so counts keep working. (The fn
--    itself stays callable without sign-in by design — anonymous play
--    counting — so the residual inflation vector is the fn, not the RPC.)
-- 4. Storage INSERT policies (4.3, Low): a direct Storage API call could
--    previously write any path in the bucket as long as owner matched.
--    Writes are now confined to the caller's own folder:
--      avatars:  <uid>/...           (profile images, banners, splash —
--                                     splash uploads moved into the
--                                     admin's own folder in the same fix)
--      screenshots: agent/<uid>/... and browser/<uid>/...
--                                     (the two prefixes the chat routes
--                                     actually use; a bare foldername()
--                                     check would have broken them, since
--                                     their first segment is "agent"/"browser")
--    Server-side uploads (game thumbnails under game-thumbs/, browser
--    screenshots under browser/<uid>/) use the service role and bypass
--    RLS, so they are unaffected. upsert stays false on the user paths.

-- ── 1. issue_reports_public: invoker-side, anon revoked ──────────────────

DROP VIEW IF EXISTS public.issue_reports_public;
CREATE VIEW public.issue_reports_public WITH (security_invoker = true) AS
SELECT id, created_at, page_url, description, auto_diagnosis, notify_email_sent, status
FROM public.issue_reports;

REVOKE ALL ON public.issue_reports_public FROM anon, authenticated, PUBLIC;
GRANT SELECT ON public.issue_reports_public TO service_role;

-- ── 2. Watcher: drop the unauthenticated INSERT policies ─────────────────

DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'visitor_sessions') THEN DROP POLICY IF EXISTS "watcher_public_insert_sessions" ON public.visitor_sessions; END IF; END $$;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'watcher_errors') THEN DROP POLICY IF EXISTS "watcher_public_insert_errors" ON public.watcher_errors; END IF; END $$;

-- ── 3. increment_game_plays: authenticated callers only ──────────────────

REVOKE ALL ON FUNCTION public.increment_game_plays(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_game_plays(uuid) TO authenticated, service_role;

-- ── 4. Storage: confine INSERTs to the caller's own folder ───────────────

DROP POLICY IF EXISTS "Users upload their own avatars" ON storage.objects;
CREATE POLICY "Users upload their own avatars"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND owner = auth.uid()
    AND storage.foldername(name) = ARRAY[auth.uid()::text]
  );

DROP POLICY IF EXISTS "Users upload their own screenshots" ON storage.objects;
CREATE POLICY "Users upload their own screenshots"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'screenshots'
    AND owner = auth.uid()
    AND (string_to_array(name, '/'))[1] IN ('agent', 'browser')
    AND (string_to_array(name, '/'))[2] = auth.uid()::text
  );
