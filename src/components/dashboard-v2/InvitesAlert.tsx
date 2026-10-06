import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Users, Check, X, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { AnimatedButton } from "./AnimatedButton";
import {
  listMyInvites,
  respondToInvite,
  listSharedProjects,
} from "@/lib/collaboration.functions";

export function InvitesAlert() {
  const qc = useQueryClient();
  const invitesFn = useServerFn(listMyInvites);
  const sharedFn = useServerFn(listSharedProjects);
  const respond = useServerFn(respondToInvite);

  const invites = useQuery({ queryKey: ["my-invites"], queryFn: () => invitesFn({}) });
  const shared = useQuery({ queryKey: ["shared-projects"], queryFn: () => sharedFn({}) });

  const answer = useMutation({
    mutationFn: (vars: { id: string; accept: boolean }) => respond({ data: vars }),
    onSuccess: (_d, vars) => {
      toast.success(vars.accept ? "Invite accepted — the project is yours to work on." : "Invite declined.");
      qc.invalidateQueries({ queryKey: ["my-invites"] });
      qc.invalidateQueries({ queryKey: ["shared-projects"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not update that invite"),
  });

  const hasInvites = !!invites.data?.length;
  const hasShared = !!shared.data?.length;
  if (!hasInvites && !hasShared) return null;

  return (
    <div className="mx-auto w-full max-w-[800px] space-y-3 mb-6">
      {invites.data?.map((i) => (
        <div
          key={i.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-100 text-indigo-700">
              <Users className="h-4 w-4" />
            </span>
            <p className="text-sm text-slate-800">
              You were invited to collaborate on <strong className="text-slate-900">{i.project_name}</strong>{" "}
              <span className="text-xs text-indigo-700 font-semibold">({i.role})</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <AnimatedButton
              type="button"
              variant="accent"
              size="sm"
              loading={answer.isPending}
              onClick={() => answer.mutate({ id: i.id, accept: true })}
              icon={<Check className="h-3.5 w-3.5" />}
            >
              Accept
            </AnimatedButton>
            <AnimatedButton
              type="button"
              variant="outline"
              size="sm"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: i.id, accept: false })}
            >
              Decline
            </AnimatedButton>
          </div>
        </div>
      ))}

      {hasShared && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Shared With You
          </p>
          <div className="flex flex-wrap gap-2">
            {shared.data?.map((p) => (
              <Link
                key={p.id}
                to="/workspace/$projectId"
                params={{ projectId: p.id }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:bg-white hover:text-indigo-600 transition-colors"
              >
                <span>{p.name}</span>
                <span className="text-[10px] text-slate-400">({p.role})</span>
                <ArrowUpRight className="h-3 w-3 text-slate-400" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
