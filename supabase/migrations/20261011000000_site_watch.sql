-- black whole 24/7 watcher: stores distinct user-facing errors + alert state so
-- the same problem is not emailed over and over.

create table if not exists public.site_error_events (
  fingerprint   text primary key,
  kind          text        not null,
  message       text        not null,
  stack         text,
  page_url      text,
  user_agent    text,
  viewport      text,
  user_email    text,
  recent        jsonb       not null default '[]'::jsonb,
  occurrences   integer     not null default 1,
  first_seen    timestamptz not null default now(),
  last_seen     timestamptz not null default now(),
  last_emailed  timestamptz
);

-- Crawl alert state (one row per kind, e.g. 'crawl').
create table if not exists public.site_watch_state (
  kind          text primary key,
  fingerprint   text        not null default '',
  last_emailed  timestamptz,
  unhealthy     boolean     not null default false,
  updated_at    timestamptz not null default now()
);

-- Locked down: only the service role (server code) can touch these tables.
alter table public.site_error_events enable row level security;
alter table public.site_watch_state  enable row level security;
-- (No policies on purpose: with RLS on and no policies, anon/authenticated roles get nothing.)

create index if not exists site_error_events_last_seen_idx on public.site_error_events (last_seen desc);

-- Housekeeping helper: drop events not seen for 30 days.
create or replace function public.prune_site_error_events() returns void
language sql security definer set search_path = public as $$
  delete from public.site_error_events where last_seen < now() - interval '30 days';
$$;
revoke all on function public.prune_site_error_events() from public, anon, authenticated;
