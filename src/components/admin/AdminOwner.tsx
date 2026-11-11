import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { amIOwner, listAdmins, grantAdmin, revokeAdmin, listAnomalies } from "@/lib/owner.functions";
import { GatewayApprovals } from "./GatewayApprovals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const BORDER = "#E5E5E0";

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-white p-4" style={{ borderColor: BORDER }}>
      {children}
    </div>
  );
}

/** G4 — owner-only console. Non-owner admins see a refusal, enforced server-side too. */
export function OwnerTab() {
  const ownerFn = useServerFn(amIOwner);
  const adminsFn = useServerFn(listAdmins);
  const grantFn = useServerFn(grantAdmin);
  const revokeFn = useServerFn(revokeAdmin);
  const anomaliesFn = useServerFn(listAnomalies);
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"moderator" | "admin" | "super_admin">("admin");

  const { data: owner, isLoading } = useQuery({ queryKey: ["amIOwner"], queryFn: () => ownerFn() });
  const isOwner = !!owner?.isOwner;

  const { data: admins } = useQuery({
    queryKey: ["ownerAdmins"],
    queryFn: () => adminsFn(),
    enabled: isOwner,
  });
  const { data: anomalies } = useQuery({
    queryKey: ["ownerAnomalies"],
    queryFn: () => anomaliesFn(),
    enabled: isOwner,
  });

  const grant = useMutation({
    mutationFn: (e: string) => grantFn({ data: { email: e, role } }),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success("Position saved.");
        setEmail("");
        qc.invalidateQueries({ queryKey: ["ownerAdmins"] });
      } else toast.error(r.error);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const revoke = useMutation({
    mutationFn: (userId: string) => revokeFn({ data: { userId } }),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success("Admin access revoked.");
        qc.invalidateQueries({ queryKey: ["ownerAdmins"] });
      } else toast.error(r.error);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <p className="text-sm text-[#6B6B6B]">Checking owner access…</p>;
  if (!isOwner)
    return (
      <Card>
        <p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Owner only
        </p>
        <p className="mt-1 text-sm" style={{ color: "#6B6B6B" }}>
          Granting and revoking admin access, and the full login history, are restricted to the
          platform owner account. Your admin role does not include these controls.
        </p>
      </Card>
    );

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Give a staff position
        </p>
        <div className="mt-2 flex gap-2">
          <Input
            placeholder="person@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <select
            aria-label="Position"
            className="rounded-md border px-2 text-sm"
            value={role}
            onChange={(e) => setRole(e.target.value as typeof role)}
          >
            <option value="moderator">Moderator</option>
            <option value="admin">Admin</option>
            <option value="super_admin">Super admin</option>
          </select>
          <Button
            disabled={!email || grant.isPending}
            onClick={() => grant.mutate(email)}
            style={{ background: "#4338CA" }}
          >
            Grant
          </Button>
        </div>
      </Card>

      <Card>
        <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Staff ({admins?.length ?? 0})
        </p>
        <div className="space-y-1">
          {(admins ?? []).map((a) => (
            <div key={a.user_id} className="flex items-center justify-between text-sm">
              <div className="min-w-0">
                <p className="truncate" style={{ color: "#1A1A1A" }}>
                  {a.email} <span className="text-[#4338CA]">· {a.role.replace("_", " ")}</span>
                </p>
                <p className="text-[11px]" style={{ color: "#9A9A94" }}>
                  last sign-in {a.lastLogin ? new Date(a.lastLogin).toLocaleString() : "never"}
                </p>
              </div>
              {!a.isOwner && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(a.user_id)}
                >
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <GatewayApprovals />

      <Card>
        <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Admin sign-in history
        </p>
        <div className="max-h-72 space-y-1 overflow-auto">
          {(anomalies?.logins ?? []).map((l) => (
            <p key={l.id} className="truncate text-xs" style={{ color: "#6B6B6B" }}>
              <span className="tabular-nums">{new Date(l.created_at).toLocaleString()}</span> ·{" "}
              <span
                style={{
                  color:
                    l.outcome === "success"
                      ? "#15803D"
                      : l.outcome === "blocked"
                        ? "#B91C1C"
                        : "#B45309",
                }}
              >
                {l.outcome}
              </span>{" "}
              · {l.email ?? "unknown"} · {l.ip_address} {l.detail ? `· ${l.detail}` : ""}
            </p>
          ))}
        </div>
      </Card>

      <Card>
        <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Known admin devices
        </p>
        <div className="max-h-56 space-y-1 overflow-auto">
          {(anomalies?.devices ?? []).map((d) => (
            <p key={d.id} className="truncate text-xs" style={{ color: "#6B6B6B" }}>
              {new Date(d.last_seen).toLocaleString()} · {d.country ?? "unknown"} · {d.ip} ·{" "}
              {d.label ?? "unknown browser"}
            </p>
          ))}
        </div>
      </Card>
    </div>
  );
}
