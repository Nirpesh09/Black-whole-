import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type CSSProperties } from "react";
import { MoreVertical } from "lucide-react";
import { toast } from "sonner";
import { PixelHero } from "@/components/home/PixelHero";
import { VoiceOrb } from "@/components/ui/voice-orb";
import { AgentOrb } from "@/components/ui/ThinkingOrb";
import { PromptBar } from "@/components/ui/PromptBar";
import { useAuth } from "@/hooks/use-auth";
import { createProject } from "@/lib/projects.functions";
import { savePendingPrompt } from "@/lib/pending-prompt";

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

  const goStudio = () =>
    user
      ? navigate({ to: "/dashboard" })
      : navigate({
          to: "/auth",
          search: { redirect: "/dashboard", verify: undefined, email: undefined },
        });

  const goSignUp = () =>
    navigate({
      to: "/auth",
      search: { redirect: "/dashboard", verify: undefined, email: undefined },
    });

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
        search: { redirect: "/dashboard", verify: undefined, email: undefined },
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

  const menuItem =
    "block w-full px-4 py-2.5 text-left text-sm text-foreground/85 transition-colors hover:bg-white/10 hover:text-white";

  return (
    <div style={BLACK_THEME} className="min-h-screen bg-background text-foreground">
      {/* Upper-side menu: three dots, everything else lives inside it. */}
      <div className="fixed right-4 top-4 z-50 sm:right-6 sm:top-6">
        {menuOpen && (
          <button
            aria-label="Close menu"
            className="fixed inset-0 z-40 cursor-default bg-transparent"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <button
          type="button"
          aria-label="Menu"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((open) => !open)}
          className="relative z-50 rounded-full border border-white/15 bg-black/60 p-2.5 text-white backdrop-blur transition-colors hover:bg-white/10"
        >
          <MoreVertical className="h-5 w-5" />
        </button>
        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-xl border border-white/15 bg-[#0a0a0a] py-2 shadow-2xl shadow-black"
          >
            <button type="button" role="menuitem" className={menuItem} onClick={() => { setMenuOpen(false); goSignUp(); }}>
              Sign up
            </button>
            <button type="button" role="menuitem" className={menuItem} onClick={() => { setMenuOpen(false); goStudio(); }}>
              Open Studio
            </button>
            <button type="button" role="menuitem" className={menuItem} onClick={() => { setMenuOpen(false); navigate({ to: "/pricing" }); }}>
              Pricing
            </button>
            <button type="button" role="menuitem" className={menuItem} onClick={() => { setMenuOpen(false); navigate({ to: "/docs" }); }}>
              Docs
            </button>
            <button type="button" role="menuitem" className={menuItem} onClick={() => { setMenuOpen(false); navigate({ to: "/showcase" }); }}>
              Showcase
            </button>
            <div className="my-2 border-t border-white/10" />
            <button type="button" role="menuitem" className={menuItem} onClick={() => jumpTo("orbs")}>
              Orbs
            </button>
            <button type="button" role="menuitem" className={menuItem} onClick={() => jumpTo("faq")}>
              FAQ
            </button>
            <button type="button" role="menuitem" className={menuItem} onClick={() => jumpTo("start")}>
              Start building
            </button>
          </div>
        )}
      </div>

      <PixelHero word1="Black" word2="Hole." onPrimaryClick={goStudio} />

      {/* Scroll down: the orbs, full view first. */}
      <section
        id="orbs"
        aria-label="Orbs"
        className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-14 px-6 py-24"
      >
        <div className="flex flex-col items-center gap-4">
          <VoiceOrb activity={0.4} className="w-72 sm:w-96" aria-label="Voice orb" />
          <p className="text-sm text-muted-foreground">Voice orb</p>
        </div>
        <div className="flex flex-col items-center gap-5">
          <div className="flex items-end gap-6 sm:gap-10">
            <AgentOrb state="working" size={64} />
            <AgentOrb state="searching" size={64} />
            <AgentOrb state="solving" size={64} />
            <AgentOrb state="shaping" size={64} />
          </div>
          <p className="text-sm text-muted-foreground">Agent orbs</p>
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
        className="flex flex-col items-center justify-center gap-8 px-6 py-24"
      >
        <h2 className="text-center font-serif text-4xl italic sm:text-5xl">
          What will you make of it?
        </h2>
        <div className="max-w-xl space-y-2 text-center font-serif text-lg leading-relaxed text-foreground/85">
          <p>Describe it in plain words.</p>
          <p>The agent plans, writes, verifies and publishes a real website.</p>
          <p>Keep the files. Take the code. Free to start.</p>
        </div>
        <div className="w-full max-w-xl">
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
          <p className="font-serif text-xl italic">Black Hole.</p>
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
