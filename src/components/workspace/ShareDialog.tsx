import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Mail, Trash2, UserPlus, Users } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listCollaborators,
  inviteCollaborator,
  removeCollaborator,
  updateCollaboratorRole,
} from "@/lib/collaboration.functions";

const ROLES = [
  { value: "viewer", label: "Can view" },
  { value: "editor", label: "Can edit" },
  { value: "admin", label: "Admin" },
] as const;

/**
 * Real collaboration: the owner invites people by their email address (Gmail
 * or any other). The invited person signs in to Black Whole with that same address,
 * accepts the invite on their dashboard, and then shares the project, its
 * chat history and its checkpoints — enforced in the database, not the UI.
 */
export function ShareDialog({
  projectId,
  projectName,
  open,
  onOpenChange,
}: {
  projectId: string;
  projectName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const list = useServerFn(listCollaborators);
  const invite = useServerFn(inviteCollaborator);
  const remove = useServerFn(removeCollaborator);
  const setRole = useServerFn(updateCollaboratorRole);

  const [email, setEmail] = useState("");
  const [role, setRole_] = useState<"viewer" | "editor" | "admin">("editor");

  const people = useQuery({
    queryKey: ["collaborators", projectId],
    queryFn: () => list({ data: { projectId } }),
    enabled: open,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["collaborators", projectId] });

  const inviteM = useMutation({
    mutationFn: () => invite({ data: { projectId, email: email.trim(), role } }),
    onSuccess: () => {
      toast.success(`Invited ${email.trim()} — they'll see it after signing in with that address.`);
      setEmail("");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message || "Could not send that invite"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Users className="h-4 w-4" /> Share “{projectName}”
          </DialogTitle>
          <DialogDescription>
            Add a teammate by their account email. The invitation appears inside Black Whole when they sign in.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!email.trim()) return;
            inviteM.mutate();
          }}
        >
          <div className="relative flex-1">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <Select value={role} onValueChange={(v) => setRole_(v as typeof role)}>
            <SelectTrigger className="h-10 w-full sm:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" disabled={inviteM.isPending || !email.trim()}>
            {inviteM.isPending ? (
              <Spinner className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Invite
          </Button>
        </form>

        <div className="max-h-64 space-y-2 overflow-y-auto">
          {people.isLoading && (
            <p className="py-4 text-center text-sm text-muted-foreground">Loading people…</p>
          )}
          {people.data?.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Nobody else has access yet.
            </p>
          )}
          {people.data?.map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold uppercase">
                {c.email.slice(0, 2)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{c.email}</p>
                <p className="text-[11px] text-muted-foreground">
                  {c.status === "accepted"
                    ? "Has access"
                    : c.status === "pending"
                      ? "Invite pending"
                      : "Access removed"}
                </p>
              </div>
              <Select
                value={c.role}
                onValueChange={async (v) => {
                  await setRole({ data: { id: c.id, role: v as typeof role } });
                  refresh();
                }}
              >
                <SelectTrigger className="h-8 w-28 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${c.email}`}
                onClick={async () => {
                  await remove({ data: { id: c.id } });
                  refresh();
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
