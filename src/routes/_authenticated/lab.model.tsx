import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FlaskConical, Sparkles, ExternalLink } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { getModelRuns, type ModelRun } from "@/lib/model-lab.functions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/lab/model")({
  head: () => ({
    meta: [
      { title: "Model Lab — test the Black Whole models" },
      {
        name: "description",
        content:
          "Temporary lab: every in-house training run, its real loss curve and samples, plus a live test box.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ModelLab,
});

/** Inline loss curve — no chart library, no layout shift. */
function LossCurve({ run }: { run: ModelRun }) {
  const pts = run.history.filter((h) => Number.isFinite(h.val_loss));
  if (pts.length < 2) return null;
  const w = 560;
  const h = 120;
  const lo = Math.min(...pts.map((p) => p.val_loss));
  const hi = Math.max(...pts.map((p) => p.val_loss));
  const span = hi - lo || 1;
  const d = pts
    .map((p, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - ((p.val_loss - lo) / span) * (h - 12) - 6;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full" role="img" aria-label="Validation loss">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
    </svg>
  );
}

function RunCard({ run }: { run: ModelRun }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">{run.name}</h3>
          <p className="text-xs text-muted-foreground">
            {(run.params / 1_000_000).toFixed(2)}M params · {run.steps} steps · vocab{" "}
            {run.vocab ?? "?"} · {run.device ?? "cpu"}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            run.status === "done"
              ? "bg-emerald-500/10 text-emerald-600"
              : run.status === "running"
                ? "bg-amber-500/10 text-amber-600"
                : "bg-destructive/10 text-destructive"
          }`}
        >
          {run.status}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-muted/40 px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Val loss</p>
          <p className="text-lg font-semibold text-foreground">{run.valLoss?.toFixed(3) ?? "—"}</p>
        </div>
        <div className="rounded-xl bg-muted/40 px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Perplexity</p>
          <p className="text-lg font-semibold text-foreground">
            {run.valPerplexity?.toFixed(2) ?? "—"}
          </p>
        </div>
        <div className="rounded-xl bg-muted/40 px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Trained</p>
          <p className="text-sm font-medium text-foreground">
            {new Date(run.createdAt).toLocaleDateString()}
          </p>
        </div>
      </div>

      <LossCurve run={run} />

      {run.notes && <p className="mt-2 text-xs text-muted-foreground">{run.notes}</p>}

      {run.samples.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            What it writes
          </p>
          {run.samples.slice(0, 4).map((s, i) => (
            <pre
              key={i}
              className="overflow-x-auto rounded-lg bg-muted/40 p-3 text-[11px] leading-relaxed text-foreground"
            >
              {s.prompt}
              <span className="text-primary">{s.completion}</span>
            </pre>
          ))}
        </div>
      )}
    </div>
  );
}

function ModelLab() {
  const fetchRuns = useServerFn(getModelRuns);
  const { data, isLoading } = useQuery({ queryKey: ["model-runs"], queryFn: () => fetchRuns() });

  const [prompt, setPrompt] = useState("Say one sentence about building a website.");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function test() {
    setBusy(true);
    setError(null);
    setAnswer("");
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error("No session — sign in again.");
      const res = await fetch("/api/bw-model/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          model: "blackwhole-1",
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(text.slice(0, 300) || `HTTP ${res.status}`);
      let out = text;
      try {
        const json = JSON.parse(text) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        out = json.choices?.[0]?.message?.content ?? text;
      } catch {
        /* streamed or plain text */
      }
      setAnswer(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <div className="mb-2 flex items-center gap-2">
          <FlaskConical className="h-5 w-5 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Model Lab</h1>
          <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600">
            temporary
          </span>
        </div>
        <p className="mb-8 text-sm text-muted-foreground">
          Every in-house training run with its real numbers, plus a live test of what is serving now.
        </p>

        <section className="mb-8 rounded-2xl border border-border/60 bg-card p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" /> Test the model
          </h2>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            className="w-full resize-none rounded-xl border border-border/70 bg-background p-3 text-sm text-foreground outline-none focus:border-primary"
          />
          <div className="mt-3 flex items-center gap-3">
            <button
              onClick={test}
              disabled={busy || !prompt.trim()}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy ? <Spinner className="h-4 w-4 animate-spin" /> : null}
              {busy ? "Thinking…" : "Send"}
            </button>
            <a
              href="https://colab.research.google.com/github/Nirpesh09/bw-training/blob/main/bw_colab_train.ipynb"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Train the next run
            </a>
          </div>
          {answer && (
            <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-muted/40 p-3 text-sm text-foreground">
              {answer}
            </pre>
          )}
          {error && (
            <p className="mt-3 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">{error}</p>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Training runs
          </h2>
          {isLoading && <div className="h-24 animate-pulse rounded-2xl bg-muted/40" />}
          {!isLoading && data?.runs.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">
              {data.tableReady
                ? "No runs recorded yet. The training pipeline writes here when a run finishes."
                : "Run the model_lab migration to record runs from the training pipeline."}
            </div>
          )}
          {data?.runs.map((run) => (
            <RunCard key={run.id} run={run} />
          ))}
        </section>
      </div>
    </div>
  );
}
