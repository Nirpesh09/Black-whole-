import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { amIOwner } from "@/lib/admin.functions";
import { runWarpMasterCommand, listWarpMasterLog, type WarpMasterResult } from "@/lib/warp-master.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SuperagentLogo } from "@/components/agent/SuperagentLogo";

export const Route = createFileRoute("/_authenticated/warp-master")({
  component: WarpMasterPage,
});

const SUGGESTIONS = [
  "Show me platform stats",
  "Give parul@example.com 50 credits",
  "Grant admin to jane@example.com",
  "Suspend spammer@example.com for policy abuse",
];

function WarpMasterPage() {
  const checkOwner = useServerFn(amIOwner);
  const { data: gate, isLoading } = useQuery({ queryKey: ["amIOwner"], queryFn: () => checkOwner() });

  if (isLoading)
    return <div className="grid min-h-screen place-items-center" style={{ background: "#0B0B12", color: "#fff" }}>Verifying owner…</div>;
  if (!gate?.isOwner)
    return (
      <div className="grid min-h-screen place-items-center" style={{ background: "#0B0B12", color: "#fff" }}>
        <div className="text-center">
          <p className="text-lg font-semibold">Owner-only</p>
          <p className="mt-1 text-sm text-white/60">Warp Master is reserved for the platform owner.</p>
          <Link to="/agent" className="mt-4 inline-block text-sm text-indigo-300 underline">
            Back to Warp
          </Link>
        </div>
      </div>
    );

  return <WarpMasterConsole />;
}

function WarpMasterConsole() {
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [last, setLast] = useState<WarpMasterResult | null>(null);
  const runFn = useServerFn(runWarpMasterCommand);
  const logFn = useServerFn(listWarpMasterLog);
  const { data: log } = useQuery({ queryKey: ["warpMasterLog"], queryFn: () => logFn() });

  const run = useMutation({
    mutationFn: (command: string) => runFn({ data: { command } }),
    onSuccess: (r) => {
      setLast(r);
      setInput("");
      toast.success(r.summary);
      qc.invalidateQueries({ queryKey: ["warpMasterLog"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen text-white" style={{ background: "radial-gradient(1200px 600px at 50% -10%, #1E1B4B, #0B0B12)" }}>
      <div className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-8 flex items-center gap-3">
          <SuperagentLogo size={44} />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Warp Master</h1>
            <p className="text-sm text-white/60">Owner console — command the platform in plain language.</p>
          </div>
          <Link to="/agent" className="ml-auto text-sm text-indigo-300">← Warp</Link>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Add 100 credits to alex@example.com, then show platform stats"
            className="min-h-[90px] resize-none border-white/10 bg-black/30 text-white placeholder:text-white/40"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && input.trim()) run.mutate(input.trim());
            }}
          />
          <div className="mt-3 flex items-center justify-between">
            <div className="flex flex-wrap gap-1">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => setInput(s)}
                  className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/70 hover:bg-white/10"
                >
                  {s}
                </button>
              ))}
            </div>
            <Button
              onClick={() => run.mutate(input.trim())}
              disabled={!input.trim() || run.isPending}
              className="bg-indigo-500 hover:bg-indigo-400"
            >
              {run.isPending ? "Working…" : "Execute"}
            </Button>
          </div>
        </div>

        {last && (
          <div className="mt-4 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-4">
            <p className="text-xs uppercase tracking-wide text-indigo-300">{last.action}</p>
            <p className="mt-1 text-sm">{last.summary}</p>
            {last.data && (
              <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-2 text-xs text-white/70">
                {JSON.stringify(last.data, null, 2)}
              </pre>
            )}
          </div>
        )}

        <h2 className="mb-2 mt-8 text-sm font-semibold text-white/70">Command history</h2>
        <div className="space-y-2">
          {(log ?? []).map((l) => {
            const cs = l.change_summary as { summary?: string; action?: string } | null;
            return (
              <div key={l.id} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="flex justify-between text-xs text-white/50">
                  <span>{cs?.action ?? l.status}</span>
                  <span>{new Date(l.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-sm text-white/90">{l.command}</p>
                {cs?.summary && <p className="mt-0.5 text-xs text-white/60">→ {cs.summary}</p>}
              </div>
            );
          })}
          {log && log.length === 0 && (
            <p className="py-4 text-center text-sm text-white/40">No commands yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
