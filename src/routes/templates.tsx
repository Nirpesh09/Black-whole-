import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getTemplateUsageCounts } from "@/lib/template-usage.functions";
import { ArrowRight, LayoutTemplate, Search, Sparkles, X, Eye } from "lucide-react";
import {
  WEBSITE_CATEGORIES,
  WEBSITE_COUNT,
  WEBSITE_TEMPLATES,
  type WebsiteTemplate,
} from "@/lib/website-templates/catalog";
import { TemplatePreview } from "@/components/templates/TemplatePreview";
import { WarpLogo } from "@/components/WarpLogo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/templates")({
  head: () => ({
    meta: [
      { title: "Website Templates — Black Whole" },
      {
        name: "description",
        content: `Pick from ${WEBSITE_COUNT}+ ready-made website templates — SaaS, portfolios, stores, restaurants and more. One click starts the build.`,
      },
      { property: "og:title", content: "Website Templates — Black Whole" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/templates" }],
  }),
  component: TemplatesPage,
});

function TemplateCard({ t, used, onPreview }: { t: WebsiteTemplate; used?: number; onPreview: (t: WebsiteTemplate) => void }) {
  const catName = WEBSITE_CATEGORIES.find((c) => c.id === t.category)?.name ?? t.category;
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition-colors hover:border-white/30">
      <button type="button" onClick={() => onPreview(t)} className="relative block p-3 pb-0 text-left cursor-pointer">
        <TemplatePreview t={t} />
        <span className="absolute inset-3 bottom-0 flex items-center justify-center rounded-xl bg-black/0 opacity-0 transition-all group-hover:bg-black/30 group-hover:opacity-100">
          <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-black">
            <Eye className="h-3.5 w-3.5" /> Preview
          </span>
        </span>
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-300">{catName}</span>
          <span className="text-[11px] capitalize text-muted-foreground">{t.layout.replace("-", " ")}</span>
          {used ? (
            <span className="ml-auto text-[11px] font-medium text-muted-foreground">
              Used {used} {used === 1 ? "time" : "times"}
            </span>
          ) : null}
        </div>
        <h3 className="text-base font-bold text-foreground">{t.name}</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">{t.tagline}</p>
        <Link
          to="/"
          search={{ template: t.id }}
          className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Use this template
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function PreviewModal({ t, onClose }: { t: WebsiteTemplate; onClose: () => void }) {
  const catName = WEBSITE_CATEGORIES.find((c) => c.id === t.category)?.name ?? t.category;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#121218] p-5 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full bg-white/10 p-1.5 text-white/70 transition hover:bg-white/20 hover:text-white"
          aria-label="Close preview"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="mb-4 pr-10">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-300">{catName}</span>
            <span className="text-[11px] capitalize text-muted-foreground">{t.layout.replace("-", " ")} layout</span>
          </div>
          <h2 className="mt-2 text-xl font-bold text-white">{t.name}</h2>
          <p className="mt-1 text-sm text-white/60">{t.tagline}</p>
        </div>
        <TemplatePreview t={t} large />
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link
            to="/"
            search={{ template: t.id }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <Sparkles className="h-4 w-4" />
            Start with this template
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/15 px-6 py-3 text-sm font-medium text-white/70 transition hover:border-white/30 hover:text-white"
          >
            Keep browsing
          </button>
        </div>
        <p className="mt-3 text-center text-xs text-white/40">
          The agent will load “{t.name}” and ask what changes you’d like to make.
        </p>
      </div>
    </div>
  );
}

function TemplatesPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [preview, setPreview] = useState<WebsiteTemplate | null>(null);
  // Real usage counts (template_use behaviour events) — cards with no
  // recorded starts simply show no count.
  const [usage, setUsage] = useState<Record<string, number>>({});
  const usageFn = useServerFn(getTemplateUsageCounts);
  useEffect(() => {
    let alive = true;
    usageFn()
      .then((counts) => {
        if (alive) setUsage(counts as Record<string, number>);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [usageFn]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WEBSITE_TEMPLATES.filter((t) => {
      if (category !== "all" && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q) ||
        t.prompt.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-10 sm:px-8">
          <div className="flex items-center gap-3">
            <WarpLogo size={40} animated={false} />
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
                <LayoutTemplate className="h-6 w-6 text-white" />
                Website Templates
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {WEBSITE_COUNT}+ ready-made designs. Pick one — the builder starts with the full brief instantly.
              </p>
            </div>
          </div>
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates… (try “restaurant”, “portfolio”, “saas”)"
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-white/40 focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                category === "all" ? "bg-white text-black" : "border border-white/10 bg-white/5 text-foreground/70 hover:text-foreground",
              )}
            >
              All · {WEBSITE_COUNT}
            </button>
            {WEBSITE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  category === c.id ? "bg-white text-black" : "border border-white/10 bg-white/5 text-foreground/70 hover:text-foreground",
                )}
              >
                {c.name} · {c.count}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <section className="mb-8 max-w-3xl">
          <h2 className="text-lg font-bold">Start from a finished brief, not a blank page</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            205 ready-made templates across 13 categories. Each one is a full brief — a name, a
            layout, and a prompt the builder starts with — not a finished site pretending to be
            yours. Pick one and the agent loads that brief, then asks what changes you would like
            to make. Everything after that is editable in plain words: describe the change and the
            agent revises the existing build rather than starting over.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Choose the category closest to your goal — a near match beats a perfect one, because
            the brief is only the starting point. The counts on the cards are real: how many times
            other builders have started from that template.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {WEBSITE_CATEGORIES.map((c) => (
              <span
                key={c.id}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-muted-foreground"
              >
                {c.name} · {c.count}
              </span>
            ))}
          </div>
        </section>
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-24 text-center">
            <p className="text-lg font-semibold">No templates found</p>
            <p className="text-sm text-muted-foreground">Try a different search or category.</p>
          </div>
        ) : (
          <>
            <p className="mb-4 text-xs text-muted-foreground">Showing {filtered.length} of {WEBSITE_COUNT} templates</p>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((t) => (
                <TemplateCard key={t.id} t={t} used={usage[t.id] ?? 0} onPreview={setPreview} />
              ))}
            </div>
          </>
        )}
      </main>
      {preview && <PreviewModal t={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
