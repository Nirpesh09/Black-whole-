import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Play, ShieldAlert, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getProjectTerminalStatus, runProjectTerminalCommand } from "@/lib/project-terminal.functions";

export function ProjectTerminal({ projectId }: { projectId: string }) {
  const getStatus = useServerFn(getProjectTerminalStatus);
  const runCommand = useServerFn(runProjectTerminalCommand);
  const status = useQuery({ queryKey: ["project-terminal-status"], queryFn: () => getStatus() });
  const [command, setCommand] = useState("npm test");
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState("");

  async function run() {
    if (!command.trim() || running) return;
    setRunning(true);
    setOutput(`$ ${command}\n`);
    try {
      const result = await runCommand({ data: { projectId, command } });
      setOutput((value) => value + result.stdout + result.stderr + (result.exitCode === null ? "" : `\n[exit ${result.exitCode}]`));
    } catch (error) {
      setOutput((value) => value + `\n${error instanceof Error ? error.message : "Command failed."}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-black text-foreground">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div><p className="flex items-center gap-2 text-sm font-medium"><Terminal className="h-4 w-4" /> Isolated terminal</p><p className="mt-1 text-xs text-muted-foreground">45-second limit · restricted network · 200 KB output cap</p></div>
        <span className="text-xs text-muted-foreground">{status.data?.configured ? "E2B ready" : "Not configured"}</span>
      </div>
      {!status.isLoading && !status.data?.configured ? (
        <div className="m-4 flex items-start gap-3 rounded-md border border-border bg-muted/20 p-4 text-sm"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /><div><p className="font-medium">Terminal unavailable</p><p className="mt-1 text-muted-foreground">Connect an E2B key to run commands in isolated project machines. Warp will not fall back to its host system.</p></div></div>
      ) : null}
      <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-5 text-muted-foreground">{output || "Ready. Commands run only inside a disposable project sandbox."}</pre>
      <div className="flex gap-2 border-t border-border p-3">
        <input aria-label="Terminal command" value={command} onChange={(event) => setCommand(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void run(); }} disabled={!status.data?.configured || running} className="h-10 min-w-0 flex-1 rounded-md border border-border bg-background px-3 font-mono text-sm outline-none focus:ring-2 focus:ring-ring" />
        <Button onClick={run} disabled={!status.data?.configured || running || !command.trim()} aria-label="Run command">{running ? <Loader2 className="animate-spin" /> : <Play />}</Button>
      </div>
    </div>
  );
}