import { createFileRoute, Link } from "@tanstack/react-router";
import {
  DocTitle,
  Lead,
  H2,
  P,
  Steps,
  Step,
  FeatureGrid,
  Callout,
  Table,
  DocVideo,
  Note,
} from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/games")({
  head: () => ({
    meta: [
      { title: "Building AI games: Black Whole Docs" },
      {
        name: "description",
        content:
          "Create, playtest, and publish browser games with natural language. Learn how the games hub, concept wizard, sandboxed preview, and public play pages work.",
      },
      { property: "og:title", content: "Building AI games: Black Whole Docs" },
      {
        property: "og:description",
        content:
          "Create, playtest, and publish browser games with natural language in Black Whole.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/games" }],
  }),
  component: Games,
});

function Games() {
  return (
    <article>
      <DocTitle kicker="Guide">Building AI games</DocTitle>
      <Lead>
        Black Whole includes a dedicated games builder alongside the AI website builder and chat
        assistant. You can design, playtest, iterate, and publish playable browser games using plain
        text prompts.
      </Lead>

      <DocVideo
        src="/docs/video/games-demo.mp4"
        poster="/docs/video/games-demo.jpg"
        title="From concept to a playable game"
        caption="Creating and refining a game inside the workspace"
      />

      <H2 id="starting">Starting a game</H2>
      <P>
        The games hub lives at <strong>/agent/games</strong>. You start every new game from this
        hub. When you start a build, a short concept wizard called <strong>GamePlanWizard</strong> asks
        a few questions about your concept before generation begins.
      </P>
      <Steps>
        <Step n={1} title="Open the games hub">
          Navigate to <strong>/agent/games</strong> to browse existing titles or begin a new build.
        </Step>
        <Step n={2} title="Answer the GamePlanWizard">
          Provide brief responses about mechanics, controls, and visual tone to shape the initial plan.
        </Step>
        <Step n={3} title="Review and playtest">
          The agent writes the project files and loads the playable result directly in your preview.
        </Step>
      </Steps>

      <H2 id="building">How game building works</H2>
      <P>
        Building a game works like building a website: the agent plans, writes the code, verifies it
        runs, and you can iterate by describing changes. Every game gets a generated thumbnail used as
        its cover art.
      </P>
      <FeatureGrid
        items={[
          {
            title: "GamePlanWizard",
            body: "A brief concept wizard that clarifies mechanics and goals before code is written.",
          },
          {
            title: "GameSwitcher",
            body: "Switch between games and website projects at any time within the workspace.",
          },
          {
            title: "Sandboxed runtime",
            body: "Games run in a sandboxed iframe, so a game cannot touch the rest of the site.",
          },
          {
            title: "Cover art",
            body: "Every game receives an automatically generated thumbnail for cover display.",
          },
        ]}
      />

      <H2 id="publishing">Public play pages</H2>
      <P>
        Published games get a public play page at <strong>/play/&lt;gameId&gt;</strong>. Anyone can play a
        published game with no account needed. Drafts remain visible only to the owner.
      </P>
      <Table
        head={["Feature", "Details"]}
        rows={[
          [
            "Public access",
            "Anyone can open and play a published game page without registering or signing in.",
          ],
          [
            "Play counter",
            "Track total plays on the page. A play is counted when the player actually starts the game.",
          ],
          [
            "Call to action",
            "Play pages include a 'build your own game' prompt encouraging visitors to create their own.",
          ],
        ]}
      />

      <H2 id="ownership">Code ownership and iteration</H2>
      <P>
        A game is a real web project: it is code you own, it can be edited, and it publishes the same
        way a site does. You can ask the agent to tweak difficulty, add scoreboards, or change visual
        assets at any time.
      </P>
      <Callout tone="info" title="Full code flexibility">
        Because game projects consist of standard web code, you keep complete ownership of the source
        files and can publish or expand them whenever you wish. See{" "}
        <Link to="/docs/publishing" className="font-medium text-primary underline">
          Publishing and GitHub
        </Link>
        .
      </Callout>

      <Note title="Note on safety">
        The sandboxed iframe environment ensures all game scripts execute in isolation without
        accessing sensitive storage or session state from the main application.
      </Note>
    </article>
  );
}
