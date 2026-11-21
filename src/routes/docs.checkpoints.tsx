import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, UL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/checkpoints")({
  head: () => ({
    meta: [
      { title: "Checkpoints — Black Whole Docs" },
      {
        name: "description",
        content:
          "Checkpoints are automatic snapshots of your project. Restore any point in your build history with one click.",
      },
      { property: "og:title", content: "Checkpoints — Black Whole Docs" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/checkpoints" }],
  }),
  component: CheckpointsDocs,
});

function CheckpointsDocs() {
  return (
    <article>
      <DocTitle kicker="Reference">Checkpoints</DocTitle>
      <Lead>
        A checkpoint is a snapshot of your project — files and conversation state — taken
        automatically before the agent starts work. If a build goes sideways, you can rewind
        to any checkpoint in one click.
      </Lead>

      <H2 id="what-stored">What a checkpoint stores</H2>
      <P>
        A checkpoint holds two things together: every file in the project and the conversation
        state at that moment. Restoring one brings back both — the code as it was and the chat
        context the agent was working from — so you never land in a state where the files say one
        thing and the conversation remembers another.
      </P>
      <P>
        Because a checkpoint is taken before every agent run, there is always a restore point from
        just before the last change. You do not have to remember to save anything; the safety net
        is already there when you need it.
      </P>

      <H2 id="automatic">When they're created</H2>
      <UL>
        <li>Automatically, before every agent run.</li>
        <li>Each checkpoint is labeled with the time and what triggered it.</li>
      </UL>

      <H2 id="restore">Restoring</H2>
      <UL>
        <li>Open <strong>History</strong> in the workspace top bar.</li>
        <li>Find the checkpoint you want and click <strong>Restore</strong>.</li>
        <li>Your files and the conversation return to that exact state. Work done after the checkpoint is replaced, not merged.</li>
      </UL>

      <H2 id="example">A worked example: rewinding a bad change</H2>
      <P>
        Say you asked the agent to redesign the hero section and the result is worse than what you
        had — the headline is muddled and a section you liked is gone. Instead of describing the
        old design back to the agent from memory:
      </P>
      <UL>
        <li>Open <strong>History</strong> in the workspace top bar.</li>
        <li>Find the checkpoint from just before the redesign — each one is labeled with the time and what triggered it.</li>
        <li>Click <strong>Restore</strong>. The files and the conversation return to that exact state, hero included.</li>
        <li>Describe the redesign again, this time with the one detail that matters — "keep the old headline, change only the background."</li>
      </UL>
      <P>
        The work done after the checkpoint is replaced, not merged, so check the project once after
        restoring: anything you built on top of the bad change is gone with it.
      </P>

      <H2 id="restore-or-fix">Restore, or ask the agent to fix it?</H2>
      <P>
        Restore when you want the old version back wholesale — it is the fastest undo on the
        platform, and it is exact. Ask the agent to fix it when the result is mostly right and one
        thing is wrong: a single sentence naming the problem ("too corporate", "the pricing section
        is missing", "the photos should be full width") gets a precise revision, and corrections
        against a real page are far more accurate than starting the prompt over.
      </P>

      <H2 id="vs-github">Checkpoints vs GitHub</H2>
      <P>
        Checkpoints and GitHub solve different problems. A checkpoint is automatic, instant, and
        lives inside the project — it is for undoing the last few steps of a build. A GitHub push is
        a deliberate, portable snapshot: a real repository with full version history that you can
        open in any editor, deploy on any host, and pull back into Black Whole. Use checkpoints
        while you iterate, and push to GitHub when a version is worth keeping outside the project.
      </P>

      <H2 id="tips">Tips</H2>
      <UL>
        <li>Restore is the fastest way to undo an agent change you don't like — faster than asking the agent to revert it.</li>
        <li>Checkpoints don't expire, so an old restore point is always there if you need it.</li>
      </UL>

      <Note title="Note">
        Restoring a checkpoint only affects the project workspace. Published sites and GitHub
        repos are untouched until you publish or push again.
      </Note>
    </article>
  );
}
