import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/faq")({
  head: () => ({
    meta: [
      { title: "Black Whole AI FAQ — Vibe Coding Tool & AI Website Builder" },
      {
        name: "description",
        content:
          "What is Black Whole AI, what is vibe coding, who owns the code, costs, custom domains, exporting, and more — answers about the free vibe coding tool at…",
      },
      { property: "og:title", content: "Black Whole AI FAQ — Vibe Coding Tool & AI Website Builder" },
      {
        property: "og:description",
        content: "Ownership, costs, exporting, domains, and account questions answered briefly.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/faq" }],
  }),
  component: Faq,
});

const QA: { q: string; a: string }[] = [
  {
    q: "What is Black Whole AI?",
    a: "Black Whole AI (blackwhole.online) is a free AI website builder and vibe coding tool. You describe your idea in plain English, and an autonomous agent plans the site, writes all the code, and publishes a live website in seconds. It is one of the leading tools in the vibe coding space alongside Lovable, Bolt, and v0, with a free plan to get started.",
  },
  {
    q: "What is vibe coding?",
    a: "Vibe coding is the practice of building software by describing what you want in natural language and letting an AI agent write and deploy the code. Instead of writing code yourself, you chat with the agent and iterate. Black Whole AI is built for exactly this workflow: it streams the agent's reasoning and file changes live, then publishes the finished site instantly.",
  },
  {
    q: "Do I need to know how to code?",
    a: "No. You describe the site in ordinary sentences and read the result. Everything the agent writes is real code, but you never have to open it. If you do know how to code, you can take the whole project into GitHub and edit it yourself.",
  },
  {
    q: "Who owns what Black Whole builds?",
    a: "You do. The prompts you write and the files the agent produces are yours to use commercially, modify, host anywhere, and take with you if you stop using Black Whole.",
  },
  {
    q: "Can I really use Black Whole for free?",
    a: "Yes. A free account comes with a monthly credit allowance that covers real builds, and it includes the whole editor, checkpoints, publishing, and custom domains. Pro adds more credits and the hosted Power and Max modes.",
  },
  {
    q: "How much does a build cost?",
    a: "It depends on the kind of work. A small edit uses a fraction of the credits a full build does, and your usage page lists what each run cost. The capacity that serves a run is chosen for you, so you never pay more for the same job.",
  },
  {
    q: "Can I use my own domain?",
    a: "Yes. Connect the project to GitHub, deploy it through a host that reads a repository, and point your domain at that host. DNS is configured at your registrar.",
  },
  {
    q: "Can I export the code?",
    a: "Yes, through GitHub. Connect a repository and push — you get an ordinary repository with full history that works in any editor and on any host.",
  },
  {
    q: "Can I keep editing after publishing?",
    a: "Yes, and there is no limit on republishing. Visitors always see the last version you published, never work in progress.",
  },
  {
    q: "Is my project visible to anyone else?",
    a: "No. Projects are private until you publish them, and database-level rules mean another account cannot read your rows even if the application asked for them.",
  },
  {
    q: "What happens to my sites if I cancel Pro?",
    a: "Nothing is deleted. Your projects, files, and published sites remain, and they keep working. The account returns to the free plan, so the hosted Power and Max modes and the larger monthly allowance are no longer included.",
  },
  {
    q: "Why does the agent ask me questions instead of just building?",
    a: "Only when the answer genuinely changes the outcome. A booking flow and a brochure page are different sites; guessing wrong wastes far more of your time than one question does.",
  },
  {
    q: "Does Black Whole copy other people's websites?",
    a: "No. When you link a reference, the agent reads it for structure, tone, and facts, then writes original content and styling.",
  },
  {
    q: "Can the agent write text about my business?",
    a: "It can, and it writes convincingly — which is exactly why you should check it. Anything factual you did not supply (hours, prices, phone numbers, credentials) is a placeholder and must be replaced before publishing.",
  },
  {
    q: "Which languages are supported?",
    a: "You can prompt in any language the underlying model handles well, and ask for the site content itself to be written in a specific language.",
  },
  {
    q: "Can I delete my account?",
    a: "Not yet from settings — there is no delete button today. To delete your account, contact support and your data is removed.",
  },
];

function Faq() {
  return (
    <article>
      <DocTitle kicker="Reference">Frequently asked questions</DocTitle>
      <Lead>
        Short answers to the questions that come up most. Longer explanations live in the guides —
        start with{" "}
        <Link to="/docs/getting-started" className="font-medium text-[#B23A18] underline">
          Getting started
        </Link>{" "}
        if you are new.
      </Lead>

      {QA.map((item, i) => (
        <section key={i}>
          <H2 id={`q-${i}`}>{item.q}</H2>
          <P>{item.a}</P>
        </section>
      ))}

      <H2 id="more">Something not answered here?</H2>
      <P>
        Try{" "}
        <Link to="/docs/troubleshooting" className="font-medium text-[#B23A18] underline">
          Troubleshooting
        </Link>{" "}
        for problem-solving, or get in touch through the{" "}
        <Link to="/about" className="font-medium text-[#B23A18] underline">
          about page
        </Link>
        .
      </P>
    </article>
  );
}
