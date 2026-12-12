import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Copy, Play, Search, Sparkles } from "lucide-react";
import {
  ANIMATION_CATEGORIES,
  ANIMATION_COUNT,
  ANIMATION_TEMPLATES,
  type AnimationTemplate,
} from "@/lib/animation-templates/catalog";
import { WarpLogo } from "@/components/WarpLogo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/animations")({
  head: () => ({
    meta: [
      { title: "Animation Templates — Black Whole" },
      {
        name: "description",
        content: `Browse ${ANIMATION_COUNT}+ ready-to-use CSS animation templates: entrances, hovers, loaders, text effects and more. Copy a class, paste it anywhere.`,
      },
      { property: "og:title", content: "Animation Templates — Black Whole" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/animations" }],
  }),
  component: AnimationsPage,
});

function Preview({ t, replayKey }: { t: AnimationTemplate; replayKey: number }) {
  if (t.preview === "text") {
    return (
      <span key={replayKey} className={cn("text-2xl font-bold tracking-tight text-foreground", t.className)}>
        BlackWhole
      </span>
    );
  }
  if (t.preview === "dot" || t.preview === "ring" || t.preview === "bar") {
    // Size comes from the template's own utility class.
    return <span key={replayKey} className={cn("block", t.className)} aria-hidden />;
  }
  return (
    <span
      key={replayKey}
      className={cn(
        "block h-16 w-16 rounded-2xl bg-zinc-800",
        t.className,
      )}
      aria-hidden
    />
  );
}

function TemplateCard({ t }: { t: AnimationTemplate }) {
  const [replayKey, setReplayKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const replay = () => setReplayKey((k) => k + 1);

  const copyClass = async () => {
    try {
      await navigator.clipboard.writeText(t.className);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = t.className;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition-colors hover:border-white/30"
      onMouseEnter={replay}
    >
      <button
        type="button"
        onClick={replay}
        aria-label={`Replay ${t.name}`}
        className="relative flex h-36 cursor-pointer items-center justify-center overflow-hidden bg-black/40"
      >
        <Preview t={t} replayKey={replayKey} />
        <span className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white/70 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
          <Play className="h-3.5 w-3.5" />
        </span>
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">{t.name}</h3>
          <button
            type="button"
            onClick={copyClass}
            aria-label={`Copy class ${t.className}`}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-[11px] text-foreground/80 transition-colors hover:border-white/40 hover:text-foreground"
          >
            {copied ? <Check className="h-3 w-3 text-green-400" /> : <Copy className="h-3 w-3" />}
            {copied ? "copied" : t.className}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">{t.description}</p>
        <div className="mt-auto flex items-center gap-2 pt-1 text-[11px] text-muted-foreground">
          <span className="rounded-full bg-white/5 px-2 py-0.5">{t.duration}</span>
          {t.loop && <span className="rounded-full bg-white/10 px-2 py-0.5 text-zinc-300">loops</span>}
        </div>
      </div>
    </div>
  );
}

function AnimationsPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ANIMATION_TEMPLATES.filter((t) => {
      if (category !== "all" && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.className.toLowerCase().includes(q)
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
                <Sparkles className="h-6 w-6 text-white" />
                Animation Templates
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {ANIMATION_COUNT}+ ready-to-use animations. Hover any card to preview — click the class to copy it.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search animations… (try “bounce”, “glitch”, “spin”)"
                className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-white/40 focus:outline-none"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                category === "all"
                  ? "bg-white text-black"
                  : "border border-white/10 bg-white/5 text-foreground/70 hover:text-foreground",
              )}
            >
              All · {ANIMATION_COUNT}
            </button>
            {ANIMATION_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  category === c.id
                    ? "bg-white text-black"
                    : "border border-white/10 bg-white/5 text-foreground/70 hover:text-foreground",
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
          <h2 className="text-lg font-bold">What these are</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            228 ready-to-use CSS animation templates, each one a single class starting with{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-foreground">at-</code> —
            copy the class, paste it on any element, and the motion is done. The library covers ten
            categories: Entrances (48), Exits (24), Emphasis (28), Hover (24), Text Effects (24),
            Loaders (24), Scroll Reveals (12), Backgrounds (16), 3D (12), and Special FX (16).
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Use entrances for the first thing a visitor sees, hover effects on buttons and cards,
            loaders while content is still arriving, text effects on headlines, and scroll reveals
            on long pages. One-shot animations play once and hold their end state; ones tagged
            "loops" repeat forever. One effect per view beats five competing ones — pick the single
            motion that draws the eye where you want it, and leave the rest of the page still. You
            can also ask the Black Whole agent for an animation by name, and it will use these
            templates in your build.
          </p>
        </section>
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-24 text-center">
            <p className="text-lg font-semibold">No animations found</p>
            <p className="text-sm text-muted-foreground">Try a different search or category.</p>
          </div>
        ) : (
          <>
            <p className="mb-4 text-xs text-muted-foreground">
              Showing {filtered.length} of {ANIMATION_COUNT} templates
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((t) => (
                <TemplateCard key={t.id} t={t} />
              ))}
            </div>
          </>
        )}

        <section className="mt-16 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <h2 className="text-lg font-bold">How to use</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>
              Hover a card to preview the animation, then click its class name (e.g.{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-foreground">at-fade-up</code>) to
              copy it.
            </li>
            <li>
              Paste the class on any element in your project:{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-foreground">
                {'<div class="at-fade-up">Hello</div>'}
              </code>
            </li>
            <li>One-shot animations play once and hold their end state; ones tagged “loops” repeat forever.</li>
            <li>
              Ask the Black Whole agent for animation by name (“add the at-glitch-hard effect to the headline”) and it
              will use these templates.
            </li>
          </ol>
        </section>
      </main>
    </div>
  );
}
