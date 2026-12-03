-- Stripe processed-event ids (payment-webhook security audit, 2026-12-03).
--
-- Stripe redelivers a webhook event until it gets a 2xx, and retries for
-- days, so a replayed checkout.session.completed must never grant twice.
-- The stripe-webhook edge function claims every event id in this table
-- BEFORE granting (insert; a unique-violation means "already processed"
-- and grants nothing). If the grant itself fails, the claim is released
-- again so Stripe's retry can grant instead of losing a paid purchase.
-- If this table does not exist, the webhook answers 502 and Stripe retries
-- — it never grants without the idempotency record.
--
-- Apply by hand in Lovable Cloud -> SQL editor (repo migrations are not
-- auto-applied), then publish. Until it exists, Stripe fulfilment is
-- paused (502 + retry), not double-granting.
--
-- Service role only: event ids are internal bookkeeping, never client data.

CREATE TABLE IF NOT EXISTS public.stripe_processed_events (
  event_id TEXT NOT NULL PRIMARY KEY,
  event_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.stripe_processed_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stripe processed events are service role only" ON public.stripe_processed_events;
CREATE POLICY "stripe processed events are service role only" ON public.stripe_processed_events
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.stripe_processed_events FROM anon, authenticated;

CREATE INDEX IF NOT EXISTS stripe_processed_events_created_idx
  ON public.stripe_processed_events (created_at);
