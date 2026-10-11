-- AI-verified issue reports: track the reporter and the AI's verdict.
-- Flow: user (signed in) submits -> AI checks if it's a real issue ->
-- if verified, owner + reporter get Resend emails.

alter table public.issue_reports
  add column if not exists user_id uuid,
  add column if not exists ai_verdict text not null default 'pending',
  add column if not exists ai_reason text not null default '';

create index if not exists issue_reports_user_idx
  on public.issue_reports (user_id, created_at desc);

-- The tightened INSERT policy from the previous migration stays, but it
-- must allow the server to set user_id. Service role bypasses RLS anyway.
