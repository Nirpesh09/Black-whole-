import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";

const PAGE_URL = "https://blackwhole.online/examples";

export const Route = createFileRoute("/examples")({
  head: () => ({
    meta: [
      { title: "Examples and worked builds — Black Whole" },
      {
        name: "description",
        content:
          "Real, documented examples of what Black Whole has built and fixed: a published site, a game export, a wasm bundle made shippable, and an agent editing a live site with verification.",
      },
      { property: "og:title", content: "Examples and worked builds — Black Whole" },
      {
        property: "og:description",
        content:
          "Documented builds and fixes from running Black Whole, with what was measured and what was learned.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: PAGE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: ExamplesPage,
});

const EXAMPLES = [
  {
    title: "An agent editing a live production site",
    problem:
      "A change has to land on a site that is already published, without breaking the pages around it.",
    what:
      "The agent read the existing files, made the edit, then re-read the result and checked that the changed section still rendered and the surrounding pages were untouched. The write-up includes the sequence of steps and where the run paused for a decision.",
    measured:
      "The published URL stayed the same before and after the edit; only the changed section differed in the served HTML.",
    link: "/blog/ai-agent-changed-live-site",
    linkLabel: "Read the walkthrough",
  },
  {
    title: "A game built from one prompt, exported for the web",
    problem:
      "Game output is easy to demo and hard to ship: the web export is where most builds fall over.",
    what:
      "A game request went through the build pipeline and produced a playable web export. The write-up records the actual bundle size and the load behaviour on a normal connection rather than the size the engine advertises.",
    measured:
      "Real export size and first-playable timing are listed in the post, including the parts that dominate the bundle.",
    link: "/blog/godot-web-export-bundle-size-2026",
    linkLabel: "See the measurements",
  },
  {
    title: "Making a 38 MB wasm build acceptable",
    problem:
      "A large binary build technically worked but loaded badly, which is the same as not working for a real visitor.",
    what:
      "Compression, cache headers and streaming delivery were changed one at a time and measured. The post shows which change actually moved the number and which made no measurable difference.",
    measured:
      "Before and after transfer sizes and time-to-interactive for the same build.",
    link: "/blog/serving-a-38mb-wasm-build",
    linkLabel: "Read the fix",
  },
  {
    title: "Repairing an install that only fails on a clean machine",
    problem:
      "Generated projects often install locally and fail in CI, which hides the problem until deploy day.",
    what:
      "The lockfile drift that causes `npm ci` to fail was traced and fixed so the build survives a clean, cached-free run.",
    measured:
      "A clean install reproduced the failure before the fix and passed after it, with no manual steps.",
    link: "/blog/npm-ci-build-failures-ai-platforms",
    linkLabel: "Read the diagnosis",
  },
  {
    title: "What an agent actually keeps in context",
    problem:
      "Long projects degrade because earlier decisions stop influencing later edits.",
    what:
      "A structured look at what leaves the working context first, how that shows up as inconsistent code, and the workflow that avoids it.",
    measured:
      "Observed behaviour across multi-step builds on this platform, described step by step.",
    link: "/blog/why-ai-agents-lose-context",
    linkLabel: "Read the analysis",
  },
  {
    title: "The AdSense rejection, audited honestly",
    problem:
      "Our own site was rejected for low value content after a review request.",
    what:
      "What the crawler actually received at the time, which pages were thin or broken, and the fixes that addressed the cause instead of adding filler.",
    measured:
      "Server-rendered word counts and route status before and after the repair.",
    link: "/blog/adsense-low-value-content-ai-built-sites",
    linkLabel: "Read the audit",
  },
];

function ExamplesPage() {
  return (
    <PageShell
      eyebrow="Examples"
      title="What Black Whole has actually built and fixed"
      intro="A showcase is only useful if the examples are real. Every entry below links to a written record of the work: the problem, what was done, and what was measured. We have not included screenshots of sites we cannot show or numbers we did not record."
    >
      <section style={{ maxWidth: 860, margin: "0 auto", padding: "0 20px 40px" }}>
        <div style={{ display: "grid", gap: 18 }}>
          {EXAMPLES.map((e) => (
            <article
              key={e.title}
              style={{ border: "1px solid rgba(28,25,23,0.10)", borderRadius: 14, padding: "20px 22px" }}
            >
              <h2 style={{ fontSize: 20, margin: "0 0 10px" }}>{e.title}</h2>
              <dl style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: "#6B6357" }}>
                <dt style={{ fontWeight: 600, color: "#1C1917", marginTop: 8 }}>The problem</dt>
                <dd style={{ margin: "2px 0 0" }}>{e.problem}</dd>
                <dt style={{ fontWeight: 600, color: "#1C1917", marginTop: 10 }}>What was done</dt>
                <dd style={{ margin: "2px 0 0" }}>{e.what}</dd>
                <dt style={{ fontWeight: 600, color: "#1C1917", marginTop: 10 }}>What was measured</dt>
                <dd style={{ margin: "2px 0 0" }}>{e.measured}</dd>
              </dl>
              <Link
                to={e.link}
                style={{ display: "inline-block", marginTop: 14, color: "#F2532A", fontSize: 15, fontWeight: 600, textDecoration: "none" }}
              >
                {e.linkLabel} →
              </Link>
            </article>
          ))}
        </div>

        <div
          style={{
            marginTop: 36,
            border: "1px solid rgba(28,25,23,0.10)",
            borderRadius: 14,
            padding: "20px 22px",
            background: "#FAFAF9",
          }}
        >
          <h2 style={{ fontSize: 19, margin: "0 0 10px" }}>What you can check without an account</h2>
          <p style={{ fontSize: 15, lineHeight: 1.7, color: "#6B6357", marginTop: 0 }}>
            You can read the <Link to="/docs" style={{ color: "#F2532A" }}>documentation</Link>, browse the{" "}
            <Link to="/templates" style={{ color: "#F2532A" }}>template gallery</Link>, and read the{" "}
            <Link to="/guides" style={{ color: "#F2532A" }}>guides</Link> with no sign-in. Building and
            publishing need an account, because a build runs a real agent on a real machine and the
            output has to belong to someone.
          </p>
          <h2 style={{ fontSize: 19, margin: "22px 0 10px" }}>What we will not do here</h2>
          <p style={{ fontSize: 15, lineHeight: 1.7, color: "#6B6357", margin: 0 }}>
            No invented testimonials, no stock "trusted by" logos, and no usage numbers we cannot
            point at. If this page is thin, that is because we would rather show six real builds than
            sixty decorated placeholders.
          </p>
        </div>
      </section>
    </PageShell>
  );
}
