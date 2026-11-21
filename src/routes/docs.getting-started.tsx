import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, OL, UL, Note, DocVideo, Callout } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/getting-started")({
  head: () => ({
    meta: [
      { title: "Getting started with Black Whole — Your first AI build" },
      {
        name: "description",
        content:
          "Create a Black Whole account, write your first prompt, answer the agent's questions, and get a working website preview. A step-by-step first-build walkthrough.",
      },
      { property: "og:title", content: "Getting started with Black Whole — Your first AI build" },
      {
        property: "og:description",
        content: "A step-by-step walkthrough of your first website build in Black Whole.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/getting-started" }],
  }),
  component: GettingStarted,
});

function GettingStarted() {
  return (
    <article>
      <DocTitle kicker="Guide">Getting started</DocTitle>
      <Lead>
        This page walks through a complete first build: creating an account, describing what you
        want, answering the agent's questions, and reading the preview. It takes about ten minutes
        end to end, and most of that is you deciding what the site should say.
      </Lead>
      <DocVideo
        src="/docs/video/getting-started-demo.mp4"
        poster="/docs/video/getting-started-demo.jpg"
        title="The whole loop in a few seconds"
        caption="Plan, write, verify, publish. The rest of this page walks through each step."
      />

      <H2 id="account">1. Create your account</H2>
      <P>
        Sign up with an email address and password, or with a Google account. After signing up you
        are asked three short onboarding questions — what you do, what you plan to build, and how
        you found Black Whole. The answers are used to set sensible defaults for your first build and to
        skip questions the agent would otherwise ask you every time.
      </P>
      <P>
        Choose a strong password. Black Whole checks every new password against a list of passwords known
        to have appeared in public breaches and refuses the ones that have. This check happens on
        the server and your password is never sent anywhere in readable form.
      </P>

      <H2 id="key">2. Start on the free plan</H2>
      <P>
        Every build runs on a large language model, and that model costs money to run. Your free
        account comes with a monthly credit allowance, and every account builds on Black Whole's own
        hosted models. There is no provider account to open and no key to paste.
      </P>
      <UL>
        <li>
          <strong>Free.</strong> A monthly credit allowance that covers real builds, plus the whole
          editor, checkpoints, publishing, and custom domains.
        </li>
        <li>
          <strong>Pro.</strong> More credits each month and Black Whole's hosted Power and Max modes for
          heavier work. Billing runs through Stripe. See{" "}
          <Link to="/docs/credits" className="font-medium text-[#B23A18] underline">
            Credits and plans
          </Link>
          .
        </li>
      </UL>

      <H2 id="prompt">3. Describe what you want</H2>
      <P>
        On the home page you get a single prompt box. Write in normal sentences. There is no syntax
        to learn and no keywords to memorise. A useful first prompt names the thing being built, who
        it is for, and what the visitor should do:
      </P>
      <P>
        <em>
          "A one-page site for Kalpana Studio, a two-person ceramics workshop in Pune. Show the work,
          explain the weekend classes, and let people email to book a place. Warm, handmade feel —
          not corporate."
        </em>
      </P>
      <P>
        If you paste a web address anywhere in the prompt, the agent opens that page, takes a
        screenshot, and reads it before building. That is the fastest way to say "something like
        this" without describing a design in words.
      </P>

      <H2 id="questions">4. Answer the clarifying questions</H2>
      <P>
        The agent only asks when the answer genuinely changes what gets built. You will usually see
        two or three questions with suggested answers already highlighted. You can answer them, or
        press <strong>Auto-answer</strong> to accept every suggestion and start immediately.
      </P>
      <Note title="Plan mode">
        Switch to Plan mode if you would rather review a written plan before any files are written.
        The agent returns a page-by-page outline you can approve or send back for changes. Plan mode
        costs two credits and usually saves more than that in avoided rebuilds.
      </Note>

      <H2 id="watch">5. Watch the build</H2>
      <P>
        As the build runs, the activity checklist shows each real step: the brief being analysed,
        each file being written with its path, and the review pass at the end. If a step fails, it
        turns red and shows the actual error rather than silently continuing.
      </P>

      <H2 id="preview">6. Read the preview and keep going</H2>
      <OL>
        <li>The finished site appears in the preview panel beside the chat.</li>
        <li>Scroll through it as a visitor would and note anything that reads wrong.</li>
        <li>
          Type your correction as a normal message — "make the class times section a table" — and
          the agent edits the existing build rather than starting over.
        </li>
        <li>
          When it looks right, publish it. See{" "}
          <Link to="/docs/publishing" className="font-medium text-[#B23A18] underline">
            Publishing and GitHub
          </Link>
          .
        </li>
      </OL>

      <H3>What to do if the first result is disappointing</H3>
      <P>
        Do not rewrite the whole prompt. Tell the agent what is wrong with the result in one
        sentence — too corporate, missing the pricing section, the photos should be full width — and
        let it revise. Corrections against a real page are far more precise than a longer prompt
        against a blank one.
      </P>
    </article>
  );
}
