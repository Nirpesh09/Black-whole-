-- Live-DB sync for agent background runs (2026-10-12).
--
-- The live agent_runs table predates the background-runs migration
-- (20261011160000): it was created by the automations system with
-- agent_id NOT NULL and none of the background-run columns, so that
-- migration's `CREATE TABLE IF NOT EXISTS` was a no-op against it. The
-- result live: every background run failed with run_create_failed
-- (missing columns), then froze at "Starting..." once agent_id's NOT NULL
-- was bypassed.
--
-- LESSON (again): Lovable does NOT auto-apply repo migrations. Every
-- migration must ALSO be run by hand in the Lovable Cloud SQL editor.
-- These statements are exactly the set run there on 2026-10-12.
alter table agent_runs add column if not exists project_id uuid;
alter table agent_runs add column if not exists prompt text;
alter table agent_runs add column if not exists model text;
alter table agent_runs add column if not exists current_step text;
alter table agent_runs add column if not exists timeline jsonb not null default '[]';
alter table agent_runs add column if not exists progress jsonb not null default '{}';
alter table agent_runs add column if not exists result_summary text;
alter table agent_runs add column if not exists error text;
alter table agent_runs add column if not exists updated_at timestamptz not null default now();
alter table agent_runs add column if not exists completed_at timestamptz;
create index if not exists idx_agent_runs_project_status
  on agent_runs (project_id, status, updated_at desc);

-- Background runs have no agents row (the automations-era column), and the
-- drain inserts without agent_id. Guarded so fresh installs (whose
-- agent_runs comes from 20261011160000 and has no agent_id) still apply.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_name = 'agent_runs' and column_name = 'agent_id' and is_nullable = 'NO'
  ) then
    execute 'alter table agent_runs alter column agent_id drop not null';
  end if;
end $$;
