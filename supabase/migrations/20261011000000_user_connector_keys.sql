-- User connector API keys (BYOK for GitHub, Stripe, Notion, Linear).
-- Strict owner-only access. Keys are the user's own, stored in their own DB.

create table if not exists public.user_connector_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  github_token text,
  github_connected_at timestamptz,
  github_username text,
  stripe_key text,
  stripe_connected_at timestamptz,
  notion_token text,
  notion_connected_at timestamptz,
  linear_key text,
  linear_connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_connector_keys enable row level security;

drop policy if exists "Users manage own connector keys" on public.user_connector_keys;
create policy "Users manage own connector keys"
  on public.user_connector_keys for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
