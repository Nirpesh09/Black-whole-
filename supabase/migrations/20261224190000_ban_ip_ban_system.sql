-- Unified ban + IP-ban system (2026-12-24).
-- Additive + idempotent: safe to run on the live DB, safe to re-run.
-- Creates ip_bans / banned_emails / user_ip_history, backfills columns the
-- ban code already assumes on watcher_bans / visitor_sessions /
-- account_moderation / admin_audit_log (schema drift repair), locks every
-- table to the service role (no anon/authenticated access).
-- Rollback: DROP TABLE ip_bans, banned_emails, user_ip_history; (added
-- columns are harmless to keep).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── IP / subnet bans ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ip_bans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_hash TEXT NOT NULL UNIQUE,          -- sha256("watcher:" || ip-or-subnet)
  scope TEXT NOT NULL DEFAULT 'ip' CHECK (scope IN ('ip','subnet24','subnet64')),
  ip_raw TEXT NOT NULL,                     -- exact IP or subnet CIDR, admin-only table
  ip_display TEXT,
  reason TEXT NOT NULL,
  expires_at TIMESTAMPTZ,
  created_by UUID,
  user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ip_bans_match_hash ON public.ip_bans(match_hash);
CREATE INDEX IF NOT EXISTS idx_ip_bans_user_id ON public.ip_bans(user_id);

-- ── Email bans (no re-signup with a banned account's email) ────────────────
CREATE TABLE IF NOT EXISTS public.banned_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash TEXT NOT NULL UNIQUE,
  email_display TEXT,
  user_id UUID,
  reason TEXT NOT NULL,
  expires_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Account IP history (recorded at sign-up + every login) ─────────────────
CREATE TABLE IF NOT EXISTS public.user_ip_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  ip_hash TEXT NOT NULL,
  ip_raw TEXT NOT NULL,
  ip_display TEXT,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  login_count INT NOT NULL DEFAULT 1,
  UNIQUE (user_id, ip_hash)
);
CREATE INDEX IF NOT EXISTS idx_user_ip_history_user ON public.user_ip_history(user_id, last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_user_ip_history_hash ON public.user_ip_history(ip_hash);

-- ── Drift repair: columns existing ban code already assumes ────────────────
CREATE TABLE IF NOT EXISTS public.account_moderation (
  user_id UUID PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned')),
  reason TEXT,
  suspended_until TIMESTAMPTZ,
  auto_unsuspend BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.account_moderation ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE public.account_moderation ADD COLUMN IF NOT EXISTS suspended_until TIMESTAMPTZ;
ALTER TABLE public.account_moderation ADD COLUMN IF NOT EXISTS auto_unsuspend BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.account_moderation ADD COLUMN IF NOT EXISTS updated_by UUID;
ALTER TABLE public.account_moderation ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.watcher_bans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash TEXT NOT NULL UNIQUE,
  ip_display TEXT,
  reason TEXT NOT NULL,
  banned_by TEXT NOT NULL DEFAULT 'admin',
  banned_by_user_id UUID,
  user_id UUID,
  user_email TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.watcher_bans ADD COLUMN IF NOT EXISTS ip_display TEXT;
ALTER TABLE public.watcher_bans ADD COLUMN IF NOT EXISTS banned_by TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE public.watcher_bans ADD COLUMN IF NOT EXISTS banned_by_user_id UUID;
ALTER TABLE public.watcher_bans ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.watcher_bans ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE public.watcher_bans ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
-- upsert(onConflict ip_hash) needs the unique constraint; add if missing.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'watcher_bans_ip_hash_key') THEN
    BEGIN
      ALTER TABLE public.watcher_bans ADD CONSTRAINT watcher_bans_ip_hash_key UNIQUE (ip_hash);
    EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
    END;
  END IF;
END $$;

ALTER TABLE public.visitor_sessions ADD COLUMN IF NOT EXISTS ip_raw TEXT;
ALTER TABLE public.visitor_sessions ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE public.visitor_sessions ADD COLUMN IF NOT EXISTS user_email TEXT;

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID,
  action TEXT NOT NULL,
  target_user_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON public.admin_audit_log(created_at DESC);

-- ── Lock down: service role only ────────────────────────────────────────────
ALTER TABLE public.ip_bans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banned_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_ip_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_moderation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ip_bans, public.banned_emails, public.user_ip_history,
  public.account_moderation, public.admin_audit_log FROM anon, authenticated;
GRANT ALL ON public.ip_bans, public.banned_emails, public.user_ip_history,
  public.account_moderation, public.admin_audit_log TO service_role;
-- watcher_bans: drop the old public-read policy if it survived.
DROP POLICY IF EXISTS "watcher_public_read_bans" ON public.watcher_bans;

NOTIFY pgrst, 'reload schema';
