import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type CSSProperties } from "react";
import { Menu } from "lucide-react";
import { toast } from "sonner";
import { PixelHero } from "@/components/home/PixelHero";
import { RectanglePromptBar } from "@/components/ui/RectanglePromptBar";
import { RouteLoadingOverlay } from "@/components/brand/RouteLoadingOverlay";
import { SeoContent, SEO_FAQ_ITEMS } from "@/components/home/SeoContent";
import { useAuth } from "@/hooks/use-auth";
import { createProject } from "@/lib/projects.functions";
import { savePendingPrompt } from "@/lib/pending-prompt";
import { isAppHost } from "@/lib/app-host";

const SITE_URL = "https://blackwhole.online";

export const Route = createFileRoute("/")({
  component: HomePage,
  head: () => ({
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
    meta: [{ property: "og:url", content: `${SITE_URL}/` }],
    scripts: [
      {
        // FAQPage structured data: the homepage FAQ is real visible content,
        // so it qualifies for FAQ rich results.
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          // Both visible FAQ lists in this one node: the short product FAQs
          // above and the SEO FAQs rendered by <SeoContent /> below. One
          // FAQPage node (and one ld+json script in <head>) keeps the page
          // to a single head ld+json fiber: a second <script
          // type="application/ld+json"> rendered in the body is a lone
          // hydration fiber, and React 19 throws #418 if a visitor's
          // extension removes it. See __root.tsx.
          mainEntity: [
            ...FAQS.map((item) => ({
              "@type": "Question",
              name: item.q,
              acceptedAnswer: { "@type": "Answer", text: item.a },
            })),
            ...SEO_FAQ_ITEMS.map((item) => ({
              "@type": "Question",
              name: item.q,
              acceptedAnswer: { "@type": "Answer", text: item.a },
            })),
          ],
          // Escape "<" so a value can never close this script tag
          // (defense in depth: JSON.stringify alone does not escape it).
        }).replace(/</g, "\\u003c"),
      },
    ],
  }),
});

/** Black-and-white homepage theme: black default, white text and accents. */
const BLACK_THEME = {
  "--background": "#000000",
  "--foreground": "#ffffff",
  "--muted": "#171717",
  "--muted-foreground": "#a3a3a3",
  "--card": "#0a0a0a",
  "--card-foreground": "#ffffff",
  "--popover": "#0a0a0a",
  "--popover-foreground": "#ffffff",
  "--primary": "#ffffff",
  "--primary-foreground": "#000000",
  "--secondary": "#171717",
  "--secondary-foreground": "#ffffff",
  "--accent": "#171717",
  "--accent-foreground": "#ffffff",
  "--border": "rgba(255, 255, 255, 0.14)",
  "--input": "rgba(255, 255, 255, 0.2)",
  "--ring": "#ffffff",
  colorScheme: "dark",
} as CSSProperties;

const FAQS = [
  {
    q: "What is Black Whole?",
    a: "An AI website builder. Describe what you want in plain words, and the agent plans, writes, verifies and publishes a real website.",
  },
  {
    q: "Is it free to start?",
    a: "Yes, free to start. You keep the files and take the code with you.",
  },
  {
    q: "Do I need to know how to code?",
    a: "No. You describe it in plain words; the agent handles the code, the design and the build.",
  },
  {
    q: "What can I build?",
    a: "Any website you can describe — a landing page, a portfolio, a shop, a full site with real pages and real content.",
  },
  {
    q: "Do I keep my website's code?",
    a: "Yes. The files are yours. Download them, keep them, and take the code wherever you go.",
  },
  {
    q: "Is Black Whole just a vibe coding tool?",
    a: "No. Black Whole is a superagent with a real computer — it does not just write code, it operates a computer to plan, build, verify and publish your project end to end.",
  },
  {
    q: "Can Black Whole make games?",
    a: "Yes. The gamer agent creates real, playable games from your plain-word description — not just websites and apps.",
  },
];

