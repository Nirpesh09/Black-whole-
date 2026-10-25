import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type CSSProperties } from "react";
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

function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const makeProject = useServerFn(createProject);
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);

  const goStudio = () =>
    user
      ? navigate({ to: "/dashboard" })
      : navigate({
          to: "/auth",
          search: { redirect: "/dashboard", verify: undefined, email: undefined },
        });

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

  return (
    <div style={BLACK_THEME} className="min-h-screen bg-background text-foreground">
      <PixelHero word1="Black" word2="Hole." onPrimaryClick={goStudio} />

      {/* Scroll down: the orbs, full view first. */}
      <section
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

      {/* At the end: the details, and the prompt bar. */}
      <section
        aria-label="Start building"
        className="flex min-h-[100dvh] flex-col items-center justify-center gap-8 px-6 py-24"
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
    </div>
  );
}
