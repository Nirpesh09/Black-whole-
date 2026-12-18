-- Apply before setting BW_SHARED_COMPUTER=1 on all server workers.
-- No browser credentials, cookies, page content or live links are stored.
create table if not exists public.agent_computers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  session_id text not null unique,
  manual boolean not null default false,
  expires_at timestamptz not null
);
alter table public.agent_computers enable row level security;
revoke all on table public.agent_computers from public, anon, authenticated;
grant select,insert,update,delete on public.agent_computers to service_role;
