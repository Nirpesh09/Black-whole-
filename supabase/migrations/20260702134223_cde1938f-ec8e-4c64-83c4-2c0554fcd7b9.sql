-- Encryption support for agent_secrets
create extension if not exists pgcrypto with schema extensions;

-- ============ AGENTS (existing) — add spec columns ============
alter table public.agents add column if not exists description text;
alter table public.agents add column if not exists instructions text;
alter table public.agents add column if not exists personality text default 'professional';
alter table public.agents add column if not exists status text default 'active';
alter table public.agents add column if not exists reasoning_level text default 'advanced';
alter table public.agents add column if not exists updated_at timestamptz not null default now();

-- ============ AGENT_THREADS (new) ============
create table if not exists public.agent_threads(
  id uuid primary key default gen_random_uuid(),
  agent_id uuid references public.agents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.agent_threads to authenticated;
grant all on public.agent_threads to service_role;
alter table public.agent_threads enable row level security;
drop policy if exists "Users manage own threads" on public.agent_threads;
create policy "Users manage own threads" on public.agent_threads
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============ AGENT_MESSAGES (existing) — add spec columns ============
alter table public.agent_messages add column if not exists thread_id uuid references public.agent_threads(id) on delete cascade;
alter table public.agent_messages add column if not exists intent_classification text;
alter table public.agent_messages add column if not exists reasoning_chain jsonb;
alter table public.agent_messages add column if not exists tools_used text[];
create index if not exists idx_agent_messages_thread on public.agent_messages(thread_id, created_at);

-- ============ AGENT_MEMORY (existing) — add spec columns ============
alter table public.agent_memory add column if not exists memory_type text;
alter table public.agent_memory add column if not exists relevance_score decimal;
alter table public.agent_memory add column if not exists last_used_at timestamptz;

-- ============ AGENT_AUTOMATIONS (existing) — add spec columns ============
alter table public.agent_automations add column if not exists trigger_config jsonb;
alter table public.agent_automations add column if not exists action_config jsonb;
alter table public.agent_automations add column if not exists next_run timestamptz;
alter table public.agent_automations add column if not exists run_count integer default 0;

-- ============ AGENT_CONNECTORS (new) ============
create table if not exists public.agent_connectors(
  id uuid primary key default gen_random_uuid(),
  agent_id uuid references public.agents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  connector_name text not null,
  connector_type text not null,
  auth_credentials_encrypted text,
  status text default 'disconnected',
  connected_at timestamptz,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.agent_connectors to authenticated;
grant all on public.agent_connectors to service_role;
alter table public.agent_connectors enable row level security;
drop policy if exists "Users manage own connectors" on public.agent_connectors;
create policy "Users manage own connectors" on public.agent_connectors
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============ AGENT_GENERATED_APPS (new) ============
create table if not exists public.agent_generated_apps(
  id uuid primary key default gen_random_uuid(),
  agent_id uuid references public.agents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid references public.agent_threads(id) on delete cascade,
  project_id uuid,
  prompt text not null,
  generated_code text not null,
  code_type text default 'html',
  version integer default 1,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.agent_generated_apps to authenticated;
grant all on public.agent_generated_apps to service_role;
alter table public.agent_generated_apps enable row level security;
drop policy if exists "Users access own generated apps" on public.agent_generated_apps;
create policy "Users access own generated apps" on public.agent_generated_apps
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============ AGENT_SECRETS (new) ============
create table if not exists public.agent_secrets(
  id uuid primary key default gen_random_uuid(),
  agent_id uuid references public.agents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  secret_name text not null,
  secret_value_encrypted text not null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.agent_secrets to authenticated;
grant all on public.agent_secrets to service_role;
alter table public.agent_secrets enable row level security;
drop policy if exists "Users manage own secrets" on public.agent_secrets;
create policy "Users manage own secrets" on public.agent_secrets
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============ AGENT_ACTION_LOG (new) ============
create table if not exists public.agent_action_log(
  id uuid primary key default gen_random_uuid(),
  agent_id uuid references public.agents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid references public.agent_threads(id) on delete cascade,
  tool_name text not null,
  input_params jsonb,
  output_result jsonb,
  success boolean not null,
  error_message text,
  executed_at timestamptz not null default now()
);
grant select, insert on public.agent_action_log to authenticated;
grant all on public.agent_action_log to service_role;
alter table public.agent_action_log enable row level security;
drop policy if exists "Users view own action log" on public.agent_action_log;
create policy "Users view own action log" on public.agent_action_log
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users insert own action log" on public.agent_action_log;
create policy "Users insert own action log" on public.agent_action_log
  for insert to authenticated with check (auth.uid() = user_id);

-- ============ WEBHOOK_EVENTS (new, backend-only) ============
create table if not exists public.webhook_events(
  id uuid primary key default gen_random_uuid(),
  connector_id uuid references public.agent_connectors(id) on delete cascade,
  payload jsonb,
  processed boolean default false,
  received_at timestamptz not null default now()
);
grant all on public.webhook_events to service_role;
alter table public.webhook_events enable row level security;

-- ============ updated_at triggers ============
drop trigger if exists update_agent_threads_updated_at on public.agent_threads;
create trigger update_agent_threads_updated_at before update on public.agent_threads
  for each row execute function public.update_updated_at_column();
drop trigger if exists update_agents_updated_at on public.agents;
create trigger update_agents_updated_at before update on public.agents
  for each row execute function public.update_updated_at_column();