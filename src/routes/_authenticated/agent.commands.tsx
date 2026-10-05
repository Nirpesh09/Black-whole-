import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, TerminalSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { runSuperagentCommand, type CommandRun } from "@/lib/superagent-commands.functions";

export const Route = createFileRoute("/_authenticated/agent/commands")({
  head: () => ({
    meta: [
      { title: "Commands — Black Whole Superagent" },
      {
        name: "description",
        content:
          "Run real commands on a disposable Superagent machine with package installs and network access.",
      },
      { property: "og:title", content: "Commands — Black Whole Superagent" },
      {
        property: "og:description",
        content:
          "Run real commands on a disposable Superagent machine with package installs and network access.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CommandsPage,
});

const SUGGESTIONS = ["node -v && python3 -V", "npm view react version", "uname -a"];

function CommandsPage() {
  const runFn = useServerFn(runSuperagentCommand);
  const [command, setCommand] = useState("");
  const [history, setHistory] = useState<CommandRun[]>([]);

  const run = useMutation({
    mutationFn: (c: string) => runFn({ data: { command: c } }),
    onSuccess: (res) => setHistory((h) => [res, ...h].slice(0, 12)),
  });

  function submit(c: string) {
    const trimmed = c.trim();
    if (!trimmed || run.isPending) return;
    setCommand(trimmed);
    run.mutate(trimmed);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="border-b border-border px-6 py-7 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Isolated machine
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-foreground sm:text-3xl">
          Commands
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Superagent runs commands on a private, disposable machine with package installs and
          approved network access — wider than the project agent. Real output only.
        </p>

        <form
          className="mt-5 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            submit(command);
          }}
        >
          <div className="relative flex-1">
            <TerminalSquare className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="node -v"
              spellCheck={false}
              className="h-11 pl-9 font-mono text-sm"
            />
          </div>
          <Button type="submit" size="lg" disabled={run.isPending || !command.trim()}>
            {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {run.isPending ? "Running…" : "Run"}
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => submit(s)}
              className="rounded-full border border-border px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 px-6 py-6 sm:px-8">
        {run.isError && (
          <p className="text-sm text-destructive">
            {run.error instanceof Error ? run.error.message : "The command could not run."}
          </p>
        )}
        {history.length === 0 && !run.isPending && !run.isError && (
          <p className="text-sm text-muted-foreground">Output from your commands appears here.</p>
        )}
        {history.map((entry, i) => (
          <div key={`${entry.command}-${i}`} className="overflow-hidden rounded-xl border border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/60 px-4 py-2">
              <code className="font-mono text-xs text-foreground">$ {entry.command}</code>
              <span
                className={`text-xs font-semibold ${entry.exitCode === 0 ? "text-success" : "text-destructive"}`}
              >
                exit {entry.exitCode} · {(entry.durationMs / 1000).toFixed(1)}s
              </span>
            </div>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-5 text-muted-foreground">
              {(entry.stdout || "") + (entry.stderr ? `\n${entry.stderr}` : "") || "(no output)"}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}