function HomePage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const makeProject = useServerFn(createProject);
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // On the app subdomain the homepage IS the app: go straight to the
  // dashboard (its auth gate bounces signed-out visitors to sign-in).
  useEffect(() => {
    if (isAppHost()) window.location.replace("/dashboard");
  }, []);

  // Logged-in users landing on the marketing home go straight to the
  // dashboard — no manual navigation needed.
  useEffect(() => {
    if (user) navigate({ to: "/dashboard" });
  }, [user, navigate]);

  const jumpTo = (id: string) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  // Start a build (real flow: authed → create project, else save + sign in).
  async function start(text: string) {
    const brief = text.trim();
    if (!brief || starting) return;

    if (!user) {
      savePendingPrompt(brief);
      navigate({
        to: "/auth",
        search: { redirect: "/", verify: undefined, email: undefined },
      });
      return;
    }

    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: brief } })) as { id: string };
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start that build.");
      setStarting(false);
    }
  }

  const stripItem =
    "block w-full border-b border-white/5 py-4 text-left text-2xl font-medium text-foreground/90 transition-colors hover:bg-white/5 hover:text-white last:border-b-0";
  const footBtn =
    "rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white";

  // NOTE: the structured-data array that used to live here (Organization /
  // SoftwareApplication / WebSite) was deleted, not moved: every field it
  // carried now lives in the single @graph ld+json script in __root.tsx
  // (foundingLocation, featureList, inLanguage, publisher included). It was
  // rendered as a <script> in the body, i.e. a lone hydration fiber — React
  // 19 throws #418 if a visitor's extension removes that one tag.

  // While the session is still resolving, show the loading screen instead of
  // the marketing home — a signed-in user must never see the home page flash
  // before the dashboard redirect below. Logged-out visitors pass through
  // here the moment auth settles and see the home page normally.
  // SSR must ship the real page. Gating the document on `loading` meant
  // Googlebot received a spinner and thirteen words, so nothing here could
  // rank. Loading now only disables the interactive prompt.

  return (
    <div style={BLACK_THEME} className="min-h-screen bg-background text-foreground">
      {/* Upper-side menu: three lines, opening downward as a big strip. */}
      <div className="fixed right-4 top-4 z-50 sm:right-6 sm:top-6">
        <button
          type="button"
          aria-label="Menu"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((open) => !open)}
          className="rounded-full border border-white/15 bg-black/60 p-2.5 text-white backdrop-blur transition-colors hover:bg-white/10"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {menuOpen && (
        <>
          <button
            aria-label="Close menu"
            className="fixed inset-0 z-30 cursor-default bg-transparent"
            onClick={() => setMenuOpen(false)}
          />
          <div
            role="menu"
            className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-[#0a0a0a]/95 px-6 pb-6 pt-20 backdrop-blur sm:px-10"
          >
            <Link to="/auth" search={{ redirect: "/dashboard" }} role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
              Sign up
            </Link>
            {user ? (
              <Link to="/dashboard" role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
                Open Studio
              </Link>
            ) : (
              <Link to="/auth" search={{ redirect: "/dashboard" }} role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
                Open Studio
              </Link>
            )}
            <Link to="/features" role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
              Features
            </Link>
            <Link to="/how-it-works" role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
              How it works
            </Link>
            <Link to="/use-cases" role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
              Use cases
            </Link>
            <Link to="/pricing" role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
              Pricing
            </Link>
            <Link to="/docs" role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
              Docs
            </Link>
            <Link to="/showcase" role="menuitem" className={stripItem} onClick={() => setMenuOpen(false)}>
              Showcase
            </Link>
            <div className="my-2 border-t border-white/10" />
            <a href="#faq" role="menuitem" className={stripItem} onClick={(e) => { e.preventDefault(); jumpTo("faq"); }}>
              FAQ
            </a>
            <a href="#start" role="menuitem" className={stripItem} onClick={(e) => { e.preventDefault(); jumpTo("start"); }}>
              Start building
            </a>
          </div>
        </>
      )}

      <PixelHero
        word1="Black"
        word2="Whole."
        description="Beyond vibe coding: one superagent, a real computer, anything you describe. It builds websites, creates games, and ships apps — free to start, and the code is yours."
        hidePrimary
      />

      {/* How our agent works: animated video, step by step. */}
      <section aria-label="How our agent works" className="relative px-6 py-24">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center font-serif text-4xl italic sm:text-5xl">How our agent works</h2>
          <p className="mt-4 text-center text-muted-foreground">
            Watch it go from plain words to a real website.
          </p>
          <div className="mt-10 overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_0_80px_rgba(255,255,255,0.08)]">
            <video
              controls
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              className="block w-full"
              src="/agent-how-it-works.mp4"
            >
              Your browser does not support the video.
            </video>
          </div>
          <ol className="mt-10 grid gap-6 sm:grid-cols-5">
            {[
              { n: "01", title: "Describe", text: "Tell it what you want in plain words." },
              { n: "02", title: "Plan", text: "The agent plans the pages and the build." },
              { n: "03", title: "Write", text: "It writes the code and designs the site." },
              { n: "04", title: "Verify", text: "It checks the work before showing it." },
              { n: "05", title: "Publish", text: "A real website goes live. Keep the files." },
            ].map((step) => (
              <li key={step.n} className="border-t border-white/10 pt-4">
                <p className="font-serif text-2xl italic text-foreground/90">{step.n}</p>
                <p className="mt-2 font-medium">{step.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* FAQ. */}
      <section id="faq" aria-label="Frequently asked questions" className="px-6 py-24">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-center font-serif text-4xl italic sm:text-5xl">
            Frequently asked questions
          </h2>
          <div className="mt-12">
            {FAQS.map((item) => (
              <details key={item.q} className="group border-b border-white/10">
                <summary className="cursor-pointer list-none py-5 text-lg text-foreground/90 transition-colors hover:text-white [&::-webkit-details-marker]:hidden">
                  {item.q}
                </summary>
                <p className="pb-6 leading-relaxed text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* At the end: the details, and the prompt bar. */}
      <section
        id="start"
        aria-label="Start building"
        className="relative flex flex-col items-center justify-center gap-8 overflow-x-clip px-6 py-24"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[10%] top-[14%] h-20 w-20 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 30%, rgba(255,255,255,0.9), rgba(255,224,172,0.5) 45%, rgba(232,117,77,0.2) 75%, rgba(232,117,77,0))",
            boxShadow: "0 20px 40px rgba(0,0,0,0.6), inset -10px -14px 26px rgba(0,0,0,0.45)",
            animation: "orb-float 7s ease-in-out infinite alternate, orb-glow 4.5s ease-in-out infinite alternate",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[16%] left-[8%] h-14 w-14 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 30%, rgba(255,255,255,0.85), rgba(52,107,82,0.55) 45%, rgba(52,107,82,0.2) 75%, rgba(52,107,82,0))",
            boxShadow: "0 18px 36px rgba(0,0,0,0.6), inset -8px -12px 22px rgba(0,0,0,0.45)",
            animation: "orb-float 8s ease-in-out infinite alternate, orb-glow 5.5s ease-in-out infinite alternate",
            animationDelay: "1.5s",
          }}
        />
        <h2 className="relative z-10 text-center font-serif text-4xl italic sm:text-5xl">
          What will you make of it?
        </h2>
        <div className="relative z-10 max-w-xl space-y-2 text-center font-serif text-lg leading-relaxed text-foreground/85">
          <p>Describe it in plain words.</p>
          <p>The agent plans, writes, verifies and publishes a real website.</p>
          <p>Keep the files. Take the code. Free to start.</p>
        </div>
        <div className="relative z-10 w-full max-w-2xl">
          <RectanglePromptBar
            value={prompt}
            onChange={setPrompt}
            onSubmit={start}
            sending={starting}
            placeholder="What would you like to create?"
            className="mx-auto max-w-[1000px]"
          />
        </div>
      </section>

      {/* All rights: copyright, docs and small buttons. */}
      <footer className="border-t border-white/10 px-6 py-10">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 text-center">
          <p className="font-serif text-xl italic">Black Whole.</p>
          <p className="text-sm text-muted-foreground">
            © 2026 Black Whole. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link to="/features" className={footBtn}>
              Features
            </Link>
            <Link to="/how-it-works" className={footBtn}>
              How it works
            </Link>
            <Link to="/use-cases" className={footBtn}>
              Use cases
            </Link>
            <Link to="/docs" className={footBtn}>
              Docs
            </Link>
            <Link to="/pricing" className={footBtn}>
              Pricing
            </Link>
            <Link to="/showcase" className={footBtn}>
              Showcase
            </Link>
            <Link to="/privacy" className={footBtn}>
              Privacy
            </Link>
            <Link to="/terms" className={footBtn}>
              Terms
            </Link>
            <a href="#faq" onClick={(e) => { e.preventDefault(); jumpTo("faq"); }} className={footBtn}>
              FAQ
            </a>
            <Link to="/auth" search={{ redirect: "/dashboard" }} className={footBtn}>
              Sign up
            </Link>
            {user ? (
              <Link to="/dashboard" className={footBtn}>
                Open Studio
              </Link>
            ) : (
              <Link to="/auth" search={{ redirect: "/dashboard" }} className={footBtn}>
                Open Studio
              </Link>
            )}
          </div>
        </div>
      </footer>
      <SeoContent />
    </div>
  );
}
