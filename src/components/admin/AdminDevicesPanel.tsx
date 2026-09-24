import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listAdminDevices, setAdminDevice } from "@/lib/secure-admin.functions";
import { Button } from "@/components/ui/button";

/** Owner-only list of admin browsers: approve new ones, remove old ones. */
export function AdminDevicesPanel() {
  const listFn = useServerFn(listAdminDevices);
  const setFn = useServerFn(setAdminDevice);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["adminDevices"], queryFn: () => listFn(), refetchInterval: 30_000 });
  const act = useMutation({
    mutationFn: (v: { id: string; action: "approve" | "remove" }) => setFn({ data: v }),
    onSuccess: (_r, v) => {
      toast.success(v.action === "approve" ? "Browser approved." : "Browser removed.");
      void qc.invalidateQueries({ queryKey: ["adminDevices"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const rows = data?.rows ?? [];
  return (
    <section className="border-b border-[#E5E3DE] bg-white px-5 py-4">
      <h2 className="text-sm font-semibold text-[#1A1A1A]">Trusted browsers</h2>
      <p className="text-xs text-[#6B6B6B]">Only approved browsers can open the admin console.</p>
      <ul className="mt-3 space-y-2">
        {rows.length === 0 && <li className="text-xs text-[#6B6B6B]">No browsers yet.</li>}
        {rows.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E3DE] p-2.5">
            <div className="min-w-0 text-xs">
              <p className="font-medium text-[#1A1A1A]">
                {d.email ?? d.user_id}{" "}
                <span className={d.approved ? "text-[#16a34a]" : "text-[#d97706]"}>
                  · {d.approved ? "approved" : "waiting"}
                </span>
              </p>
              <p className="truncate text-[#6B6B6B]">
                {d.ip ?? "?"} {d.country ? `· ${d.country}` : ""} · {(d.label ?? "").slice(0, 70)}
              </p>
            </div>
            <div className="flex gap-2">
              {!d.approved && (
                <Button size="sm" onClick={() => act.mutate({ id: d.id, action: "approve" })} disabled={act.isPending}>
                  Approve
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (confirm("Remove this browser? It will need approval again.")) act.mutate({ id: d.id, action: "remove" });
                }}
                disabled={act.isPending}
              >
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
