import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { BLOG_LAST_UPDATED, INDEXABLE_BLOG_POSTS } from "@/lib/blog-posts";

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
        // Include canonical public reading pages and derive article dates from their source.
        const entries: SitemapEntry[] = [
          { path: "/", lastmod: "2026-12-03", changefreq: "weekly", priority: "1.0" },
          { path: "/about", changefreq: "monthly", priority: "0.8" },
          { path: "/features", changefreq: "monthly", priority: "0.8" },
          { path: "/how-it-works", changefreq: "monthly", priority: "0.8" },
          { path: "/use-cases", changefreq: "monthly", priority: "0.8" },
          { path: "/guides", changefreq: "monthly", priority: "0.8" },
          { path: "/examples", lastmod: "2026-12-03", changefreq: "monthly", priority: "0.7" },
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
          // Remaining indexable docs pages. No lastmod: docs pages carry no
          // date metadata in the codebase, and a made-up date is worse than
          // none. (/docs/api-keys is a redirect to /docs/secrets — excluded.)
          { path: "/docs/agent-commands", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/authentication", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/checkpoints", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/connectors", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/database", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/domains", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/models-gateway", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/os-builder", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/publicity", changefreq: "monthly", priority: "0.5" },
          { path: "/docs/rewards", changefreq: "monthly", priority: "0.5" },
          { path: "/docs/showcase", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/tools", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/voice", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/watcher", changefreq: "monthly", priority: "0.6" },
          { path: "/models", changefreq: "monthly", priority: "0.6" },
          { path: "/os", changefreq: "monthly", priority: "0.6" },
          { path: "/cookies", changefreq: "yearly", priority: "0.4" },
          { path: "/guides/how-to-build-a-website-with-ai", lastmod: "2026-09-23", changefreq: "monthly", priority: "0.9" },
          { path: "/guides/vibe-coding-tools", lastmod: "2026-10-07", changefreq: "weekly", priority: "0.95" },
          { path: "/blog", lastmod: BLOG_LAST_UPDATED, changefreq: "weekly", priority: "0.9" },
          ...INDEXABLE_BLOG_POSTS.map((post) => ({
            path: `/blog/${encodeURIComponent(post.slug)}`,
            lastmod: post.dateModified ?? post.datePublished,
            changefreq: "monthly" as const,
            priority: "0.8",
          })),
          { path: "/editorial", lastmod: "2026-11-01", changefreq: "monthly", priority: "0.7" },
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
