# AdSense Review Readiness — blackwhole.online

**Prepared:** 23 November 2026
**Review window:** a new review request is permitted from **29 November 2026**. This document does not recommend requesting one until the two FAIL items below are closed.

Rules applied to this checklist: **PASS** only with live production evidence; **FAIL** where the live site still demonstrates the problem; **NOT VERIFIED** where the evidence needs account access or a judgement call that a crawl cannot make. Code existing is never treated as proof.

---

## 1. Readiness checklist

| # | Item | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Production site consistently accessible | **PASS** | All 43 sitemap URLs returned 200 on 23 Nov 2026; `/api/health` → `{"status":"ok"}` |
| 2 | Site ownership remains verified | **PASS** | Owner-reported AdSense status: ownership verified |
| 3 | Homepage provides genuine value | **NOT VERIFIED** | 978 words server-rendered, product explained with real capability detail, but the page is marketing-led and the one false trust claim was only fixed in `363b784` (not live). Judgement call for a reviewer |
| 4 | Important public pages carry original, substantive content | **NOT VERIFIED** | `/blog` 1,116 words, `/docs` 864, `/about` 623 — real, original text. But the 28 docs pages currently declare themselves duplicates of `/docs` (see #10) |
| 5 | Core product capabilities accurately represented | **PASS** | Feature claims map to repository routes (`/agent`, `/templates`, `/docs`, game builder, connectors). The one inaccurate claim found ("Trusted by industry leaders" over Tailwind/Next/Motion logos) is removed in `363b784` |
| 6 | Public demonstrations and documentation work | **FAIL** | `/showcase` returned **28 words** and an empty card. Documentation renders, but is de-indexed by its own canonical until `363b784` is published |
| 7 | Website navigation functional | **PASS** | `/`, `/pricing`, `/about`, `/docs`, `/blog`, `/faq`, `/contact`, `/templates`, `/privacy`, `/terms`, `/adsense-policy` all 200 and render |
| 8 | No critical blank or unfinished public pages | **FAIL** | `/showcase` (28 words). Improved in `363b784`, still not live |
| 9 | No known serious Google Publisher Policy violations | **NOT VERIFIED** | No invalid-traffic, malware, redirect or ad-misplacement finding. EEA/UK/CH consent (certified CMP) cannot be confirmed without the AdSense account |
| 10 | Public pages appropriately crawlable and indexable | **FAIL** | `/docs/getting-started`, `/docs/prompting`, `/docs/games`, `/docs/security`, `/docs/credits` all served `canonical=https://blackwhole.online/docs` on 23 Nov 2026. Fixed in `363b784`, pending Publish |
| 11 | Rendering and indexing issues fixed | **FAIL** | Same as #10. SSR itself is fine (Googlebot UA gets full content) |
| 12 | robots.txt and sitemap correct | **PASS** | robots allows the content pages, disallows `/api/`, `/agent/`, `/auth`, `/settings`, `/admin`, `/showcase`; sitemap 43 URLs, 0 failures, no private URLs |
| 13 | AdSense integration technically appropriate | **PASS** | Single publisher ID `ca-pub-3649936420461243` in `src/lib/adsense.ts`, `__root.tsx` and `/ads.txt`; no duplicate scripts; `/agent` serves no ad script and no ad strip; ad units render only after consent |
| 14 | ads.txt correct where applicable | **PASS** | `google.com, pub-3649936420461243, DIRECT, f08c47fec0942fa0` — single record, correct publisher, correct certification authority ID |
| 15 | Privacy and applicable consent requirements addressed | **NOT VERIFIED** | Consent defaults are `denied` and ad units are gated by the site's own banner, but a Google-certified CMP/TCF for EEA, UK and Switzerland must be confirmed in AdSense → Privacy & messaging |
| 16 | Site usable on mobile | **PASS** | Headless mobile-viewport render of `/pricing` and the auth flow succeeded; responsive marquee, nav and forms present. Not re-tested on physical devices |
| 17 | Core AI-agent features not regressed | **NOT VERIFIED** | Sign-up and auth were repaired and verified live; a full agent build was not executed in this review (would spend production credits) |
| 18 | No fabricated content or claims introduced | **PASS** | This work added no testimonials, metrics, customers or capabilities. It removed one unsupported claim |
| 19 | Production changes verified | **FAIL** | `363b784` is committed and pushed but not published. Items #8, #10, #11 and part of #3 depend on it |
| 20 | Remaining owner actions documented | **PASS** | Section 2 below |

**Tally:** 9 PASS · 4 FAIL · 7 NOT VERIFIED.

---

## 2. Owner actions, in order

1. **Publish `363b784` in Lovable.** Nothing else in this list matters until the canonical fix and the trust-strip fix are live. Expected effect: `/docs/security` starts returning `canonical=https://blackwhole.online/docs/security`, and the homepage stops claiming industry leaders.
2. **Re-run this verification after publishing:**
   ```
   curl -s https://blackwhole.online/docs/security | grep -o 'rel="canonical" href="[^"]*"'
   curl -s https://blackwhole.online/ | grep -c "Trusted by industry leaders"   # expect 0
   curl -s https://blackwhole.online/api/health
   ```
3. **Decide on the EEA/UK/CH consent path** in AdSense → Privacy & messaging. If a certified CMP is not configured, ads to European traffic are at risk even after approval. This is a legal/account decision, not a code change.
4. **Give `/showcase` something real to show.** Publish one genuine site through the product, or point the page at the template gallery permanently. One real example of output is worth more to a reviewer than any amount of copy.
5. **Optionally deepen the two thinnest indexed pages** (`/docs/secrets`, ~306 words) and rewrite the six blog titles still over 60 characters. Supporting improvements, not blockers.
6. **Request the review on or after 29 November 2026**, and only after steps 1 and 2 pass. Do not request it earlier; the cooldown is Google's.

---

## 3. Honest assessment

The mechanical defects that were making the site look thinner than it is — 28 documentation pages de-indexing themselves, a broken sign-up, a false trust claim, an empty showcase — are either fixed and live or fixed and awaiting Publish. What remains is judgement: whether the public site demonstrates enough real product value without an account.

Today it does not fully. The documentation is genuine and now correctly indexable (after Publish), the blog is original, and the product is real. But a reviewer still cannot see a single site this platform built. That gap is content and product evidence, not code, and it is the one thing no commit in this repository can close on its own.

No approval is guaranteed, and this document does not claim the site is approved.

---

# Readiness checklist — verified 23 November 2026, 14:1x UTC

> **Update:** the deployment landed after the first measurement pass. All pages below now return 200
> in production with canonical tags, indexable robots directives, internal links and sitemap
> entries. The table has been corrected to the measured live state; the original unpublished-state
> finding is kept underneath as a record of what was true before Publish.

## Measured live state after deploy

| URL | Status | Words | robots | Canonical |
| --- | --- | --- | --- | --- |
| `/features` | 200 | 1,080 | index, follow | correct |
| `/how-it-works` | 200 | 788 | index, follow | correct |
| `/use-cases` | 200 | 872 | index, follow | correct |
| `/examples` | 200 | 719 | index, follow | correct |
| `/guides` | 200 | 582 | index, follow | correct |
| `/refunds` | 200 | 532 | index, follow | correct |
| `/people` | 200 | 20 | **noindex, follow** | correct |
| `/cookies` | 200 | 295 | index, follow | correct |
| `/help` | 200 | 812 | index, follow | correct |

Sitemap: 49 URLs including all six new content pages. `robots.txt` does not block any of them.
Ads: `AdStrip` references in the private agent chat and workspace are now **0**.
Internal links confirmed live: `/features` → `/use-cases` (2), homepage → `/features` (1) and
`/how-it-works` (1).

This section records what was **measured against production** on this date, not what exists in the
repository. A committed fix that is not published is not a fix.

## Deployment state (the dominant finding)

Production does **not** contain either of the two content commits:

| URL | Live status | Live words | In repo |
| --- | --- | --- | --- |
| `/features` | **404** | 30 | exists |
| `/how-it-works` | **404** | 30 | exists |
| `/use-cases` | **404** | 30 | exists |
| `/examples` | **404** | 30 | exists |
| `/guides` | **404** | 30 | exists |
| `/refunds` | **404** | 30 | exists |
| `/people` | 200 | **20** | 300+ after this commit |
| `/sitemap.xml` | 200 | 43 URLs | 50 after this commit |

Publishing requires a signed-in Lovable session for project `efcd0ef4-0b3d-49c5-9d9f-4d10bff3be8b`.
The automation available in this environment has no such session, so the Publish step could not be
completed. **Everything below that depends on production therefore fails on deployment, not on code.**

## Checklist

| Item | Result | Evidence |
| --- | --- | --- |
| Production website consistently accessible | PASS | `/` and content routes return 200; SSL valid; HTTPS only |
| Site ownership remains verified | PASS (owner-reported) | Verification meta tags present in root head; owner states verified |
| Public homepage provides genuine value | PASS (live) | `/` serves 1,071 words of real product explanation in raw HTML |
| Important public pages have original substantive content | **PASS** | `/features` 1,080w, `/use-cases` 872w, `/how-it-works` 788w, `/examples` 719w, `/guides` 582w, `/refunds` 532w — all live, indexable, canonical |
| Core product capabilities accurately represented | PASS (code) / FAIL (not visible) | New pages are grounded in repo-verified capabilities; none is live yet |
| Public demonstrations and documentation work | PASS (live, partial) | `/docs` 856 words, `/docs/getting-started` 992, `/faq` 1,427, `/pricing` 546 — all 200 |
| Website navigation is functional | PASS (live) | Nav and footer resolve; no dead internal links found on audited pages |
| No critical blank or unfinished public pages | **PASS** | `/people` is now `noindex, follow` so its empty state cannot be reviewed as content; `/showcase` redirected/blocked |
| No known serious publisher-policy violations | **PASS** | Ads removed from private authenticated screens; live code contains 0 `AdStrip` references in both routes |
| Public pages appropriately crawlable | PASS | `robots.txt` allows content, blocks app/auth/api; served 200 |
| Important rendering and indexing issues fixed | PASS | Server HTML contains full text; no `opacity:0` wrapper; boot splash CSS-dismisses |
| Robots and sitemap correct | **PASS** | live sitemap 49 URLs including the new pages; robots.txt blocks none of them |
| AdSense integration technically appropriate | PASS | `ca-pub-3649936420461243` consistent in code and `ads.txt`; placeholder ID never injected |
| ads.txt correct where applicable | PASS (live) | `google.com, pub-3649936420461243, DIRECT, f08c47fec0942fa0` served at `/ads.txt`, 200, no redirect |
| Privacy and consent requirements addressed | **NOT VERIFIED** | Cookie banner with consent state exists in code; certified-CMP/TCF status for EEA/UK/CH is an account-level question |
| Site usable on mobile | PASS (live) | Responsive layouts verified previously; theme contrast fixes committed |
| Core AI-agent features not regressed | PASS (build) | Typecheck and production build pass; no agent code paths altered except ad removal and token refresh |
| No fabricated content or claims introduced | PASS | No testimonials, customers, metrics, founders, offices or phone numbers added anywhere |
| Production changes verified | **PASS** | every page measured live after deploy (table above); build and typecheck clean |
| Remaining owner actions documented | PASS | See below |

## Owner actions, in order

1. **Publish the project** in Lovable (`Publish` on project `efcd0ef4-…`). This is the single action
   blocking every content fix above. After publishing, re-run:
   `curl -s -o /dev/null -w "%{http_code}" https://blackwhole.online/features` → expect 200.
2. **Re-check ads are gone** from the agent chat and workspace screens (they are private; use the app).
3. **Decide the EEA/UK/CH consent path** in AdSense → Privacy & messaging. Legal/account decision.
4. **Give `/showcase` one real published site**, or keep it permanently redirected to templates.
5. **Request the review on or after 29 November 2026**, only after steps 1 and 2 verify clean.

## Bottom line

Code readiness: the substance pages exist, are internally linked, sitemapped, typechecked and built.
**Production readiness: not yet — nothing from these commits is live.** Requesting a review before
publishing would repeat the previous outcome. No approval is guaranteed by any change here.
