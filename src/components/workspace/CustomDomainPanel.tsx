import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  connectCustomDomain,
  disconnectCustomDomain,
  getCustomDomainStatus,
} from "@/lib/custom-domains.functions";

const STATE_LABEL: Record<string, { text: string; cls: string }> = {
  active: { text: "Live with HTTPS", cls: "text-emerald-400" },
  pending: { text: "Waiting for DNS records", cls: "text-amber-400" },
  error: { text: "Needs attention", cls: "text-red-400" },
  not_configured: { text: "Domain service not switched on yet", cls: "text-muted-foreground" },
};

/** Connect, verify and remove a custom domain for a published project. */
export function CustomDomainPanel({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const statusFn = useServerFn(getCustomDomainStatus);
  const connectFn = useServerFn(connectCustomDomain);
  const removeFn = useServerFn(disconnectCustomDomain);
  const [domain, setDomain] = useState("");
  const key = ["custom-domain", projectId];

  const status = useQuery({
    queryKey: key,
    queryFn: () => statusFn({ data: { projectId } }),
    refetchInterval: (q) => (q.state.data?.state === "pending" ? 30_000 : false),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["project-configs", projectId] });
  };
  const connect = useMutation({
    mutationFn: (d: string) => connectFn({ data: { projectId, domain: d } }),
    onSuccess: () => {
      setDomain("");
      refresh();
      toast.success("Domain added. Add the DNS records shown below.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add the domain"),
  });
  const remove = useMutation({
    mutationFn: () => removeFn({ data: { projectId } }),
    onSuccess: () => {
      refresh();
      toast.success("Domain removed.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not remove the domain"),
  });

  const s = status.data;
  const copy = (v: string) => {
    void navigator.clipboard.writeText(v);
    toast.success("Copied");
  };

  return (
    <div className="space-y-3">
      {(!s || s.state === "none") && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (domain.trim()) connect.mutate(domain.trim());
          }}
        >
          <Input
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="www.example.com"
            aria-label="Custom domain"
            className="bg-muted font-mono text-xs"
          />
          <Button type="submit" size="sm" disabled={connect.isPending || !domain.trim()}>
            {connect.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Connect
          </Button>
        </form>
      )}

      {status.isLoading && <p className="text-xs text-muted-foreground">Checking domain…</p>}

      {s && s.domain && (
        <div className="rounded-lg border border-border bg-muted p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="min-w-0">
              <p className="truncate font-mono text-xs text-foreground">{s.domain}</p>
              <p className={`text-[11px] ${STATE_LABEL[s.state]?.cls ?? ""}`}>{STATE_LABEL[s.state]?.text ?? s.state}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="icon-sm" variant="outline" aria-label="Check domain again" onClick={refresh} disabled={status.isFetching}>
                <RefreshCw className={`h-3.5 w-3.5 ${status.isFetching ? "animate-spin" : ""}`} />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Remove domain"
                onClick={() => {
                  if (window.confirm(`Disconnect ${s.domain}? Visitors there will stop seeing this site.`)) remove.mutate();
                }}
                disabled={remove.isPending}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {s.state !== "active" && s.records.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="text-[11px] font-medium text-foreground">Add these records where you manage your domain’s DNS:</p>
              {s.records.map((r) => (
                <div key={r.type + r.name} className="rounded-md border border-border bg-background/60 p-2 font-mono text-[11px]">
                  <p className="text-muted-foreground">{r.purpose}</p>
                  <div className="mt-1 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                    <span className="text-foreground">{r.type}</span>
                    <span className="min-w-0 break-all text-foreground">{r.name}</span>
                    <button type="button" aria-label={`Copy ${r.type} name`} onClick={() => copy(r.name)}>
                      <Copy className="h-3 w-3" />
                    </button>
                    <span className="text-muted-foreground">→</span>
                    <span className="min-w-0 break-all text-foreground">{r.value}</span>
                    <button type="button" aria-label={`Copy ${r.type} value`} onClick={() => copy(r.value)}>
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                DNS changes usually take a few minutes. HTTPS is issued automatically once the records are found.
              </p>
            </div>
          )}
          {s.errors.length > 0 && (
            <ul className="mt-2 space-y-1 text-[11px] text-red-400">
              {s.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
