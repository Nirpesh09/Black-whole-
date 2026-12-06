import { createFileRoute, Link } from "@tanstack/react-router";
import { isIndexableBlogPath } from "@/lib/blog-posts";
import { PageShell, Section } from "@/components/site/PageShell";
import { WORKSHOP_URL } from "@/lib/workshop-example";

const PAGE_URL = "https://blackwhole.online/examples";

export const Route = createFileRoute("/examples")({
  head: () => ({
    meta: [
      { title: "Examples and worked builds — Black Whole" },
      {
        name: "description",
        content:
          "Open a working class timetable, edit it in the public studio and test the downloaded HTML. Follow Black Whole’s worked build and debugging notes.",
      },
      { property: "og:title", content: "Examples and worked builds — Black Whole" },
      {
        property: "og:description",
        content:
          "A runnable timetable with editable source, expected filter results and an offline export, plus worked examples from Black Whole.",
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
      updated="3 December 2026"
      title="Worked examples for Black Whole builders"
      intro="Start with a small website you can open, change and take away. The engineering notes below cover common problems in larger builds."
    >
      <Section title="A two-day pottery workshop">
        <p>
          The brief for this studio example was to let a visitor find a weekend class on a phone.
          We used four fictional classes so the entire schedule fits on one page. Both days are in
          the HTML. A small script adds a day picker, so the schedule also works when scripts are
          turned off. This is the starter supplied with the public editor.
        </p>
        <p className="flex flex-wrap gap-x-6 gap-y-2 font-semibold underline">
          <a href={WORKSHOP_URL}>Open the working timetable</a>
          <a href="/#live-studio">Edit it in the studio</a>
        </p>
        <h3 className="pt-3 text-lg font-semibold">Follow one change from source to screen</h3>
        <ol className="list-decimal space-y-3 pl-6">
          <li>
            Open the timetable. Saturday shows Wheel basics at 10:00 and Glazing at 14:00.
            Choose Sunday with the keyboard or by tapping. Hand building and Firing day should
            replace the Saturday classes, and the count should still be two.
          </li>
          <li>
            In the studio, choose <strong>Add a Sunday evening class</strong>. Select Sunday in
            the preview. Surface decoration appears at 16:00 and the count becomes three.
            Saturday still has two classes. Open <code>index.html</code> in the file list to see
            the new entry inside <code>sunday-classes</code>.
          </li>
          <li>
            Choose <strong>Download HTML</strong> and open the saved file with your network
            connection off. Both day buttons still work because the download contains its own
            styles and script. Reopening the original link gives you the four-class starting point.
          </li>
        </ol>
        <h3 className="pt-3 text-lg font-semibold">Why the class count stays accurate</h3>
        <p>
          Each day owns one list in the page. The filter counts the entries in the selected list
          each time you press a day button. Adding a third Sunday class changes both the visible
          list and the spoken count without a second edit. With scripts off, both lists remain
          visible and the inactive controls stay hidden. You can inspect the original
          {" "}<a className="underline" href="/worked-examples/pottery-workshop/app.js">filter script</a>
          {" "}and <a className="underline" href="/worked-examples/pottery-workshop/styles.css">stylesheet</a>.
        </p>
      </Section>
      <section style={{ maxWidth: 860, margin: "0 auto", padding: "0 20px 40px" }}>
        <h2 className="mb-5 text-2xl font-semibold">Engineering walkthroughs</h2>
        <div style={{ display: "grid", gap: 18 }}>
          {EXAMPLES.filter((item) => isIndexableBlogPath(item.link)).map((e) => (
            <article
              key={e.title}
              style={{ border: "1px solid rgba(28,25,23,0.10)", borderRadius: 14, padding: "20px 22px" }}
            >
              <h3 style={{ fontSize: 20, margin: "0 0 10px" }}>{e.title}</h3>
              <p style={{ lineHeight: 1.7, color: "#6B6357" }}>{e.summary}</p>
              <Link
                to={e.link}
                style={{ display: "inline-block", marginTop: 14, color: "#F2532A", fontSize: 15, fontWeight: 600, textDecoration: "none" }}
              >
                Read walkthrough<span className="sr-only"> — {e.title}</span> →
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
