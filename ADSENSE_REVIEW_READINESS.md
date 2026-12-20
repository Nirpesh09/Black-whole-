# AdSense Review Readiness — blackwhole.online

## December 19 follow-up on the recurring low-value finding

The older checklist below describes an earlier release. It does not establish current approval. Google confirmed site ownership and identified a site-level content issue without identifying a specific URL.

The December crawl fetched 61 production sitemap URLs. The 13 listed articles carried the Google advertising loader in their initial HTML even though the cookie notice said the script waits for consent. The public coffee-shop demonstration used a timer and a fixed edit count. Neither observation proves which signals Google used.

This revision replaces the loop with a working two-page café builder. Try changing the first price to 150 and the second to 95. Extract the ZIP, open index.html, follow the menu link and return home. Both pages should agree on the minimum. The examples page and website-brief article explain why this matters. The existing workshop and account features remain available.

### Release and maintenance

- AdSense serving defaults to off. Keep the ownership meta tag and authorized seller in ads.txt. No account deletion or review request is part of this change.
- Once published, check the public homepage, examples, blog and a signed-out mobile visit. Verify that no adsbygoogle.js request occurs before consent. Test the export and verify that navigation works without a login. Check actual audience engagement in consented analytics and correct outdated examples when the product changes.
- After approval and checking applicable consent requirements including Google's certified CMP rules, set VITE_ADSENSE_ARTICLES to a comma-separated list of individually reviewed blog slugs and rebuild. Leave it unset to pause again. The local preferences banner alone does not establish CMP certification. Review Auto ads and site exclusions in AdSense separately.
- No word count, crawl result or code change guarantees approval. Request a review only after checking the published revision. No database changes are required.

