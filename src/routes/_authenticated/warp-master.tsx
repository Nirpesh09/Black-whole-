import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { amIOwner } from "@/lib/admin.functions";
import {
  planWarpMasterCommand,
  executeWarpMasterPlan,
  listWarpMasterLog,
  type WarpMasterProposal,
  type WarpMasterResult,
} from "@/lib/warp-master.functions";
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
    return (
      <div className="grid min-h-screen place-items-center" style={{ background: "#0B0B12", color: "#fff" }}>
        Verifying owner…
      </div>
    );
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

const RISK_COLOR: Record<WarpMasterProposal["risk"], string> = {
  read: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  reversible: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  destructive: "bg-red-500/15 text-red-300 border-red-400/30",
};

function WarpMasterConsole() {
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [proposal, setProposal] = useState<WarpMasterProposal | null>(null);
  const [last, setLast] = useState<WarpMasterResult | null>(null);
  const planFn = useServerFn(planWarpMasterCommand);
  const execFn = useServerFn(executeWarpMasterPlan);
  const logFn = useServerFn(listWarpMasterLog);
  const { data: log } = useQuery({ queryKey: ["warpMasterLog"], queryFn: () => logFn() });

  const plan = useMutation({
    mutationFn: (command: string) => planFn({ data: { command } }) as Promise<WarpMasterProposal>,
    onSuccess: (p) => {
      setProposal(p);
      setLast(null);
      qc.invalidateQueries({ queryKey: ["warpMasterLog"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const execute = useMutation({
    mutationFn: (p: WarpMasterProposal) =>
      execFn({ data: { plan: p.plan, command: p.command, confirm: true } }) as Promise<WarpMasterResult>,
    onSuccess: (r) => {
      setLast(r);
      setProposal(null);
      setInput("");
      toast.success(r.summary);
      qc.invalidateQueries({ queryKey: ["warpMasterLog"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const busy = plan.isPending || execute.isPending;

  return (
    <div
      className="min-h-screen text-white"
      style={{ background: "radial-gradient(1200px 600px at 50% -10%, #1E1B4B, #0B0B12)" }}
    >
      <div className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-8 flex items-center gap-3">
          <SuperagentLogo size={44} />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Warp Master</h1>
            <p className="text-sm text-white/60">
              Sandboxed owner console — every action is planned, reviewed, then explicitly confirmed.
            </p>
          </div>
          <Link to="/agent" className="ml-auto text-sm text-indigo-300">
            ← Warp
          </Link>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Add 100 credits to alex@example.com"
            className="min-h-[90px] resize-none border-white/10 bg-black/30 text-white placeholder:text-white/40"
            disabled={busy || !!proposal}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && input.trim() && !proposal)
                plan.mutate(input.trim());
            }}
          />
          <div className="mt-3 flex items-center justify-between">
            <div className="flex flex-wrap gap-1">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => setInput(s)}
                  disabled={busy || !!proposal}
                  className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/70 hover:bg-white/10 disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </div>
            <Button
              onClick={() => plan.mutate(input.trim())}
              disabled={!input.trim() || busy || !!proposal}
              className="bg-indigo-500 hover:bg-indigo-400"
            >
              {plan.isPending ? "Planning…" : "Plan action"}
            </Button>
          </div>
        </div>

        {proposal && (
          <div className="mt-4 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-4">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wide text-indigo-300">Proposed · staged</span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide ${RISK_COLOR[proposal.risk]}`}
              >
                {proposal.risk}
              </span>
              <span className="ml-auto text-xs text-white/50">{proposal.plan.action}</span>
            </div>
            <p className="mt-2 text-sm">{proposal.preview}</p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-2 text-xs text-white/70">
              {JSON.stringify(proposal.plan, null, 2)}
            </pre>
            <div className="mt-3 flex items-center gap-2">
              <Button
                onClick={() => execute.mutate(proposal)}
                disabled={execute.isPending}
                className="bg-emerald-500 text-black hover:bg-emerald-400"
              >
                {execute.isPending ? "Executing…" : "Confirm & execute"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setProposal(null)}
                disabled={execute.isPending}
                className="text-white/70 hover:bg-white/10"
              >
                Discard
              </Button>
              <span className="ml-auto text-[11px] text-white/40">
                No changes have been applied yet.
              </span>
            </div>
          </div>
        )}

        {last && (
          <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
            <p className="text-xs uppercase tracking-wide text-emerald-300">Executed · {last.action}</p>
            <p className="mt-1 text-sm">{last.summary}</p>
            {last.data && (
              <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-2 text-xs text-white/70">
                {JSON.stringify(last.data, null, 2)}
              </pre>
            )}
          </div>
        )}

        <h2 className="mb-2 mt-8 text-sm font-semibold text-white/70">Audit log</h2>
        <div className="space-y-2">
          {(log ?? []).map((l) => {
            const cs = l.change_summary as
              | { stage?: string; action?: string; summary?: string; preview?: string; risk?: string }
              | null;
            return (
              <div key={l.id} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="flex justify-between text-xs text-white/50">
                  <span>
                    {cs?.stage ?? l.status} · {cs?.action ?? "—"}
                    {cs?.risk ? ` · ${cs.risk}` : ""}
                  </span>
                  <span>{new Date(l.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-sm text-white/90">{l.command}</p>
                {(cs?.summary || cs?.preview) && (
                  <p className="mt-0.5 text-xs text-white/60">→ {cs.summary ?? cs.preview}</p>
                )}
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
