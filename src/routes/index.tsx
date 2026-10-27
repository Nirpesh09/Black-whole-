import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type CSSProperties } from "react";
import { Menu } from "lucide-react";
import { toast } from "sonner";
import { PixelHero } from "@/components/home/PixelHero";
import { VoiceOrb } from "@/components/ui/voice-orb";
import { AgentOrb } from "@/components/ui/ThinkingOrb";
import { PromptBar } from "@/components/ui/PromptBar";
import { useAuth } from "@/hooks/use-auth";
import { createProject } from "@/lib/projects.functions";
import { savePendingPrompt } from "@/lib/pending-prompt";
import { appUrl, isAppHost, isMarketingHost } from "@/lib/app-host";

export const Route = createFileRoute("/")({
  component: HomePage,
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
    q: "How does the voice orb work?",
    a: "Inside the studio, the voice assistant builds with you — talk to it in Hindi or English, and it works through Black Whole's own agents while remembering your preferences.",
  },
];

function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const makeProject = useServerFn(createProject);
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bigOrb, setBigOrb] = useState<string | null>(null);

  // On the app subdomain the homepage IS the app: go straight to the
  // dashboard (its auth gate bounces signed-out visitors to sign-in).
  useEffect(() => {
    if (isAppHost()) window.location.replace("/dashboard");
  }, []);

  // From the marketing site, every way into the product crosses to the app
  // subdomain — sessions are stored per origin, so sign-in must happen there.
  const goStudio = () => {
    if (isMarketingHost()) {
      window.location.assign(appUrl(user ? "/dashboard" : "/auth?redirect=/dashboard"));
      return;
    }
    if (user) navigate({ to: "/dashboard" });
    else
      navigate({
        to: "/auth",
        search: { redirect: "/dashboard", verify: undefined, email: undefined },
      });
  };

  const goSignUp = () => {
    if (isMarketingHost()) {
      window.location.assign(appUrl("/auth?redirect=/dashboard"));
      return;
    }
    navigate({
      to: "/auth",
      search: { redirect: "/dashboard", verify: undefined, email: undefined },
    });
  };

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
      if (isMarketingHost()) {
        window.location.assign(appUrl("/auth?redirect=/dashboard"));
        return;
      }
      navigate({
        to: "/auth",
        search: { redirect: "/dashboard", verify: undefined, email: undefined },
      });
      return;
    }

    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: brief } })) as { id: string };
      if (isMarketingHost()) {
        window.location.assign(appUrl(`/workspace/${project.id}?fresh=true`));
        return;
      }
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
            <button type="button" role="menuitem" className={stripItem} onClick={() => { setMenuOpen(false); goSignUp(); }}>
              Sign up
            </button>
            <button type="button" role="menuitem" className={stripItem} onClick={() => { setMenuOpen(false); goStudio(); }}>
              Open Studio
            </button>
            <button type="button" role="menuitem" className={stripItem} onClick={() => { setMenuOpen(false); navigate({ to: "/pricing" }); }}>
              Pricing
            </button>
            <button type="button" role="menuitem" className={stripItem} onClick={() => { setMenuOpen(false); navigate({ to: "/docs" }); }}>
              Docs
            </button>
            <button type="button" role="menuitem" className={stripItem} onClick={() => { setMenuOpen(false); navigate({ to: "/showcase" }); }}>
              Showcase
            </button>
            <div className="my-2 border-t border-white/10" />
            <button type="button" role="menuitem" className={stripItem} onClick={() => jumpTo("orbs")}>
              Orbs
            </button>
            <button type="button" role="menuitem" className={stripItem} onClick={() => jumpTo("faq")}>
              FAQ
            </button>
            <button type="button" role="menuitem" className={stripItem} onClick={() => jumpTo("start")}>
              Start building
            </button>
          </div>
        </>
      )}

      <PixelHero
        word1="Black"
        word2="Whole."
        description="Describe the website you want in plain words. The agent plans it, writes the real files, verifies its own work, and publishes it. Free to start, and the code is yours."
        hidePrimary
      />

      {/* Scroll down: the orbs, full view first. Tap any orb to make it bigger. */}
      <section
        id="orbs"
        aria-label="Orbs"
        className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-14 overflow-x-clip px-6 py-24"
      >
        <style>{`@keyframes orb-float { from { transform: translateY(-10px); } to { transform: translateY(12px); } } @keyframes orb-glow { from { filter: drop-shadow(0 0 2px rgba(255,224,172,0.15)); } to { filter: drop-shadow(0 0 26px rgba(255,224,172,0.4)); } }`}</style>
        {/* 3D decorative spheres filling the black space. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[6%] top-[10%] h-24 w-24 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 30%, rgba(255,255,255,0.95), rgba(255,224,172,0.6) 45%, rgba(232,117,77,0.3) 75%, rgba(232,117,77,0))",
            boxShadow: "0 24px 48px rgba(0,0,0,0.6), inset -12px -18px 32px rgba(0,0,0,0.45)",
            animation: "orb-float 6s ease-in-out infinite alternate, orb-glow 4s ease-in-out infinite alternate",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[8%] top-[28%] h-16 w-16 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 30%, rgba(255,255,255,0.9), rgba(52,107,82,0.65) 45%, rgba(52,107,82,0.25) 75%, rgba(52,107,82,0))",
            boxShadow: "0 20px 40px rgba(0,0,0,0.6), inset -10px -14px 26px rgba(0,0,0,0.45)",
            animation: "orb-float 7.5s ease-in-out infinite alternate, orb-glow 5s ease-in-out infinite alternate",
            animationDelay: "1s",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[12%] left-[14%] h-32 w-32 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 30%, rgba(255,255,255,0.85), rgba(255,255,255,0.35) 45%, rgba(255,255,255,0.08) 75%, rgba(255,255,255,0))",
            boxShadow: "0 28px 56px rgba(0,0,0,0.6), inset -14px -20px 36px rgba(0,0,0,0.5)",
            animation: "orb-float 9s ease-in-out infinite alternate, orb-glow 6s ease-in-out infinite alternate",
            animationDelay: "0.5s",
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={() => setBigOrb(bigOrb === "voice" ? null : "voice")}
            aria-label="Voice orb, tap to make it bigger"
            className={`cursor-pointer bg-transparent transition-transform duration-500 ${bigOrb === "voice" ? "scale-125" : "scale-100"}`}
          >
            <VoiceOrb activity={0.4} className="w-72 sm:w-96" aria-label="Voice orb" />
          </button>
          <p className="text-sm text-muted-foreground">Voice orb</p>
        </div>
        <div className="relative z-10 flex flex-col items-center gap-5">
          <div className="flex items-end gap-6 sm:gap-10">
            {(["working", "searching", "solving", "shaping"] as const).map((state) => {
              const key = `agent-${state}`;
              const big = bigOrb === key;
              const dimmed = bigOrb !== null && !big;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBigOrb(big ? null : key)}
                  aria-label={`Agent orb ${state}, tap to make it bigger`}
                  className={`cursor-pointer bg-transparent transition-all duration-500 ${big ? "z-10 scale-150" : "scale-100"} ${dimmed ? "opacity-50" : ""}`}
                >
                  <AgentOrb state={state} size={64} />
                </button>
              );
            })}
          </div>
          <p className="text-sm text-muted-foreground">Agent orbs</p>
          <p className="text-xs text-muted-foreground">Tap any orb to make it bigger, tap again to shrink it.</p>
        </div>
      </section>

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

      {/* FAQ: fills the page after the orbs. */}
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
        <div className="relative z-10 w-full max-w-xl">
          <PromptBar
            value={prompt}
            onChange={setPrompt}
            onSubmit={start}
            sending={starting}
            placeholder="What would you like to create?"
            defaultLayout="wide"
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
            <button
              type="button"
              onClick={() => navigate({ to: "/docs" })}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: "/pricing" })}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: "/showcase" })}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              Showcase
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: "/privacy" })}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: "/terms" })}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => jumpTo("faq")}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={goSignUp}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              Sign up
            </button>
            <button
              type="button"
              onClick={goStudio}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-foreground/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              Open Studio
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
