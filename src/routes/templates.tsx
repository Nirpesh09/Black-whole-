import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, LayoutTemplate, Search, Sparkles } from "lucide-react";
import {
  WEBSITE_CATEGORIES,
  WEBSITE_COUNT,
  WEBSITE_TEMPLATES,
  type WebsiteTemplate,
} from "@/lib/website-templates/catalog";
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
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/templates" }],
  }),
  component: TemplatesPage,
});

function Bar({ w = "100%", h = 8, color, o = 1, r = 4 }: { w?: string; h?: number; color: string; o?: number; r?: number }) {
  return <span className="block" style={{ width: w, height: h, background: color, opacity: o, borderRadius: r }} />;
}

function Mockup({ t }: { t: WebsiteTemplate }) {
  const p = t.palette;
  const ink = (a: number) => (p.dark ? `rgba(255,255,255,${a})` : `rgba(15,15,20,${a})`);
  const card = (a: number) => (p.dark ? `rgba(255,255,255,${a})` : `rgba(15,15,20,${a})`);

  const nav = (
    <div className="flex items-center justify-between px-3 pt-2.5">
      <span className="block h-2.5 w-2.5 rounded-full" style={{ background: p.accent }} />
      <div className="flex gap-1.5">
        <Bar w="18px" h={5} color={ink(0.25)} />
        <Bar w="18px" h={5} color={ink(0.25)} />
        <Bar w="18px" h={5} color={ink(0.25)} />
      </div>
      <span className="block h-4 w-12 rounded-full" style={{ background: p.accent }} />
    </div>
  );

  let body: React.ReactNode = null;
  if (t.layout === "hero-center") {
    body = (
      <div className="flex h-full flex-col items-center px-4 pt-3">
        <span className="block h-3.5 w-3/4 rounded" style={{ background: p.accent }} />
        <span className="mt-1.5 block h-3.5 w-1/2 rounded" style={{ background: p.accent2, opacity: 0.8 }} />
        <Bar w="60%" h={5} color={ink(0.3)} />
        <span className="mt-2 block h-5 w-20 rounded-full" style={{ background: p.accent }} />
        <div className="mt-3 grid w-full grid-cols-3 gap-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-md p-1.5" style={{ background: card(0.06) }}>
              <span className="block h-6 rounded" style={{ background: i === 1 ? p.accent2 : p.accent, opacity: 0.55 }} />
              <Bar w="80%" h={4} color={ink(0.25)} />
            </div>
          ))}
        </div>
      </div>
    );
  } else if (t.layout === "hero-split") {
    body = (
      <div className="flex h-full gap-2 px-3 pt-3">
        <div className="flex flex-1 flex-col justify-center gap-1.5">
          <span className="block h-3 w-4/5 rounded" style={{ background: p.accent }} />
          <span className="block h-3 w-3/5 rounded" style={{ background: p.accent2, opacity: 0.8 }} />
          <Bar w="90%" h={5} color={ink(0.3)} />
          <span className="mt-1 block h-5 w-16 rounded-full" style={{ background: p.accent }} />
        </div>
        <div className="flex-1 rounded-lg" style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accent2})`, opacity: 0.85 }} />
      </div>
    );
  } else if (t.layout === "dashboard") {
    body = (
      <div className="flex h-full gap-1.5 px-2 pt-2">
        <div className="w-8 rounded-md p-1.5" style={{ background: card(0.07) }}>
          <span className="mx-auto block h-2 w-2 rounded-full" style={{ background: p.accent }} />
          {[0, 1, 2].map((i) => (
            <Bar key={i} w="100%" h={4} color={ink(0.2)} />
          ))}
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <Bar w="100%" h={8} color={card(0.07)} r={6} />
          <div className="grid flex-1 grid-cols-2 gap-1.5">
            {[p.accent, p.accent2, p.accent2, p.accent].map((c, i) => (
              <div key={i} className="rounded-md" style={{ background: card(0.06), borderTop: `3px solid ${c}` }} />
            ))}
          </div>
        </div>
      </div>
    );
  } else if (t.layout === "editorial") {
    body = (
      <div className="flex h-full flex-col px-4 pt-3">
        <span className="block h-4 w-full rounded" style={{ background: ink(0.75) }} />
        <span className="mt-1 block h-4 w-2/3 rounded" style={{ background: ink(0.75) }} />
        <div className="mt-2 flex items-center gap-2">
          <Bar w="40px" h={5} color={p.accent} />
          <Bar w="60px" h={5} color={ink(0.25)} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <div className="h-14 rounded-md" style={{ background: `linear-gradient(135deg, ${p.accent}88, ${p.accent2}88)` }} />
          <div className="flex flex-col gap-1">
            <Bar w="100%" h={5} color={ink(0.3)} />
            <Bar w="100%" h={5} color={ink(0.3)} />
            <Bar w="70%" h={5} color={ink(0.3)} />
          </div>
        </div>
      </div>
    );
  } else if (t.layout === "cards") {
    body = (
      <div className="grid h-full grid-cols-3 gap-1.5 px-3 pt-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="overflow-hidden rounded-md" style={{ background: card(0.06) }}>
            <div className="h-7" style={{ background: i % 2 ? p.accent2 : p.accent, opacity: 0.7 }} />
            <div className="p-1">
              <Bar w="90%" h={4} color={ink(0.3)} />
            </div>
          </div>
        ))}
      </div>
    );
  } else {
    body = (
      <div className="relative h-full overflow-hidden rounded-b-lg" style={{ background: `linear-gradient(160deg, ${p.accent}, ${p.accent2})` }}>
        <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.45), transparent 60%)" }} />
        <div className="absolute inset-x-0 bottom-2 flex flex-col items-center gap-1 px-4">
          <span className="block h-3.5 w-2/3 rounded bg-white/90" />
          <span className="block h-5 w-20 rounded-full bg-white/90" />
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 transition-transform duration-300 group-hover:scale-[1.02]" style={{ background: p.bg }}>
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2" style={{ background: "rgba(0,0,0,0.28)" }}>
        <span className="h-2 w-2 rounded-full bg-[#ff5f57]" />
        <span className="h-2 w-2 rounded-full bg-[#febc2e]" />
        <span className="h-2 w-2 rounded-full bg-[#28c840]" />
        <span className="ml-2 h-4 flex-1 rounded-full" style={{ background: p.dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)" }} />
      </div>
      <div className="h-44">
        {nav}
        <div className="h-[calc(100%-30px)]">{body}</div>
      </div>
    </div>
  );
}

function TemplateCard({ t }: { t: WebsiteTemplate }) {
  const catName = WEBSITE_CATEGORIES.find((c) => c.id === t.category)?.name ?? t.category;
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition-colors hover:border-fuchsia-400/40">
      <div className="p-3 pb-0">
        <Mockup t={t} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-fuchsia-500/15 px-2 py-0.5 text-[11px] font-medium text-fuchsia-300">{catName}</span>
          <span className="text-[11px] capitalize text-muted-foreground">{t.layout.replace("-", " ")}</span>
        </div>
        <h3 className="text-base font-bold text-foreground">{t.name}</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">{t.tagline}</p>
        <Link
          to="/"
          search={{ template: t.id }}
          className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_24px_rgba(217,70,239,0.3)] transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Use this template
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function TemplatesPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");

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
                <LayoutTemplate className="h-6 w-6 text-fuchsia-400" />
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
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-fuchsia-400/60 focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                category === "all" ? "bg-fuchsia-500 text-white" : "border border-white/10 bg-white/5 text-foreground/70 hover:text-foreground",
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
                  category === c.id ? "bg-fuchsia-500 text-white" : "border border-white/10 bg-white/5 text-foreground/70 hover:text-foreground",
                )}
              >
                {c.name} · {c.count}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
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
                <TemplateCard key={t.id} t={t} />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
