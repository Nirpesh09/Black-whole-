import { useState } from "react";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { ArrowLeft, Menu } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";

export const Route = createFileRoute("/docs")({
  head: () => ({
    meta: [
      { title: "Black Whole Documentation" },
      {
        name: "description",
        content: "Product guides for building, reviewing, securing, and publishing with Black Whole.",
      },
      { name: "robots", content: "index, follow" },
    ],
    // No canonical here: this is the layout for all /docs/* routes, so a
    // canonical on it would be emitted on every child page and tell Google that
    // /docs/security, /docs/games and the rest are duplicates of /docs. Each
    // page (including docs.index.tsx) declares its own.
  }),
  component: DocsLayout,
});

const NAV: { to: string; label: string; blurb: string }[] = [
  { to: "/docs", label: "Overview", blurb: "What Black Whole is and how it works" },
  { to: "/docs/getting-started", label: "Getting started", blurb: "Your first build, step by step" },
  { to: "/guides/how-to-build-a-website-with-ai", label: "AI website guide", blurb: "From prompt to published site" },
  { to: "/docs/prompting", label: "Writing good prompts", blurb: "Get the site you actually pictured" },
  { to: "/docs/games", label: "Games", blurb: "Build, publish, and share a playable game" },
  { to: "/docs/os-builder", label: "OS Builder", blurb: "Build your own Windows or Android OS" },
  { to: "/docs/superagent", label: "The super agent", blurb: "The assistant beside the builder" },
  { to: "/docs/showcase", label: "Showcase and templates", blurb: "Start from real, working examples" },
  { to: "/docs/editing", label: "Editing and iterating", blurb: "Refining a build after the first pass" },
  { to: "/docs/tools", label: "Tools panel", blurb: "Secrets, database, monitoring, and more" },
  { to: "/docs/agent-commands", label: "Agent commands", blurb: "Manage your project by talking to the agent" },
  { to: "/docs/checkpoints", label: "Checkpoints", blurb: "Snapshots you can rewind to in one click" },
  { to: "/docs/connectors", label: "Connectors", blurb: "GitHub, Stripe, Notion, and Linear" },
  { to: "/docs/publishing", label: "Publishing and GitHub", blurb: "Going live and keeping code in sync" },
  { to: "/docs/domains", label: "Custom domains", blurb: "Your address, and putting the site on your own domain" },
  { to: "/docs/secrets", label: "Secrets", blurb: "API keys for your project, stored safely" },
  { to: "/docs/database", label: "Database", blurb: "The tables behind your site's data" },
  { to: "/docs/authentication", label: "Login for your site", blurb: "User accounts on the site you build" },
  { to: "/docs/credits", label: "Credits and plans", blurb: "What each action costs" },
  { to: "/docs/models-gateway", label: "Models gateway", blurb: "Frontier AI models only — sign up, approval, and API keys" },
  { to: "/docs/security", label: "Security and privacy", blurb: "How your account and keys are protected" },
  { to: "/docs/voice", label: "Voice assistant", blurb: "Build by talking instead of typing" },
  { to: "/docs/watcher", label: "Watcher", blurb: "24/7 monitoring, alerts, and user bans" },
  { to: "/docs/rewards", label: "Badges and issue reports", blurb: "Milestones, tiers, and getting a fix" },
  { to: "/docs/troubleshooting", label: "Troubleshooting", blurb: "Fixes for the most common problems" },
  { to: "/docs/faq", label: "FAQ", blurb: "Short answers to frequent questions" },
  { to: "/docs/videos", label: "Video guides", blurb: "Watch each part of the product" },
  { to: "/docs/publicity", label: "Publicity and press", blurb: "The launch article and where to publish" },
];

function DocsLayout() {
  // On phones the sidebar is hidden, so the docs menu lives in the header.
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="workspace-root min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Link to="/" className="flex items-center gap-2 text-foreground">
            <WarpWordmark />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground lg:hidden"
            >
              <Menu className="h-4 w-4" /> Docs menu
            </button>
            {/* A plain link to the studio — the old version called
                window.history.back(), so after clicking any docs link it
                looped back to the previous docs page instead of the app. */}
            <Link
              to="/dashboard"
              className="flex items-center gap-1.5 bg-white px-3 py-1.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Open Studio
            </Link>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-border px-5 py-3 lg:hidden" aria-label="Documentation">
            <ul className="grid gap-1 sm:grid-cols-2">
              {NAV.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-lg px-3 py-2 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <div className="mx-auto flex max-w-6xl gap-10 px-5 py-10">
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav className="sticky top-24">
            <p className="mb-3 px-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#9A9A95]">
              Documentation
            </p>
            <ul className="space-y-0.5">
              {NAV.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    activeOptions={{ exact: item.to === "/docs" }}
                    activeProps={{
                      className:
                        "block rounded-lg bg-primary/10 px-3 py-2 text-[13.5px] font-semibold text-primary",
                    }}
                    inactiveProps={{
                      className:
                        "block rounded-lg px-3 py-2 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    }}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <main className="min-w-0 flex-1 pb-20">
          <Outlet />

          <nav className="mt-16 border-t border-[#E5E3DE] pt-8 lg:hidden">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#9A9A95]">
              All documentation
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {NAV.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                     className="block rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/40"
                  >
                     <span className="block text-sm font-semibold text-foreground">{item.label}</span>
                     <span className="block text-xs text-muted-foreground">{item.blurb}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </main>
      </div>
    </div>
  );
}
