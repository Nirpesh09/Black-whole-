// The agent's real terminal.
//
// A coding agent that hides its commands is indistinguishable from one that never
// ran them. This renders the genuine transcript the machine produced: the exact
// command, the working directory it ran in, real stdout, real stderr, the real
// exit code and how long it took. Nothing here is simulated, animated fake text or
// a model's guess — every character comes from a `data-command` part emitted by
// /api/build-chat as the command actually executed.
import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Cpu, Terminal as TerminalIcon, X } from "lucide-react";
import {
  formatDuration,
  terminalFromParts,
  type AnyPart,
  type TerminalCommand,
} from "@/lib/agent-terminal";

function ExitBadge({ code }: { code?: number }) {
  if (typeof code !== "number") return null;
  const ok = code === 0;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
        ok
          ? "border-success/30 bg-success/10 text-success"
          : "border-destructive/30 bg-destructive/10 text-destructive"
      }`}
      title={ok ? "Command succeeded" : `Command failed with exit code ${code}`}
    >
      {ok ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
      exit {code}
    </span>
  );
}

function CommandRow({ entry, defaultOpen }: { entry: TerminalCommand; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const output = [entry.stdout, entry.stderr].filter((s) => s && s.trim()).join("\n");
  const failed = typeof entry.exitCode === "number" && entry.exitCode !== 0;

  return (
    <div
      className={`rounded-lg border bg-background/60 ${
        failed ? "border-destructive/30" : "border-border/70"
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-2 px-2.5 py-2 text-left"
      >
        <span className="mt-0.5 shrink-0 text-muted-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
        <span className="mt-px shrink-0 select-none font-mono text-[11px] text-primary">$</span>
        <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-5 text-foreground">
          {entry.command}
        </code>
        <span className="flex shrink-0 items-center gap-1.5">
          {entry.running ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              running
            </span>
          ) : (
            <ExitBadge code={entry.exitCode} />
          )}
          {entry.durationMs ? (
            <span className="font-mono text-[10px] text-muted-foreground">
              {formatDuration(entry.durationMs)}
            </span>
          ) : null}
        </span>
      </button>

      {open && (
        <div className="border-t border-border/60 px-2.5 py-2">
          {entry.cwd && (
            <p className="mb-1.5 font-mono text-[10px] text-muted-foreground">cwd {entry.cwd}</p>
          )}
          {entry.running && !output ? (
            <p className="font-mono text-[11px] text-muted-foreground">Waiting for output…</p>
          ) : output ? (
            <pre
              className={`max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-[1.55] ${
                failed && !entry.stdout ? "text-destructive/90" : "text-muted-foreground"
              }`}
            >
              {entry.stdout ? entry.stdout : ""}
              {entry.stderr ? (
                <span className="text-destructive/90">
                  {entry.stdout ? "\n" : ""}
                  {entry.stderr}
                </span>
              ) : null}
            </pre>
          ) : (
            <p className="font-mono text-[11px] text-muted-foreground">(no output)</p>
          )}
          {entry.truncated && (
            <p className="mt-1.5 font-mono text-[10px] text-muted-foreground/70">
              output truncated to the head and tail — the middle was omitted, not hidden
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function AgentTerminal({
  parts,
  compact = false,
}: {
  parts: AnyPart[];
  /** Collapse to a single summary line until opened. */
  compact?: boolean;
}) {
  const { commands, machine } = useMemo(() => terminalFromParts(parts), [parts]);
  const [expanded, setExpanded] = useState(!compact);

  if (!commands.length && !machine) return null;

  const failures = commands.filter(
    (c) => typeof c.exitCode === "number" && c.exitCode !== 0,
  ).length;
  const running = commands.some((c) => c.running);
  const totalMs = commands.reduce((sum, c) => sum + (c.durationMs ?? 0), 0);

  return (
    <section
      aria-label="Agent terminal"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <TerminalIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground">
          Terminal
        </h3>
        <span className="font-mono text-[10px] text-muted-foreground">
          {commands.length} command{commands.length === 1 ? "" : "s"}
          {failures ? ` · ${failures} failed` : " · all exit 0"}
          {totalMs ? ` · ${formatDuration(totalMs)}` : ""}
        </span>
        {machine?.sandboxId && (
          <span
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
            title={`Sandbox ${machine.sandboxId}${machine.reused ? " (reused — packages and caches survived)" : " (freshly started)"}`}
          >
            <Cpu className="h-2.5 w-2.5" />
            {machine.reused ? "warm machine" : "fresh machine"}
            <span className="opacity-60">· {machine.sandboxId.slice(0, 10)}</span>
          </span>
        )}
        {compact && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className={`${machine?.sandboxId ? "" : "ml-auto "}rounded-md px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground`}
          >
            {expanded ? "Hide" : "Show"}
          </button>
        )}
      </header>

      {expanded && (
        <div className="space-y-1.5 p-2">
          {running && (
            <p className="px-1 font-mono text-[10px] text-primary" role="status">
              The agent is running a command on the project machine…
            </p>
          )}
          {commands.map((entry, index) => (
            <CommandRow
              key={entry.id}
              entry={entry}
              // The most recent command opens automatically: that is the one the
              // user is watching, and the one whose error matters right now.
              defaultOpen={index === commands.length - 1 && (running || !!failures)}
            />
          ))}
          {machine?.summary && (
            <p className="px-1 pt-0.5 font-mono text-[10px] text-muted-foreground">
              {machine.summary}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
