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
          "Worked examples for reviewing a Black Whole edit, measuring a game export, diagnosing a clean install and restoring project context.",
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
    "title": "Review a homepage edit with a Black Whole checkpoint",
    "summary": "A worked review exercise using a headline change, a preview link and the published page.",
    "link": "/blog/ai-agent-changed-live-site"
  },
  {
    "title": "Measuring the files in a Godot web export",
    "summary": "Work out whether the engine, scene assets or network transfer accounts for the size of a game.",
    "link": "/blog/godot-web-export-bundle-size-2026"
  },
  {
    "title": "Diagnosing a clean-install failure in Black Whole CI",
    "summary": "Follow the same install, type-check, regression and build steps used by the repository.",
    "link": "/blog/npm-ci-build-failures-ai-platforms"
  },
  {
    "title": "What a Black Whole checkpoint remembers",
    "summary": "Understand the difference between restored files, conversation rows and saved agent memory.",
    "link": "/blog/why-ai-agents-lose-context"
  },
  {
    "title": "What we found in Black Whole’s public content review",
    "summary": "A page-level audit of repeated paragraphs, conflicting plan descriptions and the links readers follow.",
    "link": "/blog/adsense-low-value-content-ai-built-sites"
  }
];

function ExamplesPage() {
  return (
    <PageShell
      eyebrow="Examples"
      title="Worked examples for Black Whole builders"
      intro="Use these walkthroughs to review a change, diagnose a failed build or measure a game export. Each one explains what to inspect and how to interpret the result."
    >
      <section style={{ maxWidth: 860, margin: "0 auto", padding: "0 20px 40px" }}>
        <div style={{ display: "grid", gap: 18 }}>
          {EXAMPLES.map((e) => (
            <article
              key={e.title}
              style={{ border: "1px solid rgba(28,25,23,0.10)", borderRadius: 14, padding: "20px 22px" }}
            >
              <h2 style={{ fontSize: 20, margin: "0 0 10px" }}>{e.title}</h2>
              <p style={{ lineHeight: 1.7, color: "#6B6357" }}>{e.summary}</p>
              <Link
                to={e.link}
                style={{ display: "inline-block", marginTop: 14, color: "#F2532A", fontSize: 15, fontWeight: 600, textDecoration: "none" }}
              >
                Read {e.title} →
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
        </div>
      </section>
    </PageShell>
  );
}
