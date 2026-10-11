-- Admin issue management: three-stage workflow (pending/confirmed/denied)
-- AI sets ai_verdict; admin makes the final call via admin_status.

alter table public.issue_reports
  add column if not exists admin_status text not null default 'pending',
  add column if not exists admin_notes text not null default '',
  add column if not exists admin_action_at timestamptz,
  add column if not exists admin_action_by uuid;

-- Constrain to the three stages
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'issue_reports_admin_status_check'
  ) then
    alter table public.issue_reports
      add constraint issue_reports_admin_status_check
      check (admin_status in ('pending', 'confirmed', 'denied'));
  end if;
end $$;

create index if not exists issue_reports_admin_status_idx
  on public.issue_reports (admin_status, created_at desc);
