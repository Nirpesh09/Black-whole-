-- Prune RETIRED/LIMITED Google model families from stored BYOK model lists
-- and re-rank so the newest stable flash is the first (default) entry.
--
-- Per Google's deprecations page (ai.google.dev/gemini-api/docs/deprecations,
-- Oct 2026): gemini-2.0 shut down 2026-06-01; gemini-2.5 GA models are
-- limited to legacy users (normal API keys get 404); gemini-3-pro-preview
-- shut down 2026-03-09; gemini-3.1-flash-lite-preview shut down 2026-05-25.
-- The old default selection (gemini-2.5-flash, first stored entry) therefore
-- 404'd on every build. Google recommends 3.5 Flash-Lite / 3.8 Flash for new
-- projects.
--
-- NOTE: repo migrations are NOT auto-applied by Lovable — this must also be
-- run by hand in the Lovable Cloud SQL editor (see 20261012170000 lesson).

WITH pruned AS (
  SELECT
    c.id AS conn_id,
    m,
    COALESCE((regexp_match(m, '^gemini-([0-9]+)[.]?([0-9]+)?-flash$'))[1], '0')::int AS maj,
    COALESCE((regexp_match(m, '^gemini-([0-9]+)[.]?([0-9]+)?-flash$'))[2], '0')::int AS minr
  FROM user_provider_connections c
  CROSS JOIN jsonb_array_elements_text(c.available_models) AS m
  WHERE c.provider = 'google'
    AND c.available_models IS NOT NULL
    -- non-chat families (same rule as the 20261013000000 cleanup)
    AND m !~ '(-tts|-transcribe|-realtime|-image|image-|nano-banana|lyria|^imagen|^veo|robotics|computer-use|antigravity|embedding|learnlm|-aqa|^aqa)'
    -- retired / limited families
    AND m !~ '^gemini-2\.'
    AND m NOT IN ('gemini-3-pro-preview', 'gemini-3.1-flash-lite-preview')
),
ranked AS (
  SELECT
    conn_id,
    m,
    maj,
    minr,
    CASE
      WHEN maj > 0 THEN 0                    -- newest concrete stable flash
      WHEN m = 'gemini-flash-latest' THEN 1
      WHEN m ~ '-latest$' THEN 2
      WHEN m ~ 'flash' AND m !~ 'lite|thinking' THEN 3
      WHEN m ~ 'pro' THEN 4
      ELSE 5
    END AS rank
  FROM pruned
),
agg AS (
  SELECT conn_id, jsonb_agg(to_jsonb(m) ORDER BY rank ASC, maj DESC, minr DESC, m DESC) AS list
  FROM ranked
  GROUP BY conn_id
)
UPDATE user_provider_connections c
SET available_models = COALESCE(a.list, '[]'::jsonb)
FROM agg a
WHERE c.id = a.conn_id;
