# black whole: 24/7 site watcher

Keeps an eye on every page of https://blackwhole.online around the clock and emails
the owner (parulnirpesh@gmail.com, via Resend) the moment something breaks.
Runs on GitHub Actions, so it keeps working even if the website itself — or any
AI assistant behind it — is down or out of credits.

## What it watches

1. `scripts/site-watch.mjs` — runs every 10 minutes (`.github/workflows/site-watch.yml`).
   Crawls every URL in the sitemap plus key routes and API endpoints. Flags
   non-200 responses, error text rendered on pages, empty pages, timeouts and
   pages slower than 6s. One alert email per problem set, re-alerting at most
   every 6 hours; a single "recovered" email when everything is healthy again.
2. `src/lib/user-error-reporter.ts` — runs in every visitor's browser. Reports
   JS errors, unhandled rejections, 5xx API responses, failed asset loads and
   crash screens to `POST /api/report-error`. One email per distinct error
   (fingerprinted; IDs and numbers stripped so the same bug groups together),
   re-alerting at most every 6 hours. Extension noise, ad scripts, offline
   users and stale-tab chunk errors are filtered out.
3. `POST /api/site-alert` — receives crawler results (header `x-watch-secret`)
   and sends the alert email through the Lovable → Resend gateway.

## Required secrets

* `WATCH_SECRET` — shared secret, set in BOTH:
  * GitHub: repo Settings → Secrets and actions → Actions secrets
  * Lovable: project Settings → Build secrets
* `RESEND_API_KEY` (GitHub Actions secret, optional but recommended) — fallback
  so the alert can still be emailed directly through Resend when the site
  itself is unreachable.
* `LOVABLE_API_KEY` + `RESEND_API_KEY` — already configured in Lovable (used by
  the site's other emails).

## Test it

Actions tab → `site-watch` workflow → "Run workflow" (works on demand), or:

```bash
SITE_URL=https://blackwhole.online node scripts/site-watch.mjs
```

## Database

`supabase/migrations/20261011000000_site_watch.sql` creates
`site_error_events` and `site_watch_state` (RLS-locked; service role only).
