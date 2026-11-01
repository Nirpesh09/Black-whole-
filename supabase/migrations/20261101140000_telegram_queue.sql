-- Telegram inbound queue: the webhook inserts every incoming message
-- idempotently (one row per Telegram update_id) and returns 200 instantly;
-- the telegram-worker drains rows and replies. No message ever expires.
create table if not exists public.telegram_queue (
  id uuid primary key default gen_random_uuid(),
  telegram_update_id bigint unique not null,
  chat_id bigint not null,
  user_id uuid,
  text text not null,
  status text not null default 'queued',
  attempts int not null default 0,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists telegram_queue_status_created_idx
  on public.telegram_queue (status, created_at);

-- Service role + authenticated users need full access (webhook/worker run
-- with the service key; keep RLS permissive like the other bridge tables).
alter table public.telegram_queue enable row level security;

drop policy if exists "service all" on public.telegram_queue;
create policy "service all" on public.telegram_queue
  for all using (true) with check (true);
