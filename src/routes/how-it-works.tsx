import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";

const PAGE_URL = "https://blackwhole.online/how-it-works";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Black Whole works — the real build pipeline | Black Whole" },
      {
        name: "description",
        content:
          "The actual sequence behind a Black Whole build: brief analysis, planning, file-by-file generation, self-review and repair, preview, then publishing. What the agent does at each stage and where you make the decisions.",
      },
      { property: "og:title", content: "How Black Whole works — the real build pipeline" },
      {
        property: "og:description",
        content:
          "Analyse, plan, write, verify, preview, publish — what happens at each stage and what it costs you.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: PAGE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: HowItWorksPage,
});

const STAGES = [
  {
    n: "1",
    title: "You write a brief",
    body: "A sentence is enough to start. A sentence plus the audience, the pages you need, the tone and any hard constraint — a business name, a colour, a language — produces a noticeably better result. You are not writing code here; you are writing a specification that a model can act on.",
    you: "Decide what the site is for and who reads it.",
    agent: "Nothing yet.",
  },
  {
    n: "2",
    title: "The brief is analysed, not built",
    body: "A model whose only job is comprehension reads the brief and extracts the site type, audience, required sections, tone and explicit constraints. If something essential is genuinely ambiguous it asks one short question rather than guessing, because a wrong guess costs a whole build.",
    you: "Answer the clarifying question if one is asked.",
    agent: "Extracts structure and constraints; no files written.",
  },
  {
    n: "3",
    title: "A plan is produced",
    body: "The structured understanding becomes a plan: which files exist, what each one contains, which sections appear in what order, and what the visual direction is. This is where a vague brief becomes a concrete set of decisions.",
    you: "Nothing, unless you want to correct the direction.",
    agent: "Chooses architecture and page structure.",
  },
  {
    n: "4",
    title: "Files are written",
    body: "The agent writes real HTML, CSS and JavaScript file by file rather than swapping words into a template. Each file appears in the activity panel as it is written, so the build is inspectable while it happens rather than only afterwards.",
    you: "Nothing.",
    agent: "Writes the project files.",
  },
  {
    n: "5",
    title: "The result is checked and repaired",
    body: "A review pass reads back what was produced, checks that files reference each other correctly, and repairs what it can. This is why a build takes minutes rather than seconds, and why failures are visible: a stage that fails is reported as failed, not skipped silently.",
    you: "Nothing.",
    agent: "Runs verification and repair passes.",
  },
  {
    n: "6",
    title: "You get a preview",
    body: "A live preview is served so you can look at the result before it is public. This is the first point where your judgement matters: does it say what you meant, in the order you meant it.",
    you: "Review the output.",
    agent: "Serves the preview.",
  },
  {
    n: "7",
    title: "You iterate",
    body: "Edits go back through the same loop on the existing project, so the published address does not change when the design does. Checkpoints let you return to an earlier state when an edit makes things worse.",
    you: "Describe what should change, specifically.",
    agent: "Applies the change and re-verifies.",
  },
  {
    n: "8",
    title: "You publish",
    body: "Publishing puts the site on a public URL. On paid plans you can attach your own domain, and you can push the code to GitHub so it is not locked inside the platform. Publishing is not a safety review: what you publish is what visitors get.",
    you: "Decide to make it public, and where it lives.",
    agent: "Deploys the built output.",
  },
];

function HowItWorksPage() {
  return (
    <PageShell
      eyebrow="How it works"
      title="From one sentence to a live URL"
      intro="This is the sequence a build actually follows, verified against the running product rather than described aspirationally. Each stage says what the agent does and what you are responsible for."
    >
      <section style={{ maxWidth: 820, margin: "0 auto", padding: "0 20px 60px" }}>
        <div style={{ display: "grid", gap: 16 }}>
          {STAGES.map((s) => (
            <div
              key={s.n}
              style={{
                display: "grid",
                gridTemplateColumns: "40px 1fr",
                gap: 14,
                border: "1px solid rgba(28,25,23,0.10)",
                borderRadius: 14,
                padding: "18px 20px",
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  background: "#1C1917",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                {s.n}
              </div>
              <div>
                <h2 style={{ fontSize: 19, margin: "2px 0 8px" }}>{s.title}</h2>
                <p style={{ fontSize: 15, lineHeight: 1.75, margin: "0 0 10px" }}>{s.body}</p>
                <p style={{ fontSize: 14, lineHeight: 1.6, color: "#6B6357", margin: "0 0 4px" }}>
                  <strong style={{ color: "#1C1917" }}>Your part:</strong> {s.you}
                </p>
                <p style={{ fontSize: 14, lineHeight: 1.6, color: "#6B6357", margin: 0 }}>
                  <strong style={{ color: "#1C1917" }}>Agent's part:</strong> {s.agent}
                </p>
              </div>
            </div>
          ))}
        </div>

        <h2 style={{ fontSize: 23, marginTop: 40 }}>What a build is not</h2>
        <p style={{ fontSize: 15, lineHeight: 1.75 }}>
          It is not a single call to a language model that returns a page. It is a sequence of stages
          with verification in the middle, which is the only reason the output can be edited later
          without falling apart. It is also not a guarantee: a build can fail, a run can produce
          something you do not want, and the result is only as good as the brief and the review that
          follows it.
        </p>

        <h2 style={{ fontSize: 23, marginTop: 28 }}>What it costs</h2>
        <p style={{ fontSize: 15, lineHeight: 1.75 }}>
          Builds consume credits because a build is compute: analysis, generation and repair passes
          across several models. Free includes 25 credits a month; Pro and Premium are one-time
          monthly purchases with larger allowances, and top-up credits do not expire. The{" "}
          <Link to="/pricing" style={{ color: "#F2532A" }}>pricing page</Link> has the exact numbers.
        </p>

        <p style={{ fontSize: 15, lineHeight: 1.75 }}>
          The reference version of all of this — commands, connectors, secrets, checkpoints, domains
          and troubleshooting — is in the <Link to="/docs" style={{ color: "#F2532A" }}>documentation</Link>.
          Capabilities with their limits are listed on <Link to="/features" style={{ color: "#F2532A" }}>features</Link>,
          and measured examples are on <Link to="/examples" style={{ color: "#F2532A" }}>examples</Link>.
        </p>
      </section>
    </PageShell>
  );
}
