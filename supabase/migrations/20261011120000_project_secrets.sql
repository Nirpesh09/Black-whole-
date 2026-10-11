-- Project secrets & configs: per-project environment variables (Replit-style Tools panel).
-- Secrets are AES-256-GCM encrypted at rest by the server before insert.

create table if not exists public.project_secrets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  encrypted_value text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, key)
);

create table if not exists public.project_configs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, key)
);

alter table public.project_secrets enable row level security;
alter table public.project_configs enable row level security;

drop policy if exists "Users manage own project secrets" on public.project_secrets;
create policy "Users manage own project secrets"
  on public.project_secrets for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own project configs" on public.project_configs;
create policy "Users manage own project configs"
  on public.project_configs for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists idx_project_secrets_project
  on public.project_secrets (project_id);
create index if not exists idx_project_configs_project
  on public.project_configs (project_id);
