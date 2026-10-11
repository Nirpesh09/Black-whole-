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
