
-- updated_at helper
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- PROFILES
CREATE TABLE public.profiles (
  id UUID NOT NULL PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO anon;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT TO anon, authenticated USING (is_public = true);
CREATE POLICY "Users manage own profile" ON public.profiles FOR ALL TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- CREDITS
CREATE TABLE public.credits (
  user_id UUID NOT NULL PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 0,
  last_daily_claim DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.credits TO authenticated;
GRANT ALL ON public.credits TO service_role;
ALTER TABLE public.credits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own credits" ON public.credits FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER credits_updated_at BEFORE UPDATE ON public.credits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- CREDIT LEDGER
CREATE TABLE public.credit_ledger (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.credit_ledger TO authenticated;
GRANT ALL ON public.credit_ledger TO service_role;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own ledger" ON public.credit_ledger FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own ledger" ON public.credit_ledger FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- PROJECTS
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Untitled Project',
  slug TEXT UNIQUE,
  prompt TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  published BOOLEAN NOT NULL DEFAULT false,
  published_html TEXT,
  preview_html TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT SELECT ON public.projects TO anon;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Published projects are public" ON public.projects FOR SELECT USING (published = true);
CREATE POLICY "Users manage own projects" ON public.projects FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER projects_updated_at BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX projects_user_id_idx ON public.projects(user_id);
CREATE INDEX projects_published_idx ON public.projects(published) WHERE published = true;

-- MESSAGES
CREATE TABLE public.messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT,
  parts JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own messages" ON public.messages FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX messages_project_id_idx ON public.messages(project_id);
-- ===== ROLES (for owner/admin panel) =====
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'user');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- ===== REFERRALS =====
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE;

CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  referrer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (referred_id)
);
GRANT SELECT, INSERT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users see referrals they are part of" ON public.referrals;
CREATE POLICY "Users see referrals they are part of" ON public.referrals
  FOR SELECT TO authenticated
  USING (auth.uid() = referrer_id OR auth.uid() = referred_id);-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

-- ── Subscriptions ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'free',
  plan TEXT NOT NULL DEFAULT 'free',
  current_period_end TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own sub" ON public.subscriptions
  FOR SELECT USING (auth.uid() = user_id);
CREATE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── Agents ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  instructions TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agents TO authenticated;
GRANT ALL ON public.agents TO service_role;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own agents" ON public.agents
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_agents_updated_at BEFORE UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── Agent automations ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agent_automations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  trigger_config JSONB,
  action_config JSONB,
  status TEXT NOT NULL DEFAULT 'active',
  last_run TIMESTAMP WITH TIME ZONE,
  next_run TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_automations TO authenticated;
GRANT ALL ON public.agent_automations TO service_role;
ALTER TABLE public.agent_automations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own automations" ON public.agent_automations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_agent_automations_updated_at BEFORE UPDATE ON public.agent_automations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── Agent runs ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agent_runs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  automation_id UUID REFERENCES public.agent_automations(id) ON DELETE SET NULL,
  summary TEXT,
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_runs TO authenticated;
GRANT ALL ON public.agent_runs TO service_role;
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own runs" ON public.agent_runs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);-- 1) credit_ledger: users must not insert their own ledger entries (server-side only)
DROP POLICY IF EXISTS "Users insert own ledger" ON public.credit_ledger;

-- 2) credits: users may only read their own balance, never mutate it
DROP POLICY IF EXISTS "Users manage own credits" ON public.credits;
CREATE POLICY "Users read own credits"
  ON public.credits
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 3) profiles: remove public exposure of plan/referral_code.
DROP POLICY IF EXISTS "Profiles are publicly readable" ON public.profiles;-- Agent memory: persistent learnings the agent accumulates across runs
CREATE TABLE IF NOT EXISTS public.agent_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'note',
  content text NOT NULL,
  importance int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_memory TO authenticated;
GRANT ALL ON public.agent_memory TO service_role;

ALTER TABLE public.agent_memory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own agent memory"
ON public.agent_memory
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Add output + tokens columns to agent_runs for richer metrics if missing
ALTER TABLE public.agent_runs ADD COLUMN IF NOT EXISTS output text;
ALTER TABLE public.agent_runs ADD COLUMN IF NOT EXISTS duration_ms int;CREATE TABLE public.agent_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'user',
  content text,
  tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  reasoning_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  mentioned_project_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_messages TO authenticated;
GRANT ALL ON public.agent_messages TO service_role;
ALTER TABLE public.agent_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own agent messages" ON public.agent_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_agent_messages_agent ON public.agent_messages(agent_id, created_at);

CREATE TABLE public.agent_generated_sites (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id uuid REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id uuid,
  prompt text NOT NULL,
  generated_code text NOT NULL,
  code_type text NOT NULL DEFAULT 'html',
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_generated_sites TO authenticated;
GRANT ALL ON public.agent_generated_sites TO service_role;
ALTER TABLE public.agent_generated_sites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users access own generated sites" ON public.agent_generated_sites
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_agent_generated_sites_agent ON public.agent_generated_sites(agent_id, created_at);-- Encryption support for agent_secrets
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
  for each row execute function public.update_updated_at_column();ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS enabled_skills text[] NOT NULL DEFAULT ARRAY['web_search','generate_app']::text[];ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}'::jsonb;-- Enums
