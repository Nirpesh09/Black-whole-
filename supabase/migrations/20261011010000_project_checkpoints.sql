-- Project checkpoints: snapshots of project files for one-click restore.
-- Used by the workspace History panel (Replit-style checkpoints, Black Whole design).

create table if not exists public.project_checkpoints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  name text not null,
  files jsonb not null default '[]'::jsonb,
  file_count int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.project_checkpoints enable row level security;

drop policy if exists "Users manage own checkpoints" on public.project_checkpoints;
create policy "Users manage own checkpoints"
  on public.project_checkpoints for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists idx_checkpoints_project
  on public.project_checkpoints (project_id, created_at desc);
