import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, UL, Table, Note } from "@/components/docs/doc-ui";
import pipelineImage from "@/assets/docs-prompt-pipeline.jpg";
import workflowImage from "@/assets/docs-live-workflow.jpg";
import publishImage from "@/assets/docs-publish-flow.jpg";
import securityImage from "@/assets/docs-security-vault.jpg";

export const Route = createFileRoute("/docs/")({
  head: () => ({
    meta: [
      { title: "Black Whole Documentation — Build websites with AI" },
      {
        name: "description",
        content:
          "Complete documentation for Black Whole: the AI website builder, the super agent, games, writing prompts, editing, publishing, credits, and security.",
      },
      { property: "og:title", content: "Black Whole Documentation — Build websites with AI" },
      {
        property: "og:description",
        content:
          "Guides for building, editing, and publishing websites with the Black Whole builder, plus credits, keys and security reference.",
      },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { property: "og:url", content: "https://blackwhole.online/docs" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs" }],
  }),
  component: DocsOverview,
});

function DocsOverview() {
  return (
    <article>
      <figure className="mb-8 overflow-hidden rounded-2xl border border-border bg-black">
        <video
          src="/blackwhole-docs-intro.mp4"
          className="aspect-[21/9] w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="Black Whole logo animation"
        />
      </figure>
      <DocTitle kicker="Documentation">How Black Whole works</DocTitle>
      <Lead>
        Black Whole turns a plain-language description into a working website. You write what you want,
        the agent researches, plans, writes the files, checks its own work, and hands you a live
        preview you can keep editing. This documentation explains every part of that loop, from
        your first prompt to a published site on your own domain.
      </Lead>
      <figure className="my-8 overflow-hidden rounded-2xl border border-border bg-card"><img src={pipelineImage} alt="Prompt moving through planning, code generation, validation, and live preview" width={1600} height={900} className="w-full" /><figcaption className="border-t border-border px-4 py-3 text-xs text-muted-foreground">One request, an inspectable sequence: understand, plan, build, verify, preview.</figcaption></figure>

      <H2 id="pipeline">The build pipeline</H2>
      <P>
        A Black Whole build is not a single call to a language model. Each request moves through a fixed
        sequence of stages, and you can watch every stage happen in the activity panel next to the
        chat. Nothing in that panel is decorative: each line appears because the server emitted a
        real event for it.
      </P>
      <Table
        head={["Stage", "What happens"]}
        rows={[
          ["Analyse", "The agent reads your brief, extracts the real goal, audience, tone, and required pages, and decides whether anything essential is missing."],
          ["Clarify", "If something genuinely changes the outcome — a booking flow versus a brochure page, for example — you get two or three short questions instead of a guess."],
          ["Research", "When your prompt mentions a website, the agent opens it, screenshots it, and reads the page so the build reflects the real thing rather than an assumption."],
          ["Plan", "The agent records the pages, sections, and data the build needs before execution. The plan stays internal so work begins without an approval interruption."],
          ["Write", "Files are generated one at a time. Each file appears in the checklist as it is created, with its real path."],
          ["Review", "The agent re-reads what it produced, looks for broken links, missing sections, and inconsistent styling, and repairs them before handing over."],
        ]}
      />
      <figure className="my-8 overflow-hidden rounded-2xl border border-border bg-card"><img src={workflowImage} alt="Black Whole workspace with conversation, files, live preview, and agent activity" loading="lazy" width={1600} height={900} className="w-full" /><figcaption className="border-t border-border px-4 py-3 text-xs text-muted-foreground">Conversation, code, preview, and real activity stay connected in one workspace.</figcaption></figure>

      <H2 id="who">Who Black Whole is for</H2>
      <P>
        Black Whole is built for people who know exactly what they want on a page but do not want to spend
        a week assembling it. Small business owners use it for a site that actually describes their
        business instead of a template's placeholder text. Freelancers use it to put a client
        concept in front of someone within an hour. Developers use it as a first draft they then
        take into their own editor through GitHub.
      </P>
      <div className="my-8 grid gap-4 sm:grid-cols-2"><figure className="overflow-hidden rounded-2xl border border-border bg-card"><img src={publishImage} alt="Code project syncing to GitHub and publishing to the web" loading="lazy" width={1600} height={900} className="aspect-video w-full object-cover" /><figcaption className="border-t border-border px-4 py-3 text-xs text-muted-foreground">Sync code and publish when the result is ready.</figcaption></figure><figure className="overflow-hidden rounded-2xl border border-border bg-card"><img src={securityImage} alt="Account security and encrypted project secrets" loading="lazy" width={1600} height={900} className="aspect-video w-full object-cover" /><figcaption className="border-t border-border px-4 py-3 text-xs text-muted-foreground">Your account stays encrypted, access-controlled, and private.</figcaption></figure></div>
      <P>
        You do not need to know HTML or CSS to get a finished result. If you do know them, nothing
        is hidden from you: every file the agent writes is yours, readable, and exportable.
      </P>

      <H2 id="start-here">Start here</H2>
      <UL>
        <li>
          <Link to="/docs/getting-started" className="font-medium text-primary underline">
            Getting started
          </Link>{" "}
          — create an account and finish your first build.
        </li>
        <li>
          <Link to="/docs/prompting" className="font-medium text-primary underline">
            Writing good prompts
          </Link>{" "}
          — the single biggest factor in the quality of a build.
        </li>
        <li>
          <Link to="/docs/games" className="font-medium text-primary underline">
            Games
          </Link>{" "}
          — build, publish, and share a playable game.
        </li>
        <li>
          <Link to="/docs/superagent" className="font-medium text-primary underline">
            The super agent
          </Link>{" "}
          — the assistant beside the builder, with memory and files.
        </li>
        <li>
          <Link to="/docs/publishing" className="font-medium text-primary underline">
            Publishing and GitHub
          </Link>{" "}
          — put the finished site online and keep the code in sync.
        </li>
      </UL>

      <Note title="A note on honesty">
        Black Whole does not pretend to do things it cannot. If a build fails, the error you see is the
        real error from the model or the provider, not a friendly stand-in. If the agent could not
        reach a website you linked, it says so instead of inventing the contents.
      </Note>

      <div className="mt-10">
        <Link to="/dashboard" className="inline-flex items-center gap-2 bg-white px-4 py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90">
          Open Studio →
        </Link>
      </div>
    </article>
  );
}
