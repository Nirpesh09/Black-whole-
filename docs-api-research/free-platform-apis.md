# Free platform / database / email / monitoring / weather APIs (verified Nov 2026)

Card column = only what the official page stated. "Not stated" is not the same as "no card".

| Provider | Key unlocks | Free quota | Card? | API base |
|---|---|---|---|---|
| Supabase | Postgres, Auth, Storage, Realtime, Edge Fns | 500MB DB, 50k MAU, unlimited API req, 1GB storage, 2 projects | not stated | https://<ref>.supabase.co/rest/v1 |
| Neon | Serverless Postgres | 100 projects, 100 CU-hrs/mo, 1GB/project, permanent | NO | https://console.neon.tech/api/v2 |
| Turso | SQLite/libSQL edge | 100 DBs, 5GB, 500M row reads, permanent | NO | https://api.turso.tech/v1 |
| Upstash Redis | Serverless Redis | 250MB, 500k cmd/mo (DB deleted after 3 days unless claimed) | NO | https://<db>.upstash.io |
| Cloudflare KV | Global KV | 100k reads/day, 1k writes/day, 1GB | not stated | api.cloudflare.com/client/v4/accounts/{id}/storage/kv |
| Cloudflare R2 | S3 object storage, zero egress | 10GB-month, 1M Class A, 10M Class B | YES (subscribe, still $0 within free) | <account>.r2.cloudflarestorage.com |
| Cloudflare D1 | Serverless SQLite | 5M rows read/day, 100k written/day, 5GB, 10 DBs | not stated | api.cloudflare.com/client/v4/accounts/{id}/d1 |
| Vercel | Hosting, fns, CDN | 1M CDN req/mo, 100GB transfer, 1GB Blob | not stated | https://api.vercel.com |
| Netlify | Hosting, fns, DB, Blob | 300 usage credits/mo | not stated | https://api.netlify.com/api/v1 |
| Railway | PaaS | 30-day $5 trial then $1/mo | NO | https://backboard.railway.app/graphql/v2 |
| MongoDB Atlas | Managed Mongo M0 | 512MB forever | not stated | mongodb+srv:// |
| Resend | Transactional email | 100 emails/day, 3 domains | free plan no card | https://api.resend.com |
| Brevo | Email + SMS | 300 emails/day | NO | https://api.brevo.com/v3 |
| Postmark | Transactional email | 100 emails/mo forever | NO | https://api.postmarkapp.com |
| SendGrid | Email | 100/day for 60 days (trial) | NO for trial | https://api.sendgrid.com/v3 |
| Loops | Email | 4,000 sends/30 days to 1,000 contacts | not stated | https://app.loops.so/api/v1 |
| Novu | Notification infra | 10,000 runs/mo, 20 workflows | NO | https://api.novu.co/v1 |
| Sentry | Errors/perf/cron/uptime | 5k errors, 5GB logs, 50 replays, 1 uptime + 1 cron | not stated | https://sentry.io/api/0 |
| PostHog | Analytics, replays, flags | free tier, "only add a card if you need more" | NO | https://us.i.posthog.com |
| Better Stack | Uptime, logs, traces | 10 monitors, 1 status page, 100k exceptions/mo | not stated | https://uptime.betterstack.com/api/v2 |
| UptimeRobot | Uptime monitoring | 50 monitors, 5-min interval | NO | https://api.uptimerobot.com/v2 |
| Cronitor | Cron/heartbeat/uptime | 5 monitors, 5-min checks | not stated | https://cronitor.io/api |
| OpenWeatherMap | Weather | 1,000 calls/day pay-per-call | implied | https://api.openweathermap.org/data/2.5 |
| WeatherAPI | Weather | 100k calls/mo, non-commercial | not stated | https://api.weatherapi.com/v1 |
| Open-Meteo | Weather | keyless, non-commercial | NO KEY | https://api.open-meteo.com/v1 |
| Visual Crossing | Weather | 30,000 records/mo, commercial OK | NO | weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline |
| Mapbox | Maps/geocoding | 100k req/mo per API | card on activation (reported) | https://api.mapbox.com |
| Geoapify | Geocoding/maps | free plan, production allowed with attribution | NO | https://api.geoapify.com/v1 |
| OpenCage | Geocoding | 2,500 req/day for 14 days | NO (trial) | https://api.opencagedata.com/geocode/v1 |
| IPinfo | IP data | free forever, 50k/mo | NO | https://ipinfo.io |
| Alpha Vantage | Finance | 25 req/day | NO | https://www.alphavantage.co/query |
| Twelve Data | Finance | 800 calls/day | NO | https://api.twelvedata.com |
| Open Exchange Rates | FX | 1,000 req/mo | NO | https://openexchangerates.org/api |
| CoinGecko | Crypto | free demo key, ~30 calls/min | NO (key by email) | https://api.coingecko.com/api/v3 |
| Finnhub | Finance | 60 calls/min free (check at signup) | NO | https://finnhub.io/api/v1 |
| FRED | Economics | free key, generous | NO | https://api.stlouisfed.org/fred |

## Ten that need no card at all (page-stated)
Neon, Turso, Upstash, Brevo, Postmark, Novu, UptimeRobot, PostHog, Visual Crossing, Railway (trial). Plus Open-Meteo, fully keyless.
