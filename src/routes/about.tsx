import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Sparkles, Mail, Users, Target, Shield, Rocket, Layers } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Black Whole — The AI website builder" },
      {
        name: "description",
        content:
          "Black Whole is an AI builder that turns a plain-language prompt into a real, publishable website. Learn who we are, how the product works, and how to reach us.",
      },
      { property: "og:title", content: "About Black Whole — The AI website builder" },
      {
        property: "og:description",
        content:
          "Who we are, how Black Whole turns prompts into real websites, and how to contact the team.",
      },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { property: "og:url", content: "https://blackwhole.online/about" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/about" }],
  }),
  component: AboutPage,
});

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-center gap-3">
        <div
          className="flex h-8 w-8 items-center justify-center rounded-lg"
          style={{ background: "#FFFFFF", border: "1px solid #E7E5E4" }}
        >
          <Icon className="h-4 w-4" style={{ color: "#F2532A" }} />
        </div>
        <h2 className="text-lg font-semibold text-[#1C1917]">{title}</h2>
      </div>
      <div className="space-y-3 text-sm leading-relaxed text-[#44403C]">{children}</div>
    </section>
  );
}

function AboutPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 border-b border-[#F0EDE8] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-6 py-4">
          <Link
            to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
            className="flex items-center gap-2 text-sm text-[#78716C] transition-colors hover:text-[#1C1917]"
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
          <div className="flex-1" />
          <WarpWordmark size={26} />
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl px-6 py-14">
        <div className="mb-12 text-center">
          <div
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{ background: "#FFFFFF", border: "1px solid #E7E5E4" }}
          >
            <Sparkles className="h-7 w-7" style={{ color: "#F2532A" }} />
          </div>
          <h1 className="text-3xl font-bold text-[#1C1917]" style={{ letterSpacing: "-0.03em" }}>
            About Black Whole
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[#44403C]">
            Black Whole is an AI website builder. You describe what you want in plain language, and Black Whole's
            agent plans the page, writes the real code, shows it building live, and publishes it on a
            shareable URL — no coding required.
          </p>
        </div>

        <Section icon={Target} title="What we're building">
          <p>
            Most people who need a website don't need a design tool — they need the finished site.
            Black Whole collapses that gap: one prompt in, a working site out. Behind the chat is a real
            agent that researches, reasons through the request, generates the source, and renders it
            in a live preview you can iterate on by simply asking for changes.
          </p>
          <p>
            Everything Black Whole produces is real output you can inspect, publish, and keep. There are no
            mock screens or stock templates pretending to be your site.
          </p>
          <p>
            Black Whole is built by Nirpesh, its founder. The blog and guides on this site are written
            by him, from the work of building the product itself — what the agent does well, where it
            still fails, and how to get a good result out of it.
          </p>
        </Section>

        <Section icon={Rocket} title="How it works">
          <p>
            Sign up with an email address and password, or with a Google account. Three short
            onboarding questions — what you do, what you plan to build, and how you found Black
            Whole — set sensible defaults so the agent does not have to ask you the same things on
            every build.
          </p>
          <p>
            Describe what you want in normal sentences: name the thing being built, who it is for,
            and what the visitor should do. The agent only asks questions when the answer genuinely
            changes what gets built — usually two or three, with suggested answers already
            highlighted — and you can press Auto-answer to accept them all and start immediately.
          </p>
          <p>
            As the build runs, the activity checklist shows each real step: the brief being
            analysed, each file being written with its path, and the review pass at the end. If a
            step fails, it turns red and shows the actual error rather than silently continuing.
            Read the preview as a visitor would, correct anything in plain words, and publish when
            it looks right.
          </p>
        </Section>

        <Section icon={Layers} title="What you can build">
          <p>
            Websites of every common kind: landing pages, portfolios, stores, blogs, restaurant
            pages, event sites — the template library covers thirteen categories, from SaaS to
            nonprofits, and every one is a starting brief the agent builds from, not a finished
            site pretending to be yours. The same agent also builds games you can play in the
            browser and full desktop-style operating systems you open in a device frame.
          </p>
          <p>
            Whatever it builds, the result is the same shape: real code you can inspect, a live
            preview you can iterate on by chatting, checkpoints that let you rewind any change, and
            a publish button that puts it on a public address. Connect GitHub and the code is yours
            as an ordinary repository — editable anywhere, deployable on any host.
          </p>
        </Section>

        <Section icon={Users} title="Who it's for">
          <p>
            Founders validating an idea, freelancers shipping client work, small businesses that need
            a presence this week, and builders who'd rather describe a change than hunt for the right
            CSS property.
          </p>
        </Section>

        <Section icon={Shield} title="How we handle your data">
          <p>
            Accounts, projects, and generated sites are stored on managed cloud infrastructure with
            row-level access rules so your projects are visible only to you and anyone you invite.
            Advertising and analytics cookies load only after you accept them in the consent banner.
          </p>
          <p>
            Full detail lives in our{" "}
            <Link to="/privacy" className="font-medium text-[#F2532A] underline underline-offset-2">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link to="/terms" className="font-medium text-[#F2532A] underline underline-offset-2">
              Terms of Service
            </Link>
            .
          </p>
        </Section>

        <Section icon={Mail} title="Contact us">
          <p>
            Questions, bug reports, partnership or press enquiries, privacy requests, and data
            deletion requests all go to the same place:
          </p>
          <p>
            <a
              href="mailto:parulnirpesh@gmail.com"
              className="font-medium text-[#F2532A] underline underline-offset-2"
            >
              parulnirpesh@gmail.com
            </a>
          </p>
          <p className="text-[#78716C]">
            We aim to reply to every message within two business days.
          </p>
        </Section>
        <nav aria-label="Site" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#F0EDE8] pt-6 text-sm">
          <Link to="/pricing" className="text-[#78716C] hover:text-[#1C1917]">Pricing</Link>
          <Link to="/features" className="text-[#78716C] hover:text-[#1C1917]">Features</Link>
          <Link to="/how-it-works" className="text-[#78716C] hover:text-[#1C1917]">How it works</Link>
          <Link to="/use-cases" className="text-[#78716C] hover:text-[#1C1917]">Use cases</Link>
          <Link to="/faq" className="text-[#78716C] hover:text-[#1C1917]">FAQ</Link>
          <Link to="/docs" className="text-[#78716C] hover:text-[#1C1917]">Docs</Link>
          <Link to="/blog" className="text-[#78716C] hover:text-[#1C1917]">Blog</Link>
          <Link to="/contact" className="text-[#78716C] hover:text-[#1C1917]">Contact</Link>
        </nav>
      </main>
    </div>
  );
}
