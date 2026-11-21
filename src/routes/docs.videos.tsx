import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, DocVideo, Callout, FeatureGrid } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/videos")({
  head: () => ({
    meta: [
      { title: "Black Whole video guides" },
      {
        name: "description",
        content:
          "Short clips covering the whole of Black Whole: the build loop, the super agent, games, the showcase, and account security.",
      },
      { property: "og:title", content: "Black Whole video guides" },
      {
        property: "og:description",
        content: "Watch the build loop, the super agent, games, and security in a few minutes.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/videos" }],
  }),
  component: Videos,
});

function Videos() {
  return (
    <article>
      <DocTitle
        kicker="Watch"
        lede="Six short clips: a hyper-animated overview first, then one per part of the product. Each runs short, so you can watch the whole set before your first build finishes."
      >
        Video guides
      </DocTitle>

      <Lead>
        Black Whole is three products in one account: a website builder, a super agent, and a games
        studio. These clips show the shape of each one, in the order you are most likely to meet them.
      </Lead>

      <H2 id="overview">0. The full picture</H2>
      <P>
        Start here: a hyper-animated tour of the whole loop — describe anything in plain
        words and watch the super agent plan, build, verify and publish it.
      </P>
      <DocVideo
        src="/agent-how-it-works.mp4"
        title="How our agent works"
        caption="From plain words to a real website, game, or app."
      />

      <H2 id="build">1. The build loop</H2>
      <P>
        Describe the site in plain words. The agent plans, writes the files, runs the result, checks
        it renders, and only then reports back. You can interrupt at any point and change direction.
      </P>
      <DocVideo
        src="/docs/video/getting-started-demo.mp4"
        poster="/docs/video/getting-started-demo.jpg"
        title="Watch the agent build"
        caption="Plan, write, verify, publish. Read the full walkthrough in Getting started."
      />

      <H2 id="superagent">2. The super agent</H2>
      <P>
        The super agent is the assistant that sits beside the builder. It keeps durable memory, has
        its own file workspace, and can be given saved commands you reuse across conversations.
      </P>
      <DocVideo
        src="/docs/video/superagent-demo.mp4"
        poster="/docs/video/superagent-demo.jpg"
        title="The super agent at work"
        caption="Memory, files, and tools that persist between conversations."
      />

      <H2 id="games">3. Games</H2>
      <P>
        A game is a web project like any other. A short concept wizard asks what you have in mind,
        the agent builds it, and publishing gives you a public page anyone can play.
      </P>
      <DocVideo
        src="/docs/video/games-demo.mp4"
        poster="/docs/video/games-demo.jpg"
        title="Build and publish a game"
        caption="From a one-line concept to a page with a real play counter."
      />

      <H2 id="showcase">4. Showcase and templates</H2>
      <P>
        Before writing a prompt, look at what the tool actually produces. Templates give the agent a
        working skeleton, and the showcase shows finished work you can learn from.
      </P>
      <DocVideo
        src="/docs/video/showcase-demo.mp4"
        poster="/docs/video/showcase-demo.jpg"
        title="Showcase and templates"
        caption="Start from real, working examples instead of a blank page."
      />

      <H2 id="security">5. Security</H2>
      <P>
        Your account, your project secrets, and your published work are separate things, each with
        its own protection. The short version: nothing is readable by another account, and project
        secrets never reach the browser.
      </P>
      <DocVideo
        src="/docs/video/security-demo.mp4"
        poster="/docs/video/security-demo.jpg"
        title="Your account, locked down"
        caption="Encrypted, access-controlled, and private by default."
      />

      <Callout tone="info" title="Reading further">
        Each clip has a written guide with the detail:{" "}
        <Link to="/docs/getting-started" className="font-medium text-foreground underline">
          Getting started
        </Link>
        ,{" "}
        <Link to="/docs/superagent" className="font-medium text-foreground underline">
          the super agent
        </Link>
        ,{" "}
        <Link to="/docs/games" className="font-medium text-foreground underline">
          games
        </Link>
        ,{" "}
        <Link to="/docs/showcase" className="font-medium text-foreground underline">
          showcase and templates
        </Link>
        , and{" "}
        <Link to="/docs/security" className="font-medium text-foreground underline">
          security and privacy
        </Link>
        .
      </Callout>

      <H2 id="more">Where to go next</H2>
      <FeatureGrid
        items={[
          {
            title: "Start a build",
            body: "The fastest way to learn the loop is to run one on something small and real.",
            to: "/docs/getting-started",
          },
          {
            title: "Write a better prompt",
            body: "Prompt quality is the single biggest factor in how close the first build lands.",
            to: "/docs/prompting",
          },
          {
            title: "Publish it",
            body: "Take the result live on a free subdomain, then attach your own domain.",
            to: "/docs/publishing",
          },
          {
            title: "Understand the cost",
            body: "What each kind of action costs, and how the monthly allowance works.",
            to: "/docs/credits",
          },
        ]}
      />
    </article>
  );
}
