-- Some installations already have this table. Keep existing user data and
-- the generated client contract intact. The feature needs no service key.
create table if not exists public.agent_user_profile (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 500),
  kind text not null default 'preference' check (kind in ('preference','lesson','rule')),
  source text not null default 'user' check (source in ('user','agent')),
  confidence double precision not null default 1 check (confidence between 0 and 1),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bw_memory_updated on public.agent_user_profile(user_id, updated_at desc);
alter table public.agent_user_profile enable row level security;
revoke all on public.agent_user_profile from public, anon;
grant select, insert, update, delete on public.agent_user_profile to authenticated, service_role;

-- Keep isolation even when an older installation has an additional permissive policy.
drop policy if exists bw_memory_owner_boundary on public.agent_user_profile;
create policy bw_memory_owner_boundary on public.agent_user_profile
  as restrictive for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists bw_memory_personal_access on public.agent_user_profile;
create policy bw_memory_personal_access on public.agent_user_profile
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
