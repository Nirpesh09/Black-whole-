-- Durable background agent: runs, append-only events, agent-written files.
-- Idempotent: safe to run twice, and safe if some tables already exist.
--
-- This is the storage layer for the durable worker (/api/agent-durable).
-- The older chat-driven `agent_runs` table is untouched.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- runs
-- ---------------------------------------------------------------------------
create table if not exists public.durable_agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  goal text not null,
  acceptance_criteria jsonb not null default '[]'::jsonb,
  status text not null default 'queued'
    check (status in ('queued','running','verifying','completed','failed','cancelled','paused_budget')),
  step_count int not null default 0,
  max_steps int not null default 12,
  max_tokens_budget int not null default 120000,
  tokens_used int not null default 0,
  deadline_at timestamptz,
  lease_owner text,
  lease_expires_at timestamptz not null default 'epoch',
  heartbeat_at timestamptz not null default now(),
  checkpoint jsonb not null default '{}'::jsonb,
  error text,
  cancel_requested boolean not null default false,
  verify_attempts int not null default 0,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists durable_agent_runs_user_idx
  on public.durable_agent_runs (user_id, created_at desc);
create index if not exists durable_agent_runs_sweep_idx
  on public.durable_agent_runs (status, lease_expires_at);

-- ---------------------------------------------------------------------------
-- events: append-only, monotonic seq per run
-- ---------------------------------------------------------------------------
create table if not exists public.agent_events (
  id bigserial primary key,
  run_id uuid not null references public.durable_agent_runs(id) on delete cascade,
  seq int not null,
  type text not null
    check (type in ('thinking','tool_call','tool_result','message','status','error','done')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (run_id, seq)
);

create index if not exists agent_events_run_seq_idx
  on public.agent_events (run_id, seq);

-- ---------------------------------------------------------------------------
-- files written by the agent
-- ---------------------------------------------------------------------------
create table if not exists public.agent_files (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.durable_agent_runs(id) on delete cascade,
  path text not null,
  content text not null default '',
  version int not null default 1,
  updated_at timestamptz not null default now(),
  unique (run_id, path)
);

-- ---------------------------------------------------------------------------
-- RLS: a user sees only their own runs, events and files. The worker uses the
-- service role key, which bypasses RLS exactly like the existing agent_runs
-- drain does.
-- ---------------------------------------------------------------------------
alter table public.durable_agent_runs enable row level security;
alter table public.agent_events enable row level security;
alter table public.agent_files enable row level security;

drop policy if exists "own runs" on public.durable_agent_runs;
create policy "own runs" on public.durable_agent_runs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own run events" on public.agent_events;
create policy "own run events" on public.agent_events
  for select using (
    exists (select 1 from public.durable_agent_runs r
            where r.id = agent_events.run_id and r.user_id = auth.uid())
  );

drop policy if exists "own run files" on public.agent_files;
create policy "own run files" on public.agent_files
  for select using (
    exists (select 1 from public.durable_agent_runs r
            where r.id = agent_files.run_id and r.user_id = auth.uid())
  );

-- keep updated_at fresh
create or replace function public.durable_agent_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists durable_agent_runs_touch on public.durable_agent_runs;
create trigger durable_agent_runs_touch
  before update on public.durable_agent_runs
  for each row execute function public.durable_agent_touch();