DO $$ BEGIN
  CREATE TYPE public.account_status AS ENUM ('active','suspended','banned');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.fraud_status AS ENUM ('pending','legitimate','banned');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 1) account_moderation
CREATE TABLE public.account_moderation (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  status public.account_status NOT NULL DEFAULT 'active',
  suspended_until TIMESTAMPTZ,
  reason TEXT,
  auto_unsuspend BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_moderation TO authenticated;
GRANT ALL ON public.account_moderation TO service_role;
ALTER TABLE public.account_moderation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own moderation" ON public.account_moderation
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins read all moderation" ON public.account_moderation
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins write moderation" ON public.account_moderation
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2) admin_audit_log
CREATE TABLE public.admin_audit_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  admin_id UUID NOT NULL,
  action TEXT NOT NULL,
  target_user_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.admin_audit_log TO authenticated;
GRANT ALL ON public.admin_audit_log TO service_role;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read audit log" ON public.admin_audit_log
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins insert audit log" ON public.admin_audit_log
  FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin') AND admin_id = auth.uid());

-- 3) activity_log
CREATE TABLE public.activity_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  action_type TEXT NOT NULL,
  ip TEXT,
  country TEXT,
  user_agent TEXT,
  success BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.activity_log TO authenticated;
GRANT ALL ON public.activity_log TO service_role;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users insert own activity" ON public.activity_log
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users read own activity" ON public.activity_log
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins read all activity" ON public.activity_log
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX activity_log_user_created_idx ON public.activity_log (user_id, created_at DESC);
CREATE INDEX activity_log_action_idx ON public.activity_log (action_type, created_at DESC);

-- 4) fraud_flags
CREATE TABLE public.fraud_flags (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  rule TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.fraud_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.fraud_flags TO authenticated;
GRANT ALL ON public.fraud_flags TO service_role;
ALTER TABLE public.fraud_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage fraud flags" ON public.fraud_flags
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 5) warp_master_log
CREATE TABLE public.warp_master_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  command TEXT NOT NULL,
  change_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  commit_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.warp_master_log TO authenticated;
GRANT ALL ON public.warp_master_log TO service_role;
ALTER TABLE public.warp_master_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage warp master log" ON public.warp_master_log
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- updated_at trigger for account_moderation
CREATE TRIGGER update_account_moderation_updated_at
  BEFORE UPDATE ON public.account_moderation
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed: grant admin to the owner account if it exists.
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role FROM auth.users WHERE email = 'parulnirpesh@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;-- ============================================================
-- SECURITY HARDENING — fixes all 4 Supabase linter warnings
-- ============================================================

-- ── 1. webhook_events ────────────────────────────────────────────
-- Table has RLS enabled but zero policies.  It is strictly a backend
-- (service_role) table — no authenticated or anon user should ever
-- touch it.  Adding a RESTRICTIVE deny-all policy makes the intent
-- explicit and silences the linter.
DROP POLICY IF EXISTS "No client access to webhook events" ON public.webhook_events;
CREATE POLICY "No client access to webhook events"
  ON public.webhook_events
  AS RESTRICTIVE
  FOR ALL
  TO authenticated, anon
  USING (false)
  WITH CHECK (false);


-- ── 2. user_roles — lock down write paths ────────────────────────
-- The existing SELECT policy is correct (users read their own role).
-- Only service_role (which bypasses RLS) may insert / update / delete
-- roles.  Adding RESTRICTIVE deny policies for every write operation
-- prevents any direct client promotion/demotion attempt.
DROP POLICY IF EXISTS "Deny user_roles insert"  ON public.user_roles;
CREATE POLICY "Deny user_roles insert"
  ON public.user_roles
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "Deny user_roles update" ON public.user_roles;
CREATE POLICY "Deny user_roles update"
  ON public.user_roles
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (false);

DROP POLICY IF EXISTS "Deny user_roles delete" ON public.user_roles;
CREATE POLICY "Deny user_roles delete"
  ON public.user_roles
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (false);


-- ── 3 & 4. SECURITY DEFINER function hardening ───────────────────
--
-- has_role(): every call site is has_role(auth.uid(), <role>), meaning
-- the function always queries the *caller's own* user_roles row.
-- SECURITY INVOKER is safe here because:
--   • the caller already has a SELECT policy for their own row
--   • switching removes the elevated-privilege window entirely
--
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- update_updated_at_column() is a trigger function — the DB engine
-- invokes it automatically; end-users have no business calling it
-- directly.  Revoke the broad PUBLIC grant.
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public;

-- Strip the implicit PUBLIC (covers anon) execute grant from both
-- functions so neither appears in the linter findings.
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column()             FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role)        FROM PUBLIC;

-- Re-grant exactly what is needed:
--   • has_role: authenticated (used in RLS policies) + service_role
--   • update_updated_at_column: service_role only (triggers run via
--     the engine, not through user execute grants)
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_updated_at_column()      TO service_role;
