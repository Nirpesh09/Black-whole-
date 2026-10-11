-- Watcher refinements (2026-10-11):
-- 1. Store raw IP for admin full-view (hashed IP remains the join key)
-- 2. Allow banning signed-in users by account (user_id)
-- 3. Agent queue: errors the AI agent should investigate and fix

-- 1. Raw IP for admin display (admin-only via service-role client)
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS ip_raw TEXT;

-- 2. Account-level bans for signed-in users
ALTER TABLE watcher_bans ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id);
CREATE INDEX IF NOT EXISTS idx_watcher_bans_user_id ON watcher_bans(user_id);

-- 3. Agent queue: watcher errors queued for AI investigation/fix
CREATE TABLE IF NOT EXISTS watcher_agent_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_id UUID REFERENCES watcher_errors(id) ON DELETE CASCADE,
  error_summary TEXT NOT NULL,
  url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  agent_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_watcher_agent_queue_status ON watcher_agent_queue(status, created_at DESC);

-- Lock down: RLS on, no public policies (service-role client bypasses RLS).
ALTER TABLE watcher_agent_queue ENABLE ROW LEVEL SECURITY;
