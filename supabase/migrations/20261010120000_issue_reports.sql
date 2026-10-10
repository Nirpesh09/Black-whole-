-- User-submitted issue reports with the website's live self-diagnosis.
-- The report page analyses the problem in the browser first (page errors,
-- failed requests, API health), then stores everything here and emails the
-- owner. The 24/7 monitor polls the public view for new reports.

create table if not exists public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  description text not null,
  page_url text not null default '',
  reporter_email text,
  diagnostics jsonb not null default '{}'::jsonb,
  auto_diagnosis text not null default '',
  notify_email_sent boolean not null default false,
  status text not null default 'new'
);

alter table public.issue_reports enable row level security;

-- Anyone (signed in or not) can submit a report.
drop policy if exists "Anyone can submit issue reports" on public.issue_reports;
create policy "Anyone can submit issue reports"
  on public.issue_reports for insert
  to anon, authenticated
  with check (true);

-- Public read view WITHOUT private columns (reporter_email and the raw
-- diagnostics stay private; the owner gets them by email). The monitor and
-- the agent use this view.
create or replace view public.issue_reports_public
with (security_invoker = true) as
  select
    id,
    created_at,
    page_url,
    description,
    auto_diagnosis,
    notify_email_sent,
    status
  from public.issue_reports;

grant select on public.issue_reports_public to anon, authenticated;

create index if not exists issue_reports_status_idx
  on public.issue_reports (status, created_at desc);
