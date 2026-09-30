// Extracts the real machine transcript out of a streamed agent run.
//
// Pure logic, deliberately kept out of the component file so the terminal
// component stays a single-export module (React fast refresh) and so the same
// extractor can be reused by any surface that renders agent activity.
//
// Nothing here fabricates output: every field is copied from a `data-command` or
// `data-machine` part that /api/build-chat emitted while the command really ran.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPart = any;

export type TerminalCommand = {
  id: string;
  label?: string;
  command: string;
  cwd?: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  durationMs?: number;
  reusedMachine?: boolean;
  truncated?: boolean;
  /** True while the command is still running and no result has arrived yet. */
  running?: boolean;
};

export type MachineInfo = {
  sandboxId: string | null;
  reused: boolean;
  synced: boolean;
  summary?: string;
};

export function formatDuration(ms?: number): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Pull the real transcript out of a message's parts. `data-command` arrives as the
 * command runs; `data-step` rows with a `cmd-` id give us the in-flight state so a
 * long install shows as running rather than silently missing.
 */
export function terminalFromParts(parts: AnyPart[]): {
  commands: TerminalCommand[];
  machine: MachineInfo | null;
} {
  const byId = new Map<string, TerminalCommand>();
  const order: string[] = [];
  let machine: MachineInfo | null = null;

  const ensure = (id: string): TerminalCommand => {
    const existing = byId.get(id);
    if (existing) return existing;
    const created: TerminalCommand = { id, command: "", running: true };
    byId.set(id, created);
    order.push(id);
    return created;
  };

  for (const part of parts ?? []) {
    const type = part?.type;
    if (type === "data-machine" && part?.data) {
      machine = {
        sandboxId: part.data.sandboxId ?? null,
        reused: !!part.data.reused,
        synced: !!part.data.synced,
        summary: part.data.summary,
      };
      continue;
    }
    if (type === "data-command" && part?.data) {
      const id = part.id ?? `cmd-${order.length}`;
      const entry = ensure(id);
      entry.command = part.data.command ?? entry.command;
      entry.cwd = part.data.cwd;
      entry.stdout = part.data.stdout;
      entry.stderr = part.data.stderr;
      entry.exitCode = part.data.exitCode;
      entry.durationMs = part.data.durationMs;
      entry.reusedMachine = part.data.reusedMachine;
      entry.truncated = part.data.truncated;
      entry.label = part.data.label;
      entry.running = false;
      continue;
    }
    if (
      type === "data-step" &&
      part?.data &&
      typeof part.id === "string" &&
      part.id.startsWith("cmd-")
    ) {
      const entry = ensure(part.id);
      // The step carries the command in `detail` while it is still running.
      if (!entry.command && part.data.detail) entry.command = part.data.detail;
      if (part.data.label) entry.label = part.data.label;
      if (part.data.status === "done" || part.data.status === "error") {
        // The authoritative result comes from data-command; only clear the
        // spinner here so a refused/unavailable command does not spin forever.
        if (entry.exitCode === undefined) entry.running = false;
      }
    }
  }

  return {
    commands: order.map((id) => byId.get(id)!).filter((c) => c.command),
    machine,
  };
}
