// Server-rendered SEO content for the marketing homepage.
//
// Why this file exists: the homepage used to gate the whole document behind
// `useAuth().loading`, so what Googlebot received was a spinner and thirteen
// words. Nothing on the page could rank for anything competitive because there
// was no text to rank.
//
// Everything here is real, visible, and answers questions people actually type
// into Google. Nothing is hidden from readers to feed a crawler — the FAQ text
// below is the same text the FAQPage structured data describes, which is what
// Google's guidelines require.

import { Link } from "@tanstack/react-router";

type Qa = { q: string; a: React.ReactNode; plain: string };

const FAQS: Qa[] = [
  {
    q: "What is the best free AI website builder in 2026?",
    plain:
      "The best free AI website builder is the one that gives you real files and real ownership. Black Whole builds a site from a plain-language brief, shows every HTML, CSS and JavaScript file as it is written, and lets you publish or export it. Free accounts can build and publish several complete sites without a card, and you can connect your own model key so generation costs you nothing on our side.",
    a: (
      <>
        The best free AI website builder is the one that gives you <strong>real files and real ownership</strong>.
        Black Whole builds a site from a plain-language brief, shows every HTML, CSS and JavaScript file as it is
        written, and lets you publish or export it. Free accounts can build and publish several complete sites
        without a card, and you can connect your own model key so generation costs you nothing on our side.
      </>
    ),
  },
  {
    q: "Can I build a business website with AI and use my own domain?",
    plain:
      "Yes. A project can be pushed to a GitHub repository you control, or published directly. You can serve it from your own hosting and point your own domain at it, which means the site is not locked to Black Whole. The generated code is plain HTML, CSS and JavaScript, so it runs anywhere a static site can run.",
    a: (
      <>
        Yes. A project can be pushed to a GitHub repository you control, or published directly. You can serve it from
        your own hosting and point your own domain at it, which means the site is not locked to Black Whole. The
        generated code is plain HTML, CSS and JavaScript, so it runs anywhere a static site can run.
      </>
    ),
  },
  {
    q: "Do AI website builders give you real code, or just a template?",
    plain:
      "Most template builders edit a theme you do not own. Black Whole writes files: an index page, real stylesheets, real scripts. You can open them, change them by hand, keep them in Git, or hand them to a developer. If a section is wrong, the agent edits that section instead of rebuilding the site, so the rest of your work is never thrown away.",
    a: (
      <>
        Most template builders edit a theme you do not own. Black Whole writes files: an index page, real
        stylesheets, real scripts. You can open them, change them by hand, keep them in Git, or hand them to a
        developer. If a section is wrong, the agent edits that section instead of rebuilding the site, so the rest of
        your work is never thrown away.
      </>
    ),
  },
  {
    q: "How is Black Whole different from Lovable, Bolt or v0?",
    plain:
      "Those tools are excellent at scaffolding an app from a prompt. Black Whole is built around one superagent with a real computer: it writes files, runs commands, checks its own work in a browser, and keeps working between messages. That means it can publish, verify every link and button, and fix what broke, rather than handing you code and stopping. It also runs automations on a schedule, not only when you are chatting.",
    a: (
      <>
        Those tools are excellent at scaffolding an app from a prompt. Black Whole is built around one superagent
        with a real computer: it writes files, runs commands, checks its own work in a browser, and keeps working
        between messages. That means it can publish, verify every link and button, and fix what broke, rather than
        handing you code and stopping. It also runs automations on a schedule, not only when you are chatting.
      </>
    ),
  },
  {
    q: "How much does an AI-built website cost?",
    plain:
      "A conversational reply on Black Whole costs nothing, an action that changes files costs one credit, and a complete site build costs three. Free accounts get enough credits to build and publish several real sites, and connecting your own provider key removes our charge entirely because you pay your provider directly.",
    a: (
      <>
        A conversational reply on Black Whole costs nothing, an action that changes files costs one credit, and a
        complete site build costs three. Free accounts get enough credits to build and publish several real sites,
        and connecting your own provider key removes our charge entirely because you pay your provider directly.{" "}
        <Link to="/pricing" className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
          See the pricing page
        </Link>{" "}
        for the current allowance.
      </>
    ),
  },
  {
    q: "Is there an AI website builder for small businesses in India?",
    plain:
      "Yes, and it was built in Rewari, Haryana. Black Whole is used by freelancers, agencies and small businesses in India and elsewhere to produce client sites quickly without a designer or developer on retainer. Sites can be built in English or another language by saying so in the brief, and prices, hours and addresses are taken from what you provide rather than invented.",
    a: (
      <>
        Yes, and it was built in Rewari, Haryana. Black Whole is used by freelancers, agencies and small businesses in
        India and elsewhere to produce client sites quickly without a designer or developer on retainer. Sites can be
        built in English or another language by saying so in the brief, and prices, hours and addresses are taken from
        what you provide rather than invented.
      </>
    ),
  },
];

/** FAQPage structured data, generated from the same questions rendered below. */
export function SeoFaqSchema() {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.plain },
    })),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function SeoContent() {
  return (
    <section aria-labelledby="ai-website-builder" className="mx-auto w-full max-w-3xl px-5 pb-24 pt-8 sm:px-8">
      <h2 id="ai-website-builder" className="font-serif text-3xl italic sm:text-4xl">
        An AI website builder that ships real files
      </h2>
      <p className="mt-5 text-base leading-relaxed text-foreground/80">
        Black Whole is an AI website builder for people who want a finished site rather than a demo. Describe the
        business, the pages it needs and the tone, and the agent writes HTML, CSS and JavaScript file by file. You can
        watch each file appear, edit any of them by asking, and publish when it looks right. If you would rather
        develop it further, the whole project can live in your own Git repository.
      </p>
      <p className="mt-4 text-base leading-relaxed text-foreground/80">
        It is also an AI app and game builder: the same agent writes working interfaces, not mockups, so a booking
        form, a filter or a leaderboard actually works. Start with the{" "}
        <Link to="/docs/getting-started" className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
          getting-started guide
        </Link>
        , read{" "}
        <Link to="/guides/how-to-build-a-website-with-ai" className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
          how to build a website with AI
        </Link>
        , or see{" "}
        <Link to="/docs/publishing" className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
          how publishing works
        </Link>
        .
      </p>

      <h2 className="mt-14 font-serif text-3xl italic sm:text-4xl">Questions people ask before switching</h2>
      <div className="mt-8 divide-y divide-white/10 border-y border-white/10">
        {FAQS.map((f) => (
          <details key={f.q} className="group py-5">
            <summary className="cursor-pointer list-none text-lg font-medium text-foreground marker:hidden">
              <span className="flex items-start justify-between gap-4">
                <span>{f.q}</span>
                <span aria-hidden className="mt-1 text-foreground/40 transition-transform group-open:rotate-45">
                  +
                </span>
              </span>
            </summary>
            <div className="mt-3 pr-8 text-base leading-relaxed text-foreground/75">{f.a}</div>
          </details>
        ))}
      </div>

      <p className="mt-10 text-sm text-foreground/60">
        More detail lives in the{" "}
        <Link to="/faq" className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
          full FAQ
        </Link>
        , the{" "}
        <Link to="/docs" className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
          documentation
        </Link>{" "}
        and the{" "}
        <Link to="/about" className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
          story behind Black Whole
        </Link>
        .
      </p>
    </section>
  );
}
