-- Voice agent long-term memory: one row per user, holding the short facts
-- the orb has learned about THAT user (name, business, preferences).
-- Strictly per-user: keyed by user_id, RLS restricts every row to its
-- owner, and the voice brain only ever reads/writes through the owner's
-- own authenticated session.
create table if not exists public.voice_agent_memory (
  user_id uuid primary key references auth.users (id) on delete cascade,
  facts text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.voice_agent_memory enable row level security;

drop policy if exists "voice memory: read own" on public.voice_agent_memory;
create policy "voice memory: read own"
  on public.voice_agent_memory for select
  using (auth.uid() = user_id);

drop policy if exists "voice memory: insert own" on public.voice_agent_memory;
create policy "voice memory: insert own"
  on public.voice_agent_memory for insert
  with check (auth.uid() = user_id);

drop policy if exists "voice memory: update own" on public.voice_agent_memory;
create policy "voice memory: update own"
  on public.voice_agent_memory for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.voice_agent_memory to authenticated;
