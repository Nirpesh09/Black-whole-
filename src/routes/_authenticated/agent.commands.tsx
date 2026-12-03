import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { TerminalSquare } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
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
    <div className="replit-panel rounded-2xl border border-white/10 overflow-hidden">
      {/* Terminal Title Bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-black/40 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 mr-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f56]/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#27c93f]/80" />
          </div>
          <span className="font-mono text-xs font-semibold text-foreground flex items-center gap-1.5">
            <TerminalSquare className="h-3.5 w-3.5 text-primary" />
            bash: superagent-microvm (isolated)
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
          <span className="replit-beacon bg-emerald-500 rounded-full" />
          <span>E2B Micro-VM Ready</span>
        </div>
      </div>

      <div className="border-b border-white/10 p-6 sm:p-8 bg-black/20">
        <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-primary">
          Isolated Cloud Shell & REPL
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground sm:text-3xl">
          Commands & Shell Execution
        </h1>
        <p className="mt-2 max-w-2xl text-xs sm:text-sm leading-relaxed text-muted-foreground font-mono">
          Superagent executes real bash commands inside an isolated micro-VM. Install packages, run Python scripts, inspect system dependencies, and test networks.
        </p>

        <form
          className="mt-5 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            submit(command);
          }}
        >
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-primary">
              $
            </span>
            <Input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="node -v && python3 --version"
              spellCheck={false}
              className="h-11 pl-8 font-mono text-xs sm:text-sm border-white/10 bg-black/50 text-foreground placeholder:text-muted-foreground/50 focus-visible:border-primary/50"
            />
          </div>
          <button
            type="submit"
            disabled={run.isPending || !command.trim()}
            className="replit-run-btn flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-xs font-bold disabled:opacity-50"
          >
            {run.isPending ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : null}
            {run.isPending ? "Executing…" : "Execute"}
          </button>
        </form>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase text-muted-foreground/60 mr-1">
            Snippets:
          </span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => submit(s)}
              className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground"
            >
              $ {s}
            </button>
          ))}
        </div>
      </div>

      {/* Output Console Stream */}
      <div className="space-y-3 p-6 sm:p-8 bg-[#080b0f] min-h-[16rem]">
        {run.isError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 font-mono text-xs text-destructive">
            {run.error instanceof Error ? run.error.message : "The command could not run."}
          </div>
        )}
        {history.length === 0 && !run.isPending && !run.isError && (
          <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground/60">
            <TerminalSquare className="h-8 w-8 text-muted-foreground/30 mb-2" />
            <p className="font-mono text-xs">Standard output (stdout/stderr) from your commands will stream here.</p>
          </div>
        )}
        {history.map((entry, i) => (
          <div key={`${entry.command}-${i}`} className="overflow-hidden rounded-xl border border-white/10 bg-black/60 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/5 px-4 py-2 font-mono text-xs">
              <span className="text-foreground flex items-center gap-2">
                <span className="text-primary font-bold">&gt;</span>
                <code>{entry.command}</code>
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                  entry.exitCode === 0
                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                    : "bg-destructive/10 text-destructive border border-destructive/20"
                }`}
              >
                exit {entry.exitCode} · {(entry.durationMs / 1000).toFixed(2)}s
              </span>
            </div>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-5 text-[#8ee7ff]/90 bg-[#06090d] workspace-scroll">
              {(entry.stdout || "") + (entry.stderr ? `\n${entry.stderr}` : "") || "(process completed with no output)"}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}

