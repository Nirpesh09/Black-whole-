import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";

const PAGE_URL = "https://blackwhole.online/guides";

export const Route = createFileRoute("/guides/")({
  head: () => ({
    meta: [
      { title: "Guides — building and shipping real websites with AI | Black Whole" },
      {
        name: "description",
        content:
          "Long-form guides written from building Black Whole and shipping sites with it: choosing a builder, writing a brief an agent can act on, SEO, costs, and what breaks after launch.",
      },
      { property: "og:title", content: "Black Whole guides — building with AI, honestly" },
      {
        property: "og:description",
        content:
          "Practical, first-hand guides on AI website building, written from our own builds rather than from a keyword list.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: PAGE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: GuidesHub,
});

const GUIDES = [
  {
    to: "/guides/how-to-build-a-website-with-ai",
    title: "How to build a website with AI, end to end",
    blurb:
      "The full path from a one-line idea to a live site: what to write in the brief, what the agent does with it, how to review the result, and what to check before you point a domain at it.",
    tag: "Start here",
  },
  {
    to: "/guides/vibe-coding-tools",
    title: "Vibe coding tools compared: what each one actually finishes",
    blurb:
      "Black Whole, Lovable, Bolt, v0 and Replit differ less in the prompt box than in what happens after generation. A comparison of where each stops and what you still have to do yourself.",
    tag: "Choosing a tool",
  },
  {
    to: "/blog/ai-builder-vs-templates-vs-agency",
    title: "AI builder vs templates vs agency",
    blurb:
      "Three ways to get a site, with the real cost and control trade-offs of each, including the maintenance burden people forget to count.",
    tag: "Deciding",
  },
  {
    to: "/blog/how-to-write-a-website-brief-ai-understands",
    title: "Writing a brief an AI can actually act on",
    blurb:
      "Why vague briefs produce generic sites, and the specific details that change output quality: audience, page list, tone, constraints, and the one thing to leave out.",
    tag: "Prompting",
  },
  {
    to: "/blog/seo-basics-for-ai-generated-websites",
    title: "SEO basics for AI-generated websites",
    blurb:
      "The handful of technical decisions that decide whether a generated site can rank at all, plus how to check them yourself in a browser.",
    tag: "After launch",
  },
  {
    to: "/blog/maintaining-your-ai-built-website",
    title: "Maintaining a site you did not hand-write",
    blurb:
      "What to keep, what to re-prompt, and how to avoid the failure mode where every edit quietly breaks a page nobody looked at.",
    tag: "After launch",
  },
];

const ENGINEERING = [
  {
    to: "/blog/ai-agent-changed-live-site",
    title: "What happens when an AI agent edits a live site",
    blurb:
      "A recorded walk through an agent changing production code, including how the change was verified afterwards.",
  },
  {
    to: "/blog/godot-web-export-bundle-size-2026",
    title: "Godot 4 WebGL exports: real bundle sizes",
    blurb:
      "Measured export sizes and load times from an actual game build, not from documentation claims.",
  },
  {
    to: "/blog/npm-ci-build-failures-ai-platforms",
    title: "Fixing npm ci lockfile failures",
    blurb:
      "Why AI-generated projects break reproducible installs, and the exact fix that survives a clean CI run.",
  },
  {
    to: "/blog/serving-a-38mb-wasm-build",
    title: "Serving a 38 MB wasm bundle without wrecking load",
    blurb:
      "Compression, caching and streaming decisions that made a large binary acceptable in production.",
  },
  {
    to: "/blog/why-ai-agents-lose-context",
    title: "Why coding agents forget your project",
    blurb:
      "Context loss as a mechanical problem: what falls out of the window first and how to structure work around it.",
  },
  {
    to: "/blog/adsense-low-value-content-ai-built-sites",
    title: "AdSense said low value content: what actually fixes it",
    blurb:
      "Our own review rejection, what we found when we audited the site properly, and the fixes that addressed causes rather than symptoms.",
  },
];

function GuidesHub() {
  return (
    <PageShell
      eyebrow="Guides"
      title="Guides for building something real with AI"
      intro="These are written from our own work: building Black Whole, shipping sites with it, and fixing what broke. Where we measured something, the numbers come from our runs. Where we have not tested something, we say so instead of filling the page."
    >
      <section style={{ maxWidth: 860, margin: "0 auto", padding: "0 20px 40px" }}>
        <h2 style={{ fontSize: 24, margin: "8px 0 16px" }}>Start with these</h2>
        <div style={{ display: "grid", gap: 14 }}>
          {GUIDES.map((g) => (
            <Link
              key={g.to}
              to={g.to}
              style={{
                display: "block",
                border: "1px solid rgba(28,25,23,0.10)",
                borderRadius: 14,
                padding: "18px 20px",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div style={{ fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", color: "#F2532A", marginBottom: 6 }}>
                {g.tag}
              </div>
              <div style={{ fontSize: 19, fontWeight: 600, marginBottom: 6 }}>{g.title}</div>
              <div style={{ fontSize: 15, lineHeight: 1.6, color: "#6B6357" }}>{g.blurb}</div>
            </Link>
          ))}
        </div>

        <h2 style={{ fontSize: 24, margin: "40px 0 8px" }}>Engineering notes</h2>
        <p style={{ fontSize: 15, lineHeight: 1.7, color: "#6B6357", marginBottom: 16 }}>
          Write-ups from problems we hit while building the platform. These are the pages most
          useful if you already ship software and want to know how the agent behaves when something
          is genuinely broken.
        </p>
        <div style={{ display: "grid", gap: 12 }}>
          {ENGINEERING.map((g) => (
            <Link
              key={g.to}
              to={g.to}
              style={{
                display: "block",
                borderLeft: "3px solid rgba(28,25,23,0.14)",
                padding: "4px 0 4px 16px",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 600 }}>{g.title}</div>
              <div style={{ fontSize: 14, lineHeight: 1.6, color: "#6B6357" }}>{g.blurb}</div>
            </Link>
          ))}
        </div>

        <div
          style={{
            marginTop: 40,
            border: "1px solid rgba(28,25,23,0.10)",
            borderRadius: 14,
            padding: "18px 20px",
            background: "#FAFAF9",
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>Prefer reference material?</div>
          <p style={{ fontSize: 15, lineHeight: 1.7, color: "#6B6357", margin: 0 }}>
            The <Link to="/docs" style={{ color: "#F2532A" }}>documentation</Link> covers the build
            pipeline, publishing, credits, connectors and troubleshooting in reference form. The{" "}
            <Link to="/examples" style={{ color: "#F2532A" }}>examples page</Link> shows what the
            platform has actually produced.
          </p>
        </div>
      </section>
    </PageShell>
  );
}
