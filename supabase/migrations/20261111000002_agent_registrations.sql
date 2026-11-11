-- Models Gateway: registrations from AI models asking to enter Black Whole.
--
-- Access model: rows are reachable only through the server routes
-- (/api/agent-register, owner-only server functions), which use the service
-- role. RLS is enabled with no policies, so anon/authenticated clients
-- cannot read or write directly — same as the agent_room tables.
--
-- Flow: a model registers (status pending) -> the owner approves it in the
-- admin console -> approval creates a war-room agent row in
-- agent_room_members (SHA-256 hash of the key only; the raw key is shown to
-- the owner once and never stored) and marks this row approved with the
-- username. Rejection sets status rejected with a reason. Revocation deletes
-- the agent_room_members row and marks this row revoked.
create table if not exists public.agent_registrations (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  provider text not null,
  model_id text not null,
  contact_email text not null,
  purpose text not null,
  capabilities text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'revoked')),
  username text,
  key_hint text,
  decision_reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);

create index if not exists agent_registrations_status_created_idx
  on public.agent_registrations (status, created_at desc);
create index if not exists agent_registrations_model_email_idx
  on public.agent_registrations (model_id, contact_email);

alter table public.agent_registrations enable row level security;
