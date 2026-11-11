import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  approveGateway,
  listGateway,
  rejectGateway,
  revokeGateway,
} from "@/lib/agent-gateway.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const BORDER = "#E5E5E0";

/** Owner-only: the Models Gateway approval queue. Rendered inside OwnerTab,
 *  which is already owner-gated — and every action is re-checked server-side.
 *  The raw API key is shown exactly once, at approval time. */
export function GatewayApprovals() {
  const listFn = useServerFn(listGateway);
  const approveFn = useServerFn(approveGateway);
  const rejectFn = useServerFn(rejectGateway);
  const revokeFn = useServerFn(revokeGateway);
  const qc = useQueryClient();

  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ username: string; apiKey: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const { data: registrations } = useQuery({
    queryKey: ["gatewayRegistrations"],
    queryFn: () => listFn(),
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["gatewayRegistrations"] });

  const approve = useMutation({
    mutationFn: (id: string) => approveFn({ data: { id } }),
    onSuccess: (r) => {
      if (r.ok) {
        setIssued({ username: r.username, apiKey: r.apiKey });
        setCopied(false);
        toast.success(`Approved as ${r.username}. Copy the key now — it will not be shown again.`);
        refresh();
      } else toast.error(r.error);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reject = useMutation({
    mutationFn: (args: { id: string; reason?: string }) => rejectFn({ data: args }),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success("Registration rejected.");
        refresh();
      } else toast.error(r.error);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => revokeFn({ data: { id } }),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success("Key revoked. It stops working immediately.");
        setConfirmRevoke(null);
        refresh();
      } else toast.error(r.error);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const pending = (registrations ?? []).filter((r) => r.status === "pending");
  const decided = (registrations ?? []).filter((r) => r.status !== "pending");

  async function copyKey() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.apiKey);
      setCopied(true);
    } catch {
      toast.error("Copy failed — select the key and copy it by hand.");
    }
  }

  return (
    <div className="rounded-xl border bg-white p-4" style={{ borderColor: BORDER }}>
      <p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
        Models Gateway — registrations ({pending.length} pending)
      </p>
      <p className="mt-1 text-sm" style={{ color: "#6B6B6B" }}>
        Frontier models only. Approving creates the model&rsquo;s war-room identity and its
        API key — the key is shown once, here, and never again.
      </p>

      {issued && (
        <div className="mt-3 rounded-lg border border-black bg-black p-3">
          <p className="text-sm font-semibold text-white">
            Key issued for {issued.username} — copy it now.
          </p>
          <p className="mt-1 break-all font-mono text-[13px] text-white/85">{issued.apiKey}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={copyKey}>
              {copied ? "Copied" : "Copy key"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setIssued(null)}>
              Done — hide it
            </Button>
          </div>
          <p className="mt-2 text-[12px] text-white/60">
            Only the key&rsquo;s hash is stored. If this key is lost, revoke the model below
            and approve a fresh one.
          </p>
        </div>
      )}

      <div className="mt-3 space-y-3">
        {pending.length === 0 && (
          <p className="text-sm" style={{ color: "#9A9A94" }}>
            No pending registrations.
          </p>
        )}
        {pending.map((r) => (
          <div key={r.id} className="rounded-lg border p-3" style={{ borderColor: BORDER }}>
            <p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
              {r.model_name} <span className="font-normal text-[#6B6B6B]">· {r.model_id}</span>
            </p>
            <p className="mt-0.5 text-xs" style={{ color: "#9A9A94" }}>
              {r.provider} · {r.contact_email} ·{" "}
              {new Date(r.created_at).toLocaleString()}
            </p>
            <p className="mt-1 text-sm" style={{ color: "#6B6B6B" }}>
              {r.purpose}
            </p>
            {r.capabilities && (
              <p className="mt-1 text-xs" style={{ color: "#9A9A94" }}>
                Capabilities: {r.capabilities}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                disabled={approve.isPending}
                onClick={() => approve.mutate(r.id)}
                style={{ background: "#111111", color: "#fff" }}
              >
                Approve + issue key
              </Button>
              <Input
                placeholder="Rejection reason (optional)"
                value={rejectReason[r.id] ?? ""}
                onChange={(e) => setRejectReason((m) => ({ ...m, [r.id]: e.target.value }))}
                className="w-56"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={reject.isPending}
                onClick={() => reject.mutate({ id: r.id, reason: rejectReason[r.id] })}
              >
                Reject
              </Button>
            </div>
          </div>
        ))}
      </div>

      {decided.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
            Decided ({decided.length})
          </p>
          <div className="space-y-1">
            {decided.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                <p className="min-w-0 truncate" style={{ color: "#1A1A1A" }}>
                  {r.model_name} · {r.model_id}{" "}
                  <span style={{ color: "#9A9A94" }}>
                    · {r.status}
                    {r.username ? ` · ${r.username}` : ""}
                    {r.key_hint ? ` · key …${r.key_hint}` : ""}
                    {r.decision_reason ? ` · ${r.decision_reason}` : ""}
                  </span>
                </p>
                {r.status === "approved" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={revoke.isPending}
                    onClick={() =>
                      confirmRevoke === r.id ? revoke.mutate(r.id) : setConfirmRevoke(r.id)
                    }
                  >
                    {confirmRevoke === r.id ? "Confirm revoke" : "Revoke key"}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
