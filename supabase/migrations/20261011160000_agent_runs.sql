-- Agent background runs: lets the agent keep working server-side after the
-- client disconnects. The client polls agent_runs for progress and resumes on
-- reconnect. Only the service-role client reads/writes this table.
CREATE TABLE IF NOT EXISTS agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  user_id UUID NOT NULL,
  prompt TEXT NOT NULL,
  model TEXT,
  status TEXT NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'completed', 'failed', 'stopped')),
  current_step TEXT,
  timeline JSONB NOT NULL DEFAULT '[]',
  progress JSONB NOT NULL DEFAULT '{}',
  result_summary TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_project_status
  ON agent_runs (project_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_runs_user
  ON agent_runs (user_id, updated_at DESC);

ALTER TABLE agent_runs ENABLE ROW LEVEL SECURITY;

-- No direct client access; the service-role server client bypasses RLS.
DROP POLICY IF EXISTS agent_runs_no_client ON agent_runs;
CREATE POLICY agent_runs_no_client ON agent_runs FOR ALL USING (false);
