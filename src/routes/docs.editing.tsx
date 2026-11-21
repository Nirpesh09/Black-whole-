import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, OL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/editing")({
  head: () => ({
    meta: [
      { title: "Editing and iterating on a Black Whole build" },
      {
        name: "description",
        content:
          "How to refine a site after the first build: targeted corrections, Plan versus Build mode, the activity checklist, project switching, and recovering from a…",
      },
      { property: "og:title", content: "Editing and iterating on a Black Whole build" },
      {
        property: "og:description",
        content: "Targeted corrections, Plan versus Build mode, and recovering from a bad change.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/editing" }],
  }),
  component: Editing,
});

function Editing() {
  return (
    <article>
      <DocTitle kicker="Guide">Editing and iterating</DocTitle>
      <Lead>
        The first build is a starting point, not a final answer. Most good sites come out of four or
        five rounds of small corrections. This page explains how editing works, what the two modes
        are for, and how to get out of trouble when a change goes the wrong way.
      </Lead>

      <H2 id="targeted">Targeted edits</H2>
      <P>
        When you send a message after a build exists, the agent loads the current files, decides
        which of them your request touches, and rewrites only those. Sections you never mentioned
        are left exactly as they are. That is why "make the footer three columns" is safe, while
        "redo the whole thing but nicer" throws away work you may have liked.
      </P>
      <P>
        Each edit appears in the activity checklist with the real file path, so you can see exactly
        what was touched. If the agent had to change something you did not ask about — a shared
        stylesheet, for instance — that file shows up too.
      </P>

      <H2 id="modes">Plan mode and Build mode</H2>
      <Table
        head={["Mode", "What it does", "When to use it"]}
        rows={[
          ["Build", "Goes straight to writing files after any necessary clarifying questions.", "Small changes, and first drafts where you want something to react to."],
          ["Plan", "Returns a written plan of pages, sections, and data. Nothing is written until you approve.", "Multi-page sites, restructures, and anything where a wrong turn is expensive."],
        ]}
      />
      <P>
        A plan can be sent back for changes as many times as you like before you approve it. Once
        approved, the build follows it step by step and you can compare the checklist against the
        plan you agreed to.
      </P>

      <H2 id="checklist">Reading the activity checklist</H2>
      <P>
        Every line in the checklist corresponds to a real server event. Nothing is simulated to make
        the wait feel productive.
      </P>
      <UL>
        <li><strong>Pulsing</strong> — the step is running right now.</li>
        <li><strong>Ticked</strong> — the step finished successfully.</li>
        <li><strong>Red</strong> — the step failed, with the underlying error shown inline.</li>
        <li><strong>Grouped rows</strong> — file operations collapse under a heading; expand to see each path.</li>
      </UL>
      <P>
        If a build stops with a red step, the message tells you whether the problem was the model,
        the provider, your key, or the content of the request. Those four have very different fixes.
      </P>

      <H2 id="projects">Working across projects</H2>
      <OL>
        <li>The project name sits at the top of the workspace. Click it to slide open the project list.</li>
        <li>Switch between projects there, or create a new one without leaving the page.</li>
        <li>Your remaining credits are shown in the same panel.</li>
        <li>Each project keeps its own chat history, files, and published state.</li>
      </OL>

      <H2 id="recover">When a change goes wrong</H2>
      <H3>Ask for the reverse</H3>
      <P>
        The fastest fix is usually a plain instruction: "put the previous hero back, with the photo
        on the right". The agent has the conversation history and can restore what it changed.
      </P>
      <H3>Use GitHub history</H3>
      <P>
        If the project is connected to GitHub with auto-sync on, every build is pushed as a commit.
        That gives you a full, ordinary version history and the ability to revert precisely.
      </P>
      <Note title="Before a big restructure">
        Push to GitHub first, or duplicate the project. A restructure that touches every page is
        exactly the moment you want a snapshot to fall back to.
      </Note>
    </article>
  );
}
