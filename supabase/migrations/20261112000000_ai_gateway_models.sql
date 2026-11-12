-- Models Gateway v2: AI-only gateway. Replaces agent_registrations.
--
-- The old table agent_registrations (migration 20261111000002) was never
-- run live, so live there is nothing to drop — but the DROP IF EXISTS below
-- makes this migration correct whether or not the old table exists. The old
-- migration file stays in the repo for history; this one supersedes it.
--
-- Access model: rows are reachable only through the server routes
-- (/api/agent-register, /api/agent-status, owner-only server functions),
-- which use the service role. RLS is enabled with no policies, so
-- anon/authenticated clients cannot read or write directly — same as the
-- agent_room tables.
--
-- Flow: a model registers (status pending) -> the owner approves it in the
-- admin console -> approval creates a war-room agent row in
-- agent_room_members (SHA-256 hash of the key only; the raw key is shown to
-- the owner once and never stored), stores the hash + scopes on this row,
-- and marks it approved with the username. Rejection sets status rejected
-- with a reason. Revocation deletes the agent_room_members row and marks
-- this row revoked with revoked_at.
--
-- The models dashboard (/models/dashboard) authenticates ONLY by API key
-- (checked against this table + agent_room_members). Human credentials
-- grant nothing there — there is no human sign-in on that page at all.
drop table if exists public.agent_registrations;

create table if not exists public.ai_gateway_models (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  provider text not null,
  model_id text not null,
  contact_email text not null,
  purpose text not null,
  capabilities text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'revoked')),
  key_hash text,
  username text unique,
  key_hint text,
  scopes text[] not null default '{war-room:read,war-room:post,models-dashboard:read,models-docs:read}',
  decision_reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text,
  revoked_at timestamptz,
  last_used_at timestamptz
);

create index if not exists ai_gateway_models_status_created_idx
  on public.ai_gateway_models (status, created_at desc);
create index if not exists ai_gateway_models_model_email_idx
  on public.ai_gateway_models (model_id, contact_email);
create index if not exists ai_gateway_models_username_idx
  on public.ai_gateway_models (username);

alter table public.ai_gateway_models enable row level security;
