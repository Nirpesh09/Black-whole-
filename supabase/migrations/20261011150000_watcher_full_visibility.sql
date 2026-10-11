-- Watcher full-visibility extension (2026-10-11):
-- 1. Page view tracking: every route visit with timing
-- 2. User action tracking: key events (project created, build started, publish, etc.)

CREATE TABLE IF NOT EXISTS watcher_page_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id UUID REFERENCES visitor_sessions(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  referrer TEXT,
  load_time_ms INT,
  duration_ms INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_watcher_page_views_visitor ON watcher_page_views(visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_watcher_page_views_path ON watcher_page_views(path, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_watcher_page_views_created ON watcher_page_views(created_at DESC);
ALTER TABLE watcher_page_views ENABLE ROW LEVEL SECURITY;
-- Public insert (service-role client bypasses RLS); no public read policies.

CREATE TABLE IF NOT EXISTS watcher_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id UUID REFERENCES visitor_sessions(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  path TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_watcher_actions_visitor ON watcher_actions(visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_watcher_actions_action ON watcher_actions(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_watcher_actions_created ON watcher_actions(created_at DESC);
ALTER TABLE watcher_actions ENABLE ROW LEVEL SECURITY;
-- Public insert only via service-role client; no public read.
