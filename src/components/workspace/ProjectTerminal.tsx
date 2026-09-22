import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Play, ShieldAlert, Square, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getProjectTerminalStatus } from "@/lib/project-terminal.functions";

export function ProjectTerminal({ projectId }: { projectId: string }) {
  const getStatus = useServerFn(getProjectTerminalStatus);
  const status = useQuery({ queryKey: ["project-terminal-status"], queryFn: () => getStatus() });
  const [command, setCommand] = useState("npm --version");
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [output]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function append(text: string) {
    setOutput((value) => (value + text).slice(-200_000));
  }

  function handleEvent(event: string, payload: Record<string, unknown>) {
    if (event === "stdout" || event === "stderr") append(String(payload['chunk'] ?? ""));
    else if (event === "exit") append(`\n[exit ${String(payload['exitCode'])}]\n`);
    else if (event === "error") append(`\n${String(payload['message'] ?? "Command failed.")}\n`);
  }

  async function run() {
    if (!command.trim() || running) return;
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      append("\nSign in again to run commands.\n");
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    append(`$ ${command}\n`);

    try {
      const response = await fetch("/api/terminal-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId, command }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        append(`\n${await response.text()}\n`);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const eventLine = frame.split("\n").find((line) => line.startsWith("event: "));
          const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
          if (!eventLine || !dataLine) continue;
          try {
            handleEvent(eventLine.slice(7).trim(), JSON.parse(dataLine.slice(6)));
          } catch {
            /* ignore malformed frame */
          }
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        append(`\n${error instanceof Error ? error.message : "Command failed."}\n`);
      } else {
        append("\n[stopped]\n");
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-black text-foreground">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium"><Terminal className="h-4 w-4" /> Isolated terminal</p>
          <p className="mt-1 text-xs text-muted-foreground">Live output · 45-second limit · restricted network</p>
        </div>
        <span className="text-xs text-muted-foreground">{status.data?.configured ? "Sandbox ready" : "Not configured"}</span>
      </div>
      {!status.isLoading && !status.data?.configured ? (
        <div className="m-4 flex items-start gap-3 rounded-md border border-border bg-muted/20 p-4 text-sm">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Terminal unavailable</p>
            <p className="mt-1 text-muted-foreground">Commands run only inside disposable project machines. Warp never falls back to its host system.</p>
          </div>
        </div>
      ) : null}
      <pre ref={logRef} className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-5 text-muted-foreground">
        {output || "Ready. Each run starts a fresh sandbox for this project."}
      </pre>
      <div className="flex gap-2 border-t border-border p-3">
        <input
          aria-label="Terminal command"
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") void run(); }}
          disabled={!status.data?.configured || running}
          className="h-10 min-w-0 flex-1 rounded-md border border-border bg-background px-3 font-mono text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        {running ? (
          <Button variant="secondary" onClick={() => abortRef.current?.abort()} aria-label="Stop command"><Square /></Button>
        ) : null}
        <Button onClick={run} disabled={!status.data?.configured || running || !command.trim()} aria-label="Run command">
          {running ? <Loader2 className="animate-spin" /> : <Play />}
        </Button>
      </div>
    </div>
  );
}
