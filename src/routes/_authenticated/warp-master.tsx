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
import { SuperagentLogo } from "@/components/agent/SuperagentLogo";

export const Route = createFileRoute("/_authenticated/warp-master")({
  component: WarpMasterPage,
});

const SUGGESTIONS = [
  "Show platform stats",
  "Give parul@example.com 50 credits",
  "Grant admin to jane@example.com",
  "Suspend spammer@example.com — policy abuse",
  "Deploy latest changes",
  "Roll back to previous version",
];

const RISK_STYLE: Record<WarpMasterProposal["risk"], { bg: string; fg: string; label: string }> = {
  read: { bg: "#ECFDF5", fg: "#047857", label: "Read-only" },
  reversible: { bg: "#FEF3C7", fg: "#92400E", label: "Reversible" },
  destructive: { bg: "#FEE2E2", fg: "#B91C1C", label: "Destructive" },
};

function WarpMasterPage() {
  const checkOwner = useServerFn(amIOwner);
  const { data: gate, isLoading } = useQuery({ queryKey: ["amIOwner"], queryFn: () => checkOwner() });

  if (isLoading)
    return (
      <div className="grid min-h-screen place-items-center bg-white text-sm text-neutral-500">
        Verifying owner…
      </div>
    );
  if (!gate?.isOwner)
    return (
      <div className="grid min-h-screen place-items-center bg-white">
        <div className="text-center">
          <p className="text-lg font-semibold text-neutral-900">Owner-only</p>
          <p className="mt-1 text-sm text-neutral-500">
            Warp Master is reserved for the platform owner.
          </p>
          <Link to="/agent" className="mt-4 inline-block text-sm text-indigo-600 underline">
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
    <div className="min-h-screen bg-white text-neutral-900" style={{ fontFeatureSettings: '"cv11", "ss01"' }}>
      {/* Top bar */}
      <header className="sticky top-0 z-10 border-b border-neutral-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-6 py-4">
          <SuperagentLogo size={36} />
          <div className="flex-1">
            <h1 className="text-[15px] font-semibold tracking-tight">Warp Master</h1>
            <p className="text-xs text-neutral-500">Owner configuration console · every action is previewed, confirmed, and logged.</p>
          </div>
          <Link to="/agent" className="text-xs font-medium text-neutral-500 hover:text-neutral-900">
            ← Back to Warp
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        {/* Composer */}
        <section>
          <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
            Configure or update
          </label>
          <div className="mt-2 rounded-2xl border border-neutral-200 bg-white shadow-[0_1px_0_rgba(0,0,0,0.02),0_20px_60px_-40px_rgba(0,0,0,0.15)]">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="What would you like to configure or update?"
              disabled={busy || !!proposal}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && input.trim() && !proposal)
                  plan.mutate(input.trim());
              }}
              className="min-h-[120px] w-full resize-none rounded-2xl bg-transparent px-5 py-4 text-[15px] leading-relaxed text-neutral-900 placeholder:text-neutral-400 focus:outline-none disabled:opacity-60"
            />
            <div className="flex items-center justify-between border-t border-neutral-100 px-4 py-3">
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setInput(s)}
                    disabled={busy || !!proposal}
                    className="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[11px] text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50 disabled:opacity-40"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <button
                onClick={() => plan.mutate(input.trim())}
                disabled={!input.trim() || busy || !!proposal}
                className="rounded-full bg-neutral-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {plan.isPending ? "Analyzing…" : "Preview changes"}
              </button>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-neutral-400">
            ⌘/Ctrl + Enter to preview. Nothing is applied until you explicitly confirm.
          </p>
        </section>

        {/* Proposal / diff preview */}
        {proposal && (
          <section className="mt-6 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <div className="flex items-center gap-2 border-b border-neutral-100 px-5 py-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                Preview · staged
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                style={{ background: RISK_STYLE[proposal.risk].bg, color: RISK_STYLE[proposal.risk].fg }}
              >
                {RISK_STYLE[proposal.risk].label}
              </span>
              <span className="ml-auto text-[11px] text-neutral-400">{proposal.plan.action}</span>
            </div>

            <div className="px-5 py-4">
              <p className="text-sm text-neutral-800">{proposal.preview}</p>

              <div className="mt-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                  Change details
                </p>
                <pre className="mt-1.5 overflow-x-auto rounded-lg border border-neutral-100 bg-neutral-50 p-3 text-[12px] leading-relaxed text-neutral-700">
{JSON.stringify(proposal.plan, null, 2)}
                </pre>
              </div>

              <div className="mt-4 rounded-lg border border-neutral-100 bg-neutral-50 px-3 py-2 text-[12px] text-neutral-600">
                Apply these changes?
              </div>
            </div>

            <div className="flex items-center gap-2 border-t border-neutral-100 bg-neutral-50/50 px-5 py-3">
              <button
                onClick={() => execute.mutate(proposal)}
                disabled={execute.isPending}
                className="rounded-full bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-40"
              >
                {execute.isPending ? "Applying…" : "Yes, apply"}
              </button>
              <button
                onClick={() => setProposal(null)}
                disabled={execute.isPending}
                className="rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                No, discard
              </button>
              <span className="ml-auto text-[11px] text-neutral-400">No changes applied yet.</span>
            </div>
          </section>
        )}

        {/* Last result */}
        {last && (
          <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
              Applied · {last.action}
            </p>
            <p className="mt-1 text-sm text-neutral-900">{last.summary}</p>
            {last.data && (
              <pre className="mt-2 overflow-x-auto rounded-lg border border-emerald-100 bg-white p-3 text-[12px] text-neutral-700">
{JSON.stringify(last.data, null, 2)}
              </pre>
            )}
          </section>
        )}

        {/* Command history */}
        <section className="mt-10">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold text-neutral-900">Command history</h2>
            <span className="text-[11px] text-neutral-400">
              {log?.length ?? 0} entries · audit log
            </span>
          </div>

          <div className="mt-3 divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
            {(log ?? []).map((l) => {
              const cs = l.change_summary as
                | { stage?: string; action?: string; summary?: string; preview?: string; risk?: string }
                | null;
              const status = (l.status ?? cs?.stage ?? "planned") as string;
              const badge =
                status === "done"
                  ? { bg: "#ECFDF5", fg: "#047857", label: "Done" }
                  : status === "failed"
                    ? { bg: "#FEE2E2", fg: "#B91C1C", label: "Failed" }
                    : status === "planned"
                      ? { bg: "#F5F5F4", fg: "#57534E", label: "Previewed" }
                      : { bg: "#DBEAFE", fg: "#1D4ED8", label: "In progress" };
              return (
                <div key={l.id} className="flex items-start gap-3 px-5 py-3">
                  <span
                    className="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                    style={{ background: badge.bg, color: badge.fg }}
                  >
                    {badge.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-neutral-900">{l.command}</p>
                    {(cs?.summary || cs?.preview) && (
                      <p className="mt-0.5 line-clamp-2 text-[12px] text-neutral-500">
                        → {cs.summary ?? cs.preview}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-neutral-400">
                    {new Date(l.created_at).toLocaleString()}
                  </span>
                </div>
              );
            })}
            {log && log.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-neutral-400">
                No commands yet. Configuration history will appear here.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
