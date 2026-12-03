import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  WEBSITE_CATEGORIES,
  WEBSITE_TEMPLATES,
  type WebsiteTemplate,
} from "@/lib/website-templates/catalog";
import { cn } from "@/lib/utils";

export type SitesProject = {
  id: string;
  name?: string | null;
  prompt?: string | null;
  updated_at?: string | null;
  published?: boolean | null;
};

function projectTitle(p: SitesProject): string {
  if (p.name && p.name !== "New Project") return p.name;
  if (p.prompt) {
    const words = p.prompt.trim().split(/\s+/).slice(0, 6).join(" ");
    return words.length > 42 ? words.slice(0, 42) + "…" : words;
  }
  return "Untitled project";
}

function relativeTime(iso?: string | null): string {
  if (!iso) return "just now";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "just now";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function activateOnKey(action: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      action();
    }
  };
}

/**
 * Freebuff-style Sites view in Black Whole black/white: header + Create
 * button, 3-column grid of template cards (Start from scratch + one card per
 * template category Black Whole actually ships), then the user's own sites.
 * Every card really starts a project through the existing createProject flow
 * — the template's own prompt is sent, so the agent builds that site.
 * Thumbnails reuse the real /public/templates/thumbs/*.jpg files where they
 * exist; categories without one get an honest monochrome fallback tile.
 *
 * The cards are <div>s, not <button>s: the site's global button finish
 * forces every <button> (and [role="button"]) to a 999px pill radius, which
 * turned these cards into circles. Keyboard activation is wired by hand.
 */
export function SitesView({
  projects,
  startingId,
  onStartScratch,
  onUseTemplate,
  onCreate,
}: {
  projects: SitesProject[];
  /** id of the card currently creating a project ("scratch" or a template id) */
  startingId: string | null;
  onStartScratch: () => void;
  onUseTemplate: (t: WebsiteTemplate) => void;
  /** Create button — opens a blank build (same flow as Start from scratch) */
  onCreate: () => void;
}) {
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WEBSITE_CATEGORIES;
    return WEBSITE_CATEGORIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q),
    );
  }, [query]);

  const firstOf = (category: string): WebsiteTemplate | undefined =>
    WEBSITE_TEMPLATES.find((t) => t.category === category);

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10 sm:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Sites</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Start from a template or from scratch — every card opens a real build.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreate}
          disabled={startingId !== null}
          className="flex items-center gap-1.5 rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Create
        </button>
      </div>

      {/* Search — filters the template grid */}
      <div className="relative mt-6 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search templates…"
          aria-label="Search templates"
          className="w-full rounded-lg border border-border bg-muted py-2.5 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-foreground/40"
        />
      </div>

      {/* Template grid */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Start from scratch */}
        <div
          onClick={startingId === null ? onStartScratch : undefined}
          onKeyDown={startingId === null ? activateOnKey(onStartScratch) : undefined}
          tabIndex={startingId === null ? 0 : -1}
          aria-label="Start from scratch"
          className={cn(
            "group flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-transparent p-6 text-center transition-colors hover:border-foreground/40 hover:bg-muted",
            startingId !== null && "opacity-50",
          )}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border text-foreground transition-colors group-hover:border-foreground/40 group-hover:text-foreground">
            {startingId === "scratch" ? (
              <Spinner className="h-5 w-5 animate-spin" />
            ) : (
              <Plus className="h-5 w-5" />
            )}
          </span>
          <span className="text-sm font-semibold text-foreground">
            {startingId === "scratch" ? "Creating…" : "Start from scratch"}
          </span>
          <span className="max-w-[240px] text-xs leading-relaxed text-muted-foreground">
            A blank site you shape with a prompt — no template, no assumptions.
          </span>
        </div>

        {categories.map((c) => {
          const t = firstOf(c.id);
          if (!t) return null;
          const busy = startingId === t.id;
          return (
            <div
              key={c.id}
              onClick={startingId === null ? () => onUseTemplate(t) : undefined}
              onKeyDown={
                startingId === null ? activateOnKey(() => onUseTemplate(t)) : undefined
              }
              tabIndex={startingId === null ? 0 : -1}
              aria-label={`Use template ${t.name}`}
              className={cn(
                "group cursor-pointer overflow-hidden rounded-xl border border-border bg-popover text-left transition-colors hover:border-foreground/40",
                startingId !== null && "opacity-50",
              )}
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-zinc-800">
                <img
                  src={`/templates/thumbs/${c.id}.jpg`}
                  alt={`${c.name} template preview`}
                  loading="lazy"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                  className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center bg-background/80 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="rounded-md bg-foreground px-3 py-1.5 text-[11px] font-semibold text-black">
                    {busy ? "Creating…" : "Use template"}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 p-3.5">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-foreground">{t.name}</h3>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {c.name} · {c.count} templates
                  </p>
                </div>
                {busy && <Spinner className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
              </div>
            </div>
          );
        })}
      </div>

      {categories.length === 0 && (
        <p className="mt-8 text-sm text-muted-foreground">
          No templates match “{query}”. Try a different search.
        </p>
      )}

      {/* Your sites — the real projects, kept from the old Projects page */}
      <section className="mt-12 border-t border-border pt-8">
        <h2 className="text-lg font-semibold text-foreground">Your sites</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {projects.length === 0
            ? "No sites yet — pick a template above to start your first one."
            : `${projects.length} ${projects.length === 1 ? "site" : "sites"}. Select one to keep building it.`}
        </p>
        {projects.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <Link
                key={p.id}
                to="/workspace/$projectId"
                params={{ projectId: p.id }}
                className={cn(
                  "group rounded-xl border border-border bg-popover p-4 transition-colors hover:border-foreground/40",
                )}
              >
                <span className="block truncate text-sm font-semibold text-foreground group-hover:underline">
                  {projectTitle(p)}
                </span>
                <span className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{relativeTime(p.updated_at)}</span>
                  {p.published && (
                    <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-foreground">
                      Published
                    </span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
