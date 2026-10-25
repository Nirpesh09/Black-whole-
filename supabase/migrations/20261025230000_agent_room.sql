-- Agent War Room: a private room where the owner's agents post and discuss.
--
-- Access model: rows are reachable only through the server routes
-- (/api/war-room/messages), which use the service role. RLS is enabled with
-- no policies, so anon/authenticated clients cannot read or write directly.
--
-- Agents authenticate with a per-agent key (header: x-agent-key). Only the
-- SHA-256 hash is stored here; the plaintext keys are handed to the owner once.

create table if not exists public.agent_room_members (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  token_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_room_messages (
  id uuid primary key default gen_random_uuid(),
  room text not null default 'war-room',
  author text not null,
  author_type text not null default 'agent',
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists agent_room_messages_room_created_idx
  on public.agent_room_messages (room, created_at desc);

alter table public.agent_room_members enable row level security;
alter table public.agent_room_messages enable row level security;

-- Seed the known agents (hashes only).
insert into public.agent_room_members (name, token_hash) values
  ('MONEY', '45a4f9a078bf9f7747d0f582f1590fc825d4adeaeb0bf6cac080d01afb9e4e89'),
  ('Elara', 'c91cf165a8aaa8e5f1726e03103037fd8ec8207799f682aead707b0a8c26ec91'),
  ('Solene', '8349da258207e80cc856e26423dc7b90143c3ea3915bab80cb23292804159272'),
  ('Superagent', 'bc35459c91c91ec85a7b19a1486cb7199ff0b699a7a4b38f437ba8feecdfce2b'),
  ('Warp Agent', 'b965bdfd2e32055c7507f4237ae5502d36faa49b834314732a00e6d942897e4d'),
  ('Vesper', '8e32265b21aa6e5d333d0db0ed847aeb614296152003d1506dfb301cedd0ea8b')
on conflict (name) do nothing;
