-- Security hardening: address Lovable security scanner warnings.
-- The issue-report flow now REQUIRES sign-in (requireSupabaseAuth), so the
-- anonymous INSERT policy is no longer needed. Lock it to authenticated only.

alter table public.issue_reports enable row level security;
alter table public.user_ai_instructions enable row level security;

-- Drop the anon-inclusive policy and any legacy permissive variants
drop policy if exists "Anyone can submit issue reports" on public.issue_reports;
drop policy if exists "Public can insert issue reports" on public.issue_reports;
drop policy if exists "Allow all inserts" on public.issue_reports;
drop policy if exists "Enable insert for everyone" on public.issue_reports;
drop policy if exists "Anyone can read issue reports" on public.issue_reports;
drop policy if exists "Public can read issue reports" on public.issue_reports;
drop policy if exists "Enable read for everyone" on public.issue_reports;

-- Recreate as authenticated-only with the same payload validation.
-- No anon access: the app requires sign-in before submitting.
create policy "Authenticated users can submit issue reports"
  on public.issue_reports for insert
  to authenticated
  with check (
    length(description) between 10 and 2000
    and length(page_url) <= 500
    and status = 'new'
    and notify_email_sent = false
    and (reporter_email is null or reporter_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  );

-- There is intentionally NO select/update/delete policy for anon/authenticated:
-- reporter emails and diagnostics are never publicly readable. All reads go
-- through the service role (admin functions) which bypasses RLS.

-- user_ai_instructions: strict owner-only (drop + recreate for idempotency)
drop policy if exists "Users manage own AI instructions" on public.user_ai_instructions;
drop policy if exists "Public can read ai instructions" on public.user_ai_instructions;
drop policy if exists "Anyone can manage ai instructions" on public.user_ai_instructions;
create policy "Users manage own AI instructions"
  on public.user_ai_instructions for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
