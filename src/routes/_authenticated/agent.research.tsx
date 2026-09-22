import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ExternalLink, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { runResearch, type ResearchPayload } from "@/lib/research.functions";

export const Route = createFileRoute("/_authenticated/agent/research")({
  head: () => ({
    meta: [
      { title: "Research — Warp Superagent" },
      {
        name: "description",
        content: "Run live Perplexity-powered web research with real, citable sources inside Warp.",
      },
      { property: "og:title", content: "Research — Warp Superagent" },
      {
        property: "og:description",
        content: "Run live Perplexity-powered web research with real, citable sources inside Warp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResearchPage,
});

const EXAMPLES = [
  "Best pricing page patterns for B2B SaaS in 2026",
  "Current WCAG contrast requirements for body text",
  "Compare Stripe and Paddle for digital product billing",
];

function ResearchPage() {
  const research = useServerFn(runResearch);
  const [query, setQuery] = useState("");
  const [payload, setPayload] = useState<ResearchPayload | null>(null);

  const run = useMutation({
    mutationFn: (q: string) => research({ data: { query: q } }),
    onSuccess: (data) => setPayload(data),
  });

  function submit(q: string) {
    const trimmed = q.trim();
    if (trimmed.length < 2 || run.isPending) return;
    setQuery(trimmed);
    run.mutate(trimmed);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="border-b border-border px-6 py-7 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Live research
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-foreground sm:text-3xl">
          Research the web
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Superagent searches live sources through Perplexity and shows you every result it used.
          Nothing here is generated from memory.
        </p>

        <form
          className="mt-5 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            submit(query);
          }}
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What should Superagent research?"
              className="h-11 pl-9"
            />
          </div>
          <Button type="submit" size="lg" disabled={run.isPending || query.trim().length < 2}>
            {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {run.isPending ? "Researching…" : "Research"}
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => submit(e)}
              className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {e}
            </button>
          ))}
        </div>
      </div>

      <div className="px-6 py-6 sm:px-8">
        {run.isError && (
          <p className="text-sm text-destructive">
            Research failed: {run.error instanceof Error ? run.error.message : "unknown error"}
          </p>
        )}

        {!run.isError && !payload && !run.isPending && (
          <p className="text-sm text-muted-foreground">
            Results and their sources will appear here after your first search.
          </p>
        )}

        {payload?.error && <p className="text-sm text-destructive">{payload.error}</p>}

        {payload && !payload.error && (
          <div className="space-y-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {payload.results.length} source{payload.results.length === 1 ? "" : "s"} · {payload.provider}
            </p>
            {payload.answer && (
              <p className="rounded-xl border border-border bg-secondary/60 p-4 text-sm leading-6 text-foreground">
                {payload.answer}
              </p>
            )}
            <ul className="space-y-3">
              {payload.results.map((r) => (
                <li key={r.url} className="rounded-xl border border-border p-4">
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                  >
                    {r.title}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{r.url}</p>
                  {r.snippet && (
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{r.snippet}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
