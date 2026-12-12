import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { PageShell, P } from "@/components/site/PageShell";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help — Black Whole" },
      {
        name: "description",
        content:
          "Get help with Black Whole: quick answers about build credits, publishing, domains and accounts, plus documentation, troubleshooting, and a direct line to report a problem.",
      },
      { property: "og:title", content: "Help — Black Whole" },
      {
        property: "og:description",
        content: "Quick answers, documentation, troubleshooting, and a direct line to report a problem.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/faq" }],
  }),
  component: Help,
});

const TOPICS: { title: string; body: string; to: string; cta: string }[] = [
  {
    title: "Frequently asked questions",
    body: "What Black Whole is, who owns the code it builds, what it costs, exporting, domains, and account questions — answered briefly.",
    to: "/faq",
    cta: "Read the FAQ",
  },
  {
    title: "Documentation",
    body: "Getting started, prompting, editing, publishing, credits, connectors, checkpoints, and security — the full manual.",
    to: "/docs",
    cta: "Open the docs",
  },
  {
    title: "Troubleshooting",
    body: "A build that won't finish, a preview that won't load, a sign-in that loops — the common failures and their fixes.",
    to: "/docs/troubleshooting",
    cta: "Fix a problem",
  },
  {
    title: "Report an issue",
    body: "Something broken? This page diagnoses your browser session live and sends the evidence with your report. Reports reach the owner immediately.",
    to: "/issue",
    cta: "Report an issue",
  },
  {
    title: "Build credits & pricing",
    body: "How credits work, what each plan includes, and how top-ups behave. Every plan builds with no API key of your own.",
    to: "/pricing",
    cta: "See pricing",
  },
  {
    title: "Contact",
    body: "Anything the other pages don't cover — partnerships, press, or a question about your account.",
    to: "/contact",
    cta: "Contact us",
  },
];

const QUICK: { q: string; a: string; link?: { to: string; label: string } }[] = [
  {
    q: "Do I need my own API key?",
    a: "No. Every account builds on Black Whole with monthly build credits. Adding your own provider key is an optional extra under Settings → AI Providers.",
  },
  {
    q: "What happens when I run out of credits?",
    a: "The agent stops starting new work and tells you plainly. Your projects and published sites are untouched. Credits refresh with your plan each month, or you can top up — top-up credits never expire.",
  },
  {
    q: "I closed the tab mid-build. Is my work lost?",
    a: "No. Runs continue from where they were: reopen the project and you rejoin the same run instead of starting over.",
  },
  {
    q: "Can I use my own domain?",
    a: "Yes — and the answer depends on how you host the site: your published Black Whole address, the custom domain field, or pointing your own domain at a self-hosted copy. The full answer lives in the docs FAQ.",
    link: { to: "/docs/faq", label: "Read the full answer in the docs FAQ" },
  },
  {
    q: "How much does a build cost?",
    a: "Work is priced by the kind of run: a question costs 1 credit, an edit 1, a build 2, a game build 2, and a deep build 4. Credits are reserved when a run starts and settled when it completes — if a run fails, the reservation is refunded automatically, so you only ever pay for work that produced a result.",
  },
  {
    q: "How do I publish my site?",
    a: "Press Publish at the top of the workspace and confirm the project name — it becomes part of the public address, and the link is shown to you immediately. Republishing after further edits is the same button and the address stays the same; visitors always see the last version you published, never a half-finished edit.",
  },
  {
    q: "Can I export my code?",
    a: "Yes, through GitHub. Connect a repository and push — you get an ordinary repository with full history that works in any editor and on any host. Pull brings changes made outside Black Whole back into the project, and auto-sync pushes automatically after every successful build.",
  },
  {
    q: "What if a build goes wrong?",
    a: "The failing step names what went wrong, and a build that ends in an error does not consume credits. If the result is worse than what you had, open History in the workspace top bar and restore the checkpoint from just before the change — one click, and the files and conversation return to that exact state. If the result is mostly right, tell the agent what is wrong in one sentence and let it revise.",
  },
  {
    q: "Is my project private?",
    a: "Yes. Projects are private until you publish them, and database-level rules mean another account cannot read your rows even if the application asked for them. Published sites are public by definition — anyone with the address can open one.",
  },
  {
    q: "The preview is blank — what do I do?",
    a: "Wait for the build to finish — the preview only fills in once files exist — then reload the page; a stale preview frame occasionally needs a refresh. If a step failed, fix that first: a half-written build renders as a blank or partial page. Or ask the agent directly: “the preview is blank, check the page for errors”.",
  },
];

function Help() {
  return (
    <PageShell
      eyebrow="Help"
      title="How can we help?"
      intro="Start with the quick answers below. For everything else, the documentation covers the product in depth — and if something is actually broken, the issue reporter sends us live diagnostic evidence with your report, straight to the owner."
      updated="November 13, 2026"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {TOPICS.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className="group block rounded-2xl p-6 no-underline transition-transform hover:-translate-y-0.5"
            style={{ background: P.card, border: `1px solid ${P.border}` }}
          >
            <h2 className="text-[17px] font-bold leading-snug" style={{ color: P.text }}>
              {t.title}
            </h2>
            <p className="mt-2 text-[14px] leading-[1.7]" style={{ color: P.muted }}>
              {t.body}
            </p>
            <span
              className="mt-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold"
              style={{ color: P.orange }}
            >
              {t.cta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>

      <h2 className="mt-10 text-[20px] font-bold" style={{ color: P.text }}>
        Quick answers
      </h2>
      <div className="mt-4 grid gap-4">
        {QUICK.map((item) => (
          <div
            key={item.q}
            className="rounded-2xl p-6"
            style={{ background: P.card, border: `1px solid ${P.border}` }}
          >
            <h3 className="text-[15.5px] font-semibold" style={{ color: P.text }}>
              {item.q}
            </h3>
            <p className="mt-1.5 text-[14.5px] leading-[1.7]" style={{ color: P.muted }}>
              {item.a}
            </p>
            {item.link && (
              <Link
                to={item.link.to}
                className="mt-2 inline-flex items-center gap-1.5 text-[13.5px] font-semibold"
                style={{ color: P.orange }}
              >
                {item.link.label}
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </PageShell>
  );
}
