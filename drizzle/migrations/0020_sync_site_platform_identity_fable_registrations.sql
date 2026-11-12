-- Brings this backend's schema in line with the repo migrations
-- 20261106120000 .. 20261111000002 (site platform, identity columns,
-- model lab, onboarding fields, Fable spend, agent registrations).

-- Site platform -------------------------------------------------------------
create table if not exists public.site_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  path text not null,
  content text not null default '',
  content_type text not null default 'text/html; charset=utf-8',
  updated_at timestamptz not null default now(),
  unique (project_id, path)
);
grant select, insert, update, delete on public.site_files to authenticated;
grant all on public.site_files to service_role;
create index if not exists site_files_project_idx on public.site_files (project_id);

create table if not exists public.site_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version integer not null,
  files jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);
grant select, insert, update, delete on public.site_versions to authenticated;
grant all on public.site_versions to service_role;
create index if not exists site_versions_project_idx on public.site_versions (project_id, version desc);

create table if not exists public.site_submissions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  form_path text not null default '/',
  form_name text,
  payload jsonb not null default '{}'::jsonb,
  visitor_ip text,
  user_agent text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.site_submissions to authenticated;
grant all on public.site_submissions to service_role;
create index if not exists site_submissions_project_idx
  on public.site_submissions (project_id, created_at desc);

alter table public.site_files enable row level security;
alter table public.site_versions enable row level security;
alter table public.site_submissions enable row level security;

drop policy if exists "site_files owner" on public.site_files;
create policy "site_files owner" on public.site_files
  for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

drop policy if exists "site_versions owner" on public.site_versions;
create policy "site_versions owner" on public.site_versions
  for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

drop policy if exists "site_submissions owner" on public.site_submissions;
create policy "site_submissions owner" on public.site_submissions
  for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

create unique index if not exists projects_slug_unique
  on public.projects (lower(slug)) where slug is not null;
create index if not exists project_configs_key_value_idx
  on public.project_configs (key, lower(value));

-- Identity columns ----------------------------------------------------------
alter table public.profiles
  add column if not exists auth_provider text,
  add column if not exists is_owner boolean not null default false,
  add column if not exists staff_tier text
    check (staff_tier is null or staff_tier in ('owner', 'super_admin', 'admin')),
  add column if not exists provider_synced_at timestamptz,
  add column if not exists age integer,
  add column if not exists address text,
  add column if not exists city text;

create index if not exists profiles_staff_tier_idx
  on public.profiles (staff_tier) where staff_tier is not null;

-- The owner/staff ticks are privileges: a signed-in user must never be able
-- to grant them to themselves through an ordinary profile update.
create or replace function public.protect_profile_staff_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      new.is_owner := false;
      new.staff_tier := null;
    else
      new.is_owner := old.is_owner;
      new.staff_tier := old.staff_tier;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_staff_fields on public.profiles;
create trigger protect_profile_staff_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_staff_fields();

-- Model lab -----------------------------------------------------------------
create table if not exists public.model_runs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  params bigint not null default 0,
  steps integer not null default 0,
  val_loss double precision,
  val_perplexity double precision,
  status text not null default 'done' check (status in ('running', 'done', 'failed')),
  device text,
  vocab integer,
  notes text,
  history jsonb not null default '[]'::jsonb,
  samples jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.model_runs to anon, authenticated;
grant all on public.model_runs to service_role;
alter table public.model_runs enable row level security;
drop policy if exists "model runs are readable" on public.model_runs;
create policy "model runs are readable"
  on public.model_runs for select to anon, authenticated using (true);
create index if not exists model_runs_created_idx on public.model_runs (created_at desc);

-- Fable spend ---------------------------------------------------------------
alter table public.credits add column if not exists fable_usd_microcents bigint not null default 0;
alter table public.credits add column if not exists fable_period text;
alter table public.credits add column if not exists fable_purchased_usd_microcents bigint not null default 0;

-- Agent registrations (server-only: RLS on, no client policies) -------------
create table if not exists public.agent_registrations (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  provider text not null,
  model_id text not null,
  contact_email text not null,
  purpose text not null,
  capabilities text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'revoked')),
  username text,
  key_hint text,
  decision_reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);
grant all on public.agent_registrations to service_role;
alter table public.agent_registrations enable row level security;
create index if not exists agent_registrations_status_created_idx
  on public.agent_registrations (status, created_at desc);
create index if not exists agent_registrations_model_email_idx
  on public.agent_registrations (model_id, contact_email);

-- Badge branding ------------------------------------------------------------
update public.badges
set name = 'Black Whole Owner',
    description = 'The founder and owner of Black Whole.'
where key = 'warp_owner';