# Fix the AdSense "Low value content" rejection at the root

## What is actually happening
- This is not a bug in the site. The site opens fine for Google's ad crawler (checked: homepage and blog return full text, robots.txt allows the ad crawler, the security check lets crawlers through).
- Google rejects because it sees Black Whole as a software tool (sign-in, builder, agent) with a thin layer of articles on top: 13 blog posts, 2 guides, many short docs and marketing pages, 49 pages in the sitemap. Reviewers read that as "an app with little original reading content", which is the most common reason SaaS sites get "Low value content".
- Pressing "Request review" again without changing this gets the same answer every time. That is why it keeps coming back.

## The fix (in build order)
1. Content audit: list every public page with its word count; mark pages under ~300 words of real text (thin), duplicated, or mostly animation/buttons.
2. Thin pages: either expand them into real help (docs, FAQ, features, use-cases, templates, examples) or set them to "noindex" and remove them from the sitemap, so Google only reviews strong pages.
3. Grow the reading library: expand the blog from 13 to about 30 in-depth, original articles (1,200+ words each, real screenshots of Black Whole, step-by-step tutorials, comparisons, author name and date), plus 6 new guides. Linked from a clear "Learn" menu in the header and footer.
4. Trust pages: strengthen About (who runs it, location, mission), Contact (support@blackwhole.online, response time), Editorial policy, Privacy, Terms, with author pages for article writers.
5. Ads only where reading happens: show ads only on blog, guides and docs articles; never on the homepage, sign-in, pricing, dashboard, workspace or empty pages. Remove the ad from the live browser panel inside the agent.
6. Clean signals: sitemap lists only indexable pages with real last-updated dates; every article has its own title, description and structured data; fix any broken internal links.
7. After publishing: wait 2–4 weeks for Google to index the new pages and show real visitor traffic, then tick "I confirm" and request review once.

## What code cannot fix
- Google also wants "genuine user interest": steady search visitors over time. Your traffic is still mostly direct, so approval may need a few weeks of growth after the content work. Nothing in the app can force approval.

## Technical details
- Articles stay in src/lib/blog-posts.ts, split into one file per article under src/content/blog/ to respect worker size limits; loaded per route.
- Add a `noindex` head meta for thin routes and filter them out in src/routes/sitemap[.]xml.ts.
- Ad placement gated in src/components/ads/AdUnit.tsx by an allowlist of article routes; remove usage from src/components/agent/LiveBrowser.tsx.
- Homepage (BlackWholeLanding) design is not changed; at most a "Latest guides" section is added below it.
