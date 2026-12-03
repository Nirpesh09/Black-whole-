# AdSense Root Cause Report — blackwhole.online

## Public site check on 3 December 2026

The account screenshot confirms a **Low value content** finding and successful ownership verification. It gives no rejected URL. The table records what a signed-out visitor could reproduce on the published site before this repair. Google’s review decision and internal assessment remain private.

| Area | Observed on production | Site change |
| --- | --- | --- |
| Homepage studio | At a 390-pixel viewport, selecting the warmer-background suggestion reported success. The preview document was identical before and after. The Publish button reported a preview URL without generating an address. | Guided changes edit the project source. Visitors can inspect their changes and download an HTML file that works offline. |
| Public examples | The examples page contained five links to other articles. It offered no direct link to a runnable starter. The homepage did not link directly to the examples page. | The examples page now includes the same first-party timetable used by the studio, public source assets, an edit walkthrough and expected results. The homepage links directly to both. |
| Reading on a phone | The shared article header hid its navigation below the desktop breakpoint. Homepage sections started at zero opacity and needed JavaScript to become visible. A full-screen boot element was in the original HTML. | A native mobile menu exposes the public pages. Reading content starts visible. A phone test also caught the boot animation intercepting a tap after hydration. The marketing host now skips that animation. |
| Editorial maintenance | The blog header said 12 October. Five posts reported a 29 November revision while their sitemap entries still listed October dates. | Article metadata now supplies the blog index update and sitemap dates. The dated studio retest is recorded in the original content-review article. |
| Crawlability | All 49 advertised sitemap addresses returned HTTP 200 and one matching canonical each. The public ads.txt seller record and the ownership tag were present. | Keep the already working ownership and public access configuration. |

