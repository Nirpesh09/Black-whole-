import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowLeft, ExternalLink, Sparkles, LayoutGrid } from "lucide-react";
import { CosmicBackground } from "@/components/cosmic/cosmic-background";
import { CosmicWordmark, CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { getShowcase } from "@/lib/public.functions";

export const Route = createFileRoute("/showcase")({
  beforeLoad: () => {
    throw redirect({ to: "/examples", replace: true });
  },
  head: () => ({
    meta: [
      { title: "Showcase — Black Whole" },
      { name: "description", content: "Explore real websites built and published with Black Whole." },
      { property: "og:title", content: "Showcase — Black Whole" },
      { property: "og:description", content: "Explore real websites built and published with Black Whole." },
      { property: "og:url", content: "https://blackwhole.online/examples" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/examples" }],
  }),
  component: ShowcasePage,
});

function ShowcasePage() {
  const showcaseQ = useQuery({ queryKey: ["showcase"], queryFn: () => getShowcase() });
  const items = showcaseQ.data ?? [];

  return (
    <div className="relative min-h-screen">
      <CosmicBackground />
      <header className="flex items-center justify-between px-6 py-5">
        <Link to="/">
          <CosmicWordmark />
        </Link>
        <Link
          to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/40 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
            <LayoutGrid className="h-3 w-3 text-accent" /> Community Showcase
          </div>
          <h1 className="font-display text-4xl font-semibold tracking-tight">
            Built with <span className="text-gradient-cosmic">Black Whole</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Real websites people created and published with Black Whole. Yours could be next.
          </p>
        </div>

        {showcaseQ.isLoading ? (
          <div className="mt-12 flex justify-center">
            <CosmicLogo size={48} />
          </div>
        ) : items.length === 0 ? (
          <div className="mx-auto mt-16 max-w-md rounded-2xl border border-border/60 bg-card/40 p-10 text-center backdrop-blur">
            <CosmicLogo size={48} className="mx-auto" />
            <h2 className="mt-4 font-display text-lg font-semibold">No published sites yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Sites appear here once their owner publishes them. Until then, the
              template gallery shows 205 complete designs built the same way, so you
              can see the standard a build reaches before you start.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/templates"
                className="inline-flex items-center gap-2 rounded-xl border border-border/70 px-4 py-2.5 text-sm font-semibold hover:bg-secondary/60"
              >
                <LayoutGrid className="h-4 w-4" /> Browse the template gallery
              </Link>
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-cosmic px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
              >
                <Sparkles className="h-4 w-4" /> Start building
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, i) => (
              <motion.a
                key={item.id}
                href={`/p/${item.slug}`}
                target="_blank"
                rel="noreferrer"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="group overflow-hidden rounded-2xl border border-border/60 bg-card/40 backdrop-blur transition-all hover:border-primary/40 hover:shadow-elevated"
              >
                <div className="relative h-40 overflow-hidden bg-gradient-cosmic">
                  {/* A decorative thumbnail: fully inert. `sandbox=""` strips
                      scripting and the shared origin, so a published site can
                      never execute here or reach this page. Scripts buy nothing
                      in a pointer-events-none, scaled-down preview. */}
                  <iframe
                    title={item.name ?? "site"}
                    src={`/p/${item.slug}`}
                    sandbox=""
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="pointer-events-none absolute left-0 top-0 h-[800px] w-[1280px] origin-top-left scale-[0.31] border-0 bg-white"
                  />
                </div>
                <div className="flex items-center justify-between p-4">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{item.name}</div>
                    <div className="truncate text-xs text-muted-foreground">by {item.author}</div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-accent" />
                </div>
              </motion.a>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
