# AdSense Fixes Implemented — blackwhole.online

**Prepared:** 23 November 2026 · **Deployment re-verified:** 24 November 2026
**Repository:** `Nirpesh09/Black-whole-` (branch `main`)
**Deployment:** changes reach production only after a Lovable **Publish**. Each row states whether it is live as of this report.

---

## 1. Commit index

| Commit | Title | Live? |
| --- | --- | --- |
| `c582572` | SEO: canonical on every docs and policy page, meta titles and descriptions inside snippet limits | **Live** |
| `de6c003` | fix(auth): a blocked Cloudflare check no longer locks every sign-up path | **Live** |
| `7b9dbc5` | ops(health): `/api/health` reports supabase key health | **Live** |
| `bb40c28` | fix(auth): browser adopts the server's Supabase project at runtime | **Live** |
| `363b784` | fix(seo): stop the `/docs` layout canonicalising 28 doc pages; drop a false trust claim | **Live, verified 24 Nov** |

Live is verified by the production bundle changing (`/assets/index-Bb1PiVz5.js`), by `/api/health` returning the `supabase` field, and by `/api/supabase-config` answering `verified: true`.

---

## 2. Changes, file by file

### `c582572` — canonical and snippet hygiene

| File(s) | Change | Reason |
| --- | --- | --- |
| 28 × `src/routes/docs.*.tsx`, `src/routes/docs.tsx` | Added self-referencing `rel=canonical` to each route's `head` | 30 pages shipped **no** canonical at all (verified: `canonical_status: missing` on `/privacy`, `/adsense-policy` and every docs page) |
| `src/routes/privacy.tsx`, `src/routes/adsense-policy.tsx`, `src/routes/terms.tsx` | Added self-canonical | Same |
| `src/routes/blog.$slug.tsx` | Meta title drops the `— Black Whole Blog` suffix only when the total would exceed 60 characters; description clipped on a word boundary at 157 | 15 posts exceeded 60 characters purely because of the suffix |
| `src/routes/blog.index.tsx`, `src/routes/faq.tsx`, `src/routes/pricing.tsx`, `src/routes/docs.credits.tsx`, `docs.editing.tsx`, `docs.faq.tsx`, `docs.secrets.tsx`, `docs.security.tsx`, `guides.vibe-coding-tools.tsx` | Shortened meta descriptions to ≤160 characters | Truncated snippets; 20 pages affected |

Verified live after publish: `/privacy` and `/adsense-policy` now return their own canonical.

### `de6c003` — sign-up no longer dead-ends on a failed bot check

| File | Change | Reason |
| --- | --- | --- |
| `src/components/auth/HumanCheck.tsx` | Reports the "widget never mounted" state to the parent; keeps the retry | The form previously went silent apart from an error line |
| `src/components/auth/GlassAuth.tsx` | `humanOk` now also true when the widget is unavailable; `ensureHumanVerified()` treats "widget never mounted" as satisfied so Google/GitHub can proceed; `widgetUnavailable` is passed to sign-up | OAuth buttons and their handlers required a Turnstile token, so a failed widget locked every path into the product |
| `src/lib/security.functions.ts` | Sign-up may proceed with `widgetUnavailable`, capped at 2 attempts per network per hour and logged; the account stays unusable until the emailed 6-digit code is entered. **Sign-in is unchanged and still fails closed.** | Availability vs. abuse: a provider-verified address or a verified inbox is a stronger signal than the checkbox |

Trade-off is deliberate and reversible in one line. Password guessing remains gated by Turnstile.

### `7b9dbc5` + `bb40c28` — Supabase project drift

| File | Change | Reason |
| --- | --- | --- |
| `src/routes/api/health.ts` | Added `supabase` field: `ok` / `key_mismatch` / `unreachable` / `not_configured` | A URL and key from two different projects fails completely and silently. Now one word on a monitor endpoint. No secrets or URLs returned. |
| `src/routes/api/supabase-config.ts` (new) | Returns the URL and publishable key the server uses | Both are public by design and already ship in the client bundle |
| `src/integrations/supabase/client.ts` | Fetches that endpoint once at load and adopts the pair when **either** half differs from the baked `VITE_` values, rebuilding the client on next access | Removes the build-time/env drift class of failure without needing a Lovable secret edit |

