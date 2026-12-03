import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Triangle } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import {
  getVercelConnection,
  startVercelConnect,
  deployToVercel,
  vercelDeploymentStatus,
} from "@/lib/vercel.functions";

/**
 * One-click Vercel publish. Every state shown here comes from a real Vercel
 * API response — connection, deployment id and readyState are all polled.
 */
export function VercelPublish({ projectId }: { projectId: string }) {
  const conn = useServerFn(getVercelConnection);
  const start = useServerFn(startVercelConnect);
  const deploy = useServerFn(deployToVercel);
  const status = useServerFn(vercelDeploymentStatus);

  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<string | null>(null);

  const { data, refetch } = useQuery({
    queryKey: ["vercel-connection"],
    queryFn: () => conn(),
  });

  async function connect() {
    const res = (await start({ data: { origin: window.location.origin } })) as {
      ok: boolean;
      url?: string;
      error?: string;
    };
    if (!res.ok || !res.url) {
      toast.error(res.error ?? "Could not start the Vercel connection");
      return;
    }
    window.location.href = res.url;
  }

  async function publish() {
    setBusy(true);
    try {
      const res = (await deploy({ data: { projectId } })) as {
        ok: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok) {
        toast.error(res.error ?? "Deployment failed");
        return;
      }
      setUrl(res.url ?? null);
      setState("BUILDING");
      // Poll the real deployment state.
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const s = (await status({ data: { projectId } })) as {
          state: string | null;
          url: string | null;
        };
        setState(s.state);
        if (s.url) setUrl(s.url);
        if (s.state === "READY" || s.state === "ERROR" || s.state === "CANCELED") break;
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Deployment failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-border/60 p-3">
      <div className="flex items-center gap-2">
        <Triangle className="h-3.5 w-3.5 fill-foreground text-foreground" />
        <p className="text-sm font-semibold">Vercel</p>
        {data?.connected && (
          <span className="text-[11px] text-muted-foreground">{data.account ?? "connected"}</span>
        )}
      </div>

      {!data?.configured ? (
        <>
          <p className="mt-2 text-xs text-muted-foreground">
            Vercel publishing is not available yet: the app owner still needs to add
            VERCEL_CLIENT_ID and VERCEL_CLIENT_SECRET. Nothing to connect until then.
          </p>
          <button
            disabled
            className="mt-2 w-full cursor-not-allowed rounded-lg bg-foreground/40 py-2 text-xs font-semibold text-background opacity-60"
          >
            Deploy to Vercel
          </button>
        </>
      ) : !data.connected ? (
        <button
          onClick={connect}
          className="mt-2 w-full rounded-lg border border-border py-2 text-xs font-semibold hover:bg-muted"
        >
          Connect Vercel
        </button>
      ) : (
        <>
          <button
            onClick={publish}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-foreground py-2 text-xs font-semibold text-background disabled:opacity-50"
          >
            {busy && <Spinner className="h-3.5 w-3.5 animate-spin" />}
            {busy ? `Deploying… ${state ?? ""}` : "Deploy to Vercel"}
          </button>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 flex items-center gap-1 break-all text-xs text-primary hover:underline"
            >
              {url} <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          )}
          {state && <p className="mt-1 text-[11px] text-muted-foreground">State: {state}</p>}
          <button
            onClick={() => refetch()}
            className="mt-1 text-[11px] text-muted-foreground underline"
          >
            Refresh connection
          </button>
        </>
      )}
    </div>
  );
}
