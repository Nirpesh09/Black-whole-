-- Watcher: identity hints for the admin Users page.
-- Stores the visitor's display name + email (from their Supabase session)
-- so the admin can see real names without extra lookups.

ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS user_email TEXT;
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_user_email ON visitor_sessions(user_email);
