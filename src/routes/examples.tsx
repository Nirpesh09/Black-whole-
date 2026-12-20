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
          "Build a two-page café menu, check its links offline or edit a class timetable. Both starters include the source files and work without an account.",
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
    title: "Take a website from brief to published",
    summary:
      "Give the agent one audience and one action, then test the finished page at its public address rather than trusting the preview alone.",
    link: "/blog/prompt-to-published-complete-workflow",
  },
  {
    title: "Find what makes a Godot web build large",
    summary:
      "Separate the engine runtime from scene assets before choosing what to optimize. The walkthrough explains file size, response headers and repeatable checks.",
    link: "/blog/serving-a-38mb-wasm-build",
  },
  {
    title: "Make one change without breaking yesterday’s work",
    summary:
      "Pick a small edit, record what should stay the same, and check the published page independently before moving on to the next change.",
    link: "/blog/maintaining-your-ai-built-website",
  },
].filter((item) => isIndexableBlogPath(item.link));

function ExamplesPage() {
  return (
    <PageShell
      eyebrow="Examples"
      updated="19 December 2026"
      title="Worked examples for Black Whole builders"
      intro="Start with a small website you can open, change and take away. The engineering notes below cover common problems in larger builds."
    >
      <div id="cafe">
        <Section title="A café menu that keeps its price promise">
          <p>
            A café owner wants to show a starting price before a visitor opens the menu.
            Typing the same price into two pages makes it easy to advertise a drink that
            the café no longer sells. Our <a className="underline" href="/#watch-build">café editor</a>{" "}
            takes all three prices from one list and calculates the minimum each time it writes the files.
          </p>
          <h3 className="pt-3 text-lg font-semibold">Check the numbers before sharing</h3>
          <ol className="list-decimal space-y-3 pl-6">
            <li>
              The example starts at ₹90. Change filter coffee to ₹150. The home page should
              now show ₹140, the price of a cardamom latte. Choose View menu and check that
              the drinks still appear in the order you entered them.
            </li>
            <li>
              Clear the latte price. The editor should ask you to fill it in and disable
              the download. An empty field would otherwise look like a free drink.
              Enter 95 and check the home page again.
            </li>
            <li>
              Download and extract the ZIP. Keep the folder together. Open <code>index.html</code>,
              follow View menu to <code>pages/menu.html</code> and use Home to return.
              The starting price should still be ₹95 with the network disconnected.
            </li>
          </ol>
          <h3 className="pt-3 text-lg font-semibold">If the menu loses its styling</h3>
          <p>
            Open the menu file in a text editor. Its stylesheet link starts with{" "}
            <code>../</code> to move up one folder. The home page links directly to{" "}
            <code>cafe.css</code>. If only the menu looks unstyled, check that relative
            path before changing the CSS. The export is static. To update prices later,
            regenerate both pages or edit the menu and check the starting price yourself.
          </p>
          <p><a className="underline" href="/blog/how-to-write-a-website-brief-ai-understands">Write a brief with a testable outcome</a></p>
        </Section>
      </div>
      <Section title="A two-day pottery workshop">
        <p>
          The brief for this studio example was to let a visitor find a weekend class on a phone. We
          used four fictional classes so the entire schedule fits on one page. Both days are in the
          HTML. A small script adds a day picker, so the schedule also works when scripts are turned
          off. This is the starter supplied with the public editor.
        </p>
        <p className="flex flex-wrap gap-x-6 gap-y-2 font-semibold underline">
          <a href={WORKSHOP_URL}>Open the working timetable</a>
          <a href="/#live-studio">Edit it in the studio</a>
        </p>
        <h3 className="pt-3 text-lg font-semibold">Follow one change from source to screen</h3>
        <ol className="list-decimal space-y-3 pl-6">
          <li>
            Open the timetable. Saturday shows Wheel basics at 10:00 and Glazing at 14:00. Choose
            Sunday with the keyboard or by tapping. Hand building and Firing day should replace the
            Saturday classes, and the count should still be two.
          </li>
          <li>
            In the studio, choose <strong>Add a Sunday evening class</strong>. Select Sunday in the
            preview. Surface decoration appears at 16:00 and the count becomes three. Saturday still
            has two classes. Open <code>index.html</code> in the file list to see the new entry
            inside <code>sunday-classes</code>.
          </li>
          <li>
            Choose <strong>Download HTML</strong> and open the saved file with your network
            connection off. Both day buttons still work because the download contains its own styles
            and script. Reopening the original link gives you the four-class starting point.
          </li>
        </ol>
        <h3 className="pt-3 text-lg font-semibold">Why the class count stays accurate</h3>
        <p>
          Each day owns one list in the page. The filter counts the entries in the selected list
          each time you press a day button. Adding a third Sunday class changes both the visible
          list and the spoken count without a second edit. With scripts off, both lists remain
          visible and the inactive controls stay hidden. You can inspect the original{" "}
          <a className="underline" href="/worked-examples/pottery-workshop/app.js">
            filter script
          </a>{" "}
          and{" "}
          <a className="underline" href="/worked-examples/pottery-workshop/styles.css">
            stylesheet
          </a>
          .
        </p>
      </Section>
      <section style={{ maxWidth: 860, margin: "0 auto", padding: "0 20px 40px" }}>
        {EXAMPLES.length > 0 && (
          <div>
            <h2 className="mb-5 text-2xl font-semibold">Engineering walkthroughs</h2>
            <div style={{ display: "grid", gap: 18 }}>
              {EXAMPLES.map((e) => (
                <article
                  key={e.title}
                  style={{
                    border: "1px solid rgba(28,25,23,0.10)",
                    borderRadius: 14,
                    padding: "20px 22px",
                  }}
                >
                  <h3 style={{ fontSize: 20, margin: "0 0 10px" }}>{e.title}</h3>
                  <p style={{ lineHeight: 1.7, color: "#6B6357" }}>{e.summary}</p>
                  <Link
                    to={e.link}
                    style={{
                      display: "inline-block",
                      marginTop: 14,
                      color: "#F2532A",
                      fontSize: 15,
                      fontWeight: 600,
                      textDecoration: "none",
                    }}
                  >
                    Read walkthrough<span className="sr-only"> — {e.title}</span> →
                  </Link>
                </article>
              ))}
            </div>
          </div>
        )}

        <div
          style={{
            marginTop: 36,
            border: "1px solid rgba(28,25,23,0.10)",
            borderRadius: 14,
            padding: "20px 22px",
            background: "#FAFAF9",
          }}
        >
          <h2 style={{ fontSize: 19, margin: "0 0 10px" }}>
            What you can check without an account
          </h2>
          <p style={{ fontSize: 15, lineHeight: 1.7, color: "#6B6357", marginTop: 0 }}>
            You can read the{" "}
            <Link to="/docs" style={{ color: "#F2532A" }}>
              documentation
            </Link>
            , browse the{" "}
            <Link to="/templates" style={{ color: "#F2532A" }}>
              template gallery
            </Link>
            , and read the{" "}
            <Link to="/guides" style={{ color: "#F2532A" }}>
              guides
            </Link>{" "}
            with no sign-in. Building and publishing need an account, because a build runs a real
            agent on a real machine and the output has to belong to someone.
          </p>
        </div>
      </section>
    </PageShell>
  );
}
