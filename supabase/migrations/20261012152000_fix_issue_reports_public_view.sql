-- Fix: make issue_reports_public readable by the anon backup monitor.
-- The view was enforcing invoker RLS (the issue_reports table has no public
-- policies), so the 5-min backup poll saw zero rows even when reports existed.
-- Keep the view email-free: no reporter PII is exposed here.
CREATE OR REPLACE VIEW public.issue_reports_public WITH (security_invoker = false) AS
SELECT id, created_at, page_url, description, auto_diagnosis, notify_email_sent, status
FROM public.issue_reports;

GRANT SELECT ON public.issue_reports_public TO anon, authenticated;
