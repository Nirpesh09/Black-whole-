import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  listMyInvites,
  respondToInvite,
  listSharedProjects,
} from "@/lib/collaboration.functions";

/** Pending invites and already-shared projects for the signed-in user. */
export function InvitesPanel() {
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
    <section className="mx-auto w-full max-w-3xl space-y-2">
      {invites.data?.map((i) => (
        <div
          key={i.id}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3"
        >
          <Users className="h-4 w-4 text-primary" />
          <p className="min-w-0 flex-1 text-sm text-foreground">
            You were invited to collaborate on{" "}
            <span className="font-semibold">{i.project_name}</span> ({i.role}).
          </p>
          <Button size="sm" onClick={() => answer.mutate({ id: i.id, accept: true })}>
            Accept
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => answer.mutate({ id: i.id, accept: false })}
          >
            Decline
          </Button>
        </div>
      ))}

      {hasShared && (
        <div className="rounded-2xl border border-border bg-card px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Shared with you
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {shared.data?.map((p) => (
              <Link
                key={p.id}
                to="/workspace/$projectId"
                params={{ projectId: p.id }}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm hover:border-primary"
              >
                {p.name} <span className="text-xs text-muted-foreground">· {p.role}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