Verified live: `/api/health` → `"supabase":"ok"`; `/api/supabase-config` → `verified:true` against `https://eaeluuiwakbgtcdlytia.supabase.co`.

### `363b784` — duplicate-content and trust fixes

| File | Change | Reason |
| --- | --- | --- |
| `src/routes/docs.tsx` | Removed the layout-level `rel=canonical` → `/docs` | It was emitted on every child page, so `/docs/security` and 27 others declared themselves duplicates of `/docs` (verified live). `docs.index.tsx` and each child keep their own canonical. |
| `src/components/home/PixelHero.tsx` | "Trusted by industry leaders" → "Built with" (2 occurrences: mobile and desktop marquee) | The logos are Tailwind CSS, Framer Motion and Next.js, not customers |
| `src/routes/showcase.tsx` | Empty state explains why it is empty and links to `/templates` (205 real designs) alongside "Start building" | The page returned 28 words and a dead-end card |

---

## 3. Tests run

| Test | Command / method | Result |
| --- | --- | --- |
| TypeScript/JSX parse of every modified file | `esbuild --loader=tsx --jsx=automatic` | Pass, no syntax errors |
| Crawler-rendered content | Fetch with `Googlebot/2.1` UA, strip tags, count words | `/` 978, `/blog` 1116, `/about` 623, `/docs` 864 — server-rendered, no JS needed |
| Sitemap sweep | GET every `<loc>` in `/sitemap.xml` | 43 URLs, **0** non-200 |
| Canonical audit | Parse `rel="canonical"` from live HTML | Pre-fix: 28 docs pages → `/docs`. Post-publish this must re-run (see readiness report) |
| Ad placement on app screens | Fetch `/agent`, search for `adsbygoogle.js` and ad strip markup | Neither present — compliant with *ads on screens without publisher content* |
| ads.txt | GET `/ads.txt` | One record, `pub-3649936420461243`, `DIRECT`, correct `f08c47fec0942fa0` |
| Supabase health | GET `/api/health` | `supabase: ok` |
| Supabase pair | GET `/api/supabase-config` | `configured: true`, `verified: true` |
| Turnstile behaviour | Playwright against `/auth` (headless Chromium) | Reproduced the widget failure and confirmed it was the gate, not the widget, that blocked OAuth |

**Not run, and why:** the repository has no `node_modules` in this environment and no CI credentials, so `tsc`, ESLint, the Vitest suite and a production build were not executed here. Parse-level validation plus live verification is what this report can stand behind. Running `npm run build` and the test suite in Lovable/CI before publishing is recommended.

---

## 4. Deployment status

- `c582572`, `de6c003`, `7b9dbc5`, `bb40c28`: **live and verified** on `blackwhole.online`.
- `363b784`: **live and verified 24 Nov 2026.**

Post-publish verification, 24 November 2026:

| Check | Result |
| --- | --- |
| Sitemap sweep | 49 URLs, **0** non-200 |
| Canonicals | **49/49** self-referencing, 0 missing, 0 wrong (`/docs/security` → itself, not `/docs`) |
| `/docs/getting-started`, `/docs/prompting` | own canonicals, 1,002 and 979 words |
| "Trusted by industry leaders" on homepage | **0** occurrences ("Built with" ×2) |
| `/showcase` | **307 → `/examples`**, 726 words, `canonical=/examples` |
| `/api/health` | `{"status":"ok","supabase":"ok"}` |
| ads.txt | present, publisher `pub-3649936420461243` |

## 5. Known limitations

1. ~~The canonical fix is not verifiable until published~~ — verified live on 24 Nov 2026 (49/49 self-canonical).
2. No public example of a site built by the product exists, so the strongest possible evidence of value is still missing.
3. The `/showcase` improvement is copy and links, not real published projects.
4. Sign-up without a Turnstile token is a deliberate availability trade-off capped at 2 attempts/hour/network; if abuse appears, revert `de6c003` and the fallback together.
5. Legal and consent commitments (CMP, refund terms) were not altered; those need owner approval.
