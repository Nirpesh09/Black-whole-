import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

const BASE_URL = "https://blackwhole.online";

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        // Only pages with real, substantive content go here. Empty/thin
        // pages (showcase before it has published sites, auth/login forms)
        // are deliberately excluded — Google flagged the site for "low
        // value content" partly because those were the pages submitted.
        //
        // Everything listed must also be crawlable: `/agent` used to appear here
        // while `robots.txt` carried `Disallow: /agent/`, and the route sits behind
        // auth + ProGate so a crawler could never render it. A URL that is both
        // submitted and blocked is a Search Console coverage error, not a ranking
        // signal. Keep this list and `public/robots.txt` in sync.
        const entries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/about", changefreq: "monthly", priority: "0.8" },
          { path: "/features", changefreq: "monthly", priority: "0.8" },
          { path: "/how-it-works", changefreq: "monthly", priority: "0.8" },
          { path: "/use-cases", changefreq: "monthly", priority: "0.8" },
          { path: "/guides", changefreq: "monthly", priority: "0.8" },
          { path: "/examples", changefreq: "monthly", priority: "0.7" },
          { path: "/refunds", changefreq: "yearly", priority: "0.4" },
          { path: "/pricing", changefreq: "monthly", priority: "0.9" },
          { path: "/docs", changefreq: "weekly", priority: "0.8" },
          { path: "/docs/getting-started", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/prompting", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/publishing", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/editing", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/secrets", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/credits", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/security", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/faq", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/troubleshooting", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/videos", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/superagent", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/games", changefreq: "monthly", priority: "0.7" },
          { path: "/guides/how-to-build-a-website-with-ai", lastmod: "2026-09-23", changefreq: "monthly", priority: "0.9" },
          { path: "/guides/vibe-coding-tools", lastmod: "2026-10-07", changefreq: "weekly", priority: "0.95" },
          { path: "/blog", lastmod: "2026-11-01", changefreq: "weekly", priority: "0.9" },
          { path: "/blog/vibe-coding-floor-builder-game-agent-superagent", lastmod: "2026-10-30", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/how-to-write-a-website-brief-ai-understands", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/ai-website-builders-compared-what-to-look-for", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/prompt-to-published-complete-workflow", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/seo-basics-for-ai-generated-websites", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/how-much-does-ai-website-generation-cost", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/ai-builder-vs-templates-vs-agency", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/landing-page-copy-that-converts", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/website-mistakes-small-businesses-make", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/what-is-vibe-coding", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/maintaining-your-ai-built-website", lastmod: "2026-10-12", changefreq: "monthly", priority: "0.8" },
          { path: "/editorial", lastmod: "2026-11-01", changefreq: "monthly", priority: "0.7" },
          { path: "/blog/ai-agent-changed-live-site", lastmod: "2026-10-28", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/godot-web-export-bundle-size-2026", lastmod: "2026-10-29", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/npm-ci-build-failures-ai-platforms", lastmod: "2026-10-30", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/why-ai-agents-lose-context", lastmod: "2026-10-31", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/adsense-low-value-content-ai-built-sites", lastmod: "2026-10-30", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/serving-a-38mb-wasm-build", lastmod: "2026-10-31", changefreq: "monthly", priority: "0.8" },
          { path: "/blog/automating-your-own-browser-safely", lastmod: "2026-11-01", changefreq: "monthly", priority: "0.8" },
          { path: "/faq", changefreq: "monthly", priority: "0.8" },
          { path: "/contact", changefreq: "monthly", priority: "0.7" },
          { path: "/adsense-policy", changefreq: "yearly", priority: "0.4" },
          { path: "/privacy", changefreq: "yearly", priority: "0.5" },
          { path: "/terms", changefreq: "yearly", priority: "0.5" },
        ];

        const urls = entries.map((e) =>
          [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            `  </url>`,
          ]
            .filter(Boolean)
            .join("\n"),
        );

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
