# Black Whole — Google policy criteria map (2026-11-23)

Each row states a criterion drawn from Google's official documentation, the URL it
comes from, the verdict for https://blackwhole.online, and the evidence used.
Verdicts are `MET`, `NOT MET`, or `UNKNOWN`. Nothing here is a prediction of
approval; Google alone decides.

| # | Criterion | Official source | Verdict | Evidence |
|---|---|---|---|---|
| 1 | The site must be live, reachable and navigable before it can be reviewed | https://support.google.com/adsense/answer/9724 | MET | 49/49 sitemap URLs return 200 (audit/content-inventory.md); /api/health returns ok |
| 2 | Site ownership must be verified in AdSense | https://support.google.com/adsense/answer/9724 | MET | Owner-reported: ownership VERIFIED, approval NEEDS ATTENTION |
| 3 | Pages must carry original, unique content rather than repeated or templated text | https://developers.google.com/search/docs/fundamentals/creating-helpful-content | MET | 49 public pages, 51,749 visible words, median 1,002 words/page, zero near-duplicate pairs above 0.55 body similarity |
| 4 | Every page that Google is allowed to index should be a page a reader can use | https://support.google.com/adsense/answer/12176698 | MET (after fix) | Legal/functional pages are short by nature (/terms 483, /refunds 539, /pricing 550). The one genuinely empty page, /showcase (28 words), was repaired in 363b784 but is not yet published |
| 5 | Content must be reachable without a login where it is the basis for the review | https://support.google.com/adsense/answer/7299563 | MET | Blog, docs, guides, pricing, policies and the homepage are all public and server-rendered |
| 6 | Crawlers must be able to reach that content | https://developers.google.com/search/docs/fundamentals/creating-helpful-content | MET (after fix) | robots.txt allows /, /blog, /docs, /pricing, /about, /faq, /contact and policy pages; sitemap lists 49 URLs, all 200. Previously 28 /docs pages canonicalised themselves to /docs (fixed in 363b784, pending publish) |
| 7 | No ads on screens with no or minimal publisher content (login, error, loading, app screens) | https://support.google.com/publisherpolicies/answer/11112688 | MET | /agent serves no adsbygoogle script and no ad strip (verified live); ad units are consent-gated and confined to content pages |
| 8 | Advertising must not be the main purpose of the page | https://support.google.com/adsense/answer/48182 | MET | Ad units are limited to content pages and render only after consent; no interstitials or auto-refresh units |
| 9 | No misleading claims, fabricated testimonials or invented trust signals | https://support.google.com/adsense/answer/48182 | NOT MET until published | The homepage marquee labelled Tailwind/Next/Motion logos "Trusted by industry leaders". Relabelled "Built with" in 363b784; the false label is still live until Publish |
| 10 | Site behaviour: no unwanted redirects, no deceptive navigation, no broken controls | https://support.google.com/publisherpolicies/answer/10502938 | MET | Direct route tests: 49/49 200, no redirect chains observed, canonical/HTTPS consistent |
| 11 | Visitors must be able to understand what the site offers and how to use it | https://support.google.com/adsense/answer/7299563 | MET | Homepage, /features, /docs (13 pages), /guides, /pricing, /about, /faq and /contact are all public with substantive text |
| 12 | Required transparency pages must exist and match actual practice | https://support.google.com/adsense/answer/48182 | MET (owner review advised) | /privacy, /terms, /refunds, /adsense-policy, /contact all live. Accuracy of the legal commitments is an owner decision |
| 13 | EEA/UK/CH visitors require Google's consent framework (certified CMP where applicable) | https://support.google.com/adsense/answer/13554116 | UNKNOWN | The site ships its own cookie banner and sets gtag consent to denied by default, but a Google-certified CMP with TCF is not confirmed in the repo or AdSense account. Owner must check AdSense → Privacy & messaging |
| 14 | Programmatically generated pages must add value and be reviewed before publication | https://developers.google.com/search/docs/fundamentals/using-gen-ai-content | UNKNOWN | Blog posts carry a named human byline and Person schema; whether each was editorially reviewed is an owner statement, not something code can prove |
| 15 | Site must not exist mainly to attract advertising traffic | https://support.google.com/adsense/answer/48182 | MET | Real product with account system, docs and tooling; ad surface is a small fraction of pages |

## What Google does NOT require

These are frequently asserted as rules and are not:

- A minimum word count per page. There is no such number in any of the sources above.
- A minimum number of articles or posts.
- A specific Lighthouse or PageSpeed score.
- A blog at all, or a particular publishing frequency.
- Perfect Core Web Vitals as an approval gate.

Treating any of these as hard requirements leads to padding pages with filler, which is
itself a low-value-content risk.

## Reading of the rejection

Google's message is a single classification, "Low value content", with no page-level
detail. On the evidence above, the two defects that could plausibly produce that verdict
are the 28 documentation pages canonicalising to /docs (so the substantive half of the
site was invisible to indexing) and the review having been served a build older than the
content fixes. Both are addressed in code; neither is fixed in production until the
pending commit is published.
