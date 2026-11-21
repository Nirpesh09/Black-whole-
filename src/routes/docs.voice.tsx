import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, UL, Callout, Steps, Step } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/voice")({
  head: () => ({
    meta: [
      { title: "The voice assistant in Black Whole" },
      {
        name: "description",
        content:
          "Talk to Black Whole instead of typing. How the voice assistant works in the studio, what it can do, and when typing is still faster.",
      },
      { property: "og:title", content: "The voice assistant in Black Whole" },
      {
        property: "og:description",
        content: "Speak a brief in Hindi or English and the agents get to work.",
      },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://blackwhole.online/docs/voice" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/voice" }],
  }),
  component: Voice,
});

function Voice() {
  return (
    <article>
      <DocTitle
        kicker="Guide"
        lede="A brief is easier to say than to type. The voice assistant takes the spoken version and hands it to the same agents that handle a written prompt."
      >
        The voice assistant
      </DocTitle>

      <Lead>
        The orb in the studio is a voice front end for the builder, not a separate product. Whatever
        you say becomes a brief, and the brief goes through the ordinary planning and build loop.
      </Lead>

      <H2 id="what">What it does</H2>
      <UL>
        <li>Takes a spoken brief in Hindi or English and turns it into the prompt the agent works from.</li>
        <li>Works through Black Whole's own agents, so the result is a normal project you can edit and publish.</li>
        <li>Keeps your stated preferences in memory, so a later spoken brief does not have to repeat them.</li>
        <li>Reports progress the same way a typed run does, in the same activity stream.</li>
      </UL>

      <H2 id="when">When to speak and when to type</H2>
      <P>
        Speaking is best for a first brief, for describing a look, and for corrections you can say in
        a sentence. Typing is better for anything you would normally paste: a list of pages, a block of
        copy, a URL, or an exact colour. The two mix freely inside one project.
      </P>

      <H2 id="start">Starting a spoken build</H2>
      <Steps>
        <Step n={1} title="Open the studio">
          The orb sits in the composer area of a project, alongside the message box.
        </Step>
        <Step n={2} title="Describe the thing out loud">
          Name the site, who it is for, and what a visitor should do. A spoken brief follows the same
          rules as a written one.
        </Step>
        <Step n={3} title="Read the plan back">
          The agent restates what it understood before it starts writing files. Correct it out loud if
          it heard you wrong.
        </Step>
        <Step n={4} title="Keep going in either mode">
          Switch to typing at any point. The conversation and the project carry across.
        </Step>
      </Steps>

      <Callout tone="info" title="The microphone is yours to control">
        Voice input only runs while you hold the orb open. Nothing is listened to in the background,
        and you can build an entire project without ever opening it. For prompt craft, see{" "}
        <Link to="/docs/prompting" className="font-medium text-foreground underline">
          Writing good prompts
        </Link>
        .
      </Callout>
    </article>
  );
}