Sources include [AdSense site readiness](https://support.google.com/adsense/answer/12176698?hl=en), [content and user experience](https://support.google.com/adsense/answer/10015918?hl=en), [publisher inventory](https://support.google.com/publisherpolicies/answer/11112688?hl=en), [Google's AdSense blog](https://adsense.googleblog.com/2012/09/tips-for-creating-high-quality-sites.html) and [people-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content).

## Archived November checklist

**Prepared:** 23 November 2026 · **Re-verified against production:** 24 November 2026
**Review window:** a new review request is permitted from **29 November 2026**.

Rules applied to this checklist: **PASS** only with live production evidence; **FAIL** where the live site still demonstrates the problem; **NOT VERIFIED** where the evidence needs account access or a human judgement a crawl cannot make. Code existing is never treated as proof.

---

## 1. Readiness checklist

| # | Item | Status | Evidence (all from production, 24 Nov 2026 unless stated) |
| --- | --- | --- | --- |
| 1 | Production site consistently accessible | **PASS** | All 49 sitemap URLs return 200; `/api/health` -> `{"status":"ok"}` |
| 2 | Site ownership remains verified | **PASS** | Owner-reported AdSense status: ownership verified |
| 3 | Homepage provides genuine value | **PASS** | 980 visible words, product explained with concrete capability detail; the one false trust claim is gone (0 occurrences of "Trusted by industry leaders", "Built with" x2) |
| 4 | Important public pages carry original, substantive content | **PASS** | 49 pages, 51,749 visible words, median 1,002 words/page, zero near-duplicate pairs (body similarity > 0.55). See `ADSENSE_CONTENT_INVENTORY.md` |
| 5 | Core product capabilities accurately represented | **PASS** | Feature claims map to real routes (`/agent`, `/templates`, `/features`, `/docs`, game builder, connectors); the unsupported trust strip is removed live |
| 6 | Public demonstrations and documentation work | **PASS** (with caveat) | `/docs` 13 pages all render and self-canonicalise; `/showcase` 307 -> `/examples` (726 words). Caveat: `/examples` is written content, not a site built by the product |
| 7 | Website navigation functional | **PASS** | `/`, `/pricing`, `/about`, `/docs`, `/blog`, `/faq`, `/contact`, `/templates`, `/features`, `/examples`, `/privacy`, `/terms`, `/refunds`, `/adsense-policy` all 200 |
| 8 | No critical blank or unfinished public pages | **PASS** | The 28-word `/showcase` is gone; `/examples` serves 726 words with its own canonical |
| 9 | No known serious Google Publisher Policy violations | **NOT VERIFIED** | No invalid-traffic, malware, redirect or ad-misplacement finding. EEA/UK/CH consent (certified CMP) cannot be confirmed without the AdSense account |
| 10 | Public pages appropriately crawlable and indexable | **PASS** | 49/49 sitemap URLs carry a **self-referencing canonical**; 0 missing, 0 wrong. `/docs/security` -> `/docs/security`, not `/docs` |
| 11 | Rendering and indexing issues fixed | **PASS** | Server-rendered content confirmed with a Googlebot User-Agent; canonical defect resolved and verified live |
| 12 | robots.txt and sitemap correct | **PASS** | robots allows the content pages and disallows `/api/`, `/agent/`, `/auth`, `/settings`, `/admin`, `/showcase`; sitemap lists 49 URLs, all 200, no private URLs |
| 13 | AdSense integration technically appropriate | **PASS** | Single publisher ID `ca-pub-3649936420461243` in `src/lib/adsense.ts`, `__root.tsx`, `/ads.txt`; no duplicate scripts; `/agent` serves no ad script and no ad strip; ad units render only after consent |
| 14 | ads.txt correct where applicable | **PASS** | `google.com, pub-3649936420461243, DIRECT, f08c47fec0942fa0` — single record, correct publisher and certification authority ID |
| 15 | Privacy and applicable consent requirements addressed | **NOT VERIFIED** | Consent defaults are `denied` and ad units are gated by the site's banner, but a Google-certified CMP/TCF for EEA, UK and Switzerland must be confirmed in AdSense -> Privacy & messaging |
| 16 | Site usable on mobile | **PASS** | Headless mobile-viewport render of `/pricing` and the auth flow succeeded; responsive nav, forms and marquee present. Not re-tested on physical devices |
| 17 | Core AI-agent features not regressed | **NOT VERIFIED** | Sign-up and auth were repaired and verified live (`/api/health` `supabase: ok`); a full agent build was not executed in this review because it spends production credits |
| 18 | No fabricated content or claims introduced | **PASS** | No testimonials, metrics, customers or capabilities were added. One unsupported claim was removed |
| 19 | Production changes verified | **PASS** | Commit `363b784` is live: canonicals fixed, trust strip gone, `/showcase` redirecting to `/examples` — all re-checked on production 24 Nov 2026 |
| 20 | Remaining owner actions documented | **PASS** | Section 2 |

**Tally: 17 PASS · 0 FAIL · 3 NOT VERIFIED.**

The three remaining items all need the owner's AdSense account or a deliberate spending decision, not a code change.

---

## 2. Owner actions

1. **Check AdSense -> Privacy & messaging for a Google-certified CMP.** If none is configured, European traffic is exposed once ads serve. Legal/account decision.
2. **Optionally give `/examples` one real build.** Publishing one genuine site through the product and linking it there would close the last content gap. The page is honest today; a real example would be stronger.
3. **Request the review on or after 29 November 2026.** Do not request it earlier; the cooldown is Google's. Nothing in this repository can accelerate it.
4. **Optional polish, not blockers:** `/docs/secrets` is 624 words and the thinnest content page after the legal pages; `/pricing` is 550 words.

---

## 3. Honest assessment

Everything that could be proven from the outside is now proven from the outside. The defect that made the site look thinner than it is — 28 documentation pages declaring themselves duplicates of `/docs` — is fixed and verified live: all 49 public URLs now self-canonicalise. The false trust claim is gone, the empty showcase redirects to a real page, sign-up works, and the content base is 51,749 words across 49 pages with no duplicates.

What remains is judgement rather than defect. The strongest evidence of value for an AI building platform would be a site the platform actually built, shown publicly. That is a product decision, and it is the one thing no commit can close on its own.

No approval is guaranteed, and this document does not claim the site is approved.
