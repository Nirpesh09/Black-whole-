-- Watcher system: visitor tracking, error detection, ban management.
-- IPs are stored as one-way SHA-256 hashes; only masked versions are shown.

CREATE TABLE IF NOT EXISTS visitor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash TEXT NOT NULL,
  ip_display TEXT,
  user_agent TEXT,
  browser TEXT,
  os TEXT,
  device TEXT,
  country TEXT,
  city TEXT,
  first_seen TIMESTAMPTZ DEFAULT NOW(),
  last_seen TIMESTAMPTZ DEFAULT NOW(),
  page_views INT DEFAULT 1,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  risk_score INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_ip_hash ON visitor_sessions(ip_hash);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_last_seen ON visitor_sessions(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_user_id ON visitor_sessions(user_id);

CREATE TABLE IF NOT EXISTS watcher_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id UUID REFERENCES visitor_sessions(id) ON DELETE SET NULL,
  error_type TEXT NOT NULL,
  message TEXT NOT NULL,
  stack TEXT,
  url TEXT,
  auto_fix_attempted BOOLEAN DEFAULT FALSE,
  auto_fix_result TEXT,
  notified_admin BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_watcher_errors_created ON watcher_errors(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_watcher_errors_type ON watcher_errors(error_type);

CREATE TABLE IF NOT EXISTS watcher_bans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash TEXT NOT NULL UNIQUE,
  ip_display TEXT,
  reason TEXT NOT NULL,
  banned_by TEXT NOT NULL DEFAULT 'admin',
  banned_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_watcher_bans_ip_hash ON watcher_bans(ip_hash);

ALTER TABLE visitor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE watcher_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE watcher_bans ENABLE ROW LEVEL SECURITY;

-- Defense in depth: server functions use the service-role client (bypasses RLS).
-- These policies cover direct client access if it ever happens.
DROP POLICY IF EXISTS "watcher_public_insert_sessions" ON visitor_sessions;
CREATE POLICY "watcher_public_insert_sessions"
  ON visitor_sessions FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "watcher_public_insert_errors" ON watcher_errors;
CREATE POLICY "watcher_public_insert_errors"
  ON watcher_errors FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "watcher_public_read_bans" ON watcher_bans;
CREATE POLICY "watcher_public_read_bans"
  ON watcher_bans FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "watcher_admin_all_sessions" ON visitor_sessions;
CREATE POLICY "watcher_admin_all_sessions"
  ON visitor_sessions FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'))
  WITH CHECK (has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "watcher_admin_all_errors" ON watcher_errors;
CREATE POLICY "watcher_admin_all_errors"
  ON watcher_errors FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'))
  WITH CHECK (has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "watcher_admin_all_bans" ON watcher_bans;
CREATE POLICY "watcher_admin_all_bans"
  ON watcher_bans FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'))
  WITH CHECK (has_role(auth.uid(), 'admin'));