The weekly maintenance configuration replaces the application with a countdown on Wednesdays from midnight to 6 a.m. India time. The earlier server code returned a normal success status for that document. The root now supplies the retry time, and the final HTML response marks the temporary closure with HTTP 503. Tests cover both boundaries, response headers and the original HTML stream. The maintenance check used a simulated clock. [Google’s temporary downtime guidance](https://developers.google.com/search/docs/crawling-indexing/pause-online-business).

### What the Google guidance adds

- AdSense reviews whether a visitor can reach original, useful material and navigate the site. A tool that produces a usable result and a walkthrough that lets a reader verify it directly address those questions. [AdSense content and user experience](https://support.google.com/adsense/answer/10015918?hl=en) and [site readiness](https://support.google.com/adsense/answer/12176698?hl=en).
- Publisher policies exclude empty, low-value and navigation-only screens from Google ad inventory. The public example and editor are available without an ad placement. [Inventory value](https://support.google.com/publisherpolicies/answer/11112688?hl=en) and [replicated content](https://support.google.com/publisherpolicies/answer/11190248?hl=en).
- Search guidance asks whether someone can accomplish their goal and whether a page demonstrates first-hand experience. Here readers can compare the two-day source with their own edit and test a saved copy offline. [People-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) and [Search spam policies](https://developers.google.com/search/docs/essentials/spam-policies).
- The sitemap modification date should describe a significant update to its page. Each published article now supplies its own recorded revision or original publication date. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

These fixes can be checked in a signed-out browser. Genuine audience interest needs evidence from actual visitors over time. A crawl, a browser test and a passing build cannot establish how Google will decide the next review.

## Archived November investigation

**Prepared:** 23 November 2026 · **Re-verified live:** 24 November 2026
**Scope:** Why Google AdSense returned **"Low value content"** and marked the site *Needs attention*, and which of those causes are now repaired.
**Constraint restated:** Google alone decides approval. Nothing in this document claims that approval is guaranteed, and no review is to be requested before **29 November 2026**.

Evidence labels used throughout:

- **CONFIRMED** — directly demonstrated by live HTTP responses, rendered HTML, repository code or account diagnostics.
- **PROBABLE** — strongly supported, needs one more check that requires account access.
- **UNVERIFIED** — plausible, not demonstrated.

---

## 1. What Google actually said

**CONFIRMED (from the AdSense account, reported by the owner):**

| Signal | Value |
| --- | --- |
| Site ownership | Verified |
| Site approval | Needs attention |
| Reported violation | Low value content |
| Ad serving | Not approved |
| Next review request permitted | from 29 November 2026 |

Google did **not** publish a page-level list of rejected URLs, and no manual action or policy strike beyond *Low value content* is recorded. Any claim that a specific URL was rejected would be an invention, so none is made here.

---

## 2. Root causes, ranked

### RC-1 — Every documentation page told Google it was a duplicate of `/docs` — **CONFIRMED**, fixed in `363b784`, **live and verified 24 Nov 2026**

The `/docs` **layout** route declared `rel=canonical` → `https://blackwhole.online/docs`. TanStack Router merges parent and child `head`, so every child emitted two canonicals: the layout's `/docs` and its own. Google reads the first and treats the page as a duplicate.

Live evidence, 23 Nov 2026 (before the fix) and 24 Nov 2026 (after Publish):

| URL | canonical returned |
| --- | --- |
| /docs | https://blackwhole.online/docs |
| /docs/getting-started | https://blackwhole.online/docs |
| /docs/prompting | https://blackwhole.online/docs |
| /docs/games | https://blackwhole.online/docs |
| /docs/security | https://blackwhole.online/docs |
| /docs/credits | https://blackwhole.online/docs |

**Why this matters for *low value content*:** 28 substantive product pages were voluntarily de-indexed by the site itself. A reviewer or crawler evaluating "does this publisher have useful content" sees a site with a handful of marketing pages, because the documentation declares itself one page. This is the single most likely mechanical contributor to the classification, and it was invisible in the UI.

**Fix:** the layout no longer declares a canonical. `docs.index.tsx` and each child page declare their own (the children's were added in `c582572`).

**Affected URLs:** all 28 `/docs/*` routes.

**Verified after Publish, 24 Nov 2026:** a full sweep of all 49 sitemap URLs returned **49/49 self-referencing canonicals, 0 missing, 0 wrong**. `/docs/security` now serves `canonical=https://blackwhole.online/docs/security`, `/docs/getting-started` its own, and so on.

---

### RC-2 — Sign-up was completely broken in production — **CONFIRMED**, fixed in `7b9dbc5` + `bb40c28` (live, verified)

The deployed client bundle was built with `VITE_SUPABASE_URL` pointing at project `jmzinowvcsffqcqycsuw`, but the publishable key baked beside it belonged to the older project `eaeluuiwakbgtcdlytia`. That key returned **HTTP 200** on `eael…` and **HTTP 401 `{"message":"Invalid API key"}`** on `jmzin…`, so every browser-side auth call failed while the marketing pages kept rendering.

Separately, when the Cloudflare Turnstile widget failed to mount (blocked script, privacy browser, in-app browser), `humanOk` disabled the Google and GitHub buttons **as well as** the email form, and the OAuth handlers refused to open their popups without a token. A visitor whose widget failed had no way into the product at all.

**Why this matters for AdSense:** a review that reaches a dead registration flow is evaluating a site that does not work. "Site not ready to show ads" is the documented bucket for exactly that (`support.google.com/adsense/answer/12176698`), and a reviewer who hits it will not go looking for nuance.

**Fix and verification (live today):**

```
GET https://blackwhole.online/api/health
{"ok":true,"data":{"status":"ok","time":"2026-11-23T13:37:09.816Z","supabase":"ok"}}

GET https://blackwhole.online/api/supabase-config
{"ok":true,"data":{"configured":true,
  "url":"https://eaeluuiwakbgtcdlytia.supabase.co",
  "key":"sb_publishable_…","verified":true}}
```

The browser now adopts the server's URL+key pair whenever either half drifts, so the class of failure cannot recur silently; `/api/health` reports `key_mismatch` if it ever does.

---

### RC-3 — The public site demonstrated the product only through claims — **PROBABLE**

**CONFIRMED facts underneath it:**

- `/showcase`, the one page meant to show real output, returned **28 words** and an empty card ("No published sites yet") on 23 Nov 2026.
- The actual product (`/agent`, the builder, published sites) sits behind sign-in; `robots.txt` correctly disallows `/agent/` and `/auth`.
- The homepage carries 978 words of copy; `/blog` 1,116; `/about` 623; `/docs` 864 (measured with a Googlebot User-Agent, server-rendered HTML).

**Interpretation (PROBABLE, not proven):** a reviewer landing on an AI-building product sees marketing copy, a template gallery, a blog, and an empty showcase. The proof of value — a real site built by the product — is not visible without an account. That is the shape Google describes as thin/insufficiently original for a site asking to run ads.

**Resolved differently in production:** `/showcase` now issues a **307 redirect to `/examples`**, a 726-word page titled "Examples and worked builds" with its own canonical. Verified 24 Nov 2026. **Still missing:** a public example of a site this platform actually built; `/examples` is written content, not a published project. That needs a real build (owner action).

---

### RC-4 — A false trust claim on the homepage — **CONFIRMED**, fixed in `363b784`, **live and verified 24 Nov 2026**

The homepage marquee rendered Tailwind CSS, Framer Motion and Next.js logos under the heading **"Trusted by industry leaders"** (`src/components/home/PixelHero.tsx`, `BRAND_LOGOS`). Those are the site's own libraries, not customers.

**Why it matters:** misleading claims are a publisher-policy problem independent of word count, and on a launch-stage site this reads as fabricated social proof. Relabelled **"Built with"**, which is accurate. **Verified live 24 Nov 2026:** the string "Trusted by industry leaders" returns **0 matches** on the homepage; "Built with" appears twice.

---

### RC-5 — Meta snippets were truncated across the site — **CONFIRMED**, fixed in `c582572` (live)

21 pages carried titles over 60 characters and 20 carried descriptions over 160, so Google rewrote them. Blog titles carried a `— Black Whole Blog` suffix that pushed 15 posts past the limit; the post template now drops the suffix only when it would overflow, and clips descriptions on a word boundary. `/faq`, `/pricing`, `/docs/credits`, `/docs/editing`, `/docs/faq`, `/docs/secrets`, `/docs/security` and `/guides/vibe-coding-tools` got shorter descriptions.

This is a supporting issue, not a rejection cause on its own.

---

### RC-6 — EEA/UK/CH consent (CMP) — **UNVERIFIED**

The site sets Google consent defaults to `denied` before any tag fires and gates ad units behind its own cookie banner (`src/components/ads/CookieBanner.tsx`, `AdUnit`). Google's requirement for ads served in the EEA, UK and Switzerland is a **Google-certified CMP** integrated with TCF (`support.google.com/adsense/answer/13554116`). Whether one is configured in the AdSense account (**Privacy & messaging**) cannot be read from the repository or the public site — it needs the owner's account.

Not a *low value content* cause. It becomes a blocker only once ads serve to European traffic.

---

## 3. What was checked and found healthy

| Check | Result | Evidence |
| --- | --- | --- |
| Server-rendered content for crawlers | PASS | Googlebot UA returns 978 words on `/`, 1,116 on `/blog`, 623 on `/about`, 864 on `/docs` |
| Sitemap integrity | PASS | 43 URLs, **0** non-200 responses (swept 23 Nov 2026) |
| robots.txt | PASS | allows `/`, `/pricing`, `/about`, `/docs`, `/faq`, `/contact`, `/adsense-policy`, `/privacy`, `/terms`, `/p/`; disallows `/api/`, `/agent/`, `/auth`, `/settings`, `/admin`, `/showcase` |
| ads.txt | PASS | `google.com, pub-3649936420461243, DIRECT, f08c47fec0942fa0`, single record, correct publisher |
| AdSense publisher ID consistency | PASS | `ca-pub-3649936420461243` in `src/lib/adsense.ts`, `__root.tsx` meta and `/ads.txt` |
| Ads on app screens | PASS | `/agent` returns **no** `adsbygoogle.js` and **no** ad strip — matches `publisherpolicies/answer/11112688` |
| Consent gating of ad units | PASS (code) | `AdUnit` returns nothing unless `hasAdConsent()` |
| HTTPS / HSTS / CSP | PASS | `strict-transport-security: max-age=31536000; includeSubDomains`, CSP present with `challenges.cloudflare.com` allowed |
| No broken sitemap URLs | PASS | 0 failures in the 43-URL sweep |

---

## 4. What this report does **not** claim

- It does not claim Google cited the canonical defect, the broken sign-up, or the trust strip. Google returned one classification, *Low value content*, and the ranking above is our judgement of what produced it.
- It does not claim any threshold exists for word count, article count or Lighthouse score. Google documents none, and none was used as a target.
- It does not claim the site is now approved, or that the fixes guarantee approval.

## 5. Open questions

1. Was the 15 November review run against a build older than the fixes in the repository? The repository's AdSense/security commits from 15 November were unpublished at that time, and the live bundle has since changed twice. **PROBABLE**, and the reason a fresh review is worth requesting — after publishing.
2. Does the AdSense account have a certified CMP configured? **UNVERIFIED** — owner account access required.
3. Are there any published user sites that could populate `/showcase`? **UNVERIFIED** — `getShowcase()` returned an empty list on 23 November.
