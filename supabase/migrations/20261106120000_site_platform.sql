-- ---------------------------------------------------------------------------
-- Site platform: published sites are real websites, not one HTML blob.
--
-- Before this, a published project was a single merged document rendered in a
-- sandboxed iframe at /p/<slug>. That is a demo: sub-pages 404, assets must be
-- inlined, a contact form has nowhere to post, and the owner cannot touch the
-- code afterwards.
--
-- Now a site is a FILE TREE (site_files) served from its own address, with:
--   * real versions (site_versions) so every publish is rollback-able,
--   * working forms (site_submissions) the owner reads in their console,
--   * per-site settings in project_configs: SUBDOMAIN, ACCESS, PASSWORD_HASH,
--     CUSTOM_DOMAIN, FAVICON, THEME.
-- ---------------------------------------------------------------------------

create table if not exists public.site_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  path text not null,
  content text not null default '',
  content_type text not null default 'text/html; charset=utf-8',
  updated_at timestamptz not null default now(),
  unique (project_id, path)
);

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

create index if not exists site_submissions_project_idx
  on public.site_submissions (project_id, created_at desc);

alter table public.site_files enable row level security;
alter table public.site_versions enable row level security;
alter table public.site_submissions enable row level security;

-- Owners manage their own site rows. Public reads go through the server (it has
-- to enforce access mode, password gates and unpublished state anyway), so no
-- anonymous policies are granted here.
drop policy if exists "site_files owner" on public.site_files;
create policy "site_files owner" on public.site_files
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );

drop policy if exists "site_versions owner" on public.site_versions;
create policy "site_versions owner" on public.site_versions
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );

drop policy if exists "site_submissions owner" on public.site_submissions;
create policy "site_submissions owner" on public.site_submissions
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );

-- A published site is reachable by slug or by its subdomain, so both need to be
-- unique across ALL projects, not just per owner.
create unique index if not exists projects_slug_unique
  on public.projects (lower(slug)) where slug is not null;

-- Subdomain claims live in project_configs (key/value, already used for
-- VISIBILITY). Index the lookup the request path uses on every page view.
create index if not exists project_configs_key_value_idx
  on public.project_configs (key, lower(value));
