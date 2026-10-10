-- Tighten issue_reports RLS (security advisor: permissive policies).
-- Public report submissions keep working, but the INSERT policy now
-- validates the payload instead of allowing anything with CHECK (true).
-- There is intentionally NO select policy: reporter emails and raw
-- diagnostics are never publicly readable; the privacy-safe
-- issue_reports_public view is the only read path and it omits emails.

drop policy if exists "Anyone can submit issue reports" on public.issue_reports;

create policy "Anyone can submit issue reports"
  on public.issue_reports for insert
  to anon, authenticated
  with check (
    length(description) between 10 and 2000
    and length(page_url) <= 500
    and status = 'new'
    and notify_email_sent = false
    and (reporter_email is null or reporter_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  );
