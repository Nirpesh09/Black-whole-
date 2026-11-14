-- 0022: close the two Lovable security findings (2026-11-14 scan).
--
-- 1. model_runs (Critical): anon + authenticated could SELECT every record
--    via the public policy "model runs are readable". The table is now
--    server-only (RLS on, no client policies) — the same pattern as
--    agent_registrations in 0020. The Model Lab page reads through the
--    getModelRuns server function with the service role, so signed-in users
--    still see the runs; direct anon API reads are closed.
-- 2. avatars (Info): the public SELECT policy on storage.objects also let
--    anyone list the bucket. The bucket is public, so <img> reads keep
--    working without the policy; dropping it only closes the list() hole.
--    Uploads are untouched (INSERT policy "Users upload their own avatars").

-- model_runs: server-only.
revoke select on public.model_runs from anon, authenticated;
drop policy if exists "model runs are readable" on public.model_runs;

-- avatars: drop the public SELECT policy; the public bucket still serves
-- reads by link, and the INSERT policy still governs uploads.
drop policy if exists "Avatars are public to view" on storage.objects;
